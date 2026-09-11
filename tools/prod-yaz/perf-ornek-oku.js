// SALT-OKUR prod ölçümü — HUD perf_sample örnekleri (scripts/perf-taban-oku.ts mantığının JS aynası). Hiçbir şey yazmaz.
const { PrismaClient } = require('@prisma/client');
const { prodMuYoksaDur } = require('./prod-kapisi');
const p = new PrismaClient();
(async () => {
  // 🔴 ÖNCE KUTUYU SOR. 2026-09-11'de bu araç "TOPLAM perf_sample 0" dedi ve
  // sayı doğruydu — ama baktığı kutu prod DEĞİLDİ (bu worktree'nin .env'i
  // yerel bir test veritabanı). "Örnek yok" hükmü o gün YANLIŞTI.
  await prodMuYoksaDur(p, 'perf-ornek-oku');
  const olaylar = await p.uiErrorLog.findMany({
    where: { message: 'funnel perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { createdAt: true, meta: true, userId: true },
  });
  console.log('TOPLAM perf_sample', olaylar.length);
  const okunan = olaylar.map(o => {
    const m = o.meta || {};
    return {
      at: o.createdAt.toISOString(), id: (o.userId || '?').slice(0, 6),
      minFps: Number(m.minFps), hitch: Number(m.hitchMsPerSec), windows: Number(m.windows),
      dbg: m.dbg, sim: m.sim, ekran: m.ekran || '?', faz: m.faz || '?', build: m.build || m.appBuild || '?',
      hitchOrt: m.hitchOrt === undefined ? null : Number(m.hitchOrt),
      // 17.4 (2026-09-11) — TAKILMANIN ADRESİ, YÜZEY BAŞINA ÜÇ ANAHTAR.
      // 17.3'te adres tek pakette geliyordu ("yüzey=ms/adet·…") ve sözlük kapısı
      // (`AuthTelemetry.acceptToken`) '=' '/' '·' kabul etmediği için PROD'DA
      // SESSİZCE DÜŞÜYORDU: 500 örneğin 9'u alanı taşıdı, dokuzunun da değeri
      // "yok"tu — alan yalnız TAKILMA OLMADIĞINDA görünüyordu.
      // ⚠ ÜÇ HÂL AYRI: alan yok (ölçülmedi) · 0 (ölçüldü, takılma yok) · >0 (adres var).
      yuzeySay: m.hitchYuzeySay === undefined ? null : Number(m.hitchYuzeySay),
      adresler: ['A', 'B', 'C']
        .filter(h => m['hn' + h] !== undefined)
        .map(h => ({ ad: String(m['hn' + h]), ms: Number(m['hn' + h + 'ms']), n: Number(m['hn' + h + 'n']) })),
    };
  }).filter(x => Number.isFinite(x.minFps) && Number.isFinite(x.hitch) && x.minFps > 0);
  const bugun = okunan.filter(x => x.at >= '2026-09-10T00:00:00Z');
  console.log('OKUNABILIR', okunan.length, '· BUGÜN', bugun.length);
  const say = { debug: 0, sim: 0, gecerli: 0 };
  for (const x of okunan) { if (x.dbg === '1') say.debug++; else if (x.sim === '1') say.sim++; else say.gecerli++; }
  console.log('SINIF', JSON.stringify(say));
  const gecerli = okunan.filter(x => x.dbg !== '1' && x.sim !== '1');
  const ozet = (ad, l) => {
    if (!l.length) { console.log(ad, 'BOŞ'); return; }
    const ort = l.filter(x => x.hitchOrt !== null && Number.isFinite(x.hitchOrt));
    console.log(ad, 'n=' + l.length, 'cihaz=' + new Set(l.map(x => x.id)).size,
      'minFps=' + Math.min(...l.map(x => x.minFps)), 'hitchMAX=' + Math.max(...l.map(x => x.hitch)).toFixed(1),
      'hitchORT=' + (ort.length ? Math.max(...ort.map(x => x.hitchOrt)).toFixed(1) : 'YOK'),
      'ilk=' + l[l.length - 1].at, 'son=' + l[0].at);
    const ekr = {};
    for (const x of l) { const k = x.ekran + '/' + x.faz; (ekr[k] = ekr[k] || []).push(x); }
    for (const [k, v] of Object.entries(ekr)) console.log('   ', k, 'n=' + v.length, 'minFps=' + Math.min(...v.map(x => x.minFps)), 'hitchMAX=' + Math.max(...v.map(x => x.hitch)).toFixed(1), 'build=' + [...new Set(v.map(x => x.build))].join(','));
  };
  // ── 17.4 · TAKILMANIN ADRESİ (yalnız ÖLÇEN build'ler) ─────────────────────
  const olcen = okunan.filter(x => x.yuzeySay !== null);
  const takilan = olcen.filter(x => x.yuzeySay > 0);
  console.log('ÖLÇEN ÖRNEK', olcen.length, '/', okunan.length,
    '· bunların', takilan.length, "'inde takılma var",
    '(alan yok = 375 öncesi build; 0 = ölçüldü, takılma yok — İKİSİ AYRI ŞEY)');
  if (olcen.length) {
    const toplam = {};
    for (const x of olcen) {
      for (const a of x.adresler) {
        toplam[a.ad] = toplam[a.ad] || { ms: 0, n: 0, ornek: 0, enKotu: 0 };
        toplam[a.ad].ms += Number.isFinite(a.ms) ? a.ms : 0;
        toplam[a.ad].n += Number.isFinite(a.n) ? a.n : 0;
        toplam[a.ad].ornek++;
        toplam[a.ad].enKotu = Math.max(toplam[a.ad].enKotu, Number.isFinite(a.ms) ? a.ms : 0);
      }
    }
    const sirali = Object.entries(toplam).sort((a, b) => b[1].ms - a[1].ms);
    if (!sirali.length) console.log('   ADRES yok — ölçüldü ve hiçbir pencerede takılma olmadı.');
    for (const [ad, v] of sirali) {
      console.log('   ADRES', ad.padEnd(14), 'toplamMs=' + Math.round(v.ms),
        'takılma=' + v.n, 'örnek=' + v.ornek,
        'enKötüPencere=' + Math.round(v.enKotu) + 'ms',
        v.n ? 'ortMs=' + (v.ms / v.n).toFixed(1) : '');
    }
  }

  ozet('GEÇERLİ(Release+cihaz)', gecerli);
  ozet('BUGÜN-DEBUG', bugun.filter(x => x.dbg === '1'));
  ozet('BUGÜN-GEÇERLİ', bugun.filter(x => x.dbg !== '1' && x.sim !== '1'));
  await p.$disconnect();
})().catch(e => { console.error('HATA', String(e).slice(0, 200)); process.exit(1); });
