import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  computeFunnel,
  ISTEST_COLUMN_SINCE,
  gelirCanliligi,
  canliligaGoreAyir,
} from '../../src/features/analytics/funnel.service';

/**
 * CANLI GELİR OKUMASI — `Purchase.isTest`in OKUNAN tarafı (2026-08-28).
 *
 * ═══ NEDEN VAR — ve mevcut nöbetten FARKI ════════════════════════════════
 * `tests/purchase/canli-satis-kaniti` GEREK-0880'i çiviliyor ama kapsamını
 * kendisi yazıyor: **YAZMA zinciri** (şema → üç adaptör → servis → kayıt).
 * Kendi cümlesi: *"bu nöbet zincirin KURULU olduğunu söyler."*
 *
 * OKUMA tarafı çivisizdi ve prod'da şu ölçüldü:
 *
 *   COMPLETED 13 · fiyatı bilinen 4 · **dördü de `isTest: true`**
 *   ⇒ `computeFunnel` · `GET /admin/kpi` · `scripts/revenue-report`
 *     ÜÇÜ BİRDEN *"$20,96 gelir"* diyordu. Canlı gelir **$0,00**.
 *
 * Yani alan yazılıyordu, kimse okumuyordu — deponun kayıtlı
 * *"alan var, kimse okumuyor"* ailesinin dördüncü üyesi
 * (`ApiKey.rateLimitPerMin` · `Participant.lastMinedAt` · `Room.tier`).
 * Ve bu, `priceUsd` körlüğünün AYNADAKİ hâli: orada **bilinmeyen sıfır**
 * gösteriliyordu, burada **olmayan var** gösteriliyor.
 *
 * ⚠ Ve tam olarak planın en taşıyıcı cümlesini ölçülemez bırakıyordu:
 * *"F6 kapanışı `isTest:false` taşıyan İLK kayda dayanır."*
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. Sandbox satır GELİRE GİRMEZ — ama SİLİNMEZ, ayrı raporlanır.
 * 2. Canlılığı BİLİNMEYEN satır da girmez (katmak "hepsi canlıydı" iddiası).
 * 3. `isTest` null + kolondan SONRA = KUSUR sinyali, tarih artığı değil.
 * 4. ARPPU'nun PAYDASI da canlı — sandbox ödeyen paydayı şişiremez.
 * 5. `readable` canlıya bağlı: 4 sandbox satırıyla "okunabilir" denemez.
 * 6. Kural TEK YERDE (`canliligaGoreAyir`) — üç okuyucu da oradan geçer.
 *
 * ═══ MUTASYON KANITI (her biri elle uygulanıp doğrulandı) ════════════════
 *   M1 `canlilik.canli` → `priced`            ⇒ "sandbox gelire girmez" kırılır
 *   M2 `gelirCanliligi(null)` → 'canli'        ⇒ "bilinmeyen girmez" kırılır
 *   M3 payers'tan `isTest === false` süzgeci   ⇒ "payda da canlı" kırılır
 *   M4 `readable` → `priced.length > 0`        ⇒ "readable canlıya bağlı" kırılır
 */

const KOK = path.resolve(__dirname, '..', '..');

/** Yorumları düşür — kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın. */
function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}
const oku = (rel: string) => kodu_ayikla(fs.readFileSync(path.join(KOK, rel), 'utf-8'));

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

async function satinAlma(opts: {
  userId: string;
  tx: string;
  usd: number | null;
  isTest: boolean | null;
  at?: Date;
}) {
  return prisma.purchase.create({
    data: {
      userId: opts.userId,
      provider: 'APPLE',
      transactionId: opts.tx,
      status: 'COMPLETED',
      type: 'TOPUP',
      priceUsd: opts.usd,
      isTest: opts.isTest,
      ...(opts.at ? { createdAt: opts.at } : {}),
    },
  });
}

/** Kolondan ÖNCE — canlılığı gerçekten kayıp tarihsel satır. */
const KOLONDAN_ONCE = new Date(ISTEST_COLUMN_SINCE.getTime() - 86_400_000);
/** Kolondan SONRA — burada null bir KUSURDUR. */
const KOLONDAN_SONRA = new Date(ISTEST_COLUMN_SINCE.getTime() + 86_400_000);

describe('CANLI GELİR OKUMASI — sandbox gelir değildir', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('VAKUM: fixture GERÇEKTEN yazılıyor — boş küme hüküm veremez', async () => {
    const u = await kullanici('u-canli-vakum');
    await satinAlma({ userId: u.id, tx: 'vakum-1', usd: 9.99, isTest: false });

    const r = await computeFunnel();

    // Bu test kırmızıysa aşağıdaki hiçbir "girmedi" iddiası kanıt değildir:
    // yazılmamış satır da "toplama girmemiş" görünür.
    expect(r.numbers.arppu.revenueUsd).toBe(9.99);
    expect(r.numbers.arppu.purchasesCounted).toBe(1);
    expect(r.numbers.arppu.readable).toBe(true);
  });

  it('M1 — SANDBOX satır gelire GİRMEZ ama SİLİNMEZ', async () => {
    const u = await kullanici('u-canli-sandbox');
    await satinAlma({ userId: u.id, tx: 'sb-1', usd: 4.99, isTest: true });
    await satinAlma({ userId: u.id, tx: 'sb-2', usd: 0.99, isTest: true });

    const r = await computeFunnel();

    expect(r.numbers.arppu.revenueUsd).toBe(0);
    expect(r.numbers.arppu.purchasesCounted).toBe(0);
    // SİLİNMEZ: 13 satırlık tabloyu 0 satır gibi göstermek, kapatılan
    // kusurun ikizidir.
    expect(r.numbers.arppu.sandboxPurchases).toBe(2);
    expect(r.numbers.arppu.sandboxUsd).toBe(5.98);
    expect(r.numbers.arppu.note).toContain('CANLI GELİR YOK');
  });

  it('M4 — `readable` CANLIYA bağlı: sandbox satırla "okunabilir" denmez', async () => {
    const u = await kullanici('u-canli-readable');
    await satinAlma({ userId: u.id, tx: 'rd-1', usd: 44.99, isTest: true });

    const r = await computeFunnel();

    // Prod'da tam bu hâl vardı: 4 fiyatlı satır → `readable: true` →
    // rapor "okunabilir bir ARPPU'm var" diyordu, elindeki para hiç var olmamıştı.
    expect(r.numbers.arppu.readable).toBe(false);
    expect(r.numbers.arppu.value).toBeNull();
  });

  it('M2 — canlılığı BİLİNMEYEN satır gelire girmez (kolondan ÖNCE = tarih)', async () => {
    const u = await kullanici('u-canli-bilinmeyen');
    await satinAlma({
      userId: u.id,
      tx: 'bl-1',
      usd: 9.99,
      isTest: null,
      at: KOLONDAN_ONCE,
    });

    const r = await computeFunnel();

    // Katmak "hepsi canlıydı" iddiasıdır — şemanın `@default(false)`i
    // reddederken yazdığı gerekçenin aynısı.
    expect(r.numbers.arppu.revenueUsd).toBe(0);
    expect(r.numbers.arppu.unknownLivenessPurchases).toBe(1);
    expect(r.numbers.arppu.unknownLivenessUsd).toBe(9.99);
    // Tarihsel satır KUSUR DEĞİL — alarm çalmamalı.
    expect(r.numbers.arppu.unknownLivenessAfterColumn).toBe(0);
  });

  it('🔴 kolondan SONRA canlılıksız = KUSUR sinyali, tarih artığı değil', async () => {
    const u = await kullanici('u-canli-kusur');
    await satinAlma({
      userId: u.id,
      tx: 'ks-1',
      usd: 9.99,
      isTest: null,
      at: KOLONDAN_SONRA,
    });
    // Canlı bir satır da olsun ki "CANLI GELİR YOK" dalı değil, KUSUR dalı ölçülsün.
    await satinAlma({ userId: u.id, tx: 'ks-2', usd: 1.0, isTest: false });

    const r = await computeFunnel();

    expect(r.numbers.arppu.unknownLivenessAfterColumn).toBe(1);
    expect(r.numbers.arppu.note).toContain('adaptörü susmuş');
    expect(r.numbers.arppu.revenueUsd).toBe(1);
  });

  it('M3 — ARPPU PAYDASI da canlı: sandbox ödeyen paydayı şişirmez', async () => {
    const canliUser = await kullanici('u-canli-payda-1');
    const sandboxUser = await kullanici('u-canli-payda-2');
    await satinAlma({ userId: canliUser.id, tx: 'pd-1', usd: 10.0, isTest: false });
    await satinAlma({ userId: sandboxUser.id, tx: 'pd-2', usd: 10.0, isTest: true });

    const r = await computeFunnel();

    // Payı canlıya indirip paydada sandbox ödeyeni tutmak ARPPU'yu
    // $10.00 yerine $5.00 gösterirdi — sessiz bir yarıya bölme.
    expect(r.numbers.arppu.payers).toBe(1);
    expect(r.numbers.arppu.payersAllLiveness).toBe(2);
    expect(r.numbers.arppu.value).toBe(10.0);
  });

  it('KAPSAM ADI değişti — tüketici eski cümleyi taşıyamaz', async () => {
    const r = await computeFunnel();
    // `revenueUsd`in ANLAMI değişti; adı aynı bırakıp anlamı kaydırmak
    // okuyanı eski cümleyle baş başa bırakırdı.
    expect(r.numbers.arppu.scope).toBe('ONE_TIME_LIVE_ONLY');
  });

  it('saf sınıflandırıcı: üç sınıf, hiçbir satır DÜŞMEZ', () => {
    expect(gelirCanliligi(false)).toBe('canli');
    expect(gelirCanliligi(true)).toBe('sandbox');
    expect(gelirCanliligi(null)).toBe('bilinmiyor');
    expect(gelirCanliligi(undefined)).toBe('bilinmiyor');

    const rows = [
      { isTest: false, createdAt: KOLONDAN_SONRA },
      { isTest: true, createdAt: KOLONDAN_SONRA },
      { isTest: null, createdAt: KOLONDAN_ONCE },
      { isTest: null, createdAt: KOLONDAN_SONRA },
    ];
    const a = canliligaGoreAyir(rows);
    expect(a.canli.length + a.sandbox.length + a.bilinmiyor.length).toBe(rows.length);
    expect(a.bilinmiyorKolondanSonra).toHaveLength(1);
  });

  it('KAYNAK ÇİVİSİ: üç okuyucu da TEK sınıflandırıcıdan geçer', () => {
    // Kural kopyalanırsa bir gün ayrışır — bu yüzden çağrı ARANIR, satır değil.
    for (const rel of [
      'src/features/analytics/funnel.service.ts',
      'src/features/analytics/kpi.admin.route.ts',
      'scripts/revenue-report.ts',
    ]) {
      expect(oku(rel)).toContain('canliligaGoreAyir(');
    }
    // Ve `isTest` üç okuyucunun da SORGUSUNDA olmalı; okunmayan alan
    // hesaplanmamış alandır.
    for (const rel of [
      'src/features/analytics/funnel.service.ts',
      'src/features/analytics/kpi.admin.route.ts',
      'scripts/revenue-report.ts',
    ]) {
      expect(oku(rel)).toMatch(/isTest:\s*true/);
    }
  });

  it('ARŞİV canlılığı taşır — hesap silinince gerçek para izi kaybolmaz', () => {
    const sema = fs.readFileSync(path.join(KOK, 'prisma/schema.prisma'), 'utf-8');
    const arsiv = sema.slice(sema.indexOf('model PurchaseArchive'));
    const govde = arsiv.slice(0, arsiv.indexOf('\n}'));
    // Tutarı arşivleyip canlılığı arşivlememek, iade webhook'una bir sandbox
    // işlemini canlı gibi gösterirdi.
    expect(govde).toMatch(/isTest\s+Boolean\?/);
    expect(kodu_ayikla(fs.readFileSync(path.join(KOK, 'src/features/user/user.service.ts'), 'utf-8')))
      .toContain('isTest: p.isTest');
  });
});
