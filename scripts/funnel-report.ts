/**
 * HUNİ RAPORU — SALT OKUR.
 *
 *   sunucuda:  set -a && . ./.env && set +a && npx tsx scripts/funnel-report.ts
 *   son 7 gün: DAYS=7 npx tsx scripts/funnel-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-16)
 *
 * Dört sayı bu tarihte İLK KEZ hesaplandı — ve elle yazılmış tek kullanımlık
 * bir script'le hesaplandı. Planın hükmü bunu yasaklar: *"ilk gerçek trafik
 * ancak bir kez gelir; ölçüsüz karşılanan ilk kohort GERİ GETİRİLEMEZ."*
 * Bir kez koşan ölçüm, ölçüm değildir. Bu dosya onu TEKRARLANABİLİR kılar.
 *
 * `GET /kpi` aynı sayıları döndürür ama `X-Admin-Secret` ister; bu script
 * sunucuda doğrudan koşar ve sır görmez (env zaten yüklüdür).
 *
 * HİÇBİR ŞEY YAZMAZ. `ALLOW_WRITE` diye bir dalı yoktur.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 🔴 BOŞ SONUÇ BİR CEVAP DEĞİLDİR (2026-08-22 · PK-surec-10)
 *
 * Bu rapor iki yerden sessizce YALAN söyleyebiliyordu ve ikisi de aynı şekle
 * sahipti — *aracın başarısızlığı, başarısıyla aynı görünüyordu:*
 *
 *  1. Sorgu HİÇ SATIR döndürmediğinde rapor eksiksiz basıyor, her adıma
 *     "0 kişi" yazıyor ve `exit 0` veriyordu. Yani "veritabanına bağlanamadım /
 *     tablo boş" ile "kimse ödemedi" EKRANDA AYNI görünüyordu. Artık boş
 *     sonuç bir bulgu değil bir ARIZA'dır: rapor adıyla söyler ve `exit 1`.
 *
 *  2. Paydası doğmamış bir oran `—` basıyordu. Reader yasağı nettir:
 *     *hiçbir yerde 0/—/unranked yok* — ölçülemeyen şey ADIYLA söylenir.
 *     "%—" okuyan kişi "oran düşük" sanır; "PAYDA YOK" okuyan kişi ölçüm
 *     hattının kırık olduğunu bilir. İkisi apayrı eylem gerektirir.
 *
 * Ayrıca ÖDEYEN%'in paydası artık DÖRT yüzeyden toplanabiliyor: iOS tarafı bu
 * turda `paywall_view{surface}` (store · highway_pass · live_event ·
 * caravan_wall) ve `purchase_start{sku,surface}` olaylarını canlıya çıkardı.
 * Kanonik huni (`funnel.service.ts` → `FUNNEL_STEPS` + `payerRate`) HÂLÂ tek
 * yüzeylik `store_view` paydasını kullanıyor. Bu rapor o boşluğu METİN olarak
 * DEĞİL, VERİDEN türeterek söyler (aşağıdaki `bagliOlmayanlar`): olay kanonik
 * huniye eklendiği gün uyarı kendiliğinden susar — bayatlayacak bir cümle
 * bırakılmadı.
 */

import type { FunnelReport } from '../src/features/analytics/funnel.service';
import { computeFunnel, PAYER_RATE_MIN_INSTALLS } from '../src/features/analytics/funnel.service';

function bar(pct: number | null): string {
  if (pct == null) return '';
  const n = Math.round(pct / 5);
  return '█'.repeat(n) + '░'.repeat(Math.max(0, 20 - n));
}

/**
 * VAKUM KAPISI. `computeFunnel` hiçbir kimlik bulamadıysa bu bir ÖLÇÜM
 * DEĞİLDİR — `app_launch` bile sıfırsa cihazlardan tek satır gelmemiş
 * demektir ve bu ancak iki şeyden olur: hat kırık, ya da gerçekten hiç
 * kurulum yok. İkisi de "ödeyen yok" DEĞİLDİR.
 */
export function vakumIhlali(r: Pick<FunnelReport, 'steps'>): boolean {
  // ⚠ `every` boş dizide TRUE döner (`all([])` tuzağı). Burada doğru cevabı
  // KAZAYLA veriyor — boş liste gerçekten bir vakumdur. Uzunluk yine de
  // AÇIKÇA sorulur: bu satırın niyeti "boş = arıza"dır ve niyet, JavaScript'in
  // bir kenar davranışına emanet edilmez. Karşılaştırma `people === 0` yönünde
  // gevşetilirse (ör. `> 0` aranırsa) boş liste sessizce "sorun yok"a döner.
  return r.steps.length === 0 || r.steps.every(s => s.people === 0);
}

/**
 * Oran satırı. Payda YOKSA sayı basılmaz, DURUM basılır.
 *
 * `value == null` ile `denominator === 0` aynı kapıdan geçer: `Ratio.value`
 * yalnız payda sıfırken null olur, ama iki koşulu da sormak bu satırı
 * `funnel.service`in iç kararına bağımlı olmaktan çıkarır.
 */
export function oranMetni(
  r: { numerator: number; denominator: number; value: number | null },
  paydaAdi: string,
): string {
  if (r.denominator === 0 || r.value == null) {
    return `PAYDA YOK — ${paydaAdi} hiç doğmadı`;
  }
  return `${r.numerator}/${r.denominator} = ${r.value}%`;
}

/** Adım yüzdesi. Taban sıfırken `—` değil, sebebi basılır. */
export function yuzdeMetni(pct: number | null): string {
  return pct == null ? 'TABAN YOK' : `${pct}%`;
}

/**
 * PK-surec-10'un canlıya çıkardığı payda olayları. Kanonik huni bunları
 * TANIYOR mu? Tanımıyorsa iOS yazıyor, sunucu OKUMUYOR demektir — telemetri
 * "var" ama oran hâlâ tek yüzeyden hesaplanıyordur.
 */
export const YENI_PAYDA_OLAYLARI = ['paywall_view', 'purchase_start'] as const;

export function bagliOlmayanlar(steps: Array<{ event: string }>): string[] {
  const bilinen = new Set(steps.map(s => s.event));
  return YENI_PAYDA_OLAYLARI.filter(e => !bilinen.has(e));
}

async function main(): Promise<void> {
  const days = process.env.DAYS ? Number(process.env.DAYS) : undefined;
  const r = await computeFunnel(days);

  // 🔴 VAKUM — her şeyden ÖNCE. Boş bir sonucu güzelce biçimlendirip
  // `exit 0` vermek, bu raporun yapabileceği en pahalı hatadır.
  if (vakumIhlali(r)) {
    console.error(
      '\n🔴 VERİ YOK — sorgu tek bir kimlik bile döndürmedi.\n' +
        '   Bu "kimse ödemedi" DEĞİLDİR ve öyle okunamaz. Olası sebepler:\n' +
        '   • yanlış/boş veritabanına bağlanıldı (env yüklendi mi?)\n' +
        `   • DAYS penceresi (${days ?? 'tüm zaman'}) hiçbir kaydı kapsamıyor\n` +
        '   • telemetri hattı kırık (UiErrorLog + AnalyticsEvent ikisi de sessiz)\n',
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `\n═══ KİŞİ BAZLI HUNİ${days ? ` — son ${days} gün` : ' — tüm zaman'}` +
      `  ·  taban ${r.base} kurulum (app_launch)`,
  );
  // ⚠ VERİNİN GÜVENİ ÖNCE YAZILIR (2026-08-16). Bu rapor bir kez
  // simülatörleri "kurulum" saydı ve `store_view` paydasını ÜÇ KAT şişirdi.
  // Ayrım artık kanıta dayanıyor ama eski kayıtlarda bayrak YOK — o sayı
  // GİZLENMEZ; sıfıra inene kadar her okumada gözün önünde durur.
  console.log(
    `    🖥  dışlanan simülatör: ${r.excludedSimulators}` +
      `  ·  🛠 dışlanan geliştirme build'i: ${r.excludedDebugBuilds}` +
      `  ·  🍎 dışlanan Apple inceleme (src=apple, K1''): ${r.excludedApple}` +
      `  ·  ⚠ sınıflanamayan (eski build, bayraksız): ${r.unclassifiedInstalls}` +
      (r.unclassifiedInstalls > 0
        ? `\n    → bu ${r.unclassifiedInstalls} kurulum simülatör OLABİLİR; yeni build yayıldıkça sayı sıfıra iner.`
        : ''),
  );
  console.log('');
  let prev: number | null = null;
  for (const s of r.steps) {
    // Adım-adım DÜŞÜŞ de basılır: en büyük sızıntı toplam yüzdeden değil,
    // KOMŞU iki adım arasındaki farktan görünür.
    const drop =
      prev != null && prev > 0 && s.people < prev
        ? `  ↓ ${(100 - (100 * s.people) / prev).toFixed(0)}%`
        : '';
    console.log(
      `  ${String(s.people).padStart(5)} kişi  ${yuzdeMetni(s.pct).padStart(9)}  ` +
        `${bar(s.pct)}  ${s.event}${drop}`,
    );
    prev = s.people;
  }

  const n = r.numbers;
  console.log('\n═══ DÖRT SAYI\n');
  const isaret = (ok: boolean) => (ok ? '✅' : '⏳');

  console.log(
    `  ${isaret(n.activation.readable)} AKTİVASYON   ` +
      `${oranMetni(n.activation, 'app_launch')}   (app_launch → first_core_action)`,
  );
  if (n.activation.note) console.log(`       ${n.activation.note}`);

  console.log(
    `  ${isaret(n.payerRate.readable)} ÖDEYEN%      ` +
      `${oranMetni(n.payerRate, 'ödeme yüzeyi görüntülemesi (store_view)')}` +
      `   (store_view → purchase_success)`,
  );
  if (n.payerRate.note) console.log(`       ${n.payerRate.note}`);

  // 🔴 PAYDANIN KAPSAMI — VERİDEN türetilir, metinden değil.
  // iOS `paywall_view{surface}` + `purchase_start`i dört gelir yüzeyinden
  // yazıyor. Kanonik huni onları TANIMIYORSA ÖDEYEN%'in paydası hâlâ tek
  // yüzeylik `store_view`dur ve oran, oyunun geri kalan üç gelir yüzeyini
  // GÖRMEZ. Olaylar `FUNNEL_STEPS`e eklendiği gün bu blok kendiliğinden susar.
  const bagsiz = bagliOlmayanlar(r.steps);
  if (bagsiz.length > 0) {
    console.log(
      `       ⚠ PAYDA DAR: ${bagsiz.join(' · ')} kanonik huniye BAĞLI DEĞİL.\n` +
        '         İstemci yazıyor (PurchaseScreen · Highway Pass CTA · Live Event pack rafı ·\n' +
        '         Caravan yetersiz-bakiye duvarı) ama funnel.service okumuyor; ÖDEYEN% şimdilik\n' +
        '         yalnız Store ekranını görenleri payda sayar — gerçek oran BUNDAN DÜŞÜKTÜR.',
    );
  }

  console.log(
    `  ${isaret(n.arppu.readable)} ARPPU (CANLI) $${n.arppu.revenueUsd.toFixed(2)} / ${n.arppu.payers} canlı ödeyen` +
      ` = ${
        n.arppu.value != null
          ? '$' + n.arppu.value.toFixed(2)
          : 'PAYDA YOK — fiyatlı ve CANLI satın alma kaydı hiç doğmadı'
      }` +
      `   (${n.arppu.purchasesCounted} canlı satın alma sayıldı)`,
  );
  // 🔴 Dışarıda BIRAKILANLAR sayıyla söylenir. Yoksa "$0.00" okuyan kişi
  // "hiç satın alma olmadı" sanır; gerçek şu olabilir: satın alma VAR ama
  // hepsi sandbox. İkisi apayrı durumdur ve rapor onları ayırmak zorundadır.
  if (n.arppu.sandboxPurchases > 0) {
    console.log(
      `       ↳ ${n.arppu.sandboxPurchases} SANDBOX satın alma ($${n.arppu.sandboxUsd.toFixed(2)}) ` +
        'toplama GİRMEDİ — para gibi görünür, hiç var olmadı.',
    );
  }
  if (n.arppu.unknownLivenessPurchases > 0) {
    console.log(
      `       ↳ ${n.arppu.unknownLivenessPurchases} satın almanın CANLILIĞI bilinmiyor ` +
        `($${n.arppu.unknownLivenessUsd.toFixed(2)}) — toplama GİRMEDİ` +
        (n.arppu.unknownLivenessAfterColumn > 0
          ? `   🔴 ${n.arppu.unknownLivenessAfterColumn} tanesi isTest kolonundan SONRA: adaptör susmuş.`
          : ' (hepsi kolondan önce — tarih artığı).'),
    );
  }
  if (n.arppu.note) console.log(`       ${n.arppu.note}`);

  console.log(
    `  ${isaret(n.monthTwoRetention.readable)} 2. AY TUTMA  ${n.monthTwoRetention.realAppleSubs} gerçek Apple aboneliği` +
      ` · ${n.monthTwoRetention.grantOnlySubs} GRANT`,
  );
  if (n.monthTwoRetention.note) console.log(`       ${n.monthTwoRetention.note}`);

  if (r.base < PAYER_RATE_MIN_INSTALLS) {
    console.log(
      `\n  ⚠ Taban ${r.base} kurulum. Ödeyen% ve ARPPU ancak ≥${PAYER_RATE_MIN_INSTALLS}` +
        ' kurulumdan sonra KARAR DAYANAĞI olur; şimdilik yalnız hattın çalıştığını gösterir.',
    );
  }
  console.log('');
}

// ⚠ `main()` yalnız DOĞRUDAN koşulduğunda çalışır. Bu satır olmadan dosyayı
// import eden her nöbet, prod veritabanına canlı bir sorgu attırırdı — ve
// yukarıdaki saf fonksiyonlar (vakum kapısı, oran metni) o yüzden hiç
// sınanamazdı. Kapı, ölçtüğü şeye erişebilmelidir.
if (require.main === module) {
  main()
    .catch(e => {
      console.error('HATA:', e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(async () => {
      const prisma = (await import('../src/core/config/db')).default;
      await prisma.$disconnect();
    });
}
