/**
 * `/sk/onboarding` — uyanış ilerlemesi (M1-C · S1)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  O1 — SÖZLEŞME: sunucunun 13 beat'i iOS `SKVurus` enum'uyla aynı sırada,
 *       aynı adla. iOS dosyası bulunamazsa test DÜŞER (ölçülemedi ≠ yeşil).
 *  O2 — Saf kural: monoton ilerleme, geri kayıt düşürmez, ileri atlama serbest.
 *  O3 — KAPALI DOĞAR: şemsiye/modül kapalıyken 404; VAKUM 404 ↔ 200.
 *  O4 — Taze hesap: kayıt yok, alanlar null (uydurulmaz).
 *  O5 — İlk beat `startedAt`ı yazar; ileri beat ilerletir; geri beat
 *       `advanced:false`, kayıt aynı kalır; "Not now" atlaması geçerli.
 *  O6 — Bilinmeyen beat 400.
 *  O7 — Tamamlama: başlamamışsa 409; ilk çağrı 201, ikinci 200 ve an değişmez.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_ONBOARDING_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { advanceBeat, SK_BEATS } from '../../src/features/sk-onboarding/onboarding.rules';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { ilkStrikeAltinAnahtari, STRIKE_GOLD } from '../../src/features/sk-onboarding/strike.rules';

const OYUNCU = 'sk_onb_player_000000000000001';
const BASLAMAMIS = 'sk_onb_fresh_0000000000000001';

// Aynı ağaçtaki IOS klonu (CLAUDE.md "iOS aynası"); ortamda verilmişse o.
const IOS_KOK = process.env.CHW_IOS_KOK ?? join(__dirname, '../../../IOS');
const IOS_VURUS = join(IOS_KOK, 'CryptoHighway/SK/Cekirdek/SKUyanisVuruslari.swift');

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const beat = (uid: string, b: string) =>
  request(app).post('/sk/onboarding/beat').set('Authorization', tok(uid)).send({ beat: b });

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: null,
      isGuest: true,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await hesapAc(OYUNCU);
  await hesapAc(BASLAMAMIS);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('uyanış beat sözleşmesi', () => {
  it('O1 · 13 beat iOS SKVurus ile aynı sıra, aynı ad', () => {
    expect(existsSync(IOS_VURUS)).toBe(true); // yoksa ÖLÇÜLEMEDİ → kırmızı
    const kaynak = readFileSync(IOS_VURUS, 'utf8');
    const govde = kaynak.slice(kaynak.indexOf('public enum SKVurus'));
    const enumGovdesi = govde.slice(0, govde.indexOf('\n\n    ///'));
    const ios = [...enumGovdesi.matchAll(/^\s*case (\w+)(?: = "([^"]+)")?\s*$/gm)].map((m) => m[2] ?? m[1]);
    expect(ios.length).toBe(13);
    expect(ios).toEqual([...SK_BEATS]);
  });

  it('O2 · monoton ilerleme', () => {
    expect(advanceBeat(null, 'prompt')).toEqual({ beat: 'prompt', advanced: true });
    expect(advanceBeat('prompt', 'awake')).toEqual({ beat: 'awake', advanced: true });
    expect(advanceBeat('awake', 'intro')).toEqual({ beat: 'awake', advanced: false });
    expect(advanceBeat('awake', 'awake')).toEqual({ beat: 'awake', advanced: false });
    expect(advanceBeat('connect', 'arcade-call')).toEqual({ beat: 'arcade-call', advanced: true });
  });
});

describe('/sk/onboarding', () => {
  it('O3 · kapalı doğar: 404 ↔ 200', async () => {
    await bayrak(SK_KAPI_BAYRAGI, false);
    await bayrak(SK_ONBOARDING_BAYRAGI, false);
    const r = await request(app).get('/sk/onboarding');
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).not.toContain('SK_');
    await bayrak(SK_KAPI_BAYRAGI, true);
    expect((await request(app).get('/sk/onboarding').set('Authorization', tok(OYUNCU))).status).toBe(404);
    expect((await beat(OYUNCU, 'intro')).status).toBe(404);
    expect(await prisma.skOnboarding.count()).toBe(0); // kapalıyken yazılmadı
    await bayrak(SK_ONBOARDING_BAYRAGI, true);
    expect((await request(app).get('/sk/onboarding').set('Authorization', tok(OYUNCU))).status).toBe(200);
  });

  it('O4 · taze hesap: kayıt yok, alanlar null', async () => {
    const r = await request(app).get('/sk/onboarding').set('Authorization', tok(OYUNCU));
    expect(r.body).toEqual({
      beats: [...SK_BEATS],
      lastBeat: null,
      startedAt: null,
      completedAt: null,
      completed: false,
      firstStrikeRewarded: false,
      firstStrikeGold: null,
    });
  });

  it('O5 · ilk beat başlatır, ileri ilerletir, geri düşürmez', async () => {
    const once = Date.now();
    const b1 = await beat(OYUNCU, 'intro');
    expect(b1.status).toBe(200);
    expect(b1.body.advanced).toBe(true);
    expect(b1.body.lastBeat).toBe('intro');
    const basladi = Date.parse(b1.body.startedAt);
    expect(basladi).toBeGreaterThanOrEqual(once - 1000);

    const b2 = await beat(OYUNCU, 'connect');
    expect(b2.body).toMatchObject({ lastBeat: 'connect', advanced: true });

    const geri = await beat(OYUNCU, 'prompt');
    expect(geri.body).toMatchObject({ lastBeat: 'connect', advanced: false });
    expect(Date.parse(geri.body.startedAt)).toBe(basladi); // başlangıç değişmez

    const atla = await beat(OYUNCU, 'arcade-call'); // "Not now": identity atlanır
    expect(atla.body).toMatchObject({ lastBeat: 'arcade-call', advanced: true });

    const row = await prisma.skOnboarding.findUnique({ where: { userId: OYUNCU } });
    expect(row!.lastBeat).toBe('arcade-call');
  });

  it('O6 · bilinmeyen beat 400', async () => {
    expect((await beat(OYUNCU, 'strike')).status).toBe(400);
    expect((await beat(OYUNCU, '')).status).toBe(400);
  });

  it('O7 · tamamlama: başlamamış 409, sonra bir kez', async () => {
    const yok = await request(app).post('/sk/onboarding/complete').set('Authorization', tok(BASLAMAMIS));
    expect(yok.status).toBe(409);
    expect(JSON.stringify(yok.body)).toContain('ONBOARDING_NOT_STARTED');

    const c1 = await request(app).post('/sk/onboarding/complete').set('Authorization', tok(OYUNCU));
    expect(c1.status).toBe(201);
    expect(c1.body.completed).toBe(true);
    const c2 = await request(app).post('/sk/onboarding/complete').set('Authorization', tok(OYUNCU));
    expect(c2.status).toBe(200);
    expect(c2.body.completedAt).toBe(c1.body.completedAt);
  });

  it("O8 · ilk strike gold'u (Blok 166): kaynak ekonomi defteri; GET + beat + complete aynı alanı taşır", async () => {
    // Defter satırı GOLD envanter kalemine yazar (kapanıştaki aynı yol): katalogda GOLD olmalı.
    await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', description: 'onboarding test', imageUrl: '', status: 'ACTIVE' } });
    const oku = async (uid: string) =>
      (await request(app).get('/sk/onboarding').set('Authorization', tok(uid))).body as Record<string, unknown>;
    expect(await oku(OYUNCU)).toMatchObject({ firstStrikeRewarded: false, firstStrikeGold: null });

    // Başkasının anahtarıyla, ya da aynı oyuncunun BAŞKA bir ödülü sayılmaz.
    await applyMutation({ userId: OYUNCU, kind: 'MINIGAME_REWARD', source: 'GAMEPLAY', deltaGold: 7, idempotencyKey: `sk-arcade-x:${OYUNCU}` });
    await applyMutation({ userId: BASLAMAMIS, kind: 'MINIGAME_REWARD', source: 'GAMEPLAY', deltaGold: 9, idempotencyKey: ilkStrikeAltinAnahtari(BASLAMAMIS) });
    expect(await oku(OYUNCU)).toMatchObject({ firstStrikeRewarded: false, firstStrikeGold: null });
    expect(await oku(BASLAMAMIS)).toMatchObject({ firstStrikeRewarded: true, firstStrikeGold: 9 });

    // Strike kapanışının yazdığı satır (aynı anahtar fonksiyonu, aynı kalem).
    await applyMutation({
      userId: OYUNCU,
      kind: 'MINIGAME_REWARD',
      source: 'GAMEPLAY',
      deltaGold: STRIKE_GOLD.loss,
      idempotencyKey: ilkStrikeAltinAnahtari(OYUNCU),
      description: 'SK first strike (loss)',
    });
    expect(await oku(OYUNCU)).toMatchObject({ firstStrikeRewarded: true, firstStrikeGold: STRIKE_GOLD.loss });
    // İkiz uçlar: beat ve complete yanıtı da aynı iki alanı taşır.
    const b = await beat(OYUNCU, 'intro');
    expect(b.body).toMatchObject({ firstStrikeRewarded: true, firstStrikeGold: STRIKE_GOLD.loss });
    const c = await request(app).post('/sk/onboarding/complete').set('Authorization', tok(OYUNCU));
    expect(c.body).toMatchObject({ firstStrikeRewarded: true, firstStrikeGold: STRIKE_GOLD.loss });
  });
});
