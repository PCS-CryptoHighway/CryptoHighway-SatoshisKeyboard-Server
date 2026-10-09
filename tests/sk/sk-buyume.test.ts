/**
 * `/sk/invite*` + `/sk/gift*` — davet ve hediye (M3-E, 2026-09-28, dal `sk-m3-buyume`)
 *
 * Sözleşme: M3-MIMARI-NOTU §4.1 `sk-buyume` + DURUM.md "M3-E" tablosu. Uç
 * çıktılarının anahtar kümesi tabloyla BİREBİR (fazla da eksik de kırmızı).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  I1 — KAPALI DOĞAR: `SK_INVITES_ENABLED` / `SK_GIFTS_ENABLED` kapalıyken beş
 *       uç 404; satır yazılmaz.
 *  I2 — GET invite: sözleşme anahtarları · misafire kod YOK (`linkRequired`) ·
 *       bağlı hesaba `inviteCode(uid)` · link `cryptohighway://invite/<kod>` ·
 *       kod kararlı (ikinci okuma aynı, tek satır).
 *  I3 — accept: 201 gövdesi, aşama SENT · kendi kodu 409 INVITE_SELF · ikinci
 *       kabul 409 ALREADY_INVITED · bilinmeyen kod 404 · biçimsiz kod 400.
 *  I4 — JOINED yalnız GERÇEK bağlamayla (KARAR 36 tek tanım: Apple/Google):
 *       misafir davetli SENT kalır, oynasa da ödül yok; e-postayla kalıcı
 *       olunca da SENT kalır; Apple bağlanınca JOINED, `joinedAt` = bağlanma
 *       anı (`SkWallet.connectedAt`).
 *  I5 — PLAYING yalnız kabulden SONRAKİ gerçek oyunla (arcade · strike ·
 *       pozisyon); kabulden önceki oyun saymaz. Ödül 100/100 gold BİR KEZ
 *       (tekrar okuma + zamanlayıcı ödemez), iki mutasyon satırı.
 *  I6 — Demo zamanları YOK: saat ilerlemesi tek başına aşama açmaz; servis ve
 *       kural `inviteStage`/`joinAfterMs`/`playAfterMs` taşımaz (kaynak metin).
 *  H1 — Gönderim: arkadaşa 201, eşya gönderenden DÜŞER, WAITING, 7 gün,
 *       `SK_GIFT_SEND` izi; iki tarafın listesinde görünür.
 *  H2 — Ret kuralları: arkadaş değil / engelli → 409 NOT_FRIEND (aynı cevap) ·
 *       kendine 400 · gold 400 GIFT_CURRENCY · H2O 409 GIFT_H2O_CLOSED ·
 *       yetersiz 409 NO_ITEM · adet 0 → 400. Hiçbirinde eşya oynamaz.
 *  H3 — Alma: alıcıya geçer (EARNED, kazanım UNKNOWN), CLAIMED; ikinci alma
 *       409; başkası kodla 404; biçimsiz kod 400.
 *  H4 — Nakitle alınmış kopya (origin PURCHASE) 400
 *       PURCHASED_ITEM_NOT_TRANSFERABLE — CH `transferUserItem` ile aynı kod.
 *  H5 — İade: 7 gün dolunca gönderene döner (tam sınır dâhil), RETURNED,
 *       `SK_GIFT_RETURN` bir kez; süresi dolmuşu alma 409 GIFT_RETURNED;
 *       arkadaşlık bitince alma 409 NOT_FRIEND ve hediye döner.
 */
import request from 'supertest';
import { readFileSync } from 'fs';
import { join } from 'path';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_DAVET_BAYRAGI, SK_HEDIYE_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { davetKodu } from '../../src/features/sk-buyume/davet.rules';
import { davetleriIlerlet, ilkOyunAni } from '../../src/features/sk-buyume/davet.service';
import { hediyeleriIadeEt, hediyeAl } from '../../src/features/sk-buyume/hediye.service';
import { HEDIYE_IADE_MS } from '../../src/features/sk-buyume/hediye.rules';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import { gercekSaatte } from '../utils/gercek-saat';

/** Sözleşme tablosu (DURUM.md › M3-E) — anahtar kümeleri, birebir. */
const SOZLESME = {
  invite: ['code', 'link', 'linkRequired', 'reward', 'invites', 'totals', 'invitedBy'],
  inviteItem: ['id', 'username', 'stage', 'acceptedAt', 'joinedAt', 'playedAt', 'rewardedAt', 'goldEarned'],
  invitedBy: ['username', 'stage', 'rewardedAt', 'goldEarned'],
  accept201: ['id', 'stage', 'inviter'],
  gift201: ['id', 'code', 'toUserId', 'itemCode', 'level', 'qty', 'status', 'expiresAt'],
  claim200: ['id', 'status', 'itemCode', 'level', 'qty', 'claimedAt'],
  gifts: ['sent', 'received', 'rules'],
  giftItem: ['id', 'code', 'from', 'to', 'itemCode', 'level', 'qty', 'status', 'createdAt', 'expiresAt', 'claimedAt', 'returnedAt'],
} as const;

const DAVET_EDEN = 'sk_buyume_inviter_000000001'; // bağlı
const MISAFIR = 'sk_buyume_guest_00000000001'; // misafir davetli
const BAGLI = 'sk_buyume_linked_0000000001'; // bağlı davetli
const ARKADAS = 'sk_buyume_friend_0000000001';
const YABANCI = 'sk_buyume_stranger_00000001';
const ENGELLI = 'sk_buyume_blocked_000000001';
const ESYA = 'SKT_GIFT_ITEM';

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const anahtarlar = (o: object) => Object.keys(o).sort();
const kume = (a: readonly string[]) => [...a].sort();

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

/** `bagli` = KARAR 36 tek tanımı: Apple ile kanıtlanmış SK bağlaması (`SkWallet`). */
async function hesapAc(id: string, bagli: boolean) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: null,
      isGuest: !bagli,
      identities: { anonymous: [id] },
      provider: bagli ? 'apple.com' : 'anonymous',
      platform: 'IOS',
      isVerified: bagli,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
  if (bagli) await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date('2026-09-01T00:00:00Z') } });
}

async function arkadasYap(a: string, b: string) {
  await prisma.friend.createMany({ data: [{ ownerId: a, friendId: b }, { ownerId: b, friendId: a }], skipDuplicates: true });
}

async function esyaVer(uid: string, code: string, n: number, origin: 'EARNED' | 'PURCHASE' = 'EARNED') {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, code, n, 0, origin, 'EARNED_QUEST'));
}

async function adet(uid: string, code: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: code } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

async function mutasyonlar(kind: string, refId?: string) {
  return prisma.economyMutation.findMany({ where: { kind, ...(refId ? { refId } : {}) } });
}

/** Gerçek arcade girişi (tur satırıyla) — `ilkOyunAni`nın okuduğu kayıt. */
async function arcadeOyna(uid: string, at: Date) {
  const id = `BTC-60s-test-${uid}-${at.getTime()}`;
  await prisma.skArcadeRound.create({
    data: { id, market: 'BTC', roundMs: 60_000, openAt: at, lockAt: new Date(at.getTime() + 60_000), closeAt: new Date(at.getTime() + 120_000) },
  });
  await prisma.skArcadeEntry.create({ data: { roundId: id, userId: uid, side: 'up', stake: 10, entryGold: 1, createdAt: at } });
}

let game: { id: string };

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await hesapAc(DAVET_EDEN, true);
  await hesapAc(MISAFIR, false);
  await hesapAc(BAGLI, true);
  await hesapAc(ARKADAS, true);
  await hesapAc(YABANCI, true);
  await hesapAc(ENGELLI, true);
  game = await prisma.game.create({
    data: { name: 'gskb', slug: 'gskb', description: 'buyume test', status: 'ACTIVE', icon: '', gameCode: 'GSKB' },
  });
  for (const itemCode of ['GOLD', 'H2O', ESYA]) {
    await prisma.item.create({
      data: { name: itemCode, itemCode, gameId: game.id, description: 'buyume test', imageUrl: '', status: 'ACTIVE' },
    });
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('/sk/invite (davet)', () => {
  it('I1 · kapalı doğar: iki bayrak kapalıyken beş uç 404, satır yok', async () => {
    await bayrak(SK_DAVET_BAYRAGI, false);
    await bayrak(SK_HEDIYE_BAYRAGI, false);
    const g = (p: string) => request(app).get(p).set('Authorization', tok(DAVET_EDEN));
    const p = (y: string, b: object) => request(app).post(y).set('Authorization', tok(DAVET_EDEN)).send(b);
    expect((await g('/sk/invite')).status).toBe(404);
    expect((await p('/sk/invite/accept', { code: 'AAAAAAAA' })).status).toBe(404);
    expect((await p('/sk/gift', { toUserId: ARKADAS, itemCode: ESYA, qty: 1 })).status).toBe(404);
    expect((await p('/sk/gift/claim', { code: 'A'.repeat(16) })).status).toBe(404);
    expect((await g('/sk/gifts')).status).toBe(404);
    expect(await prisma.skInviteCode.count()).toBe(0);
    expect(await prisma.skInvite.count()).toBe(0);
    expect(await prisma.skGift.count()).toBe(0);
    await bayrak(SK_DAVET_BAYRAGI, true);
    await bayrak(SK_HEDIYE_BAYRAGI, true);
  });

  it('I2 · GET: sözleşme; misafire kod yok; bağlıya inviteCode(uid), kararlı', async () => {
    const m = await request(app).get('/sk/invite').set('Authorization', tok(MISAFIR));
    expect(m.status).toBe(200);
    expect(anahtarlar(m.body)).toEqual(kume(SOZLESME.invite));
    expect(m.body).toMatchObject({ code: null, link: null, linkRequired: true });
    expect(m.body.reward).toEqual({ inviterGold: 100, inviteeGold: 100, stage: 'PLAYING' });
    expect(m.body.totals).toEqual({ SENT: 0, JOINED: 0, PLAYING: 0, goldEarned: 0 });
    expect(await prisma.skInviteCode.count({ where: { userId: MISAFIR } })).toBe(0);

    const a = await request(app).get('/sk/invite').set('Authorization', tok(DAVET_EDEN));
    expect(a.status).toBe(200);
    expect(a.body.code).toBe(davetKodu(DAVET_EDEN));
    expect(a.body.code).toMatch(/^[1-9A-HJ-NP-Za-km-z]{8}$/);
    expect(a.body.link).toBe(`cryptohighway://invite/${a.body.code}`);
    expect(a.body.linkRequired).toBe(false);
    expect(a.body.invites).toEqual([]);
    expect(a.body.invitedBy).toBeNull();
    const b = await request(app).get('/sk/invite').set('Authorization', tok(DAVET_EDEN));
    expect(b.body.code).toBe(a.body.code);
    expect(await prisma.skInviteCode.count({ where: { userId: DAVET_EDEN } })).toBe(1);
  });

  it('I3 · accept: 201 SENT; kendi kodu 409; ikinci kabul 409; bilinmeyen 404; biçimsiz 400', async () => {
    const kod = davetKodu(DAVET_EDEN);
    const kendi = await request(app).post('/sk/invite/accept').set('Authorization', tok(DAVET_EDEN)).send({ code: kod });
    expect(kendi.status).toBe(409);
    expect(kendi.body.code ?? kendi.body.errorCode ?? JSON.stringify(kendi.body)).toContain('INVITE_SELF');

    const r = await request(app).post('/sk/invite/accept').set('Authorization', tok(MISAFIR)).send({ code: kod });
    expect(r.status).toBe(201);
    expect(anahtarlar(r.body)).toEqual(kume(SOZLESME.accept201));
    expect(r.body.stage).toBe('SENT');
    expect(r.body.inviter).toEqual({ username: DAVET_EDEN.slice(0, 20) });

    const iki = await request(app).post('/sk/invite/accept').set('Authorization', tok(MISAFIR)).send({ code: kod });
    expect(iki.status).toBe(409);
    expect(JSON.stringify(iki.body)).toContain('ALREADY_INVITED');

    const yok = await request(app).post('/sk/invite/accept').set('Authorization', tok(YABANCI)).send({ code: 'zzzzzzzz' });
    expect(yok.status).toBe(404);
    expect(JSON.stringify(yok.body)).toContain('INVITE_NOT_FOUND');
    const bicim = await request(app).post('/sk/invite/accept').set('Authorization', tok(YABANCI)).send({ code: 'O0Il-bad' });
    expect(bicim.status).toBe(400);
    expect(await prisma.skInvite.count()).toBe(1);

    const liste = await request(app).get('/sk/invite').set('Authorization', tok(DAVET_EDEN));
    expect(liste.body.invites).toHaveLength(1);
    expect(anahtarlar(liste.body.invites[0])).toEqual(kume(SOZLESME.inviteItem));
    expect(liste.body.invites[0]).toMatchObject({ stage: 'SENT', joinedAt: null, playedAt: null, rewardedAt: null, goldEarned: 0 });
    const ben = await request(app).get('/sk/invite').set('Authorization', tok(MISAFIR));
    expect(anahtarlar(ben.body.invitedBy)).toEqual(kume(SOZLESME.invitedBy));
    expect(ben.body.invitedBy).toMatchObject({ stage: 'SENT', goldEarned: 0 });
  });

  it('I4 · JOINED yalnız gerçek bağlamayla; misafir oynasa da ödül yok', async () => {
    const kabul = (await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: MISAFIR } })).acceptedAt;
    await arcadeOyna(MISAFIR, new Date(kabul.getTime() + 60_000));
    await davetleriIlerlet(new Date(kabul.getTime() + 120_000));
    let s = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: MISAFIR } });
    expect(s.stage).toBe('SENT');
    expect(await adet(MISAFIR, 'GOLD')).toBe(0);

    // E-posta bağlaması: CH'nin misafir geçişinin yazdığı üç alan — KARAR 36:
    // bağlı DEĞİL, oyun olsa da SENT kalır, ödül yok.
    await prisma.user.update({ where: { id: MISAFIR }, data: { isGuest: false, linkedAt: new Date(kabul.getTime() + 150_000), isVerified: true } });
    await davetleriIlerlet(new Date(kabul.getTime() + 160_000));
    s = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: MISAFIR } });
    expect([s.stage, s.joinedAt, s.rewardedAt]).toEqual(['SENT', null, null]);
    expect(await adet(MISAFIR, 'GOLD')).toBe(0);

    // Bağlama: Apple kanıtının yazdığı SK bağlaması (`SkWallet.connectedAt`).
    const baglanma = new Date(kabul.getTime() + 180_000);
    await prisma.skWallet.create({ data: { userId: MISAFIR, provider: 'APPLE', connectedAt: baglanma } });
    // Oyun kabulden sonra VAR → bağlanır bağlanmaz PLAYING'e geçer; önce JOINED
    // durağını ayrı ölçmek için oyunu siliyoruz.
    await prisma.skArcadeEntry.deleteMany({ where: { userId: MISAFIR } });
    await davetleriIlerlet(new Date(kabul.getTime() + 240_000));
    s = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: MISAFIR } });
    expect(s.stage).toBe('JOINED');
    expect(s.joinedAt?.toISOString()).toBe(baglanma.toISOString());
    expect(s.rewardedAt).toBeNull();
    expect(await adet(MISAFIR, 'GOLD')).toBe(0);
    expect(await adet(DAVET_EDEN, 'GOLD')).toBe(0);
  });

  it('I5 · PLAYING yalnız kabulden sonraki gerçek oyunla; ödül 100/100 bir kez', async () => {
    // Bağlı davetli: kabulden ÖNCE oynamış — o oyun saymaz.
    const t0 = new Date('2026-10-01T10:00:00.000Z');
    await arcadeOyna(BAGLI, new Date(t0.getTime() - 3_600_000));
    const kod = davetKodu(DAVET_EDEN);
    const { davetKabul } = await import('../../src/features/sk-buyume/davet.service');
    const k = await davetKabul(BAGLI, kod, t0);
    expect(k.stage).toBe('JOINED');
    expect(await adet(BAGLI, 'GOLD')).toBe(0);

    // Kabulden sonra gerçek oyun → PLAYING, ödül.
    const oyun = new Date(t0.getTime() + 5 * 60_000);
    await arcadeOyna(BAGLI, oyun);
    const r = await request(app).get('/sk/invite').set('Authorization', tok(BAGLI));
    expect(r.body.invitedBy).toMatchObject({ stage: 'PLAYING', goldEarned: 100 });
    const s = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: BAGLI } });
    expect(s.playedAt?.toISOString()).toBe(oyun.toISOString());
    expect(await adet(BAGLI, 'GOLD')).toBe(100);
    expect(await adet(DAVET_EDEN, 'GOLD')).toBe(100);

    // Tekrar okuma + zamanlayıcı ödemez.
    await request(app).get('/sk/invite').set('Authorization', tok(DAVET_EDEN));
    await davetleriIlerlet(new Date(t0.getTime() + 86_400_000));
    expect(await adet(BAGLI, 'GOLD')).toBe(100);
    expect(await adet(DAVET_EDEN, 'GOLD')).toBe(100);
    const odul = await mutasyonlar('SK_INVITE_REWARD', s.id);
    expect(odul.map((m) => m.idempotencyKey).sort()).toEqual([`sk-invite-reward:${s.id}:invitee`, `sk-invite-reward:${s.id}:inviter`]);
    expect(odul.every((m) => m.deltaGold === 100)).toBe(true);

    const liste = await request(app).get('/sk/invite').set('Authorization', tok(DAVET_EDEN));
    expect(liste.body.totals).toEqual({ SENT: 0, JOINED: 1, PLAYING: 1, goldEarned: 100 });
  });

  it('I5b · üç gerçek oyun kaynağı da sayılır (arcade · strike · pozisyon), öncesi saymaz', async () => {
    const t = new Date('2026-10-02T00:00:00.000Z');
    expect(await ilkOyunAni(YABANCI, t)).toBeNull();
    await prisma.skStrike.create({
      data: {
        userId: YABANCI, side: 'long', marketId: 'BTC', position: {}, entryPrice: 1, markAtOpen: 1, margin: 1, leverage: 1,
        openedAt: new Date(t.getTime() - 1), endsAt: new Date(t.getTime() + 60_000), status: 'SETTLED',
      },
    });
    expect(await ilkOyunAni(YABANCI, t)).toBeNull();
    const pozisyon = new Date(t.getTime() + 2_000);
    await prisma.activeMission.create({
      data: { userId: YABANCI, symbol: 'BTCUSDT', side: 'ATTACK', deploymentIndex: 1, energyP1x: 1, baseEnergy: 1, openedAt: pozisyon },
    });
    expect((await ilkOyunAni(YABANCI, t))?.toISOString()).toBe(pozisyon.toISOString());
    const strike = new Date(t.getTime() + 1_000);
    await prisma.skStrike.create({
      data: {
        userId: YABANCI, side: 'long', marketId: 'BTC', position: {}, entryPrice: 1, markAtOpen: 1, margin: 1, leverage: 1,
        openedAt: strike, endsAt: new Date(t.getTime() + 60_000),
      },
    });
    expect((await ilkOyunAni(YABANCI, t))?.toISOString()).toBe(strike.toISOString());
  });

  it('I6 · demo zamanları yok: saat tek başına aşama açmaz; kaynakta inviteStage/joinAfterMs yok', async () => {
    const s0 = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: MISAFIR } });
    await davetleriIlerlet(new Date(s0.acceptedAt.getTime() + 365 * 86_400_000));
    const s1 = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: MISAFIR } });
    expect(s1.stage).toBe('JOINED');
    for (const f of ['davet.service.ts', 'davet.rules.ts']) {
      const kod = readFileSync(join(__dirname, '../../src/features/sk-buyume', f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      expect(kod).not.toMatch(/inviteStage|joinAfterMs|playAfterMs/);
    }
  });
});

describe('/sk/gift (hediye)', () => {
  beforeAll(async () => {
    await arkadasYap(DAVET_EDEN, ARKADAS);
    await arkadasYap(DAVET_EDEN, ENGELLI);
    await prisma.userBlock.create({ data: { blockerId: ENGELLI, blockedId: DAVET_EDEN } });
    await esyaVer(DAVET_EDEN, ESYA, 10);
    await esyaVer(DAVET_EDEN, 'GOLD', 50);
    await esyaVer(DAVET_EDEN, 'H2O', 500);
  });

  const gonder = (from: string, b: object) => request(app).post('/sk/gift').set('Authorization', tok(from)).send(b);
  const al = (uid: string, code: string) => request(app).post('/sk/gift/claim').set('Authorization', tok(uid)).send({ code });

  it('H1 · gönderim: 201, eşya düşer, WAITING, 7 gün, SK_GIFT_SEND izi; iki listede', async () => {
    const r = await gonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: ESYA, qty: 3 });
    expect(r.status).toBe(201);
    expect(anahtarlar(r.body)).toEqual(kume(SOZLESME.gift201));
    expect(r.body).toMatchObject({ toUserId: ARKADAS, itemCode: ESYA, level: 0, qty: 3, status: 'WAITING' });
    expect(r.body.code).toMatch(/^[1-9A-HJ-NP-Za-km-z]{16}$/);
    const h = await prisma.skGift.findUniqueOrThrow({ where: { id: r.body.id } });
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(h.expiresAt.getTime() - h.createdAt.getTime()).toBeGreaterThanOrEqual(HEDIYE_IADE_MS - 5_000);
      expect(h.expiresAt.getTime() - h.createdAt.getTime()).toBeLessThanOrEqual(HEDIYE_IADE_MS + 5_000);
    });
    expect(HEDIYE_IADE_MS).toBe(7 * 86_400_000);
    expect(await adet(DAVET_EDEN, ESYA)).toBe(7);
    expect(await adet(ARKADAS, ESYA)).toBe(0);
    expect((await mutasyonlar('SK_GIFT_SEND', h.id)).map((m) => m.idempotencyKey)).toEqual([`sk-gift-send:${h.id}`]);

    const g = await request(app).get('/sk/gifts').set('Authorization', tok(ARKADAS));
    expect(g.status).toBe(200);
    expect(anahtarlar(g.body)).toEqual(kume(SOZLESME.gifts));
    expect(g.body.received).toHaveLength(1);
    expect(anahtarlar(g.body.received[0])).toEqual(kume(SOZLESME.giftItem));
    expect(g.body.rules).toEqual({ returnAfterMs: HEDIYE_IADE_MS, currencyGiftable: false, h2oGiftable: false });
    const s = await request(app).get('/sk/gifts').set('Authorization', tok(DAVET_EDEN));
    expect(s.body.sent.map((x: { id: string }) => x.id)).toContain(h.id);
  });

  it('H2 · ret: arkadaş değil/engelli 409 NOT_FRIEND · kendine 400 · gold 400 · H2O 409 · yetersiz 409 · adet 0 400', async () => {
    const once = { esya: await adet(DAVET_EDEN, ESYA), gold: await adet(DAVET_EDEN, 'GOLD'), h2o: await adet(DAVET_EDEN, 'H2O') };
    const yabanci = await gonder(DAVET_EDEN, { toUserId: YABANCI, itemCode: ESYA, qty: 1 });
    const engelli = await gonder(DAVET_EDEN, { toUserId: ENGELLI, itemCode: ESYA, qty: 1 });
    expect([yabanci.status, engelli.status]).toEqual([409, 409]);
    expect(JSON.stringify(yabanci.body)).toContain('NOT_FRIEND');
    expect(engelli.body).toEqual(yabanci.body); // engel durumu sızmaz
    const kendi = await gonder(DAVET_EDEN, { toUserId: DAVET_EDEN, itemCode: ESYA, qty: 1 });
    expect(kendi.status).toBe(400);
    const gold = await gonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: 'GOLD', qty: 1 });
    expect(gold.status).toBe(400);
    expect(JSON.stringify(gold.body)).toContain('GIFT_CURRENCY');
    const h2o = await gonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: 'H2O', qty: 1 });
    expect(h2o.status).toBe(409);
    expect(JSON.stringify(h2o.body)).toContain('GIFT_H2O_CLOSED');
    const cok = await gonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: ESYA, qty: 999 });
    expect(cok.status).toBe(409);
    expect(JSON.stringify(cok.body)).toContain('NO_ITEM');
    const sifir = await gonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: ESYA, qty: 0 });
    expect(sifir.status).toBe(400);
    expect({ esya: await adet(DAVET_EDEN, ESYA), gold: await adet(DAVET_EDEN, 'GOLD'), h2o: await adet(DAVET_EDEN, 'H2O') }).toEqual(once);
    expect(await prisma.skGift.count()).toBe(1);
  });

  it('H3 · alma: alıcıya geçer (kazanım UNKNOWN), CLAIMED; ikinci alma 409; başkası 404; biçimsiz 400', async () => {
    const h = await prisma.skGift.findFirstOrThrow({ where: { toId: ARKADAS, status: 'WAITING' } });
    const baska = await al(YABANCI, h.code);
    expect(baska.status).toBe(404);
    expect(JSON.stringify(baska.body)).toContain('GIFT_NOT_FOUND');
    expect((await al(ARKADAS, 'kisa')).status).toBe(400);

    const r = await al(ARKADAS, h.code);
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual(kume(SOZLESME.claim200));
    expect(r.body).toMatchObject({ id: h.id, status: 'CLAIMED', itemCode: ESYA, level: 0, qty: 3 });
    expect(await adet(ARKADAS, ESYA)).toBe(3);
    const satir = await prisma.userItem.findFirstOrThrow({ where: { userId: ARKADAS, item: { itemCode: ESYA } } });
    expect(satir.origin).toBe('EARNED');
    expect(satir.acquisition).toBe('UNKNOWN');
    const iki = await al(ARKADAS, h.code);
    expect(iki.status).toBe(409);
    expect(JSON.stringify(iki.body)).toContain('GIFT_CLAIMED');
    expect(await adet(ARKADAS, ESYA)).toBe(3);
    expect((await mutasyonlar('SK_GIFT_CLAIM', h.id)).length).toBe(1);
  });

  it('H4 · nakitle alınmış kopya devredilemez (CH ile aynı kod)', async () => {
    const PARALI = 'SKT_PAID_ITEM';
    await prisma.item.create({
      data: { name: PARALI, itemCode: PARALI, gameId: game.id, description: 'buyume test', imageUrl: '', status: 'ACTIVE' },
    });
    await esyaVer(DAVET_EDEN, PARALI, 2, 'PURCHASE');
    const r = await gonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: PARALI, qty: 1 });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('PURCHASED_ITEM_NOT_TRANSFERABLE');
    expect(await adet(DAVET_EDEN, PARALI)).toBe(2);
    const ch = readFileSync(join(__dirname, '../../src/features/user/item/user.item.service.ts'), 'utf8');
    expect(ch).toContain("'PURCHASED_ITEM_NOT_TRANSFERABLE'");
  });

  it('H5 · iade: 7 gün dolunca (sınır dâhil) gönderene döner bir kez; dolmuşu alma 409; arkadaşlık bitince döner', async () => {
    const t0 = new Date('2026-10-03T12:00:00.000Z');
    const { hediyeGonder } = await import('../../src/features/sk-buyume/hediye.service');
    const once = await adet(DAVET_EDEN, ESYA);
    const h = await hediyeGonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: ESYA, qty: 2 }, t0);
    expect(await adet(DAVET_EDEN, ESYA)).toBe(once - 2);

    // Sınırdan 1 ms önce dönmez.
    expect((await hediyeleriIadeEt(new Date(t0.getTime() + HEDIYE_IADE_MS - 1))).donen).toBe(0);
    // Tam sınırda alınamaz: alma denemesi iadeyi tetikler.
    await expect(hediyeAl(ARKADAS, h.code, new Date(t0.getTime() + HEDIYE_IADE_MS))).rejects.toMatchObject({ statusCode: 409 });
    const s = await prisma.skGift.findUniqueOrThrow({ where: { id: h.id } });
    expect(s.status).toBe('RETURNED');
    expect(await adet(DAVET_EDEN, ESYA)).toBe(once);
    expect(await adet(ARKADAS, ESYA)).toBe(3);
    expect((await hediyeleriIadeEt(new Date(t0.getTime() + 2 * HEDIYE_IADE_MS))).donen).toBe(0);
    expect((await mutasyonlar('SK_GIFT_RETURN', h.id)).length).toBe(1);

    // Zamanlayıcı yolu: süre dolan başka hediye tick'te döner.
    const h2 = await hediyeGonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: ESYA, qty: 1 }, t0);
    expect((await hediyeleriIadeEt(new Date(t0.getTime() + HEDIYE_IADE_MS))).donen).toBe(1);
    expect((await prisma.skGift.findUniqueOrThrow({ where: { id: h2.id } })).status).toBe('RETURNED');
    expect(await adet(DAVET_EDEN, ESYA)).toBe(once);

    // Arkadaşlık bitti: alma 409 NOT_FRIEND, hediye döner.
    const h3 = await hediyeGonder(DAVET_EDEN, { toUserId: ARKADAS, itemCode: ESYA, qty: 1 }, t0);
    await prisma.friend.deleteMany({ where: { OR: [{ ownerId: DAVET_EDEN, friendId: ARKADAS }, { ownerId: ARKADAS, friendId: DAVET_EDEN }] } });
    await expect(hediyeAl(ARKADAS, h3.code, new Date(t0.getTime() + 60_000))).rejects.toMatchObject({ statusCode: 409 });
    expect((await prisma.skGift.findUniqueOrThrow({ where: { id: h3.id } })).status).toBe('RETURNED');
    expect(await adet(DAVET_EDEN, ESYA)).toBe(once);
    expect(await adet(ARKADAS, ESYA)).toBe(3);
  });
});
