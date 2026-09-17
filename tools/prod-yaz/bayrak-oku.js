// FAZ BAYRAKLARI — CANLI DURUM, SALT OKUR (2026-09-17 · hüküm 21.279)
//
//   sunucuda:  cd /home/ubuntu/CryptoHighwayServer \
//              && set -a && . ./.env && set +a \
//              && node tools/prod-yaz/bayrak-oku.js
//
// ═══ NEDEN VAR — VE NEDEN JS ═════════════════════════════════════════════
// `scripts/read-phase-flags.ts` bu işi zaten yapıyor AMA başlığındaki kullanım
// satırı sunucuda `npx tsx` diyor. Bu deponun demir kuralı bunu yasaklar:
// **sunucuda tsc/tsx YOK** (911MB kutu, OOM geçmişi). Yani o araç prod'da
// KULLANILAMAZ; bayrakların canlı durumu bu yüzden bugün ÖLÇÜLEMİYORDU.
// Bu dosya aynı ölçümü deponun prod-okuma kalıbıyla (düz JS + node) yapar.
//
// ⚠ LİSTE ELLE TUTULMAZ: `PHASE_FLAG_SEED` derlenmiş `dist`ten okunur —
//   elle tutulan bir liste sessizce küçülür ve "hepsi kapalı" der.
//
// ═══ ÜÇ SINIF — VE NEDEN AYRI ════════════════════════════════════════════
// 1. DOĞMAMIŞ  — seed'de var, DB'de satır YOK. Bu **kapalı değildir**: kapalı
//    bir karardır, doğmamış bir UNUTMADIR. Deponun kendi kaydı: FIGHTARENA
//    tam, test edilmiş, iOS'u bağlı bir dikey dilimdi ve satırı hiç doğmadığı
//    için EVRENSEL OLARAK karanlıktı.
// 2. KISMİ     — enabled=true ama rolloutPercent < 100. "Açık" DEMEK yanlış:
//    oyuncuların bir kısmı görüyor, bir kısmı görmüyor.
// 3. SÖZLÜKSÜZ — DB'de var, seed'de yok. Sessizce yutulmaz; adıyla basılır.
//
// HİÇBİR ŞEY YAZMAZ. `ALLOW_WRITE` diye bir dalı yoktur.

// ═══════════════════════════════════════════════════════════════════════════
// SAF ÇEKİRDEK — veriden hüküm üretir. IO yok. Nöbet bunu sınar.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * @param {string[]} seedAnahtarlari  `PHASE_FLAG_SEED`ten gelen anahtarlar
 * @param {{key:string, enabled:boolean, rolloutPercent:number}[]} satirlar
 */
function karsilastir(seedAnahtarlari, satirlar) {
  const db = new Map(satirlar.map(s => [s.key, s]));
  const seed = new Set(seedAnahtarlari);

  const dogmamis = seedAnahtarlari.filter(k => !db.has(k));
  const sozluksuz = satirlar.filter(s => !seed.has(s.key)).map(s => s.key);

  const acik = [];
  const kismi = [];
  const kapali = [];
  for (const k of seedAnahtarlari) {
    const s = db.get(k);
    if (!s) continue; // doğmamış — yukarıda sayıldı
    if (!s.enabled) kapali.push(k);
    else if (Number(s.rolloutPercent) < 100) kismi.push(k);
    else acik.push(k);
  }
  return { dogmamis, sozluksuz, acik, kismi, kapali };
}

/**
 * ARIZA KAPISI — seed boşsa ölçüm yapılmamıştır. "Hiç bayrak yok" bir bulgu
 * DEĞİL, dist okunamadığının işaretidir ([[feedback_vakum_basari]]).
 */
function arizaMi(seedAnahtarlari) {
  return !Array.isArray(seedAnahtarlari) || seedAnahtarlari.length === 0;
}

/** Saf: hüküm → satırlar. */
function tablo(sonuc) {
  const L = [];
  const yaz = (baslik, liste, not) => {
    L.push(`${baslik} (${liste.length})${not ? ' — ' + not : ''}`);
    for (const k of liste) L.push(`   · ${k}`);
    if (liste.length === 0) L.push('   (yok)');
  };
  yaz('🟢 AÇIK', sonuc.acik, 'enabled + %100');
  yaz('🟡 KISMİ', sonuc.kismi, 'enabled ama rollout < %100 — "açık" DEĞİL');
  yaz('⚫ KAPALI', sonuc.kapali, 'satır var, enabled=false — bu bir KARAR');
  yaz('🔴 DOĞMAMIŞ', sonuc.dogmamis, 'seed\'de var, DB\'de satır YOK — karar değil UNUTMA');
  yaz('❔ SÖZLÜKSÜZ', sonuc.sozluksuz, 'DB\'de var, seed\'de yok');
  return L;
}

module.exports = { karsilastir, arizaMi, tablo };

// ═══════════════════════════════════════════════════════════════════════════
// KABUK — yalnız doğrudan koşulunca (import çekirdeği getirir).
// ═══════════════════════════════════════════════════════════════════════════
if (require.main === module) {
  (async () => {
    const path = require('path');
    const { PrismaClient } = require('@prisma/client');
    const { prodMuYoksaDur } = require('./prod-kapisi');
    const p = new PrismaClient();
    try {
      await prodMuYoksaDur(p, 'bayrak-oku');

      const kok = path.resolve(__dirname, '../../dist/features/configuration/feature-flag.service.js');
      const { PHASE_FLAG_SEED } = require(kok);
      const seedAnahtarlari = (PHASE_FLAG_SEED || []).map(s => s.key);

      if (arizaMi(seedAnahtarlari)) {
        console.error('🔴 bayrak-oku: PHASE_FLAG_SEED BOŞ — bu bir bulgu DEĞİL, ARIZA.');
        console.error('   ⇒ dist güncel mi? (deploy sonrası `dist/features/configuration/...` beklenir)');
        process.exit(1);
      }

      const satirlar = await p.featureFlag.findMany({
        select: { key: true, enabled: true, rolloutPercent: true, updatedAt: true },
        orderBy: { key: 'asc' },
      });

      const sonuc = karsilastir(seedAnahtarlari, satirlar);
      console.log(`\n═══ FAZ BAYRAKLARI — canlı durum (${new Date().toISOString()})`);
      console.log(`   seed: ${seedAnahtarlari.length} anahtar · DB: ${satirlar.length} satır\n`);
      console.log(tablo(sonuc).join('\n'));
      console.log(
        '\n⚠ Bu okuma yalnız BAYRAĞI söyler; bir bayrağın açık olması o yüzeyin ' +
          'oyuncuya ULAŞTIĞI anlamına gelmez (paket aktifliği · ürün satılabilirliği ayrı).',
      );
    } finally {
      await p.$disconnect();
    }
  })().catch(err => {
    console.error('🔴 bayrak-oku DÜŞTÜ:', err && err.message ? err.message : err);
    process.exit(1);
  });
}
