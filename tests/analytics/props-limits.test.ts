/**
 * PK-guvenlik-05 — POST /analytics/events `props` ÜST SINIRLARI (2026-08-22).
 *
 * KUSUR: `props: z.record(z.unknown())` — anahtar sayısı, değer uzunluğu ve
 * toplam boyut için hiçbir kapı yoktu. `ingestLimiter` SAYI sınırlıyordu
 * (30 batch/dk), BOYUT değil; tek üst sınır `express.json()`ın 100kb'ıydı.
 *
 * TAVAN ÖLÇÜLDÜ, UYDURULMADI. `/analytics/events` ucunun TEK üreticisi
 * `AnalyticsManager.flush()` ve o üretici olayı iki istemci kapısından
 * geçiriyor: `gate` → maxProps = 8 · `AuthTelemetry.acceptToken` → değer
 * uzunluğu ≤ 32. Yapısal tavan: 8 anahtar · 32 karakter · 561 bayt.
 * Gözlenen en geniş gerçek şekil `trackPurchase` = 5 anahtar. Sunucu tavanı
 * (12 / 120 / 2048) bu ölçümün ÜSTÜNDE durur.
 *
 * 🔴 REGRESYON İDDİASI ZORUNLU. "Her şeyi reddeden" bir şema da ilk üç
 * testte yeşil yanardı. Bu yüzden aşağıda BUGÜN CANLIDA gönderilen gerçek
 * şekiller (trackPurchase → product/kind/reason/price/cur; tek anahtarlı
 * `screen_view`/`login`) 202 KALMALI diye ayrıca kapıya bağlandı. Kapı
 * ölçümü öldürürse huninin alt yarısı sessizce kaybolur.
 *
 * HARNESS NOTU — kapı KENDİ KURULUMUNU ölçmemeli: burada test edilen şey
 * ÜRETİM router'ının kendisidir (`analytics.route`), yanına ÜRETİM hata
 * middleware'i konur. Sahte olan tek şey kimlik (route yalnız `user.uid`
 * okur) ve kuyruk (Redis'e yazmak bu kapının konusu değil).
 */

jest.mock('../../src/features/analytics/analytics.queue', () => ({
  ANALYTICS_QUEUE_NAME: 'analytics_events',
  analyticsQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));

import express from 'express';
import request from 'supertest';
import { DecodedIdToken } from 'firebase-admin/lib/auth/token-verifier';
import analyticsRouter from '../../src/features/analytics/analytics.route';
import errorMiddleware from '../../src/core/middlewares/error';
import { AuthRequest } from '../../src/core/types/request';

/** Gerçek `DecodedIdToken` şekli — `as` iddiası YOK, alanlar doldurulur. */
const stubUser: DecodedIdToken = {
  aud: 'cryptohighway-test',
  auth_time: 0,
  exp: 0,
  firebase: { identities: {}, sign_in_provider: 'custom' },
  iat: 0,
  iss: 'https://securetoken.google.com/cryptohighway-test',
  sub: 'u-props-limits',
  uid: 'u-props-limits',
};

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  (req as AuthRequest).user = stubUser;
  next();
});
app.use('/analytics', analyticsRouter);
app.use(errorMiddleware);

// ⚠ SONDA `unit_probe` YAZIYORDU (2026-08-22 · PK-teknik-17 ile değişti).
// `name` artık bir BEYAZ LİSTEDEN geçiyor (`analytics.events.ts`) ve
// `unit_probe` taksonomide yok. Ad öylece bırakılsaydı bu dosyanın BÜTÜN
// iddiaları çürürdü — üstelik iki farklı yönde: 202 bekleyen dördü kırmızıya
// düşerdi, 400 bekleyenler ise YANLIŞ SEBEPLE (ad reddi, props değil) yeşil
// kalırdı. İkincisi daha tehlikeli: props kapısı ölçülmeden "ölçüldü" görünürdü.
// `app_open` gerçek ve props'suz bir olaydır; bu dosyanın konusu ADI değil
// PROPS'u olduğu için taşıyıcı adın gerçek olması iddiaları hiç değiştirmez.
const post = (props: unknown) =>
  request(app)
    .post('/analytics/events')
    .send({ platform: 'ios', appVersion: '1.0.0', events: [{ name: 'app_open', props }] });

describe('PK-guvenlik-05 — analytics props üst sınırları', () => {
  // ── VAKUM KORUMASI ──────────────────────────────────────────────────────
  // Bu dosyadaki her 400 iddiası, "istek uca ULAŞTIĞI" varsayımına dayanır.
  // Harness yanlış kurulmuşsa (router mount edilmemiş, auth stub'ı düşmüş)
  // her istek 404/401 döner ve `expect(400)` DE, `expect(202)` DE anlamsız
  // olur — ama testler yine "geçmiş" gibi görünebilirdi. Önce yolun AÇIK
  // olduğunu kanıtla: props'suz sade bir olay 202 almalı.
  it('VAKUM: props olmadan olay kabul edilir (yol açık, 404/401 değil)', async () => {
    const res = await request(app)
      .post('/analytics/events')
      .send({ platform: 'ios', events: [{ name: 'app_open' }] });
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(1);
  });

  // ── REDDEDİLMESİ GEREKENLER ─────────────────────────────────────────────
  it('13 anahtar → 400 (tavan 12)', async () => {
    const props: Record<string, string> = {};
    for (let i = 0; i < 13; i++) props[`k${i}`] = 'v';
    const res = await post(props);
    expect(res.status).toBe(400);
  });

  it('121 karakterlik değer → 400 (tavan 120)', async () => {
    const res = await post({ surface: 'x'.repeat(121) });
    expect(res.status).toBe(400);
  });

  it('~3kb JSON → 400 (tavan 2048 bayt)', async () => {
    // Anahtar sayısı (12) ve değer uzunluğu (120) tavanlarına UYAN, ama
    // toplamı 2048 baytı aşan şekil: üç kapı BİRBİRİNİ yedekler, biri
    // diğerinin işini yapmaz.
    const props: Record<string, string> = {};
    for (let i = 0; i < 12; i++) props[`key_${'p'.repeat(50)}_${i}`] = 'v'.repeat(120);
    expect(Object.keys(props).length).toBeLessThanOrEqual(12);
    expect(Buffer.byteLength(JSON.stringify(props), 'utf8')).toBeGreaterThan(2048);
    const res = await post(props);
    expect(res.status).toBe(400);
  });

  it('iç içe nesne değeri → 400 (`z.unknown()` gerçekten kalktı)', async () => {
    const res = await post({ payload: { nested: { deep: 'value' } } });
    expect(res.status).toBe(400);
  });

  it('65 karakterlik ANAHTAR → 400 (tavan 64)', async () => {
    const res = await post({ ['a'.repeat(65)]: 'v' });
    expect(res.status).toBe(400);
  });

  // ── KABUL EDİLMESİ GEREKENLER (kapı ölçümü öldürmemeli) ─────────────────
  it('tam tavanda (12 anahtar / 120 karakter) → 202', async () => {
    const props: Record<string, string> = {};
    for (let i = 0; i < 12; i++) props[`k${i}`] = 'v'.repeat(120);
    expect(Buffer.byteLength(JSON.stringify(props), 'utf8')).toBeLessThanOrEqual(2048);
    const res = await post(props);
    expect(res.status).toBe(202);
  });

  it('🔴 REGRESYON: bugün canlıda gönderilen trackPurchase props → 202', async () => {
    // AnalyticsManager.trackPurchase + PurchaseScreen.swift `extra: ["reason": …]`
    // (skuToken "com.cryptohighway." önekini attığı için `product` kısadır).
    const res = await post({
      product: 'sub.premium',
      kind: 'sub',
      reason: 'sk2.product_unavailable',
      price: '9.99',
      cur: 'USD',
    });
    expect(res.status).toBe(202);
  });

  it('🔴 REGRESYON: tek anahtarlı gerçek çağrılar (18 çağrı yerinin şekli) → 202', async () => {
    for (const props of [
      { tab: 'Activity' }, // screen_view
      { method: 'oauth' }, // login
      { surface: 'terminal' }, // trade_filled
      { offer: 'founder_pack_s1' }, // offers_rail_view
    ]) {
      const res = await post(props);
      expect(res.status).toBe(202);
    }
  });

  it('PK-surec-10 payı: paywall_view / purchase_start props tavanın ALTINDA', async () => {
    // Aynı turda inecek yeni olayların props'ları da 400'e düşmemeli.
    const res = await request(app)
      .post('/analytics/events')
      .send({
        platform: 'ios',
        events: [
          { name: 'paywall_view', props: { surface: 'store', product: 'sub.premium' } },
          { name: 'purchase_start', props: { product: 'gold_tier2', kind: 'gold' } },
        ],
      });
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(2);
  });

  it('sayı ve boolean değerler kabul edilir (kapalı ilkel küme)', async () => {
    const res = await post({ count: 3, ok: true, label: 'x' });
    expect(res.status).toBe(202);
  });
});
