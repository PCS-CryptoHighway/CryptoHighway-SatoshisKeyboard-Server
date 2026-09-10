/**
 * PK-teknik-17 — POST /analytics/events OLAY ADI BEYAZ LİSTESİ (2026-08-22).
 *
 * KUSUR: `name` üzerindeki TEK koruma `/^[a-z][a-z0-9_]*$/` idi — "snake_case
 * olsun", başka hiçbir şey. `ALLOWED_EVENTS|allowedEvents|EVENT_WHITELIST`
 * grep'i src/ + tests/ genelinde SIFIR isabetti: taksonomi diye bir şey yoktu.
 * Sonucu istemcide ölçüldü — aynı AN (gerçek parayla satın alma BAŞARILI) üç
 * ayrı adla yazılmıştı (`purchase_success` · `founder_offer_purchase_success`
 * · `event_pack_purchase`) ve `funnel.service.ts` `payerRate`i yalnız
 * birincisini okuduğu için oyunun EN PAHALI ürünü huninin payına hiç
 * girmiyordu.
 *
 * ═══ KAPI KENDİ KURULUMUNU ÖLÇMEZ ═══════════════════════════════════════
 * Aşağıdaki iddiaların HİÇBİRİ `ALLOWED_EVENTS`in içeriğinden türetilmez —
 * hepsi SABİT literal adlara dayanır. Deftere bakarak yazılan bir test,
 * defter yanlış olsa da yeşil kalırdı.
 *
 * ═══ VAKUM KORUMASI (iki ayrı iddia) ════════════════════════════════════
 * V1 · BOŞ defter her adı 400'e düşürür ve "bilinmeyen ad reddedildi"
 *      testini MÜKEMMEL geçerdi — ölçümün tamamını öldürerek. Bu yüzden
 *      `ALLOWED_EVENTS.size >= 40` ayrı bir iddiadır.
 * V2 · Harness kırıksa (router mount edilmemiş, auth stub düşmüş) her istek
 *      404/401 döner ve her `expect(400)` "geçer". Bu yüzden önce YOLUN
 *      AÇIK olduğu kanıtlanır: bilinen bir ad 202 almalı.
 *
 * ═══ ⚠ PLANDAN BİLİNÇLİ SAPMA ═══════════════════════════════════════════
 * Kalemin kapı satırı *"`{name:'founder_offer_purchase_success'}` → 400"*
 * diyordu; kalemin RİSK satırı ise *"bugün canlı adların TAMAMI yazılır —
 * sahadaki eski build'ler kırılmasın"*. İkisi aynı ad üzerinde ÇELİŞİYOR:
 * o ad bugün MAĞAZADAKİ build'in yazdığı addır. Risk satırı kazandı — eski
 * adlar `LEGACY_EVENTS` olarak KABUL EDİLİR (aşağıda ayrıca iddia edilir),
 * kapı ise BUGÜN HİÇ KİMSENİN yazmadığı uydurma adlarla sınanır. Aksi hâlde
 * kapı, kapatmak için doğduğu kusurun ikizini üretirdi: ölçüm sessizce düşer.
 *
 * HARNESS NOTU: test edilen şey ÜRETİM router'ıdır (`analytics.route`),
 * yanında ÜRETİM hata middleware'i. Sahte olan yalnız kimlik ve kuyruk.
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
import { analyticsQueue } from '../../src/features/analytics/analytics.queue';
import { ALLOWED_EVENTS } from '../../src/features/analytics/analytics.events';

/** Gerçek `DecodedIdToken` şekli — `as` iddiası YOK, alanlar doldurulur. */
const stubUser: DecodedIdToken = {
  aud: 'cryptohighway-test',
  auth_time: 0,
  exp: 0,
  firebase: { identities: {}, sign_in_provider: 'custom' },
  iat: 0,
  iss: 'https://securetoken.google.com/cryptohighway-test',
  sub: 'u-event-taxonomy',
  uid: 'u-event-taxonomy',
};

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  (req as AuthRequest).user = stubUser;
  next();
});
app.use('/analytics', analyticsRouter);
app.use(errorMiddleware);

type Olay = { name: string; props?: Record<string, string | number | boolean> };

const gonder = (...events: Olay[]) =>
  request(app)
    .post('/analytics/events')
    .send({ platform: 'ios', appVersion: '1.0.0', events });

beforeEach(() => {
  (analyticsQueue.add as jest.Mock).mockClear();
});

describe('PK-teknik-17 — olay adı beyaz listesi', () => {
  // ── VAKUM ───────────────────────────────────────────────────────────────
  it('V1 VAKUM: defter DOLU (boş küme her adı reddedip yeşil kalırdı)', () => {
    expect(ALLOWED_EVENTS.size).toBeGreaterThanOrEqual(40);
  });

  it('V2 VAKUM: bilinen ad 202 alır (yol açık — 404/401 değil)', async () => {
    const res = await gonder({ name: 'app_open' });
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(1);
  });

  // PK-surec-19 (2026-09-10): ayar satırı olayı DEFTERDE — iOS ancak bundan
  // SONRA yazabilir (defterde olmayan ad 50'lik gövdeyi 400'e düşürüp
  // istemci kuyruğunu zehirler; `ayar_satiri_olay_guard` sırayı çiviler).
  it('settings_row_tap defterde → 202 (ayar satırı ölçülebilir)', async () => {
    const res = await gonder({ name: 'settings_row_tap' });
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(1);
  });

  // ── KAPININ KENDİSİ ─────────────────────────────────────────────────────
  it('taksonomide OLMAYAN ad → 400 (biçimi kusursuz snake_case olsa bile)', async () => {
    const res = await gonder({ name: 'totally_invented_event' });
    expect(res.status).toBe(400);
  });

  it('🔴 KUSURUN SINIFI: yeni bir "yüzeye özel satın alma" adı → 400', async () => {
    // Kalemin kapattığı hata tam olarak buydu: her gelir yüzeyi kendi
    // başarı adını icat ediyordu. Dördüncüsü artık sürüme giremez —
    // VIP rayı da `purchase_success` + `kind: "vip"` yazmak zorunda.
    for (const ad of ['vip_purchase_success', 'season_pack_purchase', 'gold_purchase_ok']) {
      const res = await gonder({ name: ad });
      expect(res.status).toBe(400);
    }
  });

  it('reddedilen ad KUYRUĞA HİÇ girmez (kısmi yazım yok)', async () => {
    const res = await gonder({ name: 'app_open' }, { name: 'totally_invented_event' });
    expect(res.status).toBe(400);
    expect(analyticsQueue.add).not.toHaveBeenCalled();
  });

  it('SIRA: biçimsiz ad snake_case kuralına takılır, taksonomiye DEĞİL', async () => {
    // Zod taban şema düşerse refinement'ı hiç koşmaz. İki kapının sebebi
    // karışırsa hata mesajı geliştiriciyi yanlış yöne sürer.
    const res = await gonder({ name: 'NotSnakeCase' });
    expect(res.status).toBe(400);
  });

  // ── KAPI ÖLÇÜMÜ ÖLDÜRMEMELİ ─────────────────────────────────────────────
  it('kanonik satın alma olayı (birleşen ad + kind) → 202', async () => {
    const res = await gonder(
      { name: 'purchase_success', props: { product: 'pack.founder', kind: 'founder', pack: 'genesis' } },
      { name: 'purchase_success', props: { product: 'pack.event', kind: 'event', code: 'tc_s1' } },
      { name: 'purchase_start', props: { product: 'sub.premium', kind: 'sub', surface: 'store' } },
      { name: 'paywall_view', props: { surface: 'live_event' } },
    );
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(4);
  });

  it('🔴 REGRESYON: SAHADAKİ ESKİ BUILD adları hâlâ 202 (ölçüm düşmez)', async () => {
    // Bu iddia kaldırılırsa güncellemeyi almamış oyuncunun her satın alması
    // 400 yer ve kaydedilmez — kalemin şikâyet ettiği şeyin birebir ikizi.
    for (const eski of [
      'founder_offer_purchase_success',
      'event_pack_purchase',
      'founder_first_win_nudge',
    ]) {
      const res = await gonder({ name: eski });
      expect(res.status).toBe(202);
    }
  });

  it('🔴 REGRESYON: bugün canlı olan gündelik adlar 202 kalır', async () => {
    for (const ad of [
      'screen_view',
      'login',
      'signup',
      'trade_submit',
      'trade_filled',
      'quest_claimed',
      'store_view',
      'purchase_fail',
      'purchase_fail_post',
      'purchase_cancel',
      'rewarded_ad_completed',
      'daily_return_claim',
      'offers_rail_view',
      'founder_offer_view',
      'founder_offer_purchase_tap',
    ]) {
      const res = await gonder({ name: ad });
      expect(res.status).toBe(202);
    }
  });

  // ── DEFTERİN KENDİ SAĞLIĞI ──────────────────────────────────────────────
  it('defterdeki HER ad rotanın snake_case kuralından geçebilir', () => {
    // Deftere yanlış biçimde yazılmış bir ad ÖLÜ KALEMdir: kimse onu
    // gönderemez, ama liste "kayıtlı" gösterir. Sessiz yalan.
    const bicim = /^[a-z][a-z0-9_]*$/;
    const bozuk = [...ALLOWED_EVENTS].filter(ad => !bicim.test(ad) || ad.length > 64);
    expect(bozuk).toEqual([]);
  });
});
