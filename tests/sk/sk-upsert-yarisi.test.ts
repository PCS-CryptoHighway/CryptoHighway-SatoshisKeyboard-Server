/**
 * "Yoksa doğur" YARIŞI — boş `update`li upsert (onarım 2026-10-01; I5-d bulgusu)
 *
 * Kusur: iki simülatör aynı saniyede `POST /sk/arena/royale/join` → biri 500,
 * ikinci deneme 201. Kök: `royale.ts › lobiSatiri` `skRoyale.upsert({ where:
 * { slotAt }, update: {} })`. Prisma 6.11 boş `update`li upserti TEK deyim
 * koşmaz: SELECT, sonra INSERT (ölçüldü, sorgu günlüğü). İki istek slotu İLK
 * kez aynı anda yazınca ikisi de "yok" okur; ikincinin INSERT'ü birincinin
 * commit'ini bekler ve P2002 (`slotAt`) ile düşer → errorMiddleware 500.
 * Aynı ölçüm: dolu `update` native `INSERT … ON CONFLICT DO UPDATE` (yarışmaz);
 * `include`, ilişki alanı seçen `select`, `create`/`update` içinde ilişki
 * yazımı (`connect` …) yine SELECT + INSERT.
 *
 * Onarım (sınıf): `createMany({ skipDuplicates: true })` = `INSERT … ON
 * CONFLICT DO NOTHING` (+ sonucu kullanılan yerde `findUniqueOrThrow`). Öbür
 * transaction'ın satırını BEKLER, hata atmaz → transaction düşmez; royale satırı
 * sonra `FOR UPDATE` kilitlenip durum kilidin altında yeniden okunur (sk-yaris
 * kalıbı). Repoda zaten kullanılan kalıp (`queue.ts`, `role.service.ts`).
 *
 * ═══ NE ÖLÇER (sıra DETERMİNİSTİK: kapı + pg_stat_activity kilit gözlemi) ═══
 *  Y1 — ROYALE (HTTP): A'nın join transaction'ı slot satırını doğurmuş, commit
 *       etmemiş (stake kapısında bekliyor); B join eder; B'nin bağlantısı
 *       `SkRoyale` kilidinde BEKLERKEN A bırakılır. İkisi de 201 · slot satırı 1 ·
 *       koltuk 2 · `seatCount` 2 · her biri TEK stake (bankrol + batarya) · B
 *       kalkınca iade birebir. (Eski kod: B 500.)
 *  Y2 — SINIF, dinamik: aynı sıra "engel" transaction'ıyla (satırı doğurmuş,
 *       commit etmemiş). Çağrı kilitte bekler, engel commit eder → çağrı hata
 *       atmaz, engelin satırını görür, satır sayısı 1. Yerler: (a) sk onboarding
 *       `beatKaydet` · (b) `getOrCreateProgress` · (c) `blockUser` ·
 *       (d) `assignRole` (`include`).
 *  Y3 — SINIF nöbeti (statik + Prisma DMMF): `src/` içinde (seed/ ve scripts/
 *       tek seferlik koşar, eşzamanlı değil → dışarıda) native koşmayan upsert
 *       biçimi 0. İstisna 1, gerekçeli: early-user-reward `UserItemEquipment`
 *       (global advisory kilit altında; ikinci tekil indeks hedefsiz ON CONFLICT'e
 *       yutulmamalı). `create`/`update` DEĞİŞKENSE statik ölçülemez → kırmızı,
 *       elle denetlenip gerekçesi yazılanlar hariç. `...yayılım`ın içi ölçülmez:
 *       açık anahtar varsa `update` boş değildir; yalnız yayılımsa kırmızı.
 *       VAKUM KORUMASI: tarayıcı bilinen kötü biçimleri yakalar, iyi biçimi
 *       geçirir, ≥ 40 upsert görür (bugün 48), istisna yerleri hâlâ vardır.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';

import { Prisma } from '@prisma/client';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient, { publisher } from '../../src/core/config/redis';
import { blockUser } from '../../src/features/chat/chat.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { getOrCreateProgress } from '../../src/features/mission/mission.progress.service';
import { assignRole } from '../../src/features/role/role.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_ARENA_BAYRAGI } from '../../src/features/sk-arena/arena.route';
import * as macService from '../../src/features/sk-arena/mac.service';
import { MAC_BANKROLU_P1X, MAC_BATARYASI_GOLD } from '../../src/features/sk-arena/mac.rules';
import { royaleTakvimi } from '../../src/features/sk-arena/royale';
import { beatKaydet } from '../../src/features/sk-onboarding/onboarding.service';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const mockSaat = { now: Date.now() };
jest.mock('../../src/features/sk-arena/arena.saat', () => ({
  arenaSimdi: () => new Date(mockSaat.now),
  saatKaydirmasiMs: () => 0,
}));
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-upsert-yarisi:${process.pid}`),
  };
});
const ONEK = `test:sk-upsert-yarisi:${process.pid}`;
const PIYASALAR = ['BTC', 'ETH', 'SOL', 'JUP'] as const;

const oyuncu = (h: string) => `sk_upsert_player_${h}_00000000001`;
const [A, B, O1, M1, K1, K2, R1] = ['a', 'b', 'o1', 'm1', 'k1', 'k2', 'r1'].map(oyuncu);
const ROL = 'SK_UPSERT_YARISI_ROLE';

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
let anahtarNo = 0;
let sunucu: http.Server;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
async function main(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

/** Tik iki saate de yazılır (sahte arena saati + gerçek saat). */
async function tikYaz(price: number) {
  for (const s of PIYASALAR) {
    const k = `${ONEK}:${s}:1s`;
    await redisClient.zAdd(k, [{ score: mockSaat.now, value: `${mockSaat.now}:${price}` }, { score: Date.now(), value: `${Date.now()}:${price}` }]);
    await redisClient.pExpire(k, 600_000);
  }
}

/** Tek seferlik kapı: `vardi` bekleyen tarafın o noktaya geldiğini, `ac` devamı bildirir. */
function kapi() {
  let vardiAc!: () => void;
  let devamAc!: () => void;
  const vardi = new Promise<void>((r) => (vardiAc = r));
  const devam = new Promise<void>((r) => (devamAc = r));
  return { vardi, devam, bekle: async () => { vardiAc(); await devam; }, ac: () => devamAc() };
}

/**
 * Başka bir bağlantı `tablo`ya yazarken satır kilidinde BEKLİYOR mu (pg_stat_activity)?
 * Görülmezse test KIRMIZI: sıra kurulamadıysa yarış ölçülmemiştir ("ölçülemedi" ≠ yeşil).
 */
async function kilitteBekliyor(tablo: string, sureMs = 10_000): Promise<void> {
  const desen = `%"${tablo}"%`;
  const son = Date.now() + sureMs;
  while (Date.now() < son) {
    const [r] = await prisma.$queryRaw<Array<{ n: number }>>`
      SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = current_database() AND pid <> pg_backend_pid()
        AND wait_event_type = 'Lock' AND query LIKE ${desen}`;
    if (r.n > 0) return;
    await new Promise((ok) => setTimeout(ok, 20));
  }
  throw new Error(`ÖLÇÜLEMEDİ: ${sureMs} ms içinde "${tablo}" yazımı kilitte beklemedi — yarış sırası kurulamadı`);
}

type Sonuc<T> = { v: T } | { e: unknown };
const yakala = <T>(p: Promise<T>): Promise<Sonuc<T>> => p.then((v) => ({ v }), (e) => ({ e }));

/**
 * Engel transaction'ı satırı doğurur ve commit ETMEDEN bekler; çağrı başlar ve
 * aynı satırda kilide düşer; engel commit eder; çağrının sonucu döner.
 */
async function engelliIlkYazim<E, T>(tablo: string, engel: (tx: Prisma.TransactionClient) => Promise<E>, cagri: () => Promise<T>): Promise<{ engelSatiri: E; sonuc: Sonuc<T> }> {
  const k = kapi();
  let engelSatiri!: E;
  const engelTx = prisma.$transaction(async (tx) => {
    engelSatiri = await engel(tx);
    await k.bekle();
  }, { timeout: 30_000 });
  await Promise.race([k.vardi, engelTx]);
  const sonuc = yakala(cagri());
  try {
    await kilitteBekliyor(tablo);
  } finally {
    k.ac();
    await engelTx;
  }
  return { engelSatiri, sonuc: await sonuc };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  for (const u of [A, B, O1, M1, K1, K2, R1]) await hesapAc(u);
  const game = await prisma.game.create({ data: { name: 'gskupsert', slug: 'gskupsert', description: 'upsert yarisi', status: 'ACTIVE', icon: '', gameCode: 'GSKUPSERT' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'upsert yarisi', imageUrl: '', status: 'ACTIVE' } });
  for (const u of [A, B]) {
    await prisma.$transaction((tx) => addUserItemByCode(tx, u, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
    await applyMutation({ userId: u, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 5_000 * 100, idempotencyKey: `test:sk-upsert-yarisi:${process.pid}:${u}`, pool: 'MAIN' });
  }
  await prisma.role.create({ data: { name: ROL, status: 'ACTIVE' } });
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_TERMINAL_BAYRAGI, true);
  await bayrak(SK_ARENA_BAYRAGI, true);
  jest.spyOn(publisher, 'publish').mockResolvedValue(0);
  sunucu = app.listen(0);
}, 60_000);

afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  await new Promise((ok) => sunucu?.close(ok));
  try { for (const s of PIYASALAR) await redisClient.del(`${ONEK}:${s}:1s`); } catch { /* anahtarlar 10 dk'da düşer */ }
});

describe('Y1 · royale: iki oyuncu aynı slota İLK kez aynı anda oturur', () => {
  it('ikisi de 201; slot satırı 1, koltuk 2, seatCount 2; stake birer kez; kalkışta iade birebir', async () => {
    await tikYaz(100_000);
    const t = royaleTakvimi(new Date(mockSaat.now));
    expect(await prisma.skRoyale.count({ where: { slotAt: t.slotAt } })).toBe(0); // gerçekten İLK oturuş
    const [mainA, mainB, goldA, goldB] = [await main(A), await main(B), await gold(A), await gold(B)];

    // A'nın transaction'ı slot satırını doğurup kilitledikten SONRA, stake'ten ÖNCE durur (commit yok).
    const k = kapi();
    const gercekStake = jest.requireActual<typeof macService>('../../src/features/sk-arena/mac.service').stakeAl;
    const stakeSpy = jest.spyOn(macService, 'stakeAl').mockImplementation(async (tx, uid, matchId, aciklama) => {
      if (uid === A) await k.bekle();
      return gercekStake(tx, uid, matchId, aciklama);
    });
    const join = (uid: string) => request(sunucu).post('/sk/arena/royale/join').set('Authorization', tok(uid)).send({});

    const aIstek = yakala(join(A).then((r) => r));
    await Promise.race([k.vardi, aIstek]);
    const bIstek = yakala(join(B).then((r) => r));
    try {
      await kilitteBekliyor('SkRoyale'); // B, A'nın commit etmediği slot satırında bekliyor
    } finally {
      k.ac();
    }
    const [aj, bj] = [await aIstek, await bIstek];
    if ('e' in aj) throw aj.e;
    if ('e' in bj) throw bj.e;
    expect([aj.v.status, aj.v.body.code]).toEqual([201, undefined]);
    expect([bj.v.status, bj.v.body.code]).toEqual([201, undefined]); // eski kod: 500 (P2002 slotAt)
    expect(bj.v.body.id).toBe(aj.v.body.id);
    expect(bj.v.body.seatCount).toBe(2);

    const satirlar = await prisma.skRoyale.findMany({ where: { slotAt: t.slotAt }, include: { seats: true } });
    expect(satirlar).toHaveLength(1);
    expect(satirlar[0].seatCount).toBe(2);
    expect(satirlar[0].seats.map((s) => s.userId).sort()).toEqual([A, B].sort());
    expect(satirlar[0].seats.every((s) => !s.refunded && s.outAt == null)).toBe(true);
    expect(stakeSpy).toHaveBeenCalledTimes(2);
    expect([await main(A), await main(B)]).toEqual([mainA - MAC_BANKROLU_P1X, mainB - MAC_BANKROLU_P1X]);
    expect([await gold(A), await gold(B)]).toEqual([goldA - MAC_BATARYASI_GOLD, goldB - MAC_BATARYASI_GOLD]);

    // İade davranışı değişmedi: başlamadan kalkan B'nin bankrolü ve bataryası birebir döner.
    const kalk = await request(sunucu).post('/sk/arena/royale/leave').set('Authorization', tok(B)).send({});
    expect(kalk.body).toEqual({ removed: true, refunded: true });
    expect([await main(B), await gold(B)]).toEqual([mainB, goldB]);
    expect((await prisma.skRoyale.findUniqueOrThrow({ where: { id: aj.v.body.id } })).seatCount).toBe(1);
  });
});

describe('Y2 · sınıf: engel transaction satırı doğurmuşken ilk yazım', () => {
  it('(a) sk onboarding beatKaydet — hata yok, satır 1, engelin beat\'i', async () => {
    const now = new Date();
    const { sonuc } = await engelliIlkYazim(
      'SkOnboarding',
      (tx) => tx.skOnboarding.create({ data: { userId: O1, lastBeat: 'intro', startedAt: now } }),
      () => beatKaydet(O1, 'intro', now),
    );
    if ('e' in sonuc) throw sonuc.e; // eski kod: P2002 (userId)
    expect(sonuc.v.lastBeat).toBe('intro');
    expect(await prisma.skOnboarding.count({ where: { userId: O1 } })).toBe(1);
  });

  it('(b) getOrCreateProgress — hata yok, engelin satırı döner', async () => {
    const { engelSatiri, sonuc } = await engelliIlkYazim(
      'UserMissionProgress',
      (tx) => tx.userMissionProgress.create({ data: { userId: M1 } }),
      () => getOrCreateProgress(M1),
    );
    if ('e' in sonuc) throw sonuc.e;
    expect(sonuc.v.id).toBe(engelSatiri.id);
    expect(await prisma.userMissionProgress.count({ where: { userId: M1 } })).toBe(1);
  });

  it('(c) blockUser — hata yok, engel satırı tek', async () => {
    const { engelSatiri, sonuc } = await engelliIlkYazim(
      'UserBlock',
      (tx) => tx.userBlock.create({ data: { blockerId: K1, blockedId: K2 } }),
      () => blockUser(K1, K2),
    );
    if ('e' in sonuc) throw sonuc.e;
    const satirlar = await prisma.userBlock.findMany({ where: { blockerId: K1, blockedId: K2 } });
    expect(satirlar.map((s) => s.id)).toEqual([engelSatiri.id]);
  });

  it('(d) assignRole (include) — hata yok, engelin satırı rolüyle döner', async () => {
    const rol = await prisma.role.findUniqueOrThrow({ where: { name: ROL } });
    const { engelSatiri, sonuc } = await engelliIlkYazim(
      'UserRole',
      (tx) => tx.userRole.create({ data: { userId: R1, roleId: rol.id } }),
      () => assignRole({ roleName: ROL, userId: R1, assignedBy: 'sk-upsert-yarisi' }),
    );
    if ('e' in sonuc) throw sonuc.e;
    expect([sonuc.v.id, sonuc.v.role.name]).toEqual([engelSatiri.id, ROL]);
    expect(await prisma.userRole.count({ where: { userId: R1, roleId: rol.id } })).toBe(1);
  });
});

// ── Y3 · sınıf nöbeti ────────────────────────────────────────────────────────

const KOK = path.resolve(__dirname, '../..');
/** Tek seferlik koşan, eşzamanlı çağrılmayan klasörler (seed, elle koşulan betik). */
const DISARIDA = ['src/seed/', 'src/scripts/'];
const ISTISNALAR = [
  {
    dosya: 'src/features/reward/early-user-reward.service.ts',
    model: 'UserItemEquipment',
    neden: 'transaction global EARLY_USER_SLOT_LOCK advisory kilidini tutar (yarış yok); hedefsiz ON CONFLICT ikinci tekil indeksi (userId+gameSlug+slot) de yutardı',
  },
];

/** `create`/`update` değişken: statik ölçülemez; elle denetlendi (dolu, yalnız skaler). */
const DEGISKEN_DENETLENDI = [
  { dosya: 'src/features/hunt/hunt.service.ts', model: 'UserHunt', neden: '`update: veri` aynı dosyada 7 skaler anahtarlı literal' },
  { dosya: 'src/features/notification/device/device.service.ts', model: 'DeviceToken', neden: '`create: parsed` = createDeviceTokenCommandSchema (.strict, skaler, userId+token zorunlu); update literal dolu' },
  { dosya: 'src/features/notification/preference/preference.service.ts', model: 'UserNotificationPreference', neden: '`create`/`update: parsed` = createUserNotificationPreferenceCommandSchema (.strict, skaler, hepsi zorunlu)' },
];

type Bulgu = { dosya: string; satir: number; model: string; kusur: string[] };

/** Yorumları boşlukla değiştirir (satır numarası korunur); dizgelerin içi korunur. */
function yorumsuz(metin: string): string {
  let cikti = '';
  let tirnak: string | null = null;
  for (let i = 0; i < metin.length; i++) {
    const c = metin[i];
    if (tirnak) {
      cikti += c;
      if (c === '\\') { cikti += metin[++i] ?? ''; continue; }
      if (c === tirnak) tirnak = null;
      continue;
    }
    if (c === '/' && metin[i + 1] === '/') {
      while (i < metin.length && metin[i] !== '\n') { cikti += ' '; i++; }
      cikti += metin[i] ?? '';
      continue;
    }
    if (c === '/' && metin[i + 1] === '*') {
      const son = metin.indexOf('*/', i + 2);
      const bitis = son === -1 ? metin.length : son + 2;
      cikti += metin.slice(i, bitis).replace(/[^\n]/g, ' ');
      i = bitis - 1;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') tirnak = c;
    cikti += c;
  }
  return cikti;
}

/** Nesne literalinin üst düzey girdileri: anahtar → değer metni (`...yayılım` anahtarı '...'). */
function ustGirdiler(nesne: string): Map<string, string> {
  const girdiler = new Map<string, string>();
  const ic = nesne.trim().replace(/^\{/, '').replace(/\}$/, '');
  let derinlik = 0;
  let parca = '';
  let tirnak: string | null = null;
  const bitir = () => {
    const p = parca.trim();
    parca = '';
    if (!p) return;
    if (p.startsWith('...')) { girdiler.set('...', p.slice(3)); return; }
    const m = /^([A-Za-z_$][\w$]*)\s*(?::([\s\S]*))?$/.exec(p);
    if (m) girdiler.set(m[1], (m[2] ?? m[1]).trim());
  };
  for (let i = 0; i < ic.length; i++) {
    const c = ic[i];
    if (tirnak) {
      parca += c;
      if (c === '\\') { parca += ic[++i] ?? ''; continue; }
      if (c === tirnak) tirnak = null;
      continue;
    }
    if (c === '/' && ic[i + 1] === '/') { while (i < ic.length && ic[i] !== '\n') i++; continue; }
    if (c === '/' && ic[i + 1] === '*') { i = ic.indexOf('*/', i + 2) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { tirnak = c; parca += c; continue; }
    if ('({['.includes(c)) derinlik++;
    if (')}]'.includes(c)) derinlik--;
    if (c === ',' && derinlik === 0) { bitir(); continue; }
    parca += c;
  }
  bitir();
  return girdiler;
}

const ILISKILER = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, new Set(m.fields.filter((f) => f.kind === 'object').map((f) => f.name))]));
const DELEGE = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name.charAt(0).toLowerCase() + m.name.slice(1), m.name]));
const nesneMi = (v: string | undefined) => v != null && v.trim().startsWith('{');

/** Bir dosyadaki her `.upsert(` çağrısı: Prisma'nın native (tek deyim) koşmayacağı biçimler. */
function upsertleriTara(dosya: string, kaynak: string): { sayi: number; bulgular: Bulgu[] } {
  const metin = yorumsuz(kaynak);
  const bulgular: Bulgu[] = [];
  let sayi = 0;
  const desen = /([A-Za-z_$][\w$]*)\s*\.\s*upsert\s*\(/g;
  for (let m = desen.exec(metin); m; m = desen.exec(metin)) {
    const bas = m.index + m[0].length;
    let derinlik = 1;
    let j = bas;
    for (; j < metin.length && derinlik > 0; j++) {
      if (metin[j] === '(') derinlik++;
      else if (metin[j] === ')') derinlik--;
    }
    sayi++;
    const satir = metin.slice(0, m.index).split('\n').length;
    const model = DELEGE.get(m[1]) ?? `?${m[1]}`;
    const iliski = ILISKILER.get(model);
    const kusur: string[] = [];
    if (!iliski) kusur.push('BILINMEYEN_MODEL');
    const arg = ustGirdiler(metin.slice(bas, j - 1).trim());
    const update = arg.get('update');
    const create = arg.get('create');
    if (update != null && /^\{\s*\}$/.test(update)) kusur.push('BOS_UPDATE');
    if (arg.has('include')) kusur.push('INCLUDE');
    if (!nesneMi(update) || !nesneMi(create)) kusur.push('DEGISKEN_GIRDI'); // statik ölçülemez → kırmızı
    if (iliski) {
      for (const [ad, deger] of [['select', arg.get('select')], ['create', create], ['update', update]] as const) {
        if (!nesneMi(deger)) continue;
        const anahtarlar = [...ustGirdiler(deger!).keys()];
        if (ad === 'update' && anahtarlar.length > 0 && anahtarlar.every((a) => a === '...')) kusur.push('YALNIZ_YAYILIM_UPDATE');
        const iliskili = anahtarlar.filter((a) => iliski.has(a));
        if (iliskili.length) kusur.push(`ILISKI_${ad.toUpperCase()}(${iliskili.join(',')})`);
      }
    }
    if (kusur.length) bulgular.push({ dosya, satir, model, kusur });
  }
  return { sayi, bulgular };
}

function tsDosyalari(klasor: string): string[] {
  return fs.readdirSync(klasor, { withFileTypes: true }).flatMap((g) => {
    const p = path.join(klasor, g.name);
    if (g.isDirectory()) return tsDosyalari(p);
    return g.name.endsWith('.ts') ? [p] : [];
  });
}

describe('Y3 · sınıf nöbeti: native koşmayan upsert yok', () => {
  const tum = tsDosyalari(path.join(KOK, 'src')).map((p) => path.relative(KOK, p).split(path.sep).join('/'));
  const taranan = tum.filter((d) => !DISARIDA.some((k) => d.startsWith(k)));
  const sonuclar = taranan.map((d) => upsertleriTara(d, fs.readFileSync(path.join(KOK, d), 'utf8')));
  const bulgular = sonuclar.flatMap((s) => s.bulgular);
  const istisnaMi = (b: Bulgu) =>
    ISTISNALAR.some((i) => i.dosya === b.dosya && i.model === b.model) ||
    (b.kusur.join() === 'DEGISKEN_GIRDI' && DEGISKEN_DENETLENDI.some((i) => i.dosya === b.dosya && i.model === b.model));

  it('VAKUM KORUMASI: tarayıcı kötü biçimleri yakalar, iyi biçimi geçirir', () => {
    const kotu = (s: string) => upsertleriTara('ornek.ts', s).bulgular.flatMap((b) => b.kusur);
    expect(kotu(`tx.skRoyale.upsert({ where: { slotAt }, create: { slotAt, market: 'BTC' }, update: {} })`)).toEqual(['BOS_UPDATE']);
    expect(kotu(`prisma.userRole.upsert({ where: { userId_roleId: { userId, roleId } }, update: { status }, create: { userId, roleId }, include: { role: true } })`)).toEqual(['INCLUDE']);
    expect(kotu(`tx.skRoyale.upsert({ where: { slotAt }, create: { slotAt }, update: { market: 'X' }, select: { id: true, seats: true } })`)).toEqual(['ILISKI_SELECT(seats)']);
    expect(kotu(`prisma.skOnboarding.upsert({ where: { userId }, create: { lastBeat: 'a', user: { connect: { id: userId } } }, update: { lastBeat: 'b' } })`)).toEqual(['ILISKI_CREATE(user)']);
    expect(kotu(`prisma.skArenaRating.upsert({ where: { userId }, create: veri, update: { elo } })`)).toEqual(['DEGISKEN_GIRDI']);
    expect(kotu(`prisma.skArenaRating.upsert({ where: { userId }, create: { userId }, update: { ...ek } })`)).toEqual(['YALNIZ_YAYILIM_UPDATE']);
    // Yorumdaki örnek çağrı sayılmaz; dizgenin içindeki "//" yorum sanılmaz.
    expect(upsertleriTara('ornek.ts', `// prisma.skRoyale.upsert({ update: {} })\n/* x.skRoyale.upsert({ update: {} }) */`).sayi).toBe(0);
    expect(kotu(`const u = 'https://x'; tx.skRoyale.upsert({ where: { slotAt }, create: { slotAt }, update: {} })`)).toEqual(['BOS_UPDATE']);
    // Native (ölçüldü): dolu update, bileşik tekil, skaler select, increment.
    expect(kotu(`tx.skWallet.upsert({ where: { userId }, create: { userId, serialCounter: 1 }, update: { serialCounter: { increment: 1 } }, select: { serialCounter: true } })`)).toEqual([]);
    expect(kotu(`tx.userQuestAssignment.upsert({ where: { userId_questId_dayKeyUtc: { userId, questId, dayKeyUtc } }, create: { userId, questId, dayKeyUtc, target: 1 }, update: { progress: Math.min(a, b) } })`)).toEqual([]);
  });

  it('VAKUM KORUMASI: kapsam gerçek (≥ 40 upsert görüldü, dışarıdaki klasörler var, istisna yerleri yaşıyor)', () => {
    expect(sonuclar.reduce((n, s) => n + s.sayi, 0)).toBeGreaterThanOrEqual(40);
    for (const k of DISARIDA) expect(tum.some((d) => d.startsWith(k))).toBe(true);
    for (const i of ISTISNALAR) expect(bulgular.filter((b) => i.dosya === b.dosya && i.model === b.model).map((b) => b.kusur.join())).toEqual(['BOS_UPDATE']);
    for (const i of DEGISKEN_DENETLENDI) expect(bulgular.filter((b) => i.dosya === b.dosya && i.model === b.model).map((b) => b.kusur.join())).toEqual(['DEGISKEN_GIRDI']);
  });

  it('src/ (seed ve scripts dışında) native koşmayan upsert 0 — istisna yalnız gerekçeli olan', () => {
    const ihlaller = bulgular.filter((b) => !istisnaMi(b)).map((b) => `${b.dosya}:${b.satir} ${b.model} ${b.kusur.join(' ')}`);
    expect(ihlaller).toEqual([]);
  });
});
