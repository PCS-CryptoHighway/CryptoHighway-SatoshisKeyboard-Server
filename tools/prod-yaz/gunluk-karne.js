// GÜNLÜK SKOR KARNESİ — SALT OKUR (2026-09-17 · hüküm 21.274 · plan D2/S3)
//
//   sunucuda:  cd /home/ubuntu/CryptoHighwayServer \
//              && set -a && . ./.env && set +a \
//              && node tools/prod-yaz/gunluk-karne.js
//   son 7 gün: GUN=7 node tools/prod-yaz/gunluk-karne.js
//
// ═══ NEDEN VAR ═════════════════════════════════════════════════════════════
// `Gelir = Kurulum × Aktivasyon% × Ödeyen% × ARPPU × Tekrar`. Bu denklemin her
// terimini okuyan bir alet ZATEN vardı — ama AYRI AYRI (funnel-report ·
// revenue-report · d1d7-report) ve hiçbiri "bugün ne oldu"yu tek sayfada
// söylemiyordu. Bu okuyucu YENİ BİR ÖLÇÜM MOTORU DEĞİLDİR: kanonik huniyi
// (`computeFunnel`) olduğu gibi çağırır, üstüne yalnız kendi hesaplayamadığı
// üç şeyi ekler (iade · hediye abonelerin ayrılması · kutu kimliği) ve her
// sayının YANINA KAYNAĞINI yazar.
//
// ⚠ Neden derlenmiş `dist/` okunuyor: sunucuda `tsc`/`tsx` YASAK (911MB kutu,
//   OOM geçmişi). Kanonik huni TypeScript'tir; Mac'te derlenip rsync'lenen
//   `dist/features/analytics/funnel.service.js` aynı koddur. İkinci bir
//   uygulama yazmak, iki farklı gerçek üretirdi.
//
// ═══ ÜÇ DÜRÜSTLÜK KURALI (hepsi bu deponun kayıtlı dersleri) ═══════════════
// 1. ÖLÇÜLEMEYEN ŞEY ADIYLA SÖYLENİR. Hiçbir yerde `—` · `0` · `%0` yok:
//    payda yoksa "PAYDA YOK (n=0)", eşik altındaysa "EŞİK ALTI (n<150)".
//    "%—" okuyan "oran düşük" sanır; "PAYDA YOK" okuyan ölçüm hattının kırık
//    olduğunu bilir — ikisi apayrı eylem gerektirir.
// 2. BOŞ SONUÇ BİR CEVAP DEĞİLDİR. Kutu prod değilse `prod-kapisi` durdurur;
//    prod olup da HER sayaç sıfırsa bu bir bulgu değil ARIZA'dır (çıkış 1).
// 3. HEDİYE GELİR DEĞİLDİR. İlk 10.000'e ömür boyu verilen Temel aboneliği
//    ödeyen saymak, ödeyen oranını uydurmaktır. `EarlyUserReward` satırı olan
//    kullanıcılar ödeyenden DÜŞÜLÜR ve ayrı satırda gösterilir.
//
// HİÇBİR ŞEY YAZMAZ. `ALLOW_WRITE` diye bir dalı yoktur.

// ═══════════════════════════════════════════════════════════════════════════
// SAF ÇEKİRDEK — veriden METİN üretir. IO yok, tarih yok, rastgele yok.
// Nöbet bu fonksiyonu sınar; kabuk yalnız veriyi toplar.
// ═══════════════════════════════════════════════════════════════════════════

/** Sayıyı okunur yazar; `null`/`undefined` SAYI GİBİ GÖSTERİLMEZ. */
function sayi(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return 'YOK';
  return typeof n === 'number' ? n.toLocaleString('tr-TR') : String(n);
}

/** USD tutarı. Kuruş yutulmaz. */
function usd(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return 'YOK';
  return '$' + Number(n).toFixed(2);
}

/**
 * Bir `Ratio`yu (funnel.service) dürüst cümleye çevirir.
 * KURAL-1'in uygulandığı yer burasıdır: oran yoksa SEBEBİ yazılır.
 */
function oran(r, esik) {
  if (!r) return 'ÖLÇÜLEMEDİ — alan YOK (rapor şekli değişmiş olabilir)';
  if (!r.denominator) return `PAYDA YOK (n=0)${r.note ? ' — ' + r.note : ''}`;
  if (esik && r.denominator < esik) {
    return `EŞİK ALTI (n=${sayi(r.denominator)} < ${sayi(esik)}) — pay ${sayi(r.numerator)}` +
      `${r.note ? ' · ' + r.note : ''}`;
  }
  if (r.value === null || r.value === undefined) {
    return `ÖLÇÜLEMEDİ — pay ${sayi(r.numerator)} / payda ${sayi(r.denominator)}` +
      `${r.note ? ' · ' + r.note : ''}`;
  }
  const govde = `${sayi(r.numerator)}/${sayi(r.denominator)} = %${r.value.toFixed(1)}`;
  const uyari = r.readable === false ? '  ⚠ OKUNUR DEĞİL' : '';
  return govde + uyari + (r.note ? ' · ' + r.note : '');
}

/** Her satır kaynağıyla birlikte: `etiket | değer | kaynak`. */
function satir(etiket, deger, kaynak) {
  const e = (etiket + ' ').padEnd(30, '·');
  return `  ${e} ${deger}\n${' '.repeat(33)}kaynak: ${kaynak}`;
}

/**
 * ARIZA KAPISI — kutu prod ama HER sayaç sıfır. Bu bir bulgu değildir:
 * ölçüm hattı kırıktır ([[feedback_vakum_basari]]).
 */
function arizaMi(v) {
  const h = v.huni || {};
  const p = v.para || {};
  return (
    (h.base || 0) === 0 &&
    (p.canliAlim || 0) === 0 &&
    (p.sandboxAlim || 0) === 0 &&
    (p.bilinmeyenAlim || 0) === 0
  );
}

/** Saf: veri → karne satırları. */
function karneMetni(v) {
  const L = [];
  const h = v.huni || {};
  const n = h.numbers || {};
  const p = v.para || {};
  const e = v.esik || {};

  L.push(`GÜNLÜK SKOR KARNESİ — ${v.tarih} · pencere: son ${sayi(v.gun)} gün`);
  L.push('Gelir = Kurulum × Aktivasyon% × Ödeyen% × ARPPU × Tekrar');
  L.push('');

  L.push('① KUTU');
  L.push(satir('prod mu', v.kutu && v.kutu.prod ? 'EVET' : 'HAYIR',
    'tools/prod-yaz/prod-kapisi.js (uiErrorLog satır sayısı)'));
  L.push(satir('telemetri satırı', sayi(v.kutu && v.kutu.telemetri), 'UiErrorLog.count()'));
  L.push('');

  L.push('② KURULUM');
  L.push(satir('sayılan kurulum (base)', sayi(h.base), 'computeFunnel → base'));
  L.push(satir('düşülen simülatör', sayi(h.excludedSimulators), 'UiErrorLog.meta sim=1'));
  L.push(satir('düşülen debug build', sayi(h.excludedDebugBuilds), 'UiErrorLog.meta dbg=1'));
  L.push(satir('düşülen Apple otomasyonu', sayi(h.excludedApple), 'ingest src=apple'));
  const kir = h.unclassified || {};
  L.push(satir('payda kirliliği',
    kir.paydaKirliligiYuzde === null || kir.paydaKirliligiYuzde === undefined
      ? 'ÖLÇÜLEMEDİ'
      : `%${Number(kir.paydaKirliligiYuzde).toFixed(1)}` +
        (Number(kir.paydaKirliligiYuzde) > (e.kirlilikTavani || 33)
          ? `  ⚠ TAVAN AŞILDI (>%${sayi(e.kirlilikTavani || 33)}) — oranlar "temiz" sayılmaz`
          : ''),
    'computeFunnel → unclassified.baseIcinde / base'));
  L.push('');

  L.push('③ AKTİVASYON — oyuna varan');
  L.push(satir('aktivasyon', oran(n.activation, e.aktivasyonMinKurulum),
    'computeFunnel → numbers.activation'));
  L.push('');

  L.push('④ MAĞAZAYI GÖREN → ÖDEYEN');
  L.push(satir('ödeyen oranı', oran(n.payerRate, e.odeyenMinKurulum),
    'computeFunnel → numbers.payerRate'));
  L.push(satir('misafir duvarı · ikna', oran(n.guestWallIkna),
    'computeFunnel → guestWallIkna (start/shown)'));
  L.push(satir('misafir duvarı · dönüşüm', oran(n.guestWallDonusum),
    'computeFunnel → guestWallDonusum (done/shown)'));
  L.push('');

  L.push('⑤ PARA — CANLI (sandbox gelir DEĞİLDİR)');
  L.push(satir('canlı alım', sayi(p.canliAlim), 'Purchase isTest=false · status COMPLETED'));
  L.push(satir('canlı gelir', usd(p.canliUsd), 'Purchase.priceUsd (dondurulmuş katalog USD)'));
  L.push(satir('sandbox alım', sayi(p.sandboxAlim) + '  (gelir sayılmaz)', 'Purchase isTest=true'));
  L.push(satir('canlılığı bilinmeyen', sayi(p.bilinmeyenAlim) +
    (p.bilinmeyenKolonSonrasi ? `  ⚠ ${sayi(p.bilinmeyenKolonSonrasi)}'i kolondan SONRA doğdu — yazma yolu kırık` : ''),
    'Purchase.isTest = null (2026-08-23 öncesi tarih artığı)'));
  L.push(satir('fiyatsız satır', sayi(p.fiyatsizAlim) +
    (p.fiyatsizKolonSonrasi ? `  ⚠ ${sayi(p.fiyatsizKolonSonrasi)}'i kolondan SONRA doğdu` : ''),
    'Purchase.priceUsd = null (2026-08-12 öncesi tarih artığı)'));
  L.push(satir('iade', sayi(p.iadeAdet) + ' alım · ' + usd(p.iadeUsd),
    'Purchase.status REFUNDED (canlı satırlar)'));
  L.push('');

  L.push('⑥ ÖDEYEN KİM — hediye ödeyen değildir');
  L.push(satir('canlı ödeyen (tekil)', sayi(p.odeyenCanli), 'Purchase distinct userId · isTest=false'));
  L.push(satir('ömür boyu hediye Temel', sayi(p.hediyeliBasic) + '  (ödeyenden DÜŞÜLDÜ)',
    'EarlyUserReward (segment PREREG + GENERAL)'));
  L.push(satir('hediye düşülmüş ödeyen', sayi(p.odeyenHediyeDusulmus),
    'Purchase ödeyenleri − EarlyUserReward kullanıcıları'));
  const arppu = n.arppu || {};
  L.push(satir('ARPPU (tek seferlik, canlı)',
    arppu.value === null || arppu.value === undefined
      ? `ÖLÇÜLEMEDİ — ödeyen ${sayi(arppu.payers)}${arppu.note ? ' · ' + arppu.note : ''}`
      : usd(arppu.value) + `  (${sayi(arppu.purchasesCounted)} alım · ${sayi(arppu.payers)} ödeyen)`,
    'computeFunnel → numbers.arppu (kapsam: ONE_TIME_LIVE_ONLY — abonelik DAHİL DEĞİL)'));
  L.push('');

  L.push('⑦ TEKRAR');
  const ay2 = n.monthTwoRetention || {};
  L.push(satir('gerçek Apple aboneliği', sayi(ay2.realAppleSubs),
    'computeFunnel → monthTwoRetention.realAppleSubs'));
  L.push(satir('yalnız-grant abonelik', sayi(ay2.grantOnlySubs) + '  (gelir DEĞİL)',
    'computeFunnel → monthTwoRetention.grantOnlySubs'));
  L.push(satir('D1 / D7 tutma', 'AYRI OKUYUCUDA — bu karnede TEKRARLANMADI',
    'scripts/d1d7-report.ts (proxy; kirli kurulum kümesi düşülür)'));
  L.push('');

  L.push('⑧ BU KARNENİN SÖYLEMEDİKLERİ');
  L.push('  · App Store kurulum sayısı — sunucu görmez; kaynak ASC analitik raporu.');
  L.push('  · Abonelik geliri ARPPU\'ya DAHİL DEĞİL (Purchase tablosunda abonelik doğmaz).');
  L.push('  · Gold enflasyonu ve giriş duvarı kaybı ayrı okuyucularda.');
  L.push('  · Banka ödemesi: Apple haftalar sonra öder; buradaki tutar TAHSİLAT DEĞİL.');

  return L;
}

module.exports = { karneMetni, oran, satir, sayi, usd, arizaMi };

// ═══════════════════════════════════════════════════════════════════════════
// KABUK — yalnız doğrudan koşturulunca çalışır (require edilince DEĞİL).
// ═══════════════════════════════════════════════════════════════════════════
if (require.main === module) {
  (async () => {
    const path = require('path');
    const { PrismaClient } = require('@prisma/client');
    const { prodMuYoksaDur } = require('./prod-kapisi');
    const p = new PrismaClient();
    try {
      await prodMuYoksaDur(p, 'gunluk-karne');

      const gun = Number(process.env.GUN || 1);
      const sinir = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);

      // Kanonik huni — İKİNCİ BİR UYGULAMA YAZILMADI.
      const kok = path.resolve(__dirname, '../../dist/features/analytics/funnel.service.js');
      const { computeFunnel, ISTEST_COLUMN_SINCE, PRICE_COLUMN_SINCE } = require(kok);
      const huni = await computeFunnel(gun);

      const alimlar = await p.purchase.findMany({
        where: { createdAt: { gte: sinir } },
        select: { userId: true, status: true, isTest: true, priceUsd: true, createdAt: true },
      });
      const hediyeliler = new Set(
        (await p.earlyUserReward.findMany({ select: { userId: true } })).map(r => r.userId),
      );

      const canli = alimlar.filter(a => a.isTest === false);
      const tamam = canli.filter(a => a.status === 'COMPLETED');
      const iadeler = canli.filter(a => a.status === 'REFUNDED');
      const odeyenler = new Set(tamam.map(a => a.userId));
      const topla = xs => xs.reduce((t, a) => t + (a.priceUsd ? Number(a.priceUsd) : 0), 0);

      const veri = {
        tarih: new Date().toISOString(),
        gun,
        kutu: { prod: true, telemetri: await p.uiErrorLog.count(), kullanici: await p.user.count() },
        huni,
        para: {
          canliAlim: tamam.length,
          canliUsd: topla(tamam),
          sandboxAlim: alimlar.filter(a => a.isTest === true).length,
          bilinmeyenAlim: alimlar.filter(a => a.isTest === null).length,
          bilinmeyenKolonSonrasi: alimlar.filter(
            a => a.isTest === null && a.createdAt > ISTEST_COLUMN_SINCE,
          ).length,
          fiyatsizAlim: alimlar.filter(a => a.priceUsd === null).length,
          fiyatsizKolonSonrasi: alimlar.filter(
            a => a.priceUsd === null && a.createdAt > PRICE_COLUMN_SINCE,
          ).length,
          iadeAdet: iadeler.length,
          iadeUsd: topla(iadeler),
          odeyenCanli: odeyenler.size,
          hediyeliBasic: hediyeliler.size,
          odeyenHediyeDusulmus: [...odeyenler].filter(u => !hediyeliler.has(u)).length,
        },
        esik: { odeyenMinKurulum: 150, aktivasyonMinKurulum: 30, kirlilikTavani: 33 },
      };

      if (arizaMi(veri)) {
        console.error('🔴 gunluk-karne: kutu PROD ama HER sayaç sıfır — bu bir bulgu DEĞİL, ARIZA.');
        console.error('   ⇒ ölçüm hattı (UiErrorLog · AnalyticsEvent · Purchase) kırık olabilir.');
        process.exit(1);
      }
      console.log(karneMetni(veri).join('\n'));
    } finally {
      await p.$disconnect();
    }
  })().catch(err => {
    console.error('🔴 gunluk-karne DÜŞTÜ:', err && err.message ? err.message : err);
    process.exit(1);
  });
}
