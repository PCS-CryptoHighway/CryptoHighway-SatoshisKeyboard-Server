/* P16 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P16 · P16-PLAN-2026-11-06 d1 §3 sözleşmesi.
 *
 * Kalıp `itki`. Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da (`window.P16` :504 → watr · measure ·
 *   isImpulse · classify · lazy). Sayfanın ağı kapalıdır (WebSocket boş, http isteği iptal) → pilot OFFLINE kalır,
 *   yalnız saf fonksiyonlar çağrılır.
 * Veri: Binance spot 15m kamu kaydı (`data-api.binance.vision/api/v3/klines`, anahtarsız, uydurma yok).
 * Vakalar aşağıdaki ANLAR'dır: her biri gerçek bir kapanmış mum; zamanlar C-P16 taramasıyla bulundu (üç sembolün
 *   borsadaki bütün 15m kaydı, pilot formülü). Vaka etiketi ölçülen sonuçtan okunur; bulunamayan «ölçülemedi».
 *   Pencere: itki mumundan önceki ATR_LOOK mum + itki + sonraki M mum; `atr500` vakalarında önceki 500 mum (K3 a:
 *   Wilder tohumu pencereye bağlı → 100 ile 500 mumluk ATR itki kümesini değiştirir mi, değeri bayt bayt).
 * Piyasa yolları (S9 / d1 E2): her sembolde son PIYASA_PENCERESI kapanmış mum, pilot `recalc` döngüsüyle
 *   (her i ≥ max(ATR_LOOK, VOL_N): measure → isImpulse → classify); yol penceresi dolmayan «bekleyen» (yol null).
 * Tembel ölçüt: piyasa yollarından gerçek 6'lık diziler; eşitlik vakası (DOGRUDAN → GERI_TEST → DINLENME →
 *   BASARISIZ sırası) aynı kayıtta aranır.
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p16-vektor-uret.cjs */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P16-T106-itki-dort-yol.html'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const DERS = path.join(__dirname, '../../../../src/content/sk/train/dersler/p16.json')
const CIKTI = path.join(__dirname, '../vektorler/p16.json')
const REST = 'https://data-api.binance.vision/api/v3'
const IV_MS = 900_000
const PIYASA_BITIS = Date.parse('2026-11-05T15:15:00Z') // son kapanmış mum 2026-11-05 15:00 UTC (üç sembolde itki → yolu bekleyen; K7)
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const t = (s) => Date.parse(s)

// Gerçek mum anları (açılış zamanı, UTC). `beklenen` yalnız seçimin nedeni; etiket ölçülen sonuçtan gelir.
const ANLAR = [
  { id: 'yukari-dogrudan', sym: 'BTCUSDT', t: t('2026-11-01T08:30:00Z'), beklenen: 'yukarı itki, j=1 uzak uç' },
  { id: 'yukari-geri-test', sym: 'ETHUSDT', t: t('2026-11-04T05:30:00Z'), beklenen: 'yukarı itki, gövdeye dönüş sonra devam' },
  { id: 'yukari-dinlenme', sym: 'SOLUSDT', t: t('2026-10-18T22:00:00Z'), beklenen: 'yukarı itki, gövdeye dönmeden bekleyip devam' },
  { id: 'yukari-basarisiz', sym: 'BTCUSDT', t: t('2026-11-04T00:45:00Z'), beklenen: 'yukarı itki, önce dibin altı' },
  { id: 'yukari-kararsiz', sym: 'ETHUSDT', t: t('2026-11-01T01:30:00Z'), beklenen: 'yukarı itki, 12 mumda yol yok' },
  { id: 'asagi-dogrudan', sym: 'SOLUSDT', t: t('2026-11-05T14:45:00Z'), beklenen: 'aşağı itki, j=1 uzak uç' },
  { id: 'asagi-geri-test', sym: 'BTCUSDT', t: t('2026-11-05T14:00:00Z'), beklenen: 'aşağı itki, gövdeye dönüş sonra devam' },
  { id: 'asagi-dinlenme', sym: 'ETHUSDT', t: t('2026-11-03T23:45:00Z'), beklenen: 'aşağı itki, bekleyip devam' },
  { id: 'asagi-basarisiz', sym: 'SOLUSDT', t: t('2026-10-30T14:00:00Z'), beklenen: 'aşağı itki, önce tepenin üstü' },
  { id: 'asagi-kararsiz', sym: 'BTCUSDT', t: t('2026-10-26T01:30:00Z'), beklenen: 'aşağı itki, 12 mumda yol yok' },
  // Eşik sınırları: aralık/ATR = 1,5 ve hacim/ort = 1,0 tam eşitliği kaydın hiçbir yerinde yok → en yakın komşular.
  { id: 'aralik-esik-alti', sym: 'BTCUSDT', t: t('2025-10-03T00:00:00Z'), beklenen: 'rngX 1,499984 (öteki iki öğe tutuyor) → itki değil' },
  { id: 'aralik-esik-ustu', sym: 'BTCUSDT', t: t('2023-05-12T14:45:00Z'), beklenen: 'rngX 1,500043 → itki' },
  { id: 'hacim-esik-ustu', sym: 'BTCUSDT', t: t('2022-06-19T03:00:00Z'), beklenen: 'volX 1,000061 → itki' },
  { id: 'hacim-esik-alti', sym: 'BTCUSDT', t: t('2020-11-24T16:15:00Z'), beklenen: 'volX 0,999917 → itki değil' },
  { id: 'govde-tam-esik', sym: 'BTCUSDT', t: t('2024-02-18T09:00:00Z'), beklenen: 'gövde = tam 0,70 → itki' },
  { id: 'govde-tam-esik-sol', sym: 'SOLUSDT', t: t('2022-02-19T10:15:00Z'), beklenen: 'gövde = tam 0,70 → itki' },
  // Delik: borsanın son kayıt boşluğu 2023-03-24 12:45 → 14:00 (5 mum). Pencerede delik → ölçü yok (pilot :424).
  { id: 'delik-ilk', sym: 'BTCUSDT', t: t('2023-03-24T14:00:00Z'), beklenen: 'boşluktan sonraki ilk mum → ölçü yok' },
  { id: 'delik-son', sym: 'BTCUSDT', t: t('2023-03-24T14:00:00Z') + 99 * IV_MS, beklenen: 'penceresi boşluğu hâlâ içeren son mum → ölçü yok' },
  { id: 'delik-sonrasi', sym: 'BTCUSDT', t: t('2023-03-24T14:00:00Z') + 100 * IV_MS, beklenen: 'penceresi boşluğu artık içermeyen ilk mum → ölçü var' },
  { id: 'yol-penceresinde-delik', sym: 'BTCUSDT', t: t('2018-07-03T22:30:00Z'), beklenen: 'itki; sonraki 12 mumda kayıt boşluğu → yol null' },
  // ATR penceresi (K3 a): 100 ile 500 mumluk Wilder ATR itki kümesini değiştirir.
  { id: 'atr500-itki-degil', sym: 'BTCUSDT', t: t('2026-01-08T04:15:00Z'), beklenen: '100 mumla itki, 500 mumla değil' },
  { id: 'atr500-itki', sym: 'BTCUSDT', t: t('2025-11-10T15:15:00Z'), beklenen: '100 mumla değil, 500 mumla itki' },
  { id: 'atr500-eth', sym: 'ETHUSDT', t: t('2024-03-15T18:30:00Z'), beklenen: '100 mumla değil, 500 mumla itki' },
  // Aynı kapanışta üç sembolde itki (d1 K2): SYMS sırasındaki ilki açılır.
  { id: 'ayni-kapanis-btc', sym: 'BTCUSDT', t: t('2026-11-05T15:00:00Z'), grup: 'ayni-kapanis', beklenen: 'üç sembolde aynı kapanış' },
  { id: 'ayni-kapanis-eth', sym: 'ETHUSDT', t: t('2026-11-05T15:00:00Z'), grup: 'ayni-kapanis', beklenen: 'üç sembolde aynı kapanış' },
  { id: 'ayni-kapanis-sol', sym: 'SOLUSDT', t: t('2026-11-05T15:00:00Z'), grup: 'ayni-kapanis', beklenen: 'üç sembolde aynı kapanış' },
]

const cekilenler = []
async function getJSON(u) {
  for (let d = 0; d < 6; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json() } catch (e) { if (d === 5) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
/** [bas, bit] aralığındaki 15m mumlar (açılış zamanına göre), borsanın kaydettiği kadar (boşluk doldurulmaz). */
async function mumlar(sym, bas, bit) {
  const out = []
  let s = bas
  while (s <= bit) {
    const u = `${REST}/klines?symbol=${sym}&interval=15m&startTime=${s}&endTime=${bit + IV_MS - 1}&limit=1000`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (!a.length) break
    for (const k of a) if (k[0] <= bit) out.push([k[0], +k[1], +k[2], +k[3], +k[4], +k[5]])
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
const YOL = { A: 'DOGRUDAN', B: 'GERI_TEST', C: 'DINLENME', D: 'BASARISIZ', U: 'KARARSIZ' }

;(async () => {
  const ders = JSON.parse(fs.readFileSync(DERS, 'utf8'))
  const S = (k) => ders.sabitler[k].deger
  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + path.join(PIL, PIL_DOSYA), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  const pil = await p.evaluate(() => ({ IV: P16.IV, N: P16.N, ATR_LOOK: P16.ATR_LOOK, RANGE_K: P16.RANGE_K, VOL_N: P16.VOL_N, VOL_K: P16.VOL_K, BODY_MIN: P16.BODY_MIN, M: P16.M, CALL_S: P16.CALL_S, ROUND: P16.ROUND }))
  // Ders sabitleri = pilot sabitleri (tek kaynak; sapma vektörü durdurur). SYMS ve HIST pilotta dışa açık değil: kaynak satırından.
  const html = fs.readFileSync(path.join(PIL, PIL_DOSYA), 'utf8')
  const pilSyms = (html.match(/const SYMS=\[([^\]]+)\]/) || [])[1].replace(/'/g, '')
  const pilHist = +(html.match(/HIST=(\d+)/) || [])[1]
  const esit = [['IV', S('IV'), pil.IV], ['ATR_N', S('ATR_N'), pil.N], ['ATR_LOOK', S('ATR_LOOK'), pil.ATR_LOOK], ['RANGE_K', S('RANGE_K'), pil.RANGE_K],
    ['VOL_N', S('VOL_N'), pil.VOL_N], ['VOL_K', S('VOL_K'), pil.VOL_K], ['BODY_MIN', S('BODY_MIN'), pil.BODY_MIN], ['M', S('M'), pil.M],
    ['CALL_S', S('CALL_S'), pil.CALL_S], ['ROUND', S('ROUND'), pil.ROUND], ['SYMS', S('SYMS'), pilSyms], ['PIYASA_PENCERESI', S('PIYASA_PENCERESI'), pilHist]]
  for (const [ad, a, c] of esit) if (a !== c) throw new Error(`ders sabiti ≠ pilot: ${ad} ${a} ${c}`)
  const LOOK = S('ATR_LOOK'), M = S('M')

  // ── vakalar ──
  const vakalar = []
  for (const a of ANLAR) {
    const once = a.id.startsWith('atr500') ? 500 : LOOK
    const ham = await mumlar(a.sym, a.t - once * IV_MS, a.t + M * IV_MS)
    const i = ham.findIndex((x) => x[0] === a.t)
    if (i < 0) throw new Error('mum yok ' + a.id)
    const r = await p.evaluate((ham, i) => {
      const k = ham.map((x) => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5] }))
      const m = P16.measure(k, i)
      const itki = P16.isImpulse(m)
      // 500 mumluk tohum: aynı formül (pilot watr), yalnız pencere uzun; delikte yok.
      let atr500 = null
      if (i >= 500) { let delik = false; for (let j = i - 500; j < i; j++) if (k[j + 1].t - k[j].t !== 900000) delik = true; if (!delik) atr500 = P16.watr(k.slice(i - 500, i)) }
      const c = k[i]
      const sinif = itki ? P16.classify(k, { candleT: c.t, dir: m.dir, H: c.h, L: c.l, C: c.c }) : null
      const itki500 = m && atr500 ? P16.isImpulse({ ...m, rngX: (c.h - c.l) / atr500 }) : null
      return { m, itki, sinif, atr500, rngX500: m && atr500 ? (c.h - c.l) / atr500 : null, itki500 }
    }, ham, i)
    const etiketler = []
    if (r.m == null) etiketler.push('olcu-yok')
    if (r.itki) etiketler.push(r.m.dir > 0 ? 'yukari' : 'asagi')
    if (r.sinif) etiketler.push(r.sinif.path ? YOL[r.sinif.path] : 'yol-penceresinde-delik')
    if (r.itki500 != null && r.itki500 !== r.itki) etiketler.push('atr500-farkli')
    vakalar.push({
      id: a.id, sym: a.sym, grup: a.grup || null, beklenen: a.beklenen, itkiMumMs: a.t, mumIndeksi: i,
      etiketler,
      sonuc: { olcu: r.m, itki: r.itki, yol: r.sinif ? (r.sinif.path ? YOL[r.sinif.path] : null) : null, j: r.sinif ? r.sinif.j ?? null : null, okunanMum: r.sinif ? r.sinif.after : null,
        atr500: r.atr500, rngX500: r.rngX500, itki500: r.itki500 },
      mumlar: ham,
    })
    console.log(a.id, a.sym, new Date(a.t).toISOString(), etiketler.join(','), r.m ? `rngX ${r.m.rngX.toFixed(6)} volX ${r.m.volX.toFixed(6)} body ${r.m.body}` : 'ölçü yok')
  }
  // Aynı kapanış: SYMS sırasındaki ilk itki açılır (d1 K2) — ürün kuralı, pilot kuralı değil; yalnız veri tanığı.
  const ayni = vakalar.filter((v) => v.grup === 'ayni-kapanis')
  const acilan = S('SYMS').split(',').find((s) => ayni.find((v) => v.sym === s && v.sonuc.itki)) || null

  // ── piyasa yolları (son PIYASA_PENCERESI kapanmış mum) ──
  const PW = S('PIYASA_PENCERESI')
  const piyasa = {}
  for (const sym of S('SYMS').split(',')) {
    const ham = await mumlar(sym, PIYASA_BITIS - PW * IV_MS, PIYASA_BITIS - IV_MS)
    const hist = await p.evaluate((ham) => {
      const k = ham.map((x) => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5] })), out = []
      for (let i = Math.max(P16.ATR_LOOK, P16.VOL_N); i < k.length; i++) {
        const m = P16.measure(k, i); if (!P16.isImpulse(m)) continue
        const c = k[i], r = P16.classify(k, { candleT: c.t, dir: m.dir, H: c.h, L: c.l, C: c.c })
        out.push({ t: c.t, dir: m.dir, path: r.path, j: r.j ?? null, after: r.after })
      }
      return out
    }, ham)
    const say = { DOGRUDAN: 0, GERI_TEST: 0, DINLENME: 0, BASARISIZ: 0, KARARSIZ: 0, bekleyen: 0 }
    for (const e of hist) say[e.path ? YOL[e.path] : 'bekleyen']++
    piyasa[sym] = { mumSayisi: ham.length, ilkMumMs: ham[0][0], sonMumMs: ham[ham.length - 1][0], itkiler: hist.map((e) => ({ mumMs: e.t, yon: e.dir, yol: e.path ? YOL[e.path] : null, j: e.j, okunanMum: e.after })), sayim: say, mumlar: ham }
    console.log('piyasa', sym, JSON.stringify(say))
  }

  // ── tembel ölçüt + cümle: gerçek 6'lık itki dizileri (üç sembolün piyasa itkileri zaman sırasıyla, yolu belli olanlar).
  // Seçimler oyuncu girdisidir (test girdisi, piyasa verisi değil): 'hep-dogrudan' ve 'hep-isabet' (KARARSIZ'da DOGRUDAN).
  const geri = Object.fromEntries(Object.entries(YOL).map(([k, v]) => [v, k]))
  const biten = Object.entries(piyasa).flatMap(([sym, x]) => x.itkiler.filter((e) => e.yol).map((e) => ({ sym, ...e })))
    .sort((a, b) => a.mumMs - b.mumMs || a.sym.localeCompare(b.sym))
  const diziler = []
  for (let s = 0; s + 6 <= biten.length; s += 6) diziler.push({ ad: 'ardisik-' + s / 6, itkiler: biten.slice(s, s + 6) })
  // eşitlik: en sık yol iki (ya da daha çok) yolda eşit olan ilk kayan 6'lık pencere
  const say = (d) => { const n = { DOGRUDAN: 0, GERI_TEST: 0, DINLENME: 0, BASARISIZ: 0 }; for (const e of d) if (n[e.yol] != null) n[e.yol]++; return n }
  for (let s = 0; s + 6 <= biten.length; s++) {
    const n = say(biten.slice(s, s + 6)), mx = Math.max(...Object.values(n))
    if (mx > 0 && Object.values(n).filter((x) => x === mx).length > 1) { diziler.push({ ad: 'esitlik', itkiler: biten.slice(s, s + 6) }); break }
  }
  // `lazy` (:640) ve `sentence` (:802) pilot IIFE'sinin içinde, `window.P16` onları dışa açmaz → kaynak metinleri
  // sayfadan KELİMESİ KELİMESİNE kesilir (bağımlılıklarıyla: PATHS · scored · hit · PL · pL) ve aynı sayfada, pilotun
  // `CK` dil katmanıyla koşulur. Pilot dosyası değişmez; kesilen satırlar vektöre yazılır.
  const kes = (bas) => {
    const i = html.indexOf(bas); if (i < 0) throw new Error('pilotta yok: ' + bas)
    if (bas.startsWith('function')) { let d = 0, j = html.indexOf('{', i); for (; j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && --d === 0) break } return html.slice(i, j + 1) }
    return html.slice(i, html.indexOf('\n', i))
  }
  const satirNo = (parca) => html.slice(0, html.indexOf(parca)).split('\n').length
  const KESIT = ["const PATHS=", "const scored=", "const hit=", "const PL=", "const pL=", "function lazy(", "function sentence("].map((bas) => ({ bas, kod: kes(bas) }))
  const kesitKodu = KESIT.map((x) => x.kod).join('\n')
  await p.evaluate((kod, M, ROUND) => { window.__p16kesit = new Function('CK', 'M', 'ROUND', '"use strict";const t=(en,tr)=>CK.t(en,tr);' + kod + ';return {lazy,sentence,scored,hit}')(CK, M, ROUND) }, kesitKodu, M, S('ROUND'))
  const SECIMLER = { 'hep-dogrudan': () => 'A', 'hep-isabet': (e) => (e.yol === 'KARARSIZ' ? 'A' : geri[e.yol]) }
  const tembel = []
  for (const d of diziler) {
    for (const [secimAdi, f] of Object.entries(SECIMLER)) {
      const list = d.itkiler.map((e) => ({ done: true, path: geri[e.yol], choice: f(e) }))
      const r = await p.evaluate((list) => {
        const { lazy, sentence, scored, hit } = window.__p16kesit
        const lz = lazy(list), sc = list.filter(scored), h = sc.filter(hit).length
        CK.setLang('en'); const en = sentence(list)
        CK.setLang('tr'); const tr = sentence(list)
        CK.setLang('en')
        return { lz, h, puanlanan: sc.length, kararsiz: list.filter((e) => e.done && e.path === 'U').length, won: !!lz && h > lz.hits, en, tr }
      }, list)
      tembel.push({
        dizi: d.ad, secimler: secimAdi, itkiler: d.itkiler.map((e) => ({ sym: e.sym, mumMs: e.mumMs, yol: e.yol })),
        secim: list.map((x) => YOL[x.choice]),
        beklenen: { puanlanan: r.puanlanan, isabet: r.h, kararsiz: r.kararsiz, tembel: r.lz ? { yol: YOL[r.lz.path], isabet: r.lz.hits, puanlanan: r.lz.scored } : null, kazandi: r.won },
        pilotCumle: { en: r.en, tr: r.tr },
      })
    }
  }
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const kapsam = {
    'yukarı DOGRUDAN': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir > 0 && v.sonuc.yol === 'DOGRUDAN'),
    'yukarı GERI_TEST': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir > 0 && v.sonuc.yol === 'GERI_TEST'),
    'yukarı DINLENME': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir > 0 && v.sonuc.yol === 'DINLENME'),
    'yukarı BASARISIZ': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir > 0 && v.sonuc.yol === 'BASARISIZ'),
    'yukarı KARARSIZ': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir > 0 && v.sonuc.yol === 'KARARSIZ'),
    'aşağı DOGRUDAN': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir < 0 && v.sonuc.yol === 'DOGRUDAN'),
    'aşağı GERI_TEST': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir < 0 && v.sonuc.yol === 'GERI_TEST'),
    'aşağı DINLENME': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir < 0 && v.sonuc.yol === 'DINLENME'),
    'aşağı BASARISIZ': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir < 0 && v.sonuc.yol === 'BASARISIZ'),
    'aşağı KARARSIZ': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.dir < 0 && v.sonuc.yol === 'KARARSIZ'),
    'aralık/ATR tam 1,5': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.rngX === 1.5),
    'hacim/ort tam 1,0': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.volX === 1),
    'gövde tam 0,70 → itki': vakalar.some((v) => v.sonuc.olcu && v.sonuc.olcu.body === 0.7 && v.sonuc.itki),
    'aralık eşik altı/üstü komşu': vakalar.some((v) => v.id === 'aralik-esik-alti' && !v.sonuc.itki) && vakalar.some((v) => v.id === 'aralik-esik-ustu' && v.sonuc.itki),
    'hacim eşik altı/üstü komşu': vakalar.some((v) => v.id === 'hacim-esik-alti' && !v.sonuc.itki) && vakalar.some((v) => v.id === 'hacim-esik-ustu' && v.sonuc.itki),
    'delikli pencere → ölçü yok': vakalar.some((v) => v.etiketler.includes('olcu-yok')),
    'yol penceresinde delik': vakalar.some((v) => v.etiketler.includes('yol-penceresinde-delik')),
    'ATR 100 ↔ 500 itki kümesi farkı': vakalar.some((v) => v.etiketler.includes('atr500-farkli')),
    'aynı kapanışta birden çok sembol': ayni.filter((v) => v.sonuc.itki).length > 1,
    'tembel eşitlik': tembel.some((x) => x.dizi === 'esitlik'),
    'tur kazanıldı': tembel.some((x) => x.beklenen.kazandi),
    'tur kazanılmadı': tembel.some((x) => !x.beklenen.kazandi),
    'tembel eşit, kazanılmadı (eşitlik kaybettirir)': tembel.some((x) => x.beklenen.tembel && x.beklenen.isabet === x.beklenen.tembel.isabet && !x.beklenen.kazandi),
    'cümle KARARSIZ eki': tembel.some((x) => x.beklenen.kararsiz > 0),
    'tembel yok (6/6 KARARSIZ)': tembel.some((x) => !x.beklenen.tembel),
    'piyasa bekleyen (yol penceresi dolmadı)': Object.values(piyasa).some((x) => x.sayim.bekleyen > 0),
  }
  const olculemedi = Object.entries(kapsam).filter(([, v]) => !v).map(([k]) => k)
  const pilotYolu = path.join(PIL, PIL_DOSYA), canliYolu = path.join(PIL, '_canli.js')
  const v = {
    ad: 'P16 vektörü — itki ve dört yol; pilotun kendi hesap fonksiyonları, gerçek Binance spot 15m kaydı',
    kalip: 'itki',
    ders: 'P16',
    kavram: 'T106',
    kaynakIzi: { parametre: 'EP0VR6DF', aralik: 'MAVJMJWV', atr: 'AT5HM347', semboller: 'FKFSJ7D8' },
    karar: 'P16-PLAN-2026-11-06 d1 §3 sözleşmesi · KARAR 10 (kural aynen) · KARAR 34 (Wilder ATR) · K3 (ATR_LOOK 100 dilim; delik → ölçü yok) · K2 (aynı kapanış: SYMS sırası) · K7 (bekleyen ayrı, payda dışı) · dolum yok → ücret yok',
    pilot: {
      dosya: 'icerik/pilotlar/' + PIL_DOSYA, sha256: sha(pilotYolu),
      canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(canliYolu) },
      fonksiyonlar: 'window.P16.watr/measure/isImpulse/classify (:504); lazy/sentence ve bağımlılıkları IIFE içinde → kaynaktan kelimesi kelimesine kesilip aynı sayfada koşuldu (kesitler)',
      kesitler: KESIT.map((x) => ({ bas: x.bas, satir: satirNo(x.kod), sha256: crypto.createHash('sha256').update(x.kod).digest('hex') })),
      sayfaHatalari: hatalar,
    },
    kaynak: { cekildi: new Date().toISOString(), istekler: istekOzeti(cekilenler) },
    sabitler: Object.fromEntries(Object.entries(ders.sabitler).map(([k, x]) => [k, x.deger])),
    mumBicimi: ['openTime', 'open', 'high', 'low', 'close', 'volume'],
    olcuBicimi: 'olcu = pilot measure: {atr, vma, rngX, volX, body, dir}; atr500 = aynı Wilder, itkiden önceki 500 mum (delikte null)',
    yolAdlari: YOL,
    acilanAyniKapanis: acilan,
    kapsam,
    olculemedi,
    vakalar,
    piyasa,
    tembel,
  }
  // sayı dizileri tek satır (vektör okunur kalsın)
  const metin = JSON.stringify(v, null, 1).replace(/\[\n\s+(-?[\d.e+-]+(?:,\n\s+-?[\d.e+-]+)*)\n\s+\]/g, (m, ic) => '[' + ic.split(/,\n\s+/).join(',') + ']')
  fs.writeFileSync(CIKTI, metin + '\n')
  console.log('yazıldı', CIKTI, 'vaka', vakalar.length, 'tembel', tembel.length, 'ölçülemedi', olculemedi.join(' · ') || 'yok')
})().catch((e) => { console.error(e); process.exit(1) })
