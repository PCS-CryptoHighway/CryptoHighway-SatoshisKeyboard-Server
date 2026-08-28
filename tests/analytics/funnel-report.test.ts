import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  computeFunnel,
  PAYER_RATE_MIN_INSTALLS,
  PRICE_COLUMN_SINCE,
} from '../../src/features/analytics/funnel.service';

/**
 * KİŞİ BAZLI HUNİ — dört sayının çivisi (2026-08-16).
 *
 * Bu süit üç YANLIŞI imkânsız kılar. Üçü de tahmini değil, prod'da ÖLÇÜLMÜŞ
 * gerçek tuzaklardır:
 *
 *   1. OLAY ≠ KİŞİ. Prod'da `store_view` 23 OLAY ama 3 KİŞİ idi. Olay bazlı
 *      bir "ödeyen%" 1/23 = %4 der; gerçek 1/3 = %33'tür. Sekiz kat yanılma.
 *   2. İKİ TABLO TEK KİMLİK. Huninin üst yarısı `UiErrorLog.meta.install_id`,
 *      alt yarısı `AnalyticsEvent.installId`. Yalnız birine bakan rapor
 *      "aktivasyon ölçülemiyor" der ve YANILIR — plan tam bu yüzden yıllarca
 *      "pay ve payda birleştirilemiyor" diye taşıdı.
 *   3. EKSİK FİYAT "0" DEĞİLDİR. `Purchase.priceUsd` kolonu sonradan geldi;
 *      NULL satırlar toplama 0 girerse ARPPU sessizce sıfıra çekilir.
 *
 * MUTASYON KANITI (her biri elle uygulanıp doğrulandı):
 *   · `Set` → sayaç          ⇒ "olay değil kişi" testi kırılır
 *   · UiErrorLog dalı silinir ⇒ "iki tablo tek kimlik" testi kırılır
 *   · `p.priceUsd != null` filtresi kalkar ⇒ "eksik fiyat" testi kırılır
 */

const gun = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

/** Şemanın zorunlu alanları — ev deseni (bkz. tests/bots, tests/marketplace). */
async function kullanici(id: string) {
  return prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

async function funnelOlayi(
  installId: string,
  event: string,
  at = gun(1),
  sim?: '0' | '1',
  dbg?: '0' | '1',
) {
  await prisma.uiErrorLog.create({
    data: {
      message: `funnel ${event}`,
      meta: {
        event,
        install_id: installId,
        platform: 'ios',
        ...(sim ? { sim } : {}),
        ...(dbg ? { dbg } : {}),
      },
      createdAt: at,
    },
  });
}

async function analyticsOlayi(installId: string, name: string, at = gun(1)) {
  await prisma.analyticsEvent.create({
    data: { name, installId, platform: 'ios', createdAt: at },
  });
}

describe('computeFunnel — kişi bazlı huni', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('OLAY DEĞİL KİŞİ sayar — aynı kurulumun 20 görüntülemesi 1 kişidir', async () => {
    await funnelOlayi('A', 'app_launch');
    await funnelOlayi('B', 'app_launch');
    await funnelOlayi('C', 'app_launch');
    // A tek başına 20 kez mağazaya bakıyor (prod deseni: 23 olay / 3 kişi)
    for (let i = 0; i < 20; i++) await analyticsOlayi('A', 'store_view');
    await analyticsOlayi('B', 'store_view');
    await analyticsOlayi('A', 'purchase_success');

    const r = await computeFunnel();

    const storeView = r.steps.find(s => s.event === 'store_view')!;
    expect(storeView.people).toBe(2); // 21 OLAY, 2 KİŞİ
    expect(r.numbers.payerRate.numerator).toBe(1);
    expect(r.numbers.payerRate.denominator).toBe(2); // 21 değil
    expect(r.numbers.payerRate.value).toBe(50);
  });

  it('İKİ TABLOYU tek kimlikte birleştirir (UiErrorLog + AnalyticsEvent)', async () => {
    // Üst yarı yalnız UiErrorLog'ta, alt yarı yalnız AnalyticsEvent'te.
    await funnelOlayi('X', 'app_launch');
    await funnelOlayi('X', 'first_core_action');
    await analyticsOlayi('X', 'store_view');

    const r = await computeFunnel();

    expect(r.base).toBe(1); // app_launch YALNIZ UiErrorLog'ta
    expect(r.steps.find(s => s.event === 'first_core_action')!.people).toBe(1);
    expect(r.steps.find(s => s.event === 'store_view')!.people).toBe(1);
    expect(r.numbers.activation.numerator).toBe(1);
    expect(r.numbers.activation.denominator).toBe(1);
  });

  it('EKSİK FİYATI 0 SAYMAZ — NULL priceUsd toplamı aşağı çekmez', async () => {
    const user = await kullanici('u-funnel-1');
    await prisma.purchase.create({
      data: {
        userId: user.id,
        provider: 'APPLE',
        transactionId: 'funnel-priced-1',
        status: 'COMPLETED',
        type: 'TOPUP',
        priceUsd: 4.99,
        // ⚠ CANLILIK BİLEREK VERİLİYOR (2026-08-28). `isTest` boş bırakılırsa
        // satır "canlılığı bilinmeyen" sınıfına düşer ve gelire GİRMEZ — yani
        // bu test sessizce konusunu değiştirir (fiyat körlüğünü değil,
        // canlılık körlüğünü ölçmeye başlar) ve `revenueUsd` 0 çıkar.
        // Testin konusu FİYAT; canlılık ayrı süitin konusu.
        isTest: false,
      },
    });
    await prisma.purchase.create({
      data: {
        userId: user.id,
        provider: 'APPLE',
        transactionId: 'funnel-null-1',
        status: 'COMPLETED',
        type: 'TOPUP',
        priceUsd: null,
        // ⚠ TARİH BİLEREK VERİLİYOR (2026-08-19). Varsayılan `now()` bırakılırsa
        // bu satır "kolondan SONRA fiyatsız" sınıfına düşer — yani prod'daki
        // 9 tarihsel satırı değil, bir KUSURU modellemiş olurduk. Testin konusu
        // tarih artığı; kusur bir sonraki testin konusu.
        createdAt: new Date(PRICE_COLUMN_SINCE.getTime() - 86_400_000),
      },
    });

    const r = await computeFunnel();

    expect(r.numbers.arppu.revenueUsd).toBe(4.99);
    expect(r.numbers.arppu.purchasesCounted).toBe(1);
    expect(r.numbers.arppu.purchasesMissingPrice).toBe(1);
    expect(r.numbers.arppu.payers).toBe(1);
    expect(r.numbers.arppu.value).toBe(4.99); // 2.50 DEĞİL
    expect(r.numbers.arppu.note).toContain('NULL');
    // Tarihsel satır bir kusur DEĞİLDİR — alarm çalmamalı.
    expect(r.numbers.arppu.unpricedAfterColumn).toBe(0);
  });

  it('🔴 KOLONDAN SONRAKİ FİYATSIZ ayrı sayılır — tarih artığı sanılmaz', async () => {
    // Bu, ilk gerçek kohortun geçeceği kapı. `resolvePurchasePriceUsd` çözemezse
    // `logger.warn` bırakıp null döner ve satın alma BAŞARIYLA tamamlanır:
    // oyuncu öder, ürününü alır, gelir sayılamaz. Tehlike sayının SAKİN
    // görünmesinde — 9 tarihsel null zaten varken 10.'su fark edilmez.
    const user = await kullanici('u-funnel-blind');
    await prisma.purchase.create({
      data: {
        userId: user.id,
        provider: 'APPLE',
        transactionId: 'funnel-blind-1',
        status: 'COMPLETED',
        type: 'PACK',
        priceUsd: null,
        createdAt: new Date(PRICE_COLUMN_SINCE.getTime() + 86_400_000),
      },
    });

    const r = await computeFunnel();

    expect(r.numbers.arppu.unpricedAfterColumn).toBe(1);
    // Ve not SEBEBİ UYDURMAZ: "kolon sonradan geldi" demez.
    expect(r.numbers.arppu.note).toContain('yazma yolu kırık');
    expect(r.numbers.arppu.note).not.toContain('hepsi kolondan ÖNCE');
  });

  it('İKİ SEBEP KARIŞIRSA kusur olan ÖNE geçer', async () => {
    const user = await kullanici('u-funnel-mix');
    for (const [tx, at] of [
      ['mix-old', new Date(PRICE_COLUMN_SINCE.getTime() - 86_400_000)],
      ['mix-new', new Date(PRICE_COLUMN_SINCE.getTime() + 86_400_000)],
    ] as const) {
      await prisma.purchase.create({
        data: {
          userId: user.id,
          provider: 'APPLE',
          transactionId: tx,
          status: 'COMPLETED',
          type: 'TOPUP',
          priceUsd: null,
          createdAt: at,
        },
      });
    }

    const r = await computeFunnel();

    expect(r.numbers.arppu.purchasesMissingPrice).toBe(2);
    expect(r.numbers.arppu.unpricedAfterColumn).toBe(1);
    // Kusur önce söylenir, tarihsel kalan parantez içinde kalır — sıra
    // önemlidir: okuyan gözün ilk düştüğü cümle alarmın kendisi olmalı.
    expect(r.numbers.arppu.note?.indexOf('yazma yolu kırık')).toBeLessThan(
      r.numbers.arppu.note?.indexOf('Kalan 1 satır') ?? -1,
    );
  });

  it('EŞİĞİ SÖYLER, sayıyı gizlemez — ≥150 kurulum altında readable:false', async () => {
    await funnelOlayi('A', 'app_launch');
    await analyticsOlayi('A', 'store_view');
    await analyticsOlayi('A', 'purchase_success');

    const r = await computeFunnel();

    expect(r.numbers.payerRate.readable).toBe(false);
    expect(r.numbers.payerRate.value).toBe(100); // sayı DURUYOR
    expect(r.numbers.payerRate.note).toContain(String(PAYER_RATE_MIN_INSTALLS));
  });

  it('GRANT aboneliği gerçek Apple aboneliği saymaz', async () => {
    const u1 = await kullanici('u-funnel-2');
    // ⚠ `resetDatabase()` seed'i de siler — plan TESTİN KENDİSİ tarafından
    // kurulur. Seed'e yaslanan bir test, seed değişince sessizce çürür.
    const role = await prisma.role.create({ data: { name: 'funnel-test-role', status: 'ACTIVE' } });
    const plan = await prisma.subscriptionPlan.create({
      data: { name: 'Funnel Test Plan', roleToAssignId: role.id, tierLevel: 1 },
    });
    await prisma.userSubscription.create({
      data: {
        userId: u1.id,
        subscriptionPlanId: plan.id,
        platform: 'APPLE', // UserSubscription.platform = PaymentProvider

        status: 'ACTIVE',
        originalTransactionId: null,
      },
    });

    const r = await computeFunnel();

    expect(r.numbers.monthTwoRetention.realAppleSubs).toBe(0);
    expect(r.numbers.monthTwoRetention.grantOnlySubs).toBe(1);
    expect(r.numbers.monthTwoRetention.readable).toBe(false);
    expect(r.numbers.monthTwoRetention.note).toContain('GRANT');
  });

  it('SİMÜLATÖRÜ dışlar — kanıtlı sim=1 hiçbir adımda sayılmaz', async () => {
    // 🔴 CANLI YANLIŞ TEŞHİSİN ÇİVİSİ (2026-08-16): simülatör gerçek
    // cihazdan ayrılmadığı için `reached_game` 8 yerine 23, `store_view`
    // 1 yerine 3 görünüyordu — paywall'un paydası ÜÇ KAT şişikti.
    await funnelOlayi('GERCEK', 'app_launch', gun(1), '0');
    await funnelOlayi('GERCEK', 'reached_game', gun(1), '0');
    await funnelOlayi('SIMU', 'app_launch', gun(1), '1');
    await funnelOlayi('SIMU', 'reached_game', gun(1), '1');
    await analyticsOlayi('SIMU', 'store_view');

    const r = await computeFunnel();

    expect(r.base).toBe(1); // 2 DEĞİL
    expect(r.steps.find(s => s.event === 'reached_game')!.people).toBe(1);
    expect(r.steps.find(s => s.event === 'store_view')!.people).toBe(0);
    expect(r.excludedSimulators).toBe(1);
  });

  it('SINIFLANAMAYAN eski kaydı SESSİZCE saklamaz — sayıp raporlar', async () => {
    // Bayraksız (eski build) kayıt sessizce dışlanmaz ve sessizce dâhil de
    // edilmez: sayılır ve raporda görünür — "sessiz tavan yasağı".
    await funnelOlayi('ESKI', 'app_launch');            // bayrak YOK
    await funnelOlayi('YENI', 'app_launch', gun(1), '0'); // bayraklı

    const r = await computeFunnel();

    expect(r.base).toBe(2);
    expect(r.unclassifiedInstalls).toBe(1);
    expect(r.excludedSimulators).toBe(0);
  });

  it('sinceDays penceresi dışındaki olayları saymaz', async () => {
    await funnelOlayi('ESKI', 'app_launch', gun(30));
    await funnelOlayi('YENI', 'app_launch', gun(1));

    const hepsi = await computeFunnel();
    const sonHafta = await computeFunnel(7);

    expect(hepsi.base).toBe(2);
    expect(sonHafta.base).toBe(1);
  });
  it('GELİŞTİRME BUILD\'İNİ de dışlar (dbg=1) — deploy gürültüsü sayılmaz', async () => {
    // `device-deploy.sh` telefonu HER koşuda ön plandayken zorla sonlandırır
    // → gerçek çökmeden ayırt edilemeyen `unclean_shutdown`. Dün tam bu
    // yüzden "%70 oturum ölüyor" diye yanlış teşhis kondu. TestFlight ve
    // App Store DAİMA Release koşar, yani bu ayrım gerçek kullanıcıyı
    // hiçbir zaman düşürmez.
    await funnelOlayi('GERCEK2', 'app_launch', gun(1), '0', '0');
    await funnelOlayi('DEVPHONE', 'app_launch', gun(1), '0', '1');
    await funnelOlayi('DEVPHONE', 'reached_game', gun(1), '0', '1');

    const r = await computeFunnel();

    expect(r.base).toBe(1);
    expect(r.steps.find(s => s.event === 'reached_game')!.people).toBe(0);
    expect(r.excludedDebugBuilds).toBe(1);
  });

});
