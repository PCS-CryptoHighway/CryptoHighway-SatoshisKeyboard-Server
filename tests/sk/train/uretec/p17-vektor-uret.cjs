/* P17 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P17 · P17-PLAN-2026-11-06 d1 §3 sözleşmesi.
 *
 * Kalıp `kabul-ret`. Beklenen: pilotun KENDİ kodu başsız Chrome'da. `window.__P17` yalnız {hist, right, sentence}
 *   taşır; kilit (judge · watr · closedK) ve puan motoru (catchUp → needs → trades/onPrice → onClose → expireTo) pilot
 *   IIFE'sinin içinde → kaynak metinleri sayfadan KELİMESİ KELİMESİNE kesilir ve aynı sayfada, pilotun `CK` dil
 *   katmanıyla koşulur. Pilot dosyası değişmez; kesitlerin satırı ve sha'sı vektöre yazılır. Motorun iki ağ kapısı
 *   (`fetchKRange`, `trades`) Node'un çektiği gerçek Binance kaydıyla beslenir (pilotun istekleriyle aynı uç ve
 *   parametreler; `trades` pilotun sayfa tavanıyla aynı: 60 × 1000, aşarsa null).
 * Veri: Binance spot BTCUSDT kamu kaydı (`data-api.binance.vision/api/v3`, anahtarsız, uydurma yok): kilitte
 *   `klines 1h limit 120` + `4h limit 90` (pilot `CK.klines` ve `load4`, oluşan mum `closedK` ile düşer → 119/89),
 *   puanda 1m + 1h aralık ve bölgeye/dönme eşiğine uzanan dakikaların `/aggTrades` kaydı.
 * Bölgeler oyuncu girdisidir (test girdisi, piyasa verisi değil): kilit anındaki gerçek fiyat ve pilot ATR'sinden
 *   `g` (fiyata uzaklık, ATR) ve `hh` (boy, ATR) ile kurulur; okuma (KABUL/RET) ayrıca verilir. Kilit anı gerçek bir
 *   1m mumun kapanış anıdır, kilit fiyatı o mumun kapanışı. Vaka etiketleri ölçülen sonuçtan okunur.
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p17-vektor-uret.cjs */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P17-T110-kabul-ret.html'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const DERS = path.join(__dirname, '../../../../src/content/sk/train/dersler/p17.json')
const CIKTI = path.join(__dirname, '../vektorler/p17.json')
const REST = 'https://data-api.binance.vision/api/v3'
const H = 3600000
const sha = (f) => crypto.createHash('sha256').update(f).digest('hex')
const t = (s) => Date.parse(s)

// Kilit anları (1m mumun kapanışı) ve bölge girdileri. `beklenen` yalnız seçimin nedeni (C-P17 taraması, 1m yaklaşığı);
// sonuç pilot motorundan, gerçek işlem kaydıyla gelir.
const KILIT = (s) => t(s) + 59999
const VAKALAR = [
  { id: 'S-donmus-kabul', L: KILIT('2026-10-30T16:31:00Z'), side: 'S', g: 1.2, hh: 0.25, call: 'acc', beklenen: 'destek, döndü → KABUL yanlış' },
  { id: 'S-donmus-ret', L: KILIT('2026-10-30T13:14:00Z'), side: 'S', g: 0.3, hh: 0.25, call: 'rej', beklenen: 'destek, döndü → RET doğru' },
  { id: 'S-gecti-kabul', L: KILIT('2026-10-30T09:57:00Z'), side: 'S', g: 0.3, hh: 0.25, call: 'acc', beklenen: 'destek, geçti → KABUL doğru' },
  { id: 'S-gecti-ret', L: KILIT('2026-10-30T06:40:00Z'), side: 'S', g: 0.5, hh: 0.25, call: 'rej', beklenen: 'destek, geçti → RET yanlış' },
  { id: 'S-tepkisiz-kabul', L: KILIT('2026-10-24T22:37:00Z'), side: 'S', g: 0.3, hh: 1, call: 'acc', beklenen: 'destek, 6 kapanış tepkisiz → KABUL doğru' },
  { id: 'S-tepkisiz-ret', L: KILIT('2026-10-24T06:12:00Z'), side: 'S', g: 0.3, hh: 0.5, call: 'rej', beklenen: 'destek, tepkisiz → RET yanlış' },
  { id: 'S-sinanmadi-kabul', L: KILIT('2026-10-30T23:05:00Z'), side: 'S', g: 1.2, hh: 0.25, call: 'acc', beklenen: 'destek, 72 sa değmedi → puansız' },
  { id: 'S-sinanmadi-ret', L: KILIT('2026-10-30T19:48:00Z'), side: 'S', g: 0.5, hh: 0.25, call: 'rej', beklenen: 'destek, 72 sa değmedi → puansız' },
  { id: 'R-donmus-kabul', L: KILIT('2026-10-30T19:48:00Z'), side: 'R', g: 3, hh: 0.25, call: 'acc', beklenen: 'direnç, döndü' },
  { id: 'R-donmus-ret', L: KILIT('2026-10-30T16:31:00Z'), side: 'R', g: 2, hh: 0.25, call: 'rej', beklenen: 'direnç, döndü' },
  { id: 'R-gecti-kabul', L: KILIT('2026-10-30T23:05:00Z'), side: 'R', g: 0.3, hh: 0.25, call: 'acc', beklenen: 'direnç, geçti' },
  { id: 'R-gecti-ret', L: KILIT('2026-10-30T03:23:00Z'), side: 'R', g: 0.3, hh: 0.25, call: 'rej', beklenen: 'direnç, geçti' },
  { id: 'R-tepkisiz-kabul', L: KILIT('2026-10-30T13:14:00Z'), side: 'R', g: 2, hh: 0.25, call: 'acc', beklenen: 'direnç, tepkisiz' },
  { id: 'R-tepkisiz-ret', L: KILIT('2026-10-30T09:57:00Z'), side: 'R', g: 0.8, hh: 1, call: 'rej', beklenen: 'direnç, tepkisiz' },
  { id: 'R-sinanmadi-kabul', L: KILIT('2026-10-30T06:40:00Z'), side: 'R', g: 0.5, hh: 0.25, call: 'acc', beklenen: 'direnç, değmedi' },
  { id: 'R-sinanmadi-ret', L: KILIT('2026-10-30T00:06:00Z'), side: 'R', g: 1.2, hh: 0.25, call: 'rej', beklenen: 'direnç, değmedi' },
  // Aynı dakika: 1m tarama 630 kesin aday (değme dakikasının kapanışı dönme eşiğinin ötesinde); pilot motorunda ilk tutan.
  { id: 'ayni-dakika-degme-donme', L: KILIT('2026-10-14T11:49:00Z'), side: 'R', g: 1.2, hh: 0.25, call: 'rej', beklenen: 'değme ve dönme aynı 1m mumda: sıra yalnız işlem kaydında (§0 Fiyat yolu)' },
  { id: 'saat-sonu-degme', L: KILIT('2026-10-29T10:58:00Z'), side: 'R', g: 0.3, hh: 0.25, call: 'acc', beklenen: 'değme saatin son dakikasında (işlem kaydı dakikası); o saatin kapanışı değme sonrası ilk kapanış (d1 E2)' },
  { id: 'ziyaret-3', L: KILIT('2026-10-29T20:49:00Z'), side: 'R', g: 0.8, hh: 0.25, call: 'rej', beklenen: 'ziyaret = MANY 3 (eşik)' },
  { id: 'fitil-60', L: KILIT('2026-06-10T09:51:00Z'), side: 'S', g: 3, hh: 0.25, call: 'acc', beklenen: 'fitil payı ≈ WICKY 0,60 (eşik)' },
  { id: 'gecti-esitlik', L: KILIT('2026-10-30T00:06:00Z'), side: 'S', g: 0.3, hh: 0.25, call: 'acc', esitlik: true, beklenen: 'alt kenar = sonradan gelen gerçek 1sa kapanışı: GEÇTİ katı (eşit kapanış geçmez)' },
  { id: 'ziyaret-yok', L: KILIT('2026-10-30T03:23:00Z'), side: 'S', g: 2, hh: 0.25, call: 'acc', beklenen: 'son 119 kapanmış 1sa mum bölgeye girmedi → kilit reddi «5 gündür gelmedi»' },
  // Saklama sınırı öncesi (borsa kamu kaydı aggTrades ~2024-11 öncesini tutmuyor; startTime sorgusu gerçekten [] döner).
  // Aynı sefer, iki bölge: yakın bölge boş kayıtlı dakikaya uzanır (pilot: VOID; ürün d1 K4: «işlem yok» → dokunuş yok),
  // uzak bölge uzanmaz → beklemeye devam eder (pilot H:384-387; d1 E1 bölge başına).
  { id: 'bos-kayit-yakin', L: KILIT('2024-08-10T06:00:00Z'), side: 'S', g: 0.3, hh: 0.25, call: 'rej', grup: 'bos-kayit', beklenen: 'uzanan dakikanın işlem kaydı boş' },
  { id: 'bos-kayit-uzak', L: KILIT('2024-08-10T06:00:00Z'), side: 'S', g: 5, hh: 0.25, call: 'acc', grup: 'bos-kayit', beklenen: 'hiç uzanmaz → bekler, sonra SINANMADI' },
]

const cekilenler = []
const onbellek = new Map()
async function getJSON(u) {
  if (onbellek.has(u)) return onbellek.get(u)
  for (let d = 0; d < 6; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); onbellek.set(u, j); cekilenler.push(u); return j } catch (e) { if (d === 5) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
const kl = (a) => a.map((k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], T: k[6] }))
function istekOzeti(uclar) {
  const g = {}
  for (const u of uclar) {
    const x = new URL(u)
    const k = [x.origin + x.pathname, x.searchParams.get('symbol'), x.searchParams.get('interval') || '-'].join(' ')
    g[k] = (g[k] || 0) + 1
  }
  return Object.entries(g).map(([k, n]) => { const [uc, sembol, aralik] = k.split(' '); return { uc, sembol, aralik, istek: n } })
}

;(async () => {
  const ders = JSON.parse(fs.readFileSync(DERS, 'utf8'))
  const S = (k) => ders.sabitler[k].deger
  const html = fs.readFileSync(path.join(PIL, PIL_DOSYA), 'utf8')
  // ── kesitler (pilot kaynağından kelimesi kelimesine) ──
  const kes = (bas) => {
    const i = html.indexOf(bas); if (i < 0) throw new Error('pilotta yok: ' + bas)
    if (/^(async )?function /.test(bas)) { let d = 0, j = html.indexOf('{', i); for (; j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && --d === 0) break } return html.slice(i, j + 1) }
    return html.slice(i, html.indexOf('\n', i))
  }
  const satirNo = (parca) => html.slice(0, html.indexOf(parca)).split('\n').length
  const KESIT = ["const SYM='BTCUSDT'", 'const isAct=', 'const isTested=', 'const right=', 'const gapOf=', 'function hist(', 'const closedK=', 'function watr(',
    'function onPrice(', 'function onClose(', 'function expireTo(', 'function needs(', 'async function catchUp(', 'function judge('].map((bas) => ({ bas, kod: kes(bas) }))
  const kesitKodu = KESIT.map((x) => x.kod).join('\n')
  // Pilot sabit satırı (:247) ders sabitleriyle aynı mı (tek kaynak; sapma vektörü durdurur).
  const pil = Object.fromEntries([...KESIT[0].kod.matchAll(/(\w+)=([^,;]+)/g)].map((m) => [m[1], m[2]]))
  const num = (s) => Function('"use strict";return (' + s + ')')()
  const esit = [['SYM', S('SYM'), num(pil.SYM)], ['IV', S('IV'), num(pil.IV)], ['IVMS', S('IVMS'), num(pil.IVMS)], ['IV4', S('IV4'), num(pil.IV4)],
    ['K', S('K'), num(pil.K)], ['AWAY', S('AWAY'), num(pil.AWAY)], ['MAXZ', S('MAXZ'), num(pil.MAXZ)], ['EXPIRE', S('EXPIRE'), num(pil.EXPIRE)],
    ['MINGAP', S('MINGAP'), num(pil.MINGAP)], ['MINH', S('MINH'), num(pil.MINH)], ['MAXH', S('MAXH'), num(pil.MAXH)], ['TAPH', S('TAPH'), num(pil.TAPH)],
    ['FAR', S('FAR'), num(pil.FAR)], ['WICKY', S('WICKY'), num(pil.WICKY)], ['MANY', S('MANY'), num(pil.MANY)],
    ['NK (pilot limit − oluşan mum)', S('NK'), num(pil.NK) - 1], ['NK4 (pilot limit − oluşan mum)', S('NK4'), num(pil.NK4) - 1]]
  for (const [ad, a, c] of esit) if (a !== c) throw new Error(`ders sabiti ≠ pilot: ${ad} ${a} ${c}`)

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  // Motorun iki ağ kapısı: pilotun kendi istekleri (aynı uç ve parametreler), Node'dan gerçek kayıtla.
  const dakikalar = new Map() // `${t0}-${t1}` → işlem listesi (vektöre yazılır)
  await p.exposeFunction('__kRange', async (iv, ivms, start, end) => {
    const out = []; let s = start
    for (let g = 0; g < 20 && s < end; g++) { const a = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=${iv}&startTime=${s}&limit=1000`)); if (!a.length) break; out.push(...a); s = a[a.length - 1].t + ivms; if (a.length < 1000) break }
    return out
  })
  await p.exposeFunction('__trades', async (t0, t1) => {
    const out = []; let a = await getJSON(`${REST}/aggTrades?symbol=BTCUSDT&startTime=${t0}&endTime=${t1}&limit=1000`)
    let tam = null
    for (let g = 0; g < 60; g++) {
      let bitti = false
      for (const x of a) { if (x.T > t1) { bitti = true; break } out.push({ p: +x.p, t: x.T, a: x.a }) }
      if (bitti || a.length < 1000) { tam = true; break }
      a = await getJSON(`${REST}/aggTrades?symbol=BTCUSDT&fromId=${a[a.length - 1].a + 1}&limit=1000`)
    }
    const sonuc = tam ? out : null
    dakikalar.set(`${t0}-${t1}`, sonuc ? sonuc.map((x) => [x.a, x.t, x.p]) : null)
    return sonuc ? sonuc.map((x) => ({ p: x.p, t: x.t })) : null
  })
  await p.goto('file://' + path.join(PIL, PIL_DOSYA), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  await p.evaluate((kod) => {
    window.__p17kesit = (girdi) => new Function('CK', 'girdi', `"use strict";
      let S={zones:girdi.zones,seq:girdi.zones.length,lastT:0},kl=girdi.kl,k4=girdi.k4,lastTickT=girdi.lockT,price=girdi.price,atrNow=null,catching=false,draft=null;
      const T=(en,tr)=>CK.t(en,tr),save=()=>{},req=()=>{},toast=()=>{},event=()=>{};
      const Date={now:()=>girdi.now};
      const fetchKRange=(iv,ivms,start,end)=>window.__kRange(iv,ivms,start,end);
      const trades=(t0,t1)=>window.__trades(t0,t1);
      ${kod}
      atrNow=watr(kl);
      return {S,watr,closedK,hist,judge,catchUp,right,setAtr:(v)=>{atrNow=v},atr:()=>atrNow};`)(CK, girdi)
  }, kesitKodu)

  const NK = S('NK'), NK4 = S('NK4')
  const sonuclar = []
  // Arama kipi (geliştirme yardımı, vektör yazmaz): SK_P17_ARA=<aday listesi> → her aday tek bölge koşulur, değme ve
  // dönmenin aynı 1m mumda olduğu ilk aday basılır.
  const ARA = process.env.SK_P17_ARA ? JSON.parse(fs.readFileSync(process.env.SK_P17_ARA, 'utf8')).map((x, i) => ({ id: 'aday-' + i, L: KILIT(x.L), side: x.side, g: x.g, hh: x.hh, call: 'rej', beklenen: 'arama' })) : null
  for (const v of ARA || VAKALAR) {
    // kilit: pilot CK.klines(SYM, '1h', 120) ve load4 = fetchK('4h', null, 90) — kilit anına kadar açılmış son mumlar
    const kl1 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1h&endTime=${v.L}&limit=${NK + 1}`))
    const kl4 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=4h&endTime=${v.L}&limit=${NK4 + 1}`))
    const kl121 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1h&endTime=${v.L}&limit=${NK + 2}`))
    const kl501 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1h&endTime=${v.L}&limit=501`))
    const m1 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1m&startTime=${v.L - 59999}&limit=1`))[0]
    if (!m1 || m1.T !== v.L) throw new Error('kilit mumu yok ' + v.id)
    const fiyat = m1.c
    const r = await p.evaluate(async (v, kl1, kl4, kl121, kl501, fiyat) => {
      const once = window.__p17kesit({ zones: [], kl: kl1, k4: kl4, lockT: v.L, price: fiyat, now: v.L })
      const A = once.atr()
      let y1 = v.side === 'S' ? fiyat - v.g * A : fiyat + v.g * A + v.hh * A, y0 = y1 - v.hh * A
      if (v.y0 != null) y0 = v.y0
      return { A, atr120: once.watr(kl121), atr500: once.watr(kl501), kapanmis: [once.closedK(kl1).length, once.closedK(kl4).length, once.closedK(kl121).length, once.closedK(kl501).length], y0, y1, j: once.judge({ y0, y1 }) }
    }, v, kl1, kl4, kl121, kl501, fiyat)
    void r
    sonuclar.push({ v, fiyat, r, kl1, kl4 })
  }

  // ── puan motoru: pilotun catchUp'ı, kilitten bölgenin bitişine (lockT + EXPIRE + (K+1)·IVMS) ──
  const EXP = S('EXPIRE'), K = S('K')
  async function kos(grup) {
    dakikalar.clear()
    const L = grup[0].v.L, now = L + EXP + (K + 2) * H
    const zones = grup.map((x, i) => ({ id: x.v.id, n: i + 1, round: Math.ceil((i + 1) / 3), call: x.v.call, y0: x.r.y0, y1: x.r.y1, side: x.r.j.side, atr: x.r.A,
      lockT: L, lockP: x.fiyat, wAtr: x.r.j.wAtr, dAtr: x.r.j.dAtr, wick: x.r.j.h.wick, bodyC: x.r.j.h.closes, visits: x.r.j.h.visits, inK: x.r.j.h.n, bodyC4: x.r.j.h4.closes, st: 'wait' }))
    const out = await p.evaluate(async (zones, kl1, kl4, L, fiyat, now) => {
      const m = window.__p17kesit({ zones, kl: kl1, k4: kl4, lockT: L, price: fiyat, now })
      await m.catchUp()
      return m.S.zones.map((z) => ({ ...z, dogru: m.right(z) }))
    }, zones, grup[0].kl1, grup[0].kl4, L, grup[0].fiyat, now)
    return { out, islem: Object.fromEntries(dakikalar) }
  }
  const gruplar = []
  for (const x of sonuclar) {
    if (!x.r.j.ok) continue
    if (x.v.grup) { const g = gruplar.find((g) => g[0].v.grup === x.v.grup); if (g) { g.push(x); continue } }
    gruplar.push([x])
  }
  const kayitlar = []
  if (ARA) {
    for (const g of gruplar) { const r = await kos(g); const z = r.out[0]; const ayni = z.st === 'turned' && Math.floor(z.touchT / 60000) === Math.floor(z.resT / 60000)
      console.log(g[0].v.id, new Date(g[0].v.L - 59999).toISOString(), g[0].v.side, g[0].v.g, g[0].v.hh, z.st, ayni ? 'AYNI DAKIKA' : '') ; if (ayni) break }
    await b.close(); return
  }
  for (const g of gruplar) {
    let r = await kos(g)
    // GEÇTİ eşitliği: alt kenar, aynı bölgenin GEÇTİ'sini doğuran gerçek 1sa kapanışına çekilir (kapanış = kenar → katı kural geçmez).
    if (g[0].v.esitlik) {
      const z = r.out[0]
      if (z.st !== 'through') throw new Error('eşitlik kaynağı GEÇTİ değil: ' + z.st)
      const h1 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1h&startTime=${z.touchOpen}&limit=24`))
      const kirici = h1.find((c) => c.T <= z.resT && c.t >= z.touchOpen && c.c < g[0].r.y0 && c.T === z.resT)
      if (!kirici) throw new Error('kırıcı kapanış yok')
      g[0].r = { ...g[0].r, y0: kirici.c, esitlikKaynagi: { y0Ilk: g[0].r.y0, kapanisMs: kirici.T, kapanis: kirici.c } }
      const j = await p.evaluate((v, kl1, kl4, fiyat, y0, y1) => window.__p17kesit({ zones: [], kl: kl1, k4: kl4, lockT: v.L, price: fiyat, now: v.L }).judge({ y0, y1 }), g[0].v, g[0].kl1, g[0].kl4, g[0].fiyat, kirici.c, g[0].r.y1)
      if (!j.ok) throw new Error('eşitlik bölgesi kilitlenmez: ' + j.why)
      g[0].r.j = j
      r = await kos(g)
    }
    const bitis = Math.max(...r.out.map((z) => z.resT || g[0].v.L + EXP + (K + 1) * H))
    const m1 = []
    for (let s = Math.floor(g[0].v.L / 60000) * 60000; s <= bitis; ) { const a = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1m&startTime=${s}&limit=1000`)); if (!a.length) break; for (const c of a) if (c.t <= bitis) m1.push([c.t, c.o, c.h, c.l, c.c]); s = a[a.length - 1].t + 60000; if (a.length < 1000) break }
    const h1 = kl(await getJSON(`${REST}/klines?symbol=BTCUSDT&interval=1h&startTime=${Math.floor(g[0].v.L / H) * H}&limit=${Math.ceil((bitis - g[0].v.L) / H) + 2}`)).filter((c) => c.T <= bitis + H).map((c) => [c.t, c.o, c.h, c.l, c.c, c.v, c.T])
    kayitlar.push({ g, r, m1, h1 })
    for (const z of r.out) console.log(z.id.padEnd(24), z.st.padEnd(8), 'dogru', String(z.dogru).padEnd(5), 'deg', z.touchT ? new Date(z.touchT).toISOString() : '-', 'son', z.resT ? new Date(z.resT).toISOString() : '-', 'kap', z.closes6 ?? '-', 'best', z.best != null ? z.best.toFixed(2) : '-', 'islemDk', Object.keys(r.islem).length)
  }

  // ── cümle (pilot sentence, dışa açık): bütün puanlanan bölgeler · fitil grubu tek taraflı alt küme (ziyaret dalı) · boş ──
  const hepsi = kayitlar.flatMap((k) => k.r.out)
  const tested = hepsi.filter((z) => z.st === 'turned' || z.st === 'through' || z.st === 'flat')
  const altKume = tested.filter((z) => z.wick != null && z.wick < S('WICKY'))
  const cumleler = []
  for (const [ad, liste] of [['tum', tested], ['govde-grubu', altKume], ['bos', []]]) {
    const r = await p.evaluate((zs) => { CK.setLang('en'); const en = window.__P17.sentence(zs); CK.setLang('tr'); const tr = window.__P17.sentence(zs); CK.setLang('en'); return { en, tr } }, liste)
    cumleler.push({ ad, bolgeler: liste.map((z) => z.id), cumle: r })
  }
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const st = (id) => hepsi.find((z) => z.id === id)
  const kapsam = {}
  for (const side of ['S', 'R']) for (const s of ['turned', 'through', 'flat', 'expired']) for (const c of ['acc', 'rej']) kapsam[`${side} ${s} ${c}`] = hepsi.some((z) => z.side === side && z.st === s && z.call === c)
  Object.assign(kapsam, {
    'değme ve dönme aynı 1m mumda': (() => { const z = st('ayni-dakika-degme-donme'); return !!z && z.st === 'turned' && Math.floor(z.touchT / 60000) === Math.floor(z.resT / 60000) })(),
    'değme saatin son dakikasında (işlem kaydı dakikası)': (() => { const z = st('saat-sonu-degme'); return !!z && z.touchT % H >= 59 * 60000 })(),
    'ziyaret = MANY': hepsi.some((z) => z.visits === S('MANY')),
    'fitil = WICKY tam': hepsi.some((z) => z.wick === S('WICKY')),
    'GEÇTİ eşit kapanış geçmez': (() => { const k = kayitlar.find((k) => k.g[0].v.esitlik); return !!k && k.r.out[0].st !== 'through' || (!!k && k.r.out[0].resT !== k.g[0].r.esitlikKaynagi.kapanisMs) })(),
    'ZIYARET_YOK reddi': sonuclar.some((x) => !x.r.j.ok && x.r.j.h.n === 0),
    'uzanmayan dakikada süre dolumu (SINANMADI)': hepsi.some((z) => z.st === 'expired'),
    'boş işlem kaydı → pilot VOID': hepsi.some((z) => z.st === 'void'),
    'boş kayıtta uzanmayan bölge bekler': (() => { const z = st('bos-kayit-uzak'); return !!z && z.st !== 'void' })(),
    'ATR 119 ↔ 120 farkı': sonuclar.some((x) => x.r.A !== x.r.atr120),
    'ATR 119 ↔ 500 farkı': sonuclar.some((x) => x.r.A !== x.r.atr500),
    'cümle fitil dalı': cumleler.some((c) => /wicks/.test(c.cumle.en)),
    'cümle ziyaret dalı': cumleler.some((c) => /visited once/.test(c.cumle.en)),
    'işlem kaydı sayfa tavanı (60 × 1000) → null': kayitlar.some((k) => Object.values(k.r.islem).some((x) => x === null)),
  })
  const olculemedi = Object.entries(kapsam).filter(([, x]) => !x).map(([k]) => k)
  const tekSatir = (s) => s.replace(/\[\n\s+(-?[\d.e+-]+(?:,\n\s+-?[\d.e+-]+)*)\n\s+\]/g, (m, ic) => '[' + ic.split(/,\n\s+/).join(',') + ']')
  const v = {
    ad: 'P17 vektörü — kabul ve ret; pilotun kendi kilit ve puan kodu, gerçek Binance spot BTCUSDT kaydı (1m · 1sa · 4sa · aggTrades)',
    kalip: 'kabul-ret', ders: 'P17', kavram: 'T110',
    kaynakIzi: { parametre: 'EP3Z3395', sembol: 'FKM9T2E7', atr: 'AT5HM347', bosSefer: 'SZGMA4E6' },
    karar: 'P17-PLAN-2026-11-06 d1 §3 · K1 (pencere = pilot limit − oluşan mum: 119 / 89) · E1 (VOID bölge başına: yalnız uzanan) · E2 (kapanış ayrı 1sa seriden, dakikadan önce) · K2 (uzanmayan dakika: süre ve best mum uçlarından) · K4 (boş kayıt: pilot VOID, ürün «işlem yok») · dolum yok → ücret yok',
    pilot: {
      dosya: 'icerik/pilotlar/' + PIL_DOSYA, sha256: sha(fs.readFileSync(path.join(PIL, PIL_DOSYA))),
      canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(fs.readFileSync(path.join(PIL, '_canli.js'))) },
      fonksiyonlar: 'window.__P17.sentence (dışa açık); kilit ve puan motoru IIFE içinde → kaynaktan kelimesi kelimesine kesilip aynı sayfada koşuldu (kesitler); fetchKRange/trades = pilotun istekleriyle aynı uç ve parametreler, Node üzerinden gerçek kayıt',
      kesitler: KESIT.map((x) => ({ bas: x.bas, satir: satirNo(x.kod), sha256: sha(x.kod) })),
      sayfaHatalari: hatalar,
    },
    kaynak: { cekildi: new Date().toISOString(), istekler: istekOzeti(cekilenler) },
    sabitler: Object.fromEntries(Object.entries(ders.sabitler).map(([k, x]) => [k, x.deger])),
    mumBicimi: ['openTime', 'open', 'high', 'low', 'close', 'volume', 'closeTime'],
    mum1mBicimi: ['openTime', 'open', 'high', 'low', 'close'],
    havuzNotu: '1m ve 1sa mumlar ortak havuzda (açılış zamanına göre tekil); her sefer kendi aralığını [kilit dakikası, bitiş] havuzdan okur. 1m kapanış zamanı = açılış + 59999 ms.',
    islemBicimi: 'islemler["t0-t1"] = [aggId, T, p, aggId, T, p, …] (dakika [t0, t1] için pilotun trades() cevabı; null = sayfa tavanı)',
    kapsam, olculemedi,
    seferler: kayitlar.map((k) => ({
      bolgeler: k.g.map((x, i) => ({
        id: x.v.id, beklenen: x.v.beklenen, girdi: { kilitMs: x.v.L, kilitFiyat: x.fiyat, taraf: x.v.side, uzaklikAtr: x.v.g, boyAtr: x.v.hh, okuma: x.v.call === 'acc' ? 'KABUL' : 'RET', y0: x.r.y0, y1: x.r.y1, esitlikKaynagi: x.r.esitlikKaynagi || null },
        kilit: { atr119: x.r.A, atr120: x.r.atr120, atr500: x.r.atr500, kapanmis: x.r.kapanmis, j: x.r.j },
        sonuc: k.r.out[i],
      })),
      kilitMumlari1h: k.g[0].kl1.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v, c.T]),
      kilitMumlari4h: k.g[0].kl4.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v, c.T]),
      aralik1m: [k.m1[0][0], k.m1[k.m1.length - 1][0]], aralik1h: [k.h1[0][0], k.h1[k.h1.length - 1][0]],
      islemDakikalari: Object.keys(k.r.islem),
    })),
    havuz1m: [...new Map(kayitlar.flatMap((k) => k.m1).map((x) => [x[0], x])).values()].sort((x, y) => x[0] - y[0]),
    havuz1h: [...new Map(kayitlar.flatMap((k) => k.h1).map((x) => [x[0], x])).values()].sort((x, y) => x[0] - y[0]),
    islemler: Object.fromEntries(kayitlar.flatMap((k) => Object.entries(k.r.islem)).map(([a, x]) => [a, x ? x.flat() : null])),
    redler: sonuclar.filter((x) => !x.r.j.ok).map((x) => ({ id: x.v.id, girdi: { kilitMs: x.v.L, kilitFiyat: x.fiyat, taraf: x.v.side, y0: x.r.y0, y1: x.r.y1 }, j: x.r.j, kilitMumlari1h: x.kl1.map((c) => [c.t, c.o, c.h, c.l, c.c, c.v, c.T]) })),
    cumleler,
  }
  fs.writeFileSync(CIKTI, tekSatir(JSON.stringify(v, null, 1)) + '\n')
  console.log('yazıldı', CIKTI, 'sefer', kayitlar.length, 'ölçülemedi', olculemedi.join(' · ') || 'yok')
})().catch((e) => { console.error(e); process.exit(1) })
