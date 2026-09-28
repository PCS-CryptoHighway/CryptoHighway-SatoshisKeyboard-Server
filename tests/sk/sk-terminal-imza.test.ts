/**
 * SK terminali · S1-b — bayrak + Ed25519 imza + `GET /sk/terminal/signing-key`
 * (M1-D, 2026-09-27; not §3.6 · §4.2 · §9 D3)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  I1 — `SK_TERMINAL_ENABLED` kapalıyken uç YOK (404), şemsiye açık olsa da.
 *  I2 — anahtar yoksa 503 `SIGNING_KEY_MISSING`; sunucu çökmez (ikinci
 *       istek de aynı dürüst cevap). Uydurma anahtar üretilmez.
 *  I3 — anahtar varken `{ keyId, publicKey, alg }`: publicKey ham 32 bayt
 *       base64, keyId = sha256(ham)[0:16].
 *  I4 — imza yayımlanan açık anahtarla DOĞRULANIR; kaydın herhangi bir
 *       imzalı alanı bozulunca DÜŞER (pnlNet · reason · exitPrice ·
 *       costs.total · mode); başka anahtarla düşer.
 *  I5 — imzalanan metin `trade-log` V2 kanonunun KENDİSİ (iOS aynı metni kurar).
 *  I6 — diskteki anahtar Ed25519 değilse "yok" sayılır (503), çökme yok.
 *
 * ⚠ Testler KENDİ geçici anahtarını üretir; `secrets/` okunmaz, yazılmaz.
 */
import { createHash, generateKeyPairSync, verify as cVerify, createPublicKey } from 'crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { MARKET_BY_ID } from '../../src/features/sk-cekirdek/sk.config';
import { closePosition, openPosition } from '../../src/features/sk-piyasa/perps.rules';
import { canonicalTrade } from '../../src/features/sk-piyasa/trade-log.rules';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { IMZA_SURUMU, imzaAnahtariniKur, kaydiDogrula, kaydiImzala } from '../../src/features/sk-terminal/terminal.imza';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const UID = 'sk_terminal_imza_0000000001';
const tok = `Bearer ${createMockAnonToken(UID)}`;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const ed = () => generateKeyPairSync('ed25519');
const pem = (k: ReturnType<typeof ed>) => k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

function kayit() {
  const p = openPosition({ id: 'sk1-t', market: MARKET_BY_ID.BTC, side: 'long', margin: 1_000, leverage: 10, markPrice: 100, now: 0, keyboardId: 'kb' });
  return closePosition(p, 101.5, 3_600_000, 'take-profit');
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: UID, username: UID.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [UID] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('SK terminal · bayrak kapısı', () => {
  it('I1 SK_TERMINAL_ENABLED kapalı → 404 (şemsiye açık)', async () => {
    imzaAnahtariniKur(pem(ed()));
    await bayrak(SK_TERMINAL_BAYRAGI, false);
    const r = await request(app).get('/sk/terminal/signing-key').set('Authorization', tok);
    expect(r.status).toBe(404);
  });
});

describe('SK terminal · signing-key ucu', () => {
  beforeAll(async () => {
    await bayrak(SK_TERMINAL_BAYRAGI, true);
  });

  it('I2 anahtar yok → 503 SIGNING_KEY_MISSING, iki istekte de; imza da reddedilir', async () => {
    imzaAnahtariniKur(null);
    for (let i = 0; i < 2; i++) {
      const r = await request(app).get('/sk/terminal/signing-key').set('Authorization', tok);
      expect(r.status).toBe(503);
      expect(JSON.stringify(r.body)).toContain('SIGNING_KEY_MISSING');
    }
    expect(() => kaydiImzala(kayit())).toThrow(/signing key/i);
  });

  it('I3 anahtar var → { keyId, publicKey (ham 32 bayt), alg: ed25519 }', async () => {
    const k = ed();
    imzaAnahtariniKur(pem(k));
    const r = await request(app).get('/sk/terminal/signing-key').set('Authorization', tok);
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(['alg', 'keyId', 'publicKey']);
    expect(r.body.alg).toBe('ed25519');
    const ham = Buffer.from(r.body.publicKey, 'base64');
    expect(ham).toHaveLength(32);
    const spki = k.publicKey.export({ type: 'spki', format: 'der' });
    expect(ham.equals(spki.subarray(12))).toBe(true);
    expect(r.body.keyId).toBe(createHash('sha256').update(ham).digest('hex').slice(0, 16));
  });

  it('I4 imza doğrulanır; imzalı alan bozulunca ya da başka anahtarla düşer', async () => {
    imzaAnahtariniKur(pem(ed()));
    const { body } = await request(app).get('/sk/terminal/signing-key').set('Authorization', tok);
    const t = kayit();
    const s = kaydiImzala(t);
    expect(s.signatureVersion).toBe(IMZA_SURUMU);
    expect(s.signatureKeyId).toBe(body.keyId);
    expect(kaydiDogrula(t, s.signature, body.publicKey)).toBe(true);

    const bozuklar = [
      { ...t, pnlNet: t.pnlNet + 0.01 },
      { ...t, reason: 'manual' as const },
      { ...t, exitPrice: t.exitPrice * 1.0001 },
      { ...t, costs: { ...t.costs, total: t.costs.total - 1 } },
      { ...t, mode: 'craft' as const },
    ];
    for (const b of bozuklar) expect(kaydiDogrula(b, s.signature, body.publicKey)).toBe(false);

    const baska = ed().publicKey.export({ type: 'spki', format: 'der' }).subarray(12).toString('base64');
    expect(kaydiDogrula(t, s.signature, baska)).toBe(false);
    expect(kaydiDogrula(t, s.signature, 'AAAA')).toBe(false);
  });

  it('I5 imzalanan metin trade-log V2 kanonu', () => {
    const k = ed();
    imzaAnahtariniKur(pem(k));
    const t = kayit();
    const s = kaydiImzala(t);
    expect(canonicalTrade(t)).toMatch(/^id=sk1-t\|marketId=BTC\|side=long\|.*\|pnlPct=.*\|costs=\d+\.\d{8}$/);
    expect(cVerify(null, Buffer.from(canonicalTrade(t), 'utf8'), createPublicKey(k.privateKey), Buffer.from(s.signature, 'base64'))).toBe(true);
  });

  it('I6 diskteki anahtar Ed25519 değil → yok sayılır (503), çökme yok', async () => {
    const dizin = mkdtempSync(join(tmpdir(), 'sk-imza-'));
    const dosya = join(dizin, 'k.pem');
    const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    writeFileSync(dosya, ec.privateKey.export({ type: 'pkcs8', format: 'pem' }));
    const eski = process.env.SK_TRADE_SIGNING_KEY_FILE;
    process.env.SK_TRADE_SIGNING_KEY_FILE = dosya;
    try {
      imzaAnahtariniKur(undefined);
      const r = await request(app).get('/sk/terminal/signing-key').set('Authorization', tok);
      expect(r.status).toBe(503);
      process.env.SK_TRADE_SIGNING_KEY_FILE = join(dizin, 'yok.pem');
      imzaAnahtariniKur(undefined);
      expect((await request(app).get('/sk/terminal/signing-key').set('Authorization', tok)).status).toBe(503);
    } finally {
      if (eski === undefined) delete process.env.SK_TRADE_SIGNING_KEY_FILE;
      else process.env.SK_TRADE_SIGNING_KEY_FILE = eski;
      rmSync(dizin, { recursive: true, force: true });
    }
  });
});
