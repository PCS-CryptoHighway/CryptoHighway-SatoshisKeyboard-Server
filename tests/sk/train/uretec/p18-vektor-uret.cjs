/* P18 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P18 · P18-PLAN-2026-11-06 d1 §3 · K4 (E4).
 *
 * Kalıp `akis`. Vektör KLINE'dan saklanır (her zaman yeniden üretilebilir; d1 E4): her vaka penceresi için
 *   15m kline (W'nin kendisi + ATR dilimi) ve W'nin 1m kline'ları, ondalık DİZGİ olarak (Binance alan 1–5 · 9 · 8).
 * Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da. `window.P18` yalnız watr · readOf dışa açar; atrFor ·
 *   holes · mstate · series · measureWin · lazy · sentence IIFE içinde → kaynaktan KELİMESİ KELİMESİNE kesilip
 *   aynı sayfada koşulur (kesit satırları + sha vektörde). Sayfanın ağı kapalı (WebSocket boş, http iptal).
 * Ürün ölçüsü (`akisOlc`, plan §3 «Ölçü»): 15m kline W → o, c, v, tb; alinan = tb, satilan = v − tb;
 *   dX = (alinan − satilan)/(alinan + satilan) (pilot measureWin işlem sırası: d = buy − sell, v = buy + sell);
 *   pX = (c − o)/ATR; ATR = pilot atrFor (son ATR_LOOK kapanmış 15m, ardışık, son mum W − WIN_MS; değilse null).
 *   Ölçü yok: v = 0 (pilot H:498 `o == null`; d1 K3) · 1m dizisi 15'ten az · ATR null. Okuma = pilot readOf.
 *   Şerit: 1m başına adım = alinan_i − satilan_i, birikimli, pencere başında 0 (pilot series ile aynı işlem).
 * Çapraz sınama: aynı pencerenin 1m kline'ları pilotun dakika kovası olarak (`m.b`, işlem yoksa kova yok) pilot
 *   measureWin'e verilir → pilot okuması ürün okumasıyla aynı mı; ondalık toplam (BigInt) 1m ↔ 15m kesin eşit mi.
 * Piyasa okumaları (S7): her sembolde son PIYASA_PENCERESI kapanmış 15m pencere, ürün ölçüsüyle; ölçü yok → kesik.
 * Tembel ölçüt / cümle: piyasa okumalarından gerçek 6'lık diziler (eşitlik sırası H → A → D → B; kazandi katı
 *   sınırı); seçimler girdi (oyuncu), ölçü gerçek. Pilot lazy + sentence EN ve TR.
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p18-vektor-uret.cjs */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P18-T095-birikimli-fark.html'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const DERS = path.join(__dirname, '../../../../src/content/sk/train/dersler/p18.json')
const CIKTI = path.join(__dirname, '../vektorler/p18.json')
const REST = 'https://data-api.binance.vision/api/v3'
const W15 = 900_000
const W1 = 60_000
const PIYASA_SON_W = Date.parse('2026-11-06T17:45:00Z') // son kapanmış pencere (kapanış 18:00 UTC)
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const t = (s) => Date.parse(s)

// Gerçek pencere anları (açılış, UTC). `beklenen` yalnız seçimin nedeni; etiket ölçülen sonuçtan gelir.
// Okuma vakaları: üç sembolde 2026-11-06'nın son pencereleri, (okuma, itiş yönü, fiyat yönü) bileşiminin en yenisi
// (aggTrades kıyası ≤ 729 gün içinde — kaynak izi).
const OKUMA = {
  BTCUSDT: { 'H++': '17:45', 'H--': '14:00', 'A+0': '17:15', 'A-0': '09:30', 'D+-': '16:30', 'D-+': '15:00', 'B0+': '14:30', 'B0-': '17:30', B00: '12:00' },
  ETHUSDT: { 'H++': '17:45', 'H--': '17:30', 'A+0': '10:30', 'A-0': '13:00', 'D+-': '16:00', 'D-+': '14:15', 'B0+': '15:45', 'B0-': '15:15', B00: '17:15' },
  SOLUSDT: { 'H++': '16:15', 'H--': '17:30', 'A+0': '17:00', 'A-0': '15:00', 'D+-': '16:30', 'D-+': '11:15', 'B0+': '17:45', 'B0-': '17:15', B00: '14:45' },
}
const ANLAR = []
for (const [sym, o] of Object.entries(OKUMA))
  for (const [k, hm] of Object.entries(o)) ANLAR.push({ id: `okuma-${k}-${sym.slice(0, 3).toLowerCase()}`, sym, t: t(`2026-11-06T${hm}:00Z`), beklenen: `okuma ${k[0]}, itiş ${k[1]}, fiyat ${k[2]}`, grup: 'okuma' })
ANLAR.push(
  // Eşik sınırları. |dX| = 0,10 tam ondalık eşitliği (20·tb = 11·v ya da 9·v) üç sembolün bütün 15m kaydında YOK
  // → ölçülemedi; en yakın komşular (fiyat itişin dışında: bant kararı yalnız itişe bağlı).
  { id: 'dx-esik-alti-btc', sym: 'BTCUSDT', t: t('2021-11-19T16:15:00Z'), beklenen: 'dX −0,0999986, fiyat −0,54 → itiş yok (DENGE)', grup: 'esik' },
  { id: 'dx-esik-ustu-btc', sym: 'BTCUSDT', t: t('2021-09-11T05:00:00Z'), beklenen: 'dX −0,1000009, fiyat −0,55 → itiş (UYUM)', grup: 'esik' },
  { id: 'dx-esik-alti-eth', sym: 'ETHUSDT', t: t('2021-07-24T22:00:00Z'), beklenen: 'dX −0,0999963 → itiş yok', grup: 'esik' },
  { id: 'dx-esik-ustu-eth', sym: 'ETHUSDT', t: t('2025-02-19T11:30:00Z'), beklenen: 'dX −0,1000011 → itiş', grup: 'esik' },
  { id: 'dx-esik-alti-sol', sym: 'SOLUSDT', t: t('2022-08-01T17:30:00Z'), beklenen: 'dX −0,0999965 → itiş yok', grup: 'esik' },
  { id: 'dx-esik-ustu-sol', sym: 'SOLUSDT', t: t('2023-12-09T23:30:00Z'), beklenen: 'dX −0,1000011 → itiş', grup: 'esik' },
  // |pX| = 0,30: ATR float olduğu için tam eşitlik gerçek veride yok → ölçülemedi; itişli en yakın komşular.
  { id: 'px-esik-alti-btc', sym: 'BTCUSDT', t: t('2018-11-11T16:00:00Z'), beklenen: 'pX 0,2999888, itiş − → AYRIŞMA değil, EMİLİM', grup: 'esik' },
  { id: 'px-esik-ustu-btc', sym: 'BTCUSDT', t: t('2025-07-25T09:00:00Z'), beklenen: 'pX 0,3000016, itiş − → AYRIŞMA', grup: 'esik' },
  { id: 'px-esik-alti-eth', sym: 'ETHUSDT', t: t('2023-01-15T01:45:00Z'), beklenen: 'pX 0,2999753, itiş + → EMİLİM', grup: 'esik' },
  { id: 'px-esik-ustu-eth', sym: 'ETHUSDT', t: t('2024-01-20T13:15:00Z'), beklenen: 'pX −0,3000032, itiş − → UYUM', grup: 'esik' },
  { id: 'px-esik-alti-sol', sym: 'SOLUSDT', t: t('2021-08-21T21:00:00Z'), beklenen: 'pX 0,2999883, itiş + → EMİLİM', grup: 'esik' },
  { id: 'px-esik-ustu-sol', sym: 'SOLUSDT', t: t('2023-06-22T15:15:00Z'), beklenen: 'pX −0,3000008, itiş − → UYUM', grup: 'esik' },
  // dX = tam 0 (2·tb = v ondalık): itiş yok → DENGE.
  { id: 'dx-tam-sifir-btc', sym: 'BTCUSDT', t: t('2024-01-27T08:30:00Z'), beklenen: 'v 206,6585 · tb 103,32925 → dX 0', grup: 'esik' },
  // v = 0 (d1 K3): borsa bakımı 2023-03-24, kline var hacim 0 → ölçü yok (pilot H:498).
  { id: 'v0-btc', sym: 'BTCUSDT', t: t('2023-03-24T11:30:00Z'), beklenen: 'v 0 · 15 adet 1m (hepsi v 0) → ölçü yok', grup: 'v0' },
  { id: 'v0-eth', sym: 'ETHUSDT', t: t('2023-03-24T11:30:00Z'), beklenen: 'v 0 → ölçü yok', grup: 'v0' },
  { id: 'v0-sol', sym: 'SOLUSDT', t: t('2023-03-24T11:30:00Z'), beklenen: 'v 0 → ölçü yok', grup: 'v0' },
  // 1m dizisi eksik (gerçek bakım/kesinti penceresi).
  { id: 'bir-dk-eksik-v0', sym: 'BTCUSDT', t: t('2023-03-24T12:30:00Z'), beklenen: '15m v 0 · 1m yalnız 10 → ölçü yok', grup: 'bir-dk' },
  { id: 'bir-dk-eksik-hacimli', sym: 'BTCUSDT', t: t('2021-04-25T04:00:00Z'), beklenen: '15m v > 0 · 1m yalnız 1 → ölçü yok', grup: 'bir-dk' },
  { id: 'bir-dk-eksik-hacimli-2', sym: 'BTCUSDT', t: t('2020-12-21T13:45:00Z'), beklenen: '15m v > 0 · 1m yalnız 3 → ölçü yok', grup: 'bir-dk' },
  { id: 'bir-dk-islemsiz-dakika', sym: 'BTCUSDT', t: t('2023-03-24T11:15:00Z'), beklenen: '15 adet 1m, ikisi v 0 (bakım başı) → ölçü var, şeritte düz adım', grup: 'bir-dk' },
  // ATR dilimi delikli: 2023-03-24 12:45–13:45 kayıt yok (5 mum).
  { id: 'atr-delik-ilk', sym: 'BTCUSDT', t: t('2023-03-24T14:00:00Z'), beklenen: 'boşluktan sonraki ilk pencere → ATR null', grup: 'atr' },
  { id: 'atr-delik-son', sym: 'BTCUSDT', t: t('2023-03-24T14:00:00Z') + 99 * W15, beklenen: 'dilimi boşluğu hâlâ içeren son pencere → ATR null', grup: 'atr' },
  { id: 'atr-delik-sonrasi', sym: 'BTCUSDT', t: t('2023-03-24T14:00:00Z') + 100 * W15, beklenen: 'dilimi boşluğu içermeyen ilk pencere → ölçü var', grup: 'atr' },
  // ATR penceresi 100 ↔ 500 (mutant): okuma değişir.
  { id: 'atr500-btc', sym: 'BTCUSDT', t: t('2025-07-25T09:00:00Z'), beklenen: '100 mumla AYRIŞMA, 500 mumla EMİLİM', grup: 'atr500' },
  { id: 'atr500-eth', sym: 'ETHUSDT', t: t('2025-12-13T22:15:00Z'), beklenen: '100 mumla UYUM, 500 mumla EMİLİM', grup: 'atr500' },
  { id: 'atr500-sol', sym: 'SOLUSDT', t: t('2026-01-04T23:30:00Z'), beklenen: '100 mumla EMİLİM, 500 mumla AYRIŞMA', grup: 'atr500' },
)

const cekilenler = []
async function getJSON(u) {
  for (let d = 0; d < 6; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json() } catch (e) { if (d === 5) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
/** [bas, bit] açılış aralığındaki kline'lar, borsanın kaydettiği kadar (boşluk doldurulmaz); ondalık dizgi korunur. */
async function mumlar(sym, iv, ms, bas, bit) {
  const out = []
  let s = bas
  while (s <= bit) {
    const u = `${REST}/klines?symbol=${sym}&interval=${iv}&startTime=${s}&endTime=${bit + ms - 1}&limit=1000`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (!a.length) break
    for (const k of a) if (k[0] <= bit) out.push([k[0], k[1], k[2], k[3], k[4], k[5], k[9], k[8]])
    s = a[a.length - 1][0] + 1
    if (a.length < 1000) break
  }
  return out
}
function istekOzeti(uclar) {
  const g = {}
  for (const u of uclar) {
    const x = new URL(u)
    const k = [x.origin + x.pathname, x.searchParams.get('symbol'), x.searchParams.get('interval') || '-'].join(' ')
    g[k] = (g[k] || 0) + 1
  }
  return Object.entries(g).map(([k, n]) => { const [uc, sembol, aralik] = k.split(' '); return { uc, sembol, aralik, istek: n } })
}
// Ondalık dizgi → 1e8 ölçekli BigInt (Binance spot 8 ondalık).
const big = (s) => { const [a, b = ''] = s.split('.'); return BigInt(a + (b + '00000000').slice(0, 8)) }

/** Pilot kaynağından adı verilen bildirimi kelimesi kelimesine keser (function: süslü parantez eşleşmesi; const: satır). */
function kes(html, ad) {
  const satirlar = html.split('\n')
  const fi = satirlar.findIndex((s) => s.startsWith(`function ${ad}(`))
  if (fi >= 0) {
    let derinlik = 0, j = fi, basladi = false
    for (; j < satirlar.length; j++) {
      for (const ch of satirlar[j]) { if (ch === '{') { derinlik++; basladi = true } else if (ch === '}') derinlik-- }
      if (basladi && derinlik === 0) break
    }
    return { ad, bas: fi + 1, son: j + 1, metin: satirlar.slice(fi, j + 1).join('\n') }
  }
  const ci = satirlar.findIndex((s) => s.startsWith(`const ${ad}=`))
  if (ci < 0) throw new Error('pilotta yok: ' + ad)
  return { ad, bas: ci + 1, son: ci + 1, metin: satirlar[ci] }
}
const KESILEN = ['watr', 'atrFor', 'holes', 'mstate', 'series', 'measureWin', 'readOf', 'scored', 'hit', 'lazy', 'sentence', 'RL', 'rL', 'rI', 't', 'READS']

;(async () => {
  const ders = JSON.parse(fs.readFileSync(DERS, 'utf8'))
  const S = (k) => ders.sabitler[k].deger
  const html = fs.readFileSync(path.join(PIL, PIL_DOSYA), 'utf8')
  // Ders sabitleri = pilot sabitleri (tek kaynak; sapma vektörü durdurur).
  const c1 = html.match(/const WIN_MS=15\*60000, MIN_MS=60000;/)
  const c2 = html.match(/const ATR_N=(\d+);/), c3 = html.match(/const ATR_LOOK=(\d+);/), c4 = html.match(/const D_FLAT=([\d.]+);/), c5 = html.match(/const P_FLAT=([\d.]+);/)
  const c6 = html.match(/const CALL_S=(\d+), ROUND=(\d+),/)
  const c7 = html.match(/const TRY_MAX=(\d+), RETRY_MS=([\de.*]+), TRY_MS=([\de.*]+), DUE_MS=([\de.*]+),/)
  const c8 = (html.match(/const SYMS=\[([^\]]+)\]/) || [])[1].replace(/'/g, '')
  const c9 = (html.match(/const READS=\[([^\]]+)\]/) || [])[1].replace(/'/g, '')
  const ifade = (s) => s.split('*').reduce((a, x) => a * Number(x), 1)
  if (!c1 || !c2 || !c3 || !c4 || !c5 || !c6 || !c7) throw new Error('pilot sabit satırı bulunamadı')
  const esit = [['WIN_MS', S('WIN_MS'), 15 * 60000], ['ATR_N', S('ATR_N'), +c2[1]], ['ATR_LOOK', S('ATR_LOOK'), +c3[1]], ['D_FLAT', S('D_FLAT'), +c4[1]],
    ['P_FLAT', S('P_FLAT'), +c5[1]], ['CALL_S', S('CALL_S'), +c6[1]], ['ROUND', S('ROUND'), +c6[2]], ['TRY_MAX', S('TRY_MAX'), +c7[1]],
    ['RETRY_MS', S('RETRY_MS'), ifade(c7[2])], ['TRY_MS', S('TRY_MS'), ifade(c7[3])], ['DUE_MS', S('DUE_MS'), ifade(c7[4])],
    ['SYMS', S('SYMS'), c8], ['READS', S('READS'), c9], ['TEMBEL_SIRASI', S('TEMBEL_SIRASI'), c9]]
  for (const [ad, a, c] of esit) if (a !== c) throw new Error(`ders sabiti ≠ pilot: ${ad} ${a} ${c}`)
  if (S('IV') !== '15m' || S('IV1') !== '1m') throw new Error('IV/IV1')
  const ATR_LOOK = S('ATR_LOOK')

  const kesitler = KESILEN.map((ad) => kes(html, ad))
  const kaynak = kesitler.map((k) => k.metin).join('\n')

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + path.join(PIL, PIL_DOSYA), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  const pil = await p.evaluate(() => ({ WIN_MS: P18.WIN_MS, D_FLAT: P18.D_FLAT, P_FLAT: P18.P_FLAT, ATR_LOOK: P18.ATR_LOOK }))
  for (const k of Object.keys(pil)) if (pil[k] !== S(k)) throw new Error('window.P18 ≠ ders: ' + k)
  // Kesilen fonksiyonlar pilotun kendi sabitleriyle ayrı bir kapsamda (pilot IIFE'sinin aynası) kurulur.
  const kur = `window.__K18=(function(){const WIN_MS=${S('WIN_MS')},MIN_MS=60000,ATR_N=${S('ATR_N')},ATR_LOOK=${ATR_LOOK},D_FLAT=${S('D_FLAT')},P_FLAT=${S('P_FLAT')},ROUND=${S('ROUND')};\n${kaynak}\nreturn {watr,atrFor,measureWin,readOf,lazy,sentence,series}})();`
  await p.addScriptTag({ content: kur })
  const yok = await p.evaluate(() => typeof window.__K18.measureWin !== 'function')
  if (yok) throw new Error('kesit kurulamadı')
  // Kesilen readOf ve watr, sayfanın dışa açtığı window.P18 ile aynı mı (kesit doğruluğu).
  const ayni = await p.evaluate(() => {
    const r = []
    for (const [px, dx] of [[0.3, 0.1], [-0.3, -0.1], [0.2999, 0.5], [0.5, -0.0999], [0, 0], [-0.5, 0.2]]) r.push(P18.readOf(px, dx) === __K18.readOf(px, dx))
    return r.every(Boolean)
  })
  if (!ayni) throw new Error('kesit readOf ≠ window.P18.readOf')

  // ── vaka pencereleri ──
  const vakalar = []
  for (const a of ANLAR) {
    const look = a.grup === 'atr500' ? 500 : ATR_LOOK
    const k15 = await mumlar(a.sym, '15m', W15, a.t - look * W15, a.t)
    const k1 = await mumlar(a.sym, '1m', W1, a.t, a.t + W15 - W1)
    const w = k15.find((k) => k[0] === a.t)
    if (!w) throw new Error('pencere kline yok: ' + a.id)
    const onceki = k15.filter((k) => k[0] < a.t)
    const sonuc = await p.evaluate((onceki, w, k1, W, look) => {
      const K = window.__K18
      const ob = (k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4] })
      const atr = K.atrFor({ k15: onceki.map(ob) }, W)
      // ATR 500 karşılaştırması (yalnız atr500 vakası): aynı pilot watr, 500 mumluk dilim (mutant).
      let atr500 = null
      if (look === 500) { const d = onceki.slice(-500); let ok = d.length === 500 && d[d.length - 1][0] === W - 900000; for (let i = 1; ok && i < d.length; i++) if (d[i][0] - d[i - 1][0] !== 900000) ok = false; atr500 = ok ? K.watr(d.map(ob)) : null }
      // Ürün ölçüsü (15m kline).
      const v = +w[5], tb = +w[6]
      let urun = null, neden = null
      if (!(v > 0)) neden = 'v0'
      else if (k1.length < 15) neden = 'bir-dk-eksik'
      else if (atr == null) neden = 'atr-yok'
      else {
        const alinan = tb, satilan = v - tb
        const dX = (alinan - satilan) / (alinan + satilan), pX = (+w[4] - +w[1]) / atr
        let cum = 0
        const serit = k1.map((m) => { const al = +m[6], sa = +m[5] - +m[6]; cum += al - sa; return [m[0], cum] })
        urun = { o: +w[1], c: +w[4], v, alinan, satilan, atr, dX, pX, okuma: K.readOf(pX, dX), serit,
          bant: { fiyatAlt: +w[1] - 0.3 * atr, fiyatUst: +w[1] + 0.3 * atr, fark: 0.1 * v } }
      }
      // Pilot çapraz sınaması: 1m kline'lar dakika kovası (işlem yoksa kova yok, pilot ingest gibi).
      const bkova = new Map()
      k1.forEach((m, i) => { if (+m[7] > 0) bkova.set(m[0], { t: m[0], oA: 2 * i, o: +m[1], cA: 2 * i + 1, c: +m[4], h: +m[2], l: +m[3], buy: +m[6], sell: +m[5] - +m[6], n: +m[7] }) })
      const pm = { b: bkova, iv: [{ a0: 0, a1: 1e9, T0: W, T1: W + 900000 }], startT: W, lostA: new Set() }
      let pilot = null
      if (atr != null) { const x = K.measureWin(pm, W, atr); pilot = x ? { o: x.o, c: x.c, buy: x.buy, sell: x.sell, v: x.v, dX: x.dX, pX: x.pX, okuma: x.read, ser: x.ser.map((s) => [s.t, s.cum]) } : null }
      return { atr, atr500, okuma500: atr500 != null && urun ? K.readOf((+w[4] - +w[1]) / atr500, urun.dX) : null, urun, neden, pilot }
    }, onceki, w, k1, a.t, look)
    // Ondalık kesin eşitlik (K3'ün kline içi yarısı): 1m toplamı = 15m; açılış/kapanış uçları.
    const ondalik = k1.length === 15
      ? { v: k1.reduce((s, m) => s + big(m[5]), 0n) === big(w[5]), tb: k1.reduce((s, m) => s + big(m[6]), 0n) === big(w[6]), o: k1[0][1] === w[1], c: k1[14][4] === w[4] }
      : null
    vakalar.push({ id: a.id, grup: a.grup, sym: a.sym, W: a.t, beklenen: a.beklenen, atrDilimi: look,
      k15: onceki.map((k) => [k[0], k[2], k[3], k[4]]), pencere: w, k1, ...sonuc, ondalik })
    process.stdout.write('.')
  }
  console.log('')

  // ── piyasa okumaları (S7): son PIYASA_PENCERESI kapanmış pencere × 3 sembol ──
  const PP = S('PIYASA_PENCERESI')
  const piyasa = {}
  for (const sym of S('SYMS').split(',')) {
    const bas = PIYASA_SON_W - (PP - 1) * W15
    const k = await mumlar(sym, '15m', W15, bas - ATR_LOOK * W15, PIYASA_SON_W)
    piyasa[sym] = await p.evaluate((k, bas, son, PP) => {
      const K = window.__K18, by = new Map(k.map((x) => [x[0], x]))
      const ob = (x) => ({ t: x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4] })
      const out = []
      for (let W = bas; W <= son; W += 900000) {
        const w = by.get(W)
        if (!w || !(+w[5] > 0)) { out.push([W, null]); continue }
        const atr = K.atrFor({ k15: k.filter((x) => x[0] < W).map(ob) }, W)
        if (atr == null) { out.push([W, null]); continue }
        const v = +w[5], tb = +w[6], al = tb, sa = v - tb, dX = (al - sa) / (al + sa), pX = (+w[4] - +w[1]) / atr
        out.push([W, K.readOf(pX, dX), dX, pX])
      }
      return out
    }, k, bas, PIYASA_SON_W, PP)
    piyasa[sym + '_k15'] = k
  }

  // ── tembel ölçüt + cümle: piyasa okumalarından gerçek 6'lık diziler ──
  const READS = S('READS').split(',')
  const sayim = (l) => Object.fromEntries(READS.map((r) => [r, l.filter((x) => x[1] === r).length]))
  const ARANAN = [
    { id: 'esitlik-H-A', kosul: (n) => n.H === n.A && n.H > n.D && n.H > n.B, beklenen: 'UYUM = EMİLİM en çok → UYUM' },
    { id: 'esitlik-A-D', kosul: (n) => n.A === n.D && n.A > n.H && n.A > n.B, beklenen: 'EMİLİM = AYRIŞMA en çok → EMİLİM' },
    { id: 'esitlik-D-B', kosul: (n) => n.D === n.B && n.D > n.H && n.D > n.A, beklenen: 'AYRIŞMA = DENGE en çok → AYRIŞMA' },
    { id: 'esitlik-H-B', kosul: (n) => n.H === n.B && n.H > n.A && n.H > n.D, beklenen: 'UYUM = DENGE en çok → UYUM' },
    { id: 'esitlik-A-B', kosul: (n) => n.A === n.B && n.A > n.H && n.A > n.D, beklenen: 'EMİLİM = DENGE en çok → EMİLİM' },
    { id: 'tek-B', kosul: (n) => n.B > n.H && n.B > n.A && n.B > n.D, beklenen: 'DENGE tek başına en çok' },
  ]
  const diziler = []
  for (const sym of S('SYMS').split(',')) {
    const l = piyasa[sym]
    for (let i = l.length - 6; i >= 0; i--) {
      const d = l.slice(i, i + 6)
      if (d.some((x) => x[1] == null)) continue
      diziler.push({ sym, d })
    }
  }
  const turlar = []
  const olculemedi = []
  for (const ar of ARANAN) {
    const bul = diziler.find((x) => ar.kosul(sayim(x.d)))
    if (!bul) { olculemedi.push('tembel ' + ar.id + ': son ' + PP + ' pencerede gerçek dizi yok'); continue }
    // Seçimler (oyuncu girdisi): tembel isabetine EŞİT (kazandi false), bir FAZLA (true), bir EKSİK (false).
    const gercek = bul.d.map((x) => x[1])
    const n = sayim(bul.d), tembel = READS.reduce((a, r) => (n[r] > n[a] ? r : a), 'H'), th = n[tembel]
    const secimUret = (hedef) => {
      // İlk `hedef` pencerede doğru okuma, kalanlarda yanlış (gerçek okumanın READS sırasında bir sonrakisi).
      return gercek.map((r, i) => (i < hedef ? r : READS[(READS.indexOf(r) + 1) % READS.length]))
    }
    for (const [ek, hedef] of [['esit', th], ['ustu', th + 1], ['alti', th - 1]]) {
      if (hedef < 0 || hedef > 6) continue
      turlar.push({ id: ar.id + '-' + ek, beklenen: ar.beklenen, sym: bul.sym, pencereler: bul.d.map((x) => x[0]), okumalar: gercek, secimler: secimUret(hedef) })
    }
  }
  for (const tr of turlar) {
    const r = await p.evaluate((tr) => {
      const K = window.__K18
      const list = tr.okumalar.map((o, i) => ({ done: true, meas: { read: o }, choice: tr.secimler[i] }))
      const lz = K.lazy(list)
      const h = list.filter((e) => e.choice === e.meas.read).length
      CK.setLang('en'); const en = K.sentence(list)
      CK.setLang('tr'); const tr2 = K.sentence(list)
      CK.setLang('en')
      return { tembel: lz, isabet: h, kazandi: !!lz && h > lz.hits, cumle: { en, tr: tr2 } }
    }, tr)
    Object.assign(tr, r)
  }

  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  // Ölçülemeyenler (vakada bulunamayan sınırlar).
  olculemedi.unshift(
    '|dX| = 0,10 tam ondalık eşitliği (20·tb = 11·v ya da 9·v): üç sembolün borsadaki bütün 15m kaydında yok (BTC 322.819 · ETH 322.819 · SOL 218.642 mum, → 2026-11-06 17:45) → en yakın komşular',
    '|pX| = 0,30 tam eşitliği: ATR float; gerçek veride yok → en yakın komşular',
    '15m hacimli ve 1m dizisi eksik pencerede pilotun aggTrades okuması: borsa aggTrades\'i ~730 günden eskisini tutmuyor (2021/2020 vakaları) → yalnız kline',
  )
  const vektor = {
    ders: 'P18',
    kalip: 'akis',
    uretim: { tarih: new Date().toISOString().slice(0, 10), pilot: PIL_DOSYA, pilotSha256: sha(path.join(PIL, PIL_DOSYA)), dersSha256: sha(DERS),
      kesitler: kesitler.map((k) => ({ ad: k.ad, satir: k.bas === k.son ? String(k.bas) : `${k.bas}-${k.son}` })),
      kaynak: 'Binance spot kline (data-api.binance.vision/api/v3/klines; alan 0–5, 8 işlem sayısı, 9 taker alış; ondalık dizgi)', istekler: istekOzeti(cekilenler) },
    formul: {
      olcu: 'alinan = +tb; satilan = +v − +tb; dX = (alinan − satilan)/(alinan + satilan); pX = (+c − +o)/ATR; okuma = readOf(pX, dX)',
      atr: 'pilot atrFor: W öncesi son ATR_LOOK kapanmış 15m, son mum W − WIN_MS, ardışık; Wilder(ATR_N) pilot watr',
      olcuYok: 'v = 0 (önce) · 1m < 15 · ATR null',
      serit: '1m başına alinan_i − satilan_i birikimli, pencere başında 0',
      bant: 'fiyat o ± P_FLAT·ATR · fark ±D_FLAT·v (pilot bandOf)',
      tembel: 'pilot lazy: sayılan kartlarda en sık ölçülen okuma, eşitlik READS sırası; kazandi = isabet > tembel.hits',
    },
    sabitler: Object.fromEntries(Object.entries(ders.sabitler).map(([k, v]) => [k, v.deger])),
    olculemedi,
    vakalar,
    piyasa: Object.fromEntries(S('SYMS').split(',').map((s) => [s, piyasa[s]])),
    piyasaKline: Object.fromEntries(S('SYMS').split(',').map((s) => [s, piyasa[s + '_k15'].map((k) => [k[0], k[1], k[2], k[3], k[4], k[5], k[6]])])),
    turlar,
  }
  fs.writeFileSync(CIKTI, JSON.stringify(vektor, null, 0).replace(/\},\{"id"/g, '},\n{"id"') + '\n')
  const ozet = {}
  for (const v of vakalar) ozet[v.id] = v.urun ? v.urun.okuma + (v.pilot && v.pilot.okuma !== v.urun.okuma ? '≠pilot' + v.pilot.okuma : '') + (v.okuma500 ? '/500:' + v.okuma500 : '') : 'yok:' + v.neden
  console.log(JSON.stringify(ozet))
  console.log('turlar', turlar.map((x) => x.id + ' ' + x.tembel.read + x.tembel.hits + ' h' + x.isabet + ' ' + x.kazandi).join(' | '))
  console.log('ondalik', vakalar.filter((v) => v.ondalik).map((v) => v.id + (Object.values(v.ondalik).every(Boolean) ? '' : ' ✗' + JSON.stringify(v.ondalik))).filter((s) => s.includes('✗')).join(' | ') || 'hepsi eşit')
  console.log('olculemedi', olculemedi.length, 'istek', cekilenler.length, 'boyut', fs.statSync(CIKTI).size)
})().catch((e) => { console.error(e); process.exit(1) })
