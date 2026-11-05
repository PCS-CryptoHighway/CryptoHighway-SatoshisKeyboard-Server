/* P10 ikili vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P10 · P10-PLAN-2026-11-05 §3 sözleşmesi.
 *
 * Veri: Binance spot 1d kamu kaydı (`data-api.binance.vision/api/v3/klines`, anahtarsız, uydurma yok). Pencere
 *   başına her coin için `endTime = pencereMs − 1`, `limit = NMAX` (pilot `daily()` :456-469 ile aynı istek).
 * Beklenen: pilotun KENDİ kodu başsız Chrome'da. Pilot betiği IIFE içinde (`window.__P10` yok), bu yüzden kaynaktan
 *   birebir çıkarılır: `pearson` :414 · `pencere` :421 · `aligned` :422 · `measure` :426 · `bandOf` :405 · `hit` :449 ·
 *   tur özeti `renderK5` :626-628 (hits · lazy · won · gap · sh) · grafik normalleştirmesi `drawChart` :526.
 *   Sabitler pilotun kendi satırlarından (:379-384). Kod değiştirilmeden boş sayfada değerlendirilir.
 * Ürün listesi (P10-PLAN §4 S2): A = BTC · ETH · SOL, B = ETH · SOL · JUP · PAXG (pilot B listesi değil).
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p10-vektor-uret.cjs   (SK_P10_BITIS_MS ile son pencere sabitlenebilir) */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P10-Y014-korelasyon.html'
const PILOT = path.join(PROJE, 'icerik/pilotlar', PIL_DOSYA)
const CIKTI = path.join(__dirname, '../vektorler/p10.json')
const REST = 'https://data-api.binance.vision/api/v3'
const A_SYMS = ['BTC', 'ETH', 'SOL']
const B_SYMS = ['ETH', 'SOL', 'JUP', 'PAXG']
const PENCERE_SAYISI = 7
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

const HTML = fs.readFileSync(PILOT, 'utf8')
const SATIRLAR = HTML.split('\n')
const satirNo = (bas) => {
  const i = SATIRLAR.findIndex((l) => l.startsWith(bas))
  if (i < 0) throw new Error('pilot satırı yok: ' + bas)
  return i + 1
}
function fonksiyon(ad) {
  const i = HTML.indexOf(`\nfunction ${ad}(`)
  if (i < 0) throw new Error('yok: ' + ad)
  let d = 0
  for (let k = HTML.indexOf('{', i); k < HTML.length; k++) {
    if (HTML[k] === '{') d++
    else if (HTML[k] === '}' && --d === 0) return { src: HTML.slice(i + 1, k + 1), satir: HTML.slice(0, i + 1).split('\n').length }
  }
  throw new Error('kapanmadı: ' + ad)
}
const tekSatir = (bas) => {
  const n = satirNo(bas)
  return { src: SATIRLAR[n - 1].replace(/\/\*.*?\*\//g, '').trim(), satir: n }
}
const icSatir = (bas) => {
  const i = SATIRLAR.findIndex((l) => l.trim().startsWith(bas))
  if (i < 0) throw new Error('pilot iç satırı yok: ' + bas)
  return { src: SATIRLAR[i].trim().replace(/\/\*.*?\*\//g, '').trim(), satir: i + 1 }
}
const KAYNAK = {
  sabitler: ['const DAY=', 'const WINS=', 'const NMAX=', 'const BAND=', 'const STEP=', 'const ROUND='].map(tekSatir),
  bandOf: tekSatir('const bandOf='),
  hit: tekSatir('const hit='),
  pearson: fonksiyon('pearson'),
  pencere: fonksiyon('pencere'),
  aligned: fonksiyon('aligned'),
  measure: fonksiyon('measure'),
  turOzeti: ['const hits=', 'const gap=', 'const sh='].map(icSatir),
  normal: icSatir('const A=d.a.map('),
}

const uclar = []
async function gunluk(coin, end) {
  const u = `${REST}/klines?symbol=${coin}USDT&interval=1d&endTime=${end - 1}&limit=120`
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'CryptoHighway-Server/Train-vektor' } })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      uclar.push(u)
      return (await r.json()).map((x) => [x[0], +x[4], x[6]])
    } catch (e) {
      if (i === 4) throw e
      await new Promise((z) => setTimeout(z, 2000))
    }
  }
}

;(async () => {
  const DAY = 86_400_000
  const simdi = Number(process.env.SK_P10_BITIS_MS || Date.now())
  const sonPencere = Math.floor(simdi / DAY) * DAY
  const pencereler = Array.from({ length: PENCERE_SAYISI }, (_, i) => sonPencere - (PENCERE_SAYISI - 1 - i) * DAY)
  const coinler = [...new Set([...A_SYMS, ...B_SYMS])]
  const seriler = {}
  for (const p of pencereler) for (const c of coinler) seriler[`${c}|${p}`] = await gunluk(c, p)

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const pg = await b.newPage()
  const hatalar = []
  pg.on('pageerror', (e) => hatalar.push(String(e)))
  await pg.goto('about:blank')
  const kod = [
    ...KAYNAK.sabitler.map((s) => s.src), KAYNAK.bandOf.src, 'const S={d:{}};', KAYNAK.hit.src,
    KAYNAK.pearson.src, KAYNAK.pencere.src, KAYNAK.aligned.src, KAYNAK.measure.src,
    `window.__olc=(id,a,b,end)=>{S.d[id]={a:pencere(a,end),b:pencere(b,end)};const g={id};const m=measure(g);const d=S.d[id];
      let seri=null;if(aligned(d)){${KAYNAK.normal.src};seri={a:A,b:B}}return {m,aligned:aligned(d),seri,bolge:m?bandOf(m.avg):null}};`,
    `window.__tur=(L)=>{${KAYNAK.turOzeti.map((s) => s.src).join('')};return {hits,lazy,won,gap,sh}};`,
    'window.__bant=(v)=>bandOf(v);',
  ].join('\n')
  await pg.addScriptTag({ content: kod })

  const nes = (s) => s.map(([t, c, T]) => ({ t, c, T }))
  const olcumler = []
  for (const p of pencereler) {
    for (const a of A_SYMS) for (const bb of B_SYMS) {
      if (a === bb) continue
      const sa = seriler[`${a}|${p}`], sb = seriler[`${bb}|${p}`]
      const r = await pg.evaluate((id, a, b, end) => window.__olc(id, a, b, end), `${a}-${bb}-${p}`, nes(sa), nes(sb), p)
      if (!r.aligned || !r.m) throw new Error(`hizasız gerçek seri: ${a}·${bb} @${p}`)
      olcumler.push({
        id: `${a}-${bb}-${p}`, a, b: bb, pencereMs: p,
        beklenen: { olcum: { r15: r.m.r[15], r30: r.m.r[30], r90: r.m.r[90], r120: r.m.r[120], ort: r.m.avg }, bolge: r.bolge, seriIlk: [r.seri.a[0], r.seri.b[0]], seriSon: [r.seri.a[119], r.seri.b[119]] },
      })
    }
  }
  // Hizasız vaka (gerçek kayıttan kesilmiş): son pencerede B serisinin 60. mumu düşürülür → pilot `aligned` false, ölçüm yok.
  const pS = pencereler[pencereler.length - 1]
  const kesik = seriler[`PAXG|${pS}`].filter((_, i) => i !== 59)
  const hz = await pg.evaluate((a, b, end) => window.__olc('hizasiz', a, b, end), nes(seriler[`BTC|${pS}`]), nes(kesik), pS)
  if (hz.aligned || hz.m) throw new Error('hizasız vaka ölçüldü')

  // Tur vakaları (pilot renderK5): son pencerede beş ölçüm; sürgü değeri `v` adım × STEP.
  const son = olcumler.filter((o) => o.pencereMs === pS)
  const sec = (a, b) => son.find((o) => o.a === a && o.b === b)
  const turKur = async (ad, secim) => {
    const L = secim.map(([a, b2, adim]) => { const o = sec(a, b2); return { a, b: b2, adim, v: +(adim * 0.05).toFixed(2), avg: o.beklenen.olcum.ort, r: { 15: o.beklenen.olcum.r15 } } })
    const ozet = await pg.evaluate((L) => window.__tur(L), L)
    const tahminBolge = await Promise.all(L.map((g) => pg.evaluate((v) => window.__bant(v), g.v)))
    return { ad, tahminler: L.map((g, i) => ({ a: g.a, b: g.b, tahminAdim: g.adim, tahmin: g.v, tahminBolge: tahminBolge[i], ort: g.avg })), beklenen: { isabet: ozet.hits, tembel: ozet.lazy, kazandi: ozet.won, ortFark: ozet.gap, kisaUzaklik: ozet.sh } }
  }
  const birlikteSecimi = [['BTC', 'ETH', 16], ['ETH', 'SOL', 16], ['BTC', 'SOL', 16], ['BTC', 'PAXG', 16], ['SOL', 'PAXG', 16]]
  const zon = (o) => o.beklenen.bolge
  const adimBolge = { T: 16, L: 0, O: -16 }
  const dogru = [['BTC', 'ETH'], ['ETH', 'SOL'], ['BTC', 'SOL'], ['BTC', 'PAXG'], ['SOL', 'PAXG']].map(([a, b2]) => [a, b2, adimBolge[zon(sec(a, b2))]])
  const ters = dogru.map(([a, b2, adim]) => [a, b2, adim === 16 ? 0 : 16])
  const turlar = [await turKur('hep-birlikte', birlikteSecimi), await turKur('hepsi-dogru', dogru), await turKur('hepsi-ters', ters)]
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const sayim = {}
  for (const o of olcumler) sayim[o.beklenen.bolge] = (sayim[o.beklenen.bolge] ?? 0) + 1
  const ph = []
  const yaz = (o) => JSON.stringify(o, (k, v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || typeof x === 'string') && v.some((x) => typeof x === 'number') ? (ph.push(JSON.stringify(v)), `@@${ph.length - 1}@@`) : v), 1).replace(/"@@(\d+)@@"/g, (_, i) => ph[+i]) + '\n'
  fs.writeFileSync(CIKTI, yaz({
    ad: 'P10 ikili (ALGI) vektörleri — pilot sayfasının kendi kodu, gerçek Binance 1d kapanışları',
    kalip: 'ikili',
    ders: 'P10',
    kavram: 'Y014',
    kaynakIzi: { dersSayilari: 'EP2RQY8R', turetilmis: 'EPFR14KA', mum: 'FKHRHFWR' },
    karar: 'P10-PLAN-2026-11-05 §3 sözleşmesi (ONAY, Onay 220) · KARAR 3 (dolum yok) · KARAR 10 (kural aynen) · KARAR 140 (VOID tahmin başına) · KARAR 148 (kazandi yalnız karnede)',
    pilot: {
      dosya: `icerik/pilotlar/${PIL_DOSYA}`,
      sha256: sha(PILOT),
      cagrilan: Object.fromEntries(Object.entries(KAYNAK).map(([k, v]) => [k, Array.isArray(v) ? v.map((s) => `satır ${s.satir}`) : `satır ${v.satir}`])),
      degisiklik: 'Pilot betiği IIFE içinde; saf fonksiyonlar ve sabit satırları kaynaktan birebir çıkarılıp boş sayfada başsız Chrome ile değerlendirildi (puppeteer-core, M0/domtest). Ağ yalnız Node tarafında.',
      sayfaHatalari: hatalar,
    },
    kaynak: { endpointler: uclar, pencereler },
    listeNotu: 'Ürün listesi A = BTC·ETH·SOL, B = ETH·SOL·JUP·PAXG (P10-PLAN §4 S2: ilan edilen kapsam). Pilot B listesi (XRP·DOGE·BNB) ürüne girmez.',
    mumBicimi: ['openTime', 'close', 'closeTime'],
    seriler,
    sayim,
    olcumler,
    hizasiz: { ad: 'son pencerede PAXG serisinin 60. mumu düşürüldü (gerçek kayıttan kesilmiş)', a: 'BTC', b: 'PAXG', pencereMs: pS, beklenen: { hizali: hz.aligned, olcum: null } },
    turlar,
  }))
  console.log(`p10 vektörü: ${olcumler.length} ölçüm ${JSON.stringify(sayim)} · tur ${turlar.map((t) => `${t.ad}:${t.beklenen.isabet}/${t.beklenen.tembel}/${t.beklenen.kazandi}`).join(' ')} → ${path.relative(process.cwd(), CIKTI)}`)
})().catch((e) => { console.error(e); process.exit(1) })
