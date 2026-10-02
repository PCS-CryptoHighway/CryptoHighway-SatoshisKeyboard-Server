/* TS-2a vektör üreticisi (ürün kodu değil; test fikstürü üretir) — ÇIKIŞ = TP/SL'ye dokunan İLK GERÇEK ÖRNEK.
 * TS-K (DERSLER KARAR 42 c, 2026-10-02): TP bekleyen emirdir → değen ilk işlemle kapanır, dolum SEVİYEDEN
 * (kural 'seviye'); SL tetiklenen piyasa emridir → dolum tetikleyen işlemin fiyatından (kayma görünür).
 * KARAR 42 b: mum yalnız "dokunuş yok" kanıtı — seviyeye değen mum işlem kaydı ister, yoksa VOID "veri yok".
 * Kanıt (gerçek Binance kaydı, uydurma yok):
 *   'c' canlı 1s örnek  = 1s kline kapanışı (o saniyenin son işlemi; işlem yoksa örnek yok), zaman = kline kapanışı
 *   'a' aggTrade        = Binance aggTrades (gerçek işlem sırası, kimlik a)
 *   'm' kapanmış 1m mum = yalnız seviyeye DEĞMEYEN dakikalar (dokunuş yok kesin) — örnekle aynı sonucu verir
 * Para/kayıt: pilotun KENDİ fonksiyonları başsız Chrome'da (P01 plan/settle/stats/sentence/beMove ·
 * P05 hesap/basabas + sayfa kaynağından birebir detect/topSym/maybeFlag/close/stats/cumle). ATR: Wilder (KARAR 34),
 * pilot SMA ayrı alan. Çıkış kuralı burada AYRICA yazıldı (kalıptan bağımsız). */
const fs = require('fs')
const crypto = require('crypto')
const path = require('path')

// Proje kökü (repo'nun bir üstü: icerik/ ve M0/ burada). Çalıştırma:
//   node tests/sk/train/uretec/vektor-uret.cjs   (ağ + başsız Chrome; vektörleri yeniden yazar)
const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const CIKTI = path.join(__dirname, '../vektorler')
const REST = 'https://data-api.binance.vision/api/v3'
const M15 = 900_000, M1 = 60_000
const cekilenler = []
function istekOzeti(uclar) {
  const g = {}
  for (const u of uclar) {
    const x = new URL(u)
    const k = [x.origin + x.pathname, x.searchParams.get('symbol'), x.searchParams.get('interval') || '-'].join(' ')
    const s = +(x.searchParams.get('startTime') || 0), e = +(x.searchParams.get('endTime') || 0)
    const o = g[k] || (g[k] = { istek: 0, ilk: null, son: null })
    o.istek++
    if (s && (o.ilk === null || s < o.ilk)) o.ilk = s
    if (e && (o.son === null || e > o.son)) o.son = e
  }
  return Object.entries(g).map(([k, o]) => ({ uc: k.split(' ')[0], sembol: k.split(' ')[1], aralik: k.split(' ')[2], istek: o.istek, ilkStartTime: o.ilk, sonEndTime: o.son }))
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

async function getJSON(u) {
  for (let d = 0; d < 5; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json() } catch (e) { if (d === 4) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
async function kl(sym, iv, start, end) {
  const out = []
  let s = start
  while (s < end) {
    const u = `${REST}/klines?symbol=${sym}&interval=${iv}&startTime=${s}&endTime=${end - 1}&limit=1000`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (!a.length) break
    for (const k of a) out.push([k[0], +k[1], +k[2], +k[3], +k[4], +k[5], k[6]])
    s = a[a.length - 1][0] + 1
    if (a.length < 1000) break
  }
  return out
}
async function aggTrades(sym, start, end) {
  const out = []
  let u = `${REST}/aggTrades?symbol=${sym}&startTime=${start}&endTime=${end - 1}&limit=1000`
  for (;;) {
    const a = await getJSON(u)
    cekilenler.push(u)
    for (const r of a) if (r.T < end) out.push(r)
    if (a.length < 1000 || a[a.length - 1].T >= end) break
    u = `${REST}/aggTrades?symbol=${sym}&fromId=${a[a.length - 1].a + 1}&limit=1000`
  }
  return out
}
const P = (r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], T: r[6] })
function wilder(ks, n = 14) {
  if (ks.length < n + 1) return null
  const tr = []
  for (let i = 1; i < ks.length; i++) { const p = ks[i - 1], c = ks[i]; tr.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c))) }
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n
  for (let i = n; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n
  return a
}

// ── kanıt ──
const ornek1s = async (sym, M, sonra = -Infinity) => (await kl(sym, '1s', M, M + M1)).filter((r) => r[5] > 0 && r[6] > sonra).map((r) => ['c', r[6], r[4]])
const kt = (x) => x[1]
const sirala = (a) => a.slice().sort((x, y) => kt(x) - kt(y) || (x[0] === 'a' && y[0] === 'a' ? x[3] - y[3] : 0))

// ── çıkış kuralı (bağımsız yazım; kalıp başlığındaki kurallar) ──
function yurut(o, kanit) { // o: {yon,tp,sl,girisMs,bitisMs}
  const slO = (f) => o.yon * (f - o.sl) <= 0, tpO = (f) => o.yon * (f - o.tp) >= 0
  for (const x of sirala(kanit)) {
    if (x[0] !== 'm') {
      const t = x[1], p = x[2]
      if (t <= o.girisMs) continue
      if (slO(p)) return { neden: 'SL', fiyat: p, kural: 'ornek', t, kanit: x }
      if (tpO(p)) return { neden: 'TP', fiyat: o.tp, kural: 'seviye', t, kanit: x, isabetFiyati: p }
      if (o.bitisMs != null && t >= o.bitisMs) return { neden: 'SURE', fiyat: p, kural: 'ornek', t, kanit: x }
      continue
    }
    const [, t, op, h, l, , , T] = x
    if (T <= o.girisMs) continue
    if (o.bitisMs != null && t >= o.bitisMs) return slO(op) ? { neden: 'SL', fiyat: op, kural: 'acilis', t, kanit: x } : tpO(op) ? { neden: 'TP', fiyat: o.tp, kural: 'seviye', t, kanit: x, isabetFiyati: op } : { neden: 'SURE', fiyat: op, kural: 'acilis', t, kanit: x }
    const slD = o.yon > 0 ? l <= o.sl : h >= o.sl, tpD = o.yon > 0 ? h >= o.tp : l <= o.tp
    const gK = t <= o.girisMs, bK = o.bitisMs != null && T >= o.bitisMs
    if (!gK) { if (slO(op)) return { neden: 'SL', fiyat: op, kural: 'acilis', t, kanit: x }; if (tpO(op)) return { neden: 'TP', fiyat: o.tp, kural: 'seviye', t, kanit: x, isabetFiyati: op } }
    if (gK || bK || (slD && tpD)) { if (slD || tpD) return { void: gK ? 'giris-anini-kapsayan-mum' : bK ? 'sure-anini-kapsayan-mum' : 'ayni-mumda-tp-ve-sl', t, kanit: x }; continue }
    if (slD || tpD) return { void: 'seviyeye-degen-mum', t, kanit: x } // KARAR 42 b
  }
  return null
}

/** Hibrit kanıt: başlangıçtan itibaren dakika dakika; seviyeye değen ya da sınır dakikası → 1s örnek, yoksa 1m mum. */
async function kanitKur(sym, m1, basMs, sinirlar, degerMi, dur) {
  const kanit = []
  const M0 = basMs - (basMs % M1)
  for (let M = M0; ; M += M1) {
    const c = m1.get(M)
    if (!c) throw new Error('1m mum yok ' + sym + ' ' + M)
    const sinir = sinirlar.some((s) => s >= M && s < M + M1) || M === M0
    if (sinir || degerMi(P(c), M)) kanit.push(...(await ornek1s(sym, M, basMs)))
    else kanit.push(['m', ...c])
    if (dur(kanit, M)) return kanit
    if (M - M0 > 6 * 3_600_000) throw new Error('kanıt 6 saati aştı')
  }
}

async function sayfa(b, dosya) {
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + path.join(PIL, dosya), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  return { p, hatalar }
}
function fonksiyonKaynagi(html, ad) {
  const i = html.indexOf(`\nfunction ${ad}(`)
  if (i < 0) throw new Error('yok: ' + ad)
  let j = html.indexOf('{', i), d = 0
  for (let k = j; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}') { d--; if (d === 0) return { src: html.slice(i + 1, k + 1), satir: html.slice(0, i + 1).split('\n').length } } }
  throw new Error('kapanmadı: ' + ad)
}
function yaz(o) {
  const ph = []
  const r = JSON.stringify(o, (k, v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || typeof x === 'string') && v.some((x) => typeof x === 'number') ? (ph.push(JSON.stringify(v)), `@@${ph.length - 1}@@`) : v), 1)
  return r.replace(/"@@(\d+)@@"/g, (_, i) => ph[+i]) + '\n'
}

;(async () => {
  const BAS = Date.parse('2026-09-29T00:00:00Z')
  const btc15 = await kl('BTCUSDT', '15m', BAS - 520 * M15, BAS + 4 * 86_400_000)
  const btc1arr = await kl('BTCUSDT', '1m', BAS, BAS + 2 * 86_400_000)
  const btc1 = new Map(btc1arr.map((r) => [r[0], r]))
  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })

  // ═══ P01 ═══
  const { p: p1, hatalar: h1 } = await sayfa(b, 'P01-T024-risk-odul.html')
  const atrAt = (seri, T0) => { const k = seri.filter((r) => r[6] < T0).slice(-500); return { n: k.length, w: wilder(k.map(P)), son: k[k.length - 1][0] } }
  const girisAl = async (T) => { const s = (await kl('BTCUSDT', '1s', T, T + 1000))[0]; return { zamanMs: s[6], fiyat: s[4] } } // canlı örnek: o saniyenin son işlemi
  async function p01Vaka(ad, aciklama, giris, a, b2, kanit, ek = {}) {
    const atr = atrAt(btc15, giris.zamanMs)
    const son60 = btc15.filter((r) => r[0] <= giris.zamanMs).slice(-60).map(P)
    const r = await p1.evaluate((son60, T0, e, atrW, a, b2) => {
      const atrSma = CK.atr(son60.filter((c) => c.T < T0), 14)
      return { atrSma, sma: P01.plan(e, atrSma, a, b2), wilder: P01.plan(e, atrW, a, b2), beW: P01.beMove(e, atrW) }
    }, son60, giris.zamanMs, giris.fiyat, atr.w, a, b2)
    const pl = r.wilder
    const cik = yurut({ yon: 1, tp: pl.tp, sl: pl.sl, girisMs: giris.zamanMs, bitisMs: null }, kanit)
    const kap = cik && !cik.void ? await p1.evaluate((pl, x) => P01.settle(pl, x), pl, cik.fiyat) : null
    return { ad, aciklama, a, b: b2, giris, atr: { wilder: atr.w, sma: r.atrSma, fark: atr.w - r.atrSma, mumSayisi: atr.n, sonMumMs: atr.son }, kanit: sirala(kanit), beklenen: { plan: pl, planSma: r.sma, basaBas: r.beW, cikis: cik, kapanis: kap }, ...ek }
  }
  const p01Tur = async (T, a, b2, ad, aciklama, ek) => {
    const g = await girisAl(T)
    const { w } = atrAt(btc15, g.zamanMs)
    const tp = g.fiyat + a * w, sl = g.fiyat - b2 * w
    const kanit = await kanitKur('BTCUSDT', btc1, g.zamanMs, [], (m) => m.h >= tp || m.l <= sl, (k) => !!yurut({ yon: 1, tp, sl, girisMs: g.zamanMs, bitisMs: null }, k))
    return p01Vaka(ad, aciklama, g, a, b2, kanit, ek)
  }
  const p01 = []
  const T1 = BAS + 7 * 1000 // 00:00:07 — sınır dışı bir saniye
  for (const [ad, a, b2, kosul, acik] of [
    ['p01-tp-1x1x', 1, 1, (c) => c.neden === 'TP' && c.kural === 'seviye', 'TP 1× / SL 1×: TP\'ye değen ilk işlem kapatır; TP bekleyen emir → dolum SEVİYEDEN (KARAR 42 c)'],
    ['p01-sl-1x1x', 1, 1, (c) => c.neden === 'SL' && c.kural === 'ornek', 'SL\'nin ötesindeki ilk örnek: kayma kadar −RISK\'ten kötü'],
    ['p01-kaydirici-alt-0.5x0.5x', 0.5, 0.5, (c) => c.kural === 'ornek' || c.kural === 'seviye', 'kaydırıcının alt ucu'],
    ['p01-kaydirici-ust-3x3x', 3, 3, (c) => c.kural === 'ornek' || c.kural === 'seviye', 'kaydırıcının üst ucu'],
    ['p01-ornek-1x2x', 1, 2, (c) => c.kural === 'ornek' || c.kural === 'seviye', 'KARAR 7(c) oranı TP 1× / SL 2×'],
  ]) {
    let v = null
    for (let T = T1; T < T1 + 86_400_000 && !v; T += M15) {
      const x = await p01Tur(T, a, b2, ad, acik)
      if (x.beklenen.cikis && !x.beklenen.cikis.void && kosul(x.beklenen.cikis)) v = x
    }
    if (!v) throw new Error('BULUNAMADI ' + ad)
    p01.push(v); console.log('P01', ad, v.beklenen.cikis.neden, v.kanit.length)
  }
  // AYNI DAKİKADA TP+SL: son 30 gün 1m'de giriş = önceki dakikanın son saniyesi, dakika iki seviyeyi de içerir
  {
    const B30 = BAS - 26 * 86_400_000
    const m15 = await kl('BTCUSDT', '15m', B30 - 520 * M15, BAS)
    const m1 = await kl('BTCUSDT', '1m', B30, BAS)
    let bulundu = null
    for (let i = 1; i < m1.length && !bulundu; i++) {
      const c = m1[i]
      if (c[2] - c[3] < 120) continue
      const k = m15.filter((r) => r[6] < c[0]).slice(-500)
      if (k.length < 500) continue
      const w = wilder(k.map(P))
      const e = m1[i - 1][4]
      if (c[2] - e >= 0.5 * w && e - c[3] >= 0.5 * w) bulundu = { c, e, w, prev: m1[i - 1], m15 }
    }
    if (!bulundu) throw new Error('aynı dakika TP+SL bulunamadı')
    const { c, prev } = bulundu
    const s1prev = await kl('BTCUSDT', '1s', c[0] - 1000, c[0])
    const giris = { zamanMs: s1prev[0][6], fiyat: s1prev[0][4] }
    const atr = (() => { const k = bulundu.m15.filter((r) => r[6] < giris.zamanMs).slice(-500); return { n: k.length, w: wilder(k.map(P)), son: k[k.length - 1][0] } })()
    const tp = giris.fiyat + 0.5 * atr.w, sl = giris.fiyat - 0.5 * atr.w
    const ag = await aggTrades('BTCUSDT', c[0], c[0] + M1)
    const agKanit = ag.map((r) => ['a', r.T, +r.p, r.a, +r.q])
    const agCik = yurut({ yon: 1, tp, sl, girisMs: giris.zamanMs, bitisMs: null }, agKanit)
    const kes = agKanit.filter((x) => x[1] < agCik.t || (x[1] === agCik.t && x[3] <= agCik.kanit[3]))
    const s1 = await ornek1s('BTCUSDT', c[0], giris.zamanMs)
    const s1Cik = yurut({ yon: 1, tp, sl, girisMs: giris.zamanMs, bitisMs: null }, s1)
    const mumCik = yurut({ yon: 1, tp, sl, girisMs: giris.zamanMs, bitisMs: null }, [['m', ...c]])
    const son60 = bulundu.m15.filter((r) => r[0] <= giris.zamanMs).slice(-60).map(P)
    const r = await p1.evaluate((son60, T0, e, atrW, x1, x2) => {
      const atrSma = CK.atr(son60.filter((c) => c.T < T0), 14)
      const pl = P01.plan(e, atrW, 0.5, 0.5)
      return { atrSma, pl, sma: P01.plan(e, atrSma, 0.5, 0.5), be: P01.beMove(e, atrW), agKap: P01.settle(pl, x1), s1Kap: x2 == null ? null : P01.settle(pl, x2) }
    }, son60, giris.zamanMs, giris.fiyat, atr.w, agCik.fiyat, s1Cik && !s1Cik.void ? s1Cik.fiyat : null)
    p01.push({
      ad: 'p01-ayni-dakika-tp-sl-aggTrades', aciklama: 'Aynı 1m mumda TP ve SL: mum tek başına sırayı vermez → VOID; gerçek sıra Binance aggTrades’ten (KARAR 33), dolum o işlemin fiyatından',
      a: 0.5, b: 0.5, giris, atr: { wilder: atr.w, sma: r.atrSma, fark: atr.w - r.atrSma, mumSayisi: atr.n, sonMumMs: atr.son },
      atrMumlari: bulundu.m15.filter((r) => r[6] < giris.zamanMs).slice(-500),
      kanit: kes, kanitMum: [['m', ...c]], kanit1s: s1,
      beklenen: { plan: r.pl, planSma: r.sma, basaBas: r.be, cikis: agCik, kapanis: r.agKap, mumCikis: mumCik, cikis1s: s1Cik, kapanis1s: r.s1Kap, dakikadakiIslem: ag.length },
    })
    console.log('P01 aynı dakika', new Date(c[0]).toISOString(), 'agg', ag.length, 'ilk', agCik.neden, 'mum', mumCik && mumCik.void, '1s', s1Cik && (s1Cik.neden || s1Cik.void))
  }
  // mum yedeği, tek seviye: dokunuş dakikası örnek yerine 1m mumla verilir → seviyeden dolum, yaklaşık
  {
    const v = p01.find((x) => x.ad === 'p01-tp-1x1x')
    const kanit = v.kanit.filter((x) => x[1] < v.beklenen.cikis.t - (v.beklenen.cikis.t % M1))
    const M = v.beklenen.cikis.t - (v.beklenen.cikis.t % M1)
    kanit.push(['m', ...btc1.get(M)])
    const yv = await p01Vaka('p01-mum-yedegi-tek-seviye', 'Dokunuş dakikası işlem kaydı yerine 1m mumla gelirse (aggTrades yok): mum yalnız "dokunuş yok" kanıtıdır → VOID “veri yok” (KARAR 42 b; eski "seviyeden, yaklaşık" yedeği kalktı)', v.giris, 1, 1, kanit)
    if (!yv.beklenen.cikis || yv.beklenen.cikis.void !== 'seviyeye-degen-mum') throw new Error('mum yedeği vakası VOID vermedi: ' + JSON.stringify(yv.beklenen.cikis && { ...yv.beklenen.cikis, kanit: undefined }))
    p01.push(yv)
    // mum yedeği, açılış: kaçan dakikalar verilmedi (yalnız kural sınaması; üründe TS-1 aggTrades ile doldurur ya da VOID) →
    // TP ötesinde AÇILAN ilk mum: çıkış = açılış (o mumun ilk işlemi)
    const girisDakikasi = v.giris.zamanMs - (v.giris.zamanMs % M1)
    let sonraki = null
    for (let M = v.beklenen.cikis.t - (v.beklenen.cikis.t % M1) + M1; M < v.beklenen.cikis.t + 3_600_000 && !sonraki; M += M1) { const c = btc1.get(M); if (c && c[1] >= v.beklenen.plan.tp) sonraki = c }
    if (!sonraki) throw new Error('TP ötesinde açılan mum yok')
    const av = await p01Vaka('p01-mum-yedegi-acilis', 'Kaçan dakikalar verilmedi (yalnız kural sınaması): ilk mum TP ötesinde açılır → açılış o mumun ilk işlemidir; TP bekleyen emir → dolum SEVİYEDEN (KARAR 42 c)', v.giris, 1, 1, [...v.kanit.filter((x) => x[1] < girisDakikasi + M1 && x[0] !== 'm'), ['m', ...sonraki]])
    if (!av.beklenen.cikis || av.beklenen.cikis.kural !== 'seviye' || av.beklenen.cikis.isabetFiyati !== sonraki[1]) throw new Error('açılış vakası beklenen kuralı vermedi')
    p01.push(av)
  }
  // girişi kapsayan mum (15m) seviyeye değiyor → VOID (sıra/zaman mumda yok)
  {
    let v = null
    for (let T = T1; T < T1 + 86_400_000 && !v; T += M15) {
      const g = await girisAl(T + 7 * M1)
      const { w } = atrAt(btc15, g.zamanMs)
      const c15 = btc15.find((r) => r[0] === T - (T % M15))
      if (c15[2] >= g.fiyat + 0.5 * w || c15[3] <= g.fiyat - 0.5 * w) v = await p01Vaka('p01-giris-mumu-void', '15m mum girişi kapsıyor ve seviyeye değiyor: dokunuş girişten önce mi sonra mı mumda yok → VOID “veri yok”', g, 0.5, 0.5, [['m', ...c15]])
    }
    p01.push(v)
  }
  // açık kalan tur: girişten sonraki 30 dk seviyesiz
  {
    let v = null
    for (let T = T1; T < T1 + 86_400_000 && !v; T += M15) {
      const g = await girisAl(T)
      const { w } = atrAt(btc15, g.zamanMs)
      const tp = g.fiyat + 3 * w, sl = g.fiyat - 3 * w
      const mins = []
      for (let M = g.zamanMs - (g.zamanMs % M1); M < g.zamanMs + 30 * M1; M += M1) mins.push(btc1.get(M))
      if (mins.every((c) => c[2] < tp && c[3] > sl)) v = await p01Vaka('p01-acik-kalir-3x3x', '30 dk gerçek kanıt (ilk dakika 1s örnek, sonra 1m mum): seviyeye dokunuş yok → tur ACIK', g, 3, 3, [...(await ornek1s('BTCUSDT', mins[0][0], g.zamanMs)), ...mins.slice(1).map((c) => ['m', ...c])])
    }
    p01.push(v)
  }
  // 10 turluk sefer 1×/1×: sonraki tur önceki çıkıştan sonraki ilk 15m+7 sn’de
  const sefer = []
  {
    let T = BAS + 6 * 3_600_000 + 7_000
    for (let i = 0; i < 10; i++) {
      const v = await p01Tur(T, 1, 1, `p01-sefer-tur-${i + 1}`, 'sefer turu')
      if (!v.beklenen.cikis || v.beklenen.cikis.void) throw new Error('sefer turu kapanmadı / VOID')
      sefer.push(v)
      T = v.beklenen.cikis.t - (v.beklenen.cikis.t % M15) + M15 + 7_000
    }
  }
  const seferPilot = await p1.evaluate((turlar) => {
    const r = turlar.map((v, i) => Object.assign({}, v.beklenen.plan, { i: i + 1, res: v.beklenen.cikis.neden, exit: v.beklenen.cikis.fiyat, gross: v.beklenen.kapanis.gross, fee: v.beklenen.kapanis.fee, pnl: v.beklenen.kapanis.net }))
    const s = P01.stats(r)
    CK.setLang('en'); const en = P01.sentence(s); CK.setLang('tr'); const tr = P01.sentence(s); CK.setLang('en')
    return { stats: s, cumle: { en, tr } }
  }, sefer)
  const P01HTML = fs.readFileSync(path.join(PIL, 'P01-T024-risk-odul.html'), 'utf8')
  const satirBul = (html, bas) => { const L = html.split('\n'); const i = L.findIndex((l) => l.trimStart().startsWith(bas)); if (i < 0) throw new Error('satır yok: ' + bas); return { no: i + 1, metin: L[i].trim() } }
  const bildirim = (html, bas, adlar) => { const l = satirBul(html, bas); const decl = l.metin.replace(/\/\*.*$/, ''); return { satir: l.no, deger: new Function(decl.replace(/^let /, 'const ') + `;return {${adlar.join(',')}}`)() } }
  const nitelik = (html, id) => { const l = satirBul(html, `<input class="tam${id === 'sl' ? ' sl' : ''}" type="range" id="${id}"`); const g = (a) => +l.metin.match(new RegExp(a + '="([^"]+)"'))[1]; return { satir: l.no, min: g('min'), max: g('max'), step: g('step'), value: g('value') } }
  fs.writeFileSync(path.join(CIKTI, 'p01.json'), yaz({
    ad: 'P01 vektörü — çıkış = TP/SL’ye dokunan ilk gerçek örnek; pilotun kendi hesap fonksiyonları',
    kalip: 'tp-sl-tur', ders: 'P01',
    pilot: { dosya: 'icerik/pilotlar/P01-T024-risk-odul.html', sha256: sha(path.join(PIL, 'P01-T024-risk-odul.html')), canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(path.join(PIL, '_canli.js')) }, fonksiyonlar: 'window.P01.plan/settle/stats/sentence/beMove · CK.atr (_canli.js:75)', sayfaHatalari: h1 },
    karar: 'Ders metni “The first trade that touches TP or SL closes it.” (KARAR 10: kalıp düzelir) · KARAR 42 c: TP dolumu SEVİYEDEN, SL tetikleyen işlemden · KARAR 42 b: seviyeye değen mum işlem kaydı ister, yoksa VOID · KARAR 33 boşluk → aggTrades, yoksa VOID · KARAR 34 Wilder (pilot SMA ayrı alan)',
    kaynak: { cekildi: new Date().toISOString(), istekler: istekOzeti(cekilenler.filter((u) => u.includes('BTCUSDT'))), not: 'Binance geçmiş kaydı (data-api.binance.vision). Kanıt: c = 1s kline kapanışı (canlı 1s örneğin geçmiş karşılığı; işlem olmayan saniye örneksiz) · a = aggTrade (gerçek işlem sırası) · m = seviyeye değmeyen 1m mum. ATR = girişten önce kapanmış son 500 15m mum. İstekler uç/sembol/aralık başına özet (aggTrades sayfaları fromId ile).' },
    pilotSabitleri: { FEE: bildirim(P01HTML, 'const FEE=', ['FEE']), RISK_N_IV: bildirim(P01HTML, 'const RISK=', ['RISK', 'N', 'IV']), tp: nitelik(P01HTML, 'tp'), sl: nitelik(P01HTML, 'sl') },
    kanitBicimi: { c: ['c', 'zamanMs', 'fiyat'], a: ['a', 'T', 'fiyat', 'aggId', 'adet'], m: ['m', 'openTime', 'open', 'high', 'low', 'close', 'volume', 'closeTime'] },
    atrMumlari: { sembol: 'BTCUSDT', aralik: '15m', mumlar: btc15 },
    vakalar: p01,
    sefer: { turlar: sefer.map((v) => v.ad), turVakalari: sefer, pilot: seferPilot },
  }))
  console.log('P01 bitti', p01.length, 'hata', h1.length)

  // ═══ P05 ═══
  const SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']
  const D15 = { BTCUSDT: btc15 }
  for (const s of SYMS.slice(1)) D15[s] = await kl(s, '15m', BAS - 520 * M15, BAS + 4 * 86_400_000)
  const { p: p5, hatalar: h5 } = await sayfa(b, 'P05-T030-gec-giris.html')
  const H5 = fs.readFileSync(path.join(PIL, 'P05-T030-gec-giris.html'), 'utf8')
  const KS = {}
  for (const ad of ['detect', 'topSym', 'maybeFlag', 'close', 'stats', 'cumle']) KS[ad] = fonksiyonKaynagi(H5, ad)
  const bild5 = (bas, adlar) => bildirim(H5, bas, adlar)
  const p05Sabit = {
    FEE: bild5('const FEE=', ['FEE']), SYMS: bild5('const SYMS=', ['SYMS']), IV: bild5('const IV=', ['IV', 'IV_MS']),
    temel: bild5('const WIN=', ['WIN', 'ATRN', 'FLAG_MS', 'ROUND_MS', 'SIZE', 'NEED', 'SERIES', 'COOL', 'START_BAL']),
    TH: bild5('let TH=', ['TH']), CHASE: bild5('const CHASE=', ['CHASE']),
    yenidenKurma: (() => { const l = satirBul(H5, 'SYMS.forEach(s=>{if(D[s]&&D[s].ratio<TH*'); return { satir: l.no, deger: +l.metin.match(/ratio<TH\*([0-9.]+)/)[1] } })(),
  }
  const taramaYap = (K15x, anlarx) => p5.evaluate((K15, anlar, KS, wilderSrc) => {
    const wilderF = new Function('return ' + wilderSrc)()
    const P = (r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], T: r[6] })
    const sonuc = {}
    for (const tur of ['sma', 'wilder']) {
      const ENV = { now: 0 }
      const CKx = tur === 'sma' ? CK : Object.assign({}, CK, { atr: (k, n) => wilderF(k.slice(-500), n) })
      const f = new Function('ENV', 'CK', 'K', `
        const SYMS=['BTCUSDT','ETHUSDT','SOLUSDT'],WIN=3,ATRN=14;let TH=2.5;const D={},armed={};SYMS.forEach(s=>{D[s]=null;armed[s]=true});
        let cur=null,net='live',coolUntil=0;const RD=globalThis.Date;const Date=class extends RD{static now(){return ENV.now}};
        ${KS.detect.src}\n${KS.topSym.src}\n${KS.maybeFlag.src}
        return {detect,maybeFlag,D,get cur(){return cur},set cur(v){cur=v}};`)
      const Kc = {}
      const h = f(ENV, CKx, Kc)
      const isaretler = []
      for (const T of anlar) {
        for (const s of ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']) { Kc[s] = K15[s].filter((r) => r[0] < T).map(P); h.detect(s) }
        ENV.now = T
        h.maybeFlag()
        if (h.cur) { const c = h.cur; isaretler.push({ sembol: c.sym, dir: c.dir, atr: c.atr, th: c.th, origin: c.origin, originT: c.originT, flagT: c.flagT, flagP: c.flagP }); h.cur = null }
      }
      sonuc[tur] = isaretler
    }
    return sonuc
  }, K15x, anlarx, KS, wilder.toString())
  const anlar = []
  for (let T = BAS; T < BAS + 3 * 86_400_000; T += M15) anlar.push(T)
  const tarama = await taramaYap(D15, anlar)
  const EK_BAS = BAS - 7 * 86_400_000
  const D15ek = {}
  for (const s of SYMS) D15ek[s] = await kl(s, '15m', EK_BAS - 520 * M15, BAS)
  const ekAnlar = []
  for (let T = EK_BAS; T < BAS; T += M15) ekAnlar.push(T)
  const ekTarama = await taramaYap(D15ek, ekAnlar)
  console.log('P05 tarama wilder', tarama.wilder.length, 'sma', tarama.sma.length, 'ek', ekTarama.wilder.length)

  const p05 = []
  const istenen = new Set(['target', 'stop', 'time', 'pass', 'back', 'expired', 'chase'])
  const ROUND = 120 * M1, FLAG = 15 * M1
  const m1Onbellek = {}
  for (const [is, D15x, ekten] of [...tarama.wilder.map((x) => [x, D15, false]), ...ekTarama.wilder.map((x) => [x, D15ek, true])]) {
    if (!istenen.size) break
    const B = is.flagT
    const anahtarM = is.sembol + B
    if (!m1Onbellek[anahtarM]) m1Onbellek[anahtarM] = new Map((await kl(is.sembol, '1m', B, B + FLAG + ROUND + 2 * M15)).map((r) => [r[0], r]))
    const m1 = m1Onbellek[anahtarM]
    const zirveBas = (() => {
      const w = D15x[is.sembol].filter((r) => r[0] < B).slice(-3).map(P)
      const u = [is.flagP, ...w.filter((c) => c.t > is.originT).map((c) => (is.dir > 0 ? c.h : c.l))]
      return is.dir > 0 ? Math.max(...u) : Math.min(...u)
    })()
    for (const [secim, gecikme] of [['gir', 20_999], ['gir', 4 * M1 + 7_999], ['gir', 10 * M1 + 7_999], ['gir', 14 * M1 + 31_999], ['birak', 61_999], [null, 0]]) {
      const geriMi = (f) => is.dir * (f - is.origin) <= 0
      let decT = null, decP = null
      if (secim) { const s = (await kl(is.sembol, '1s', B + gecikme - 999, B + gecikme + 1))[0]; decT = s[6]; decP = s[4]; if (geriMi(decP)) continue }
      // kanıt: işaret dakikasından; işaret penceresi (karar yoksa) → başlangıca değen dakika örnek; karar sonrası seviyeler
      let olay = null, cikis = null, kanit = []
      const tp = secim === 'gir' ? decP + is.dir * Math.abs(decP - is.origin) : null
      const bitis = secim ? decT + ROUND : null
      const sonMs = B + FLAG
      const deger = (m, M) => {
        if (!secim || M + M1 <= decT) return is.dir > 0 ? m.l <= is.origin : m.h >= is.origin
        if (secim === 'birak') return false
        return is.dir > 0 ? m.l <= is.origin || m.h >= tp : m.h >= is.origin || m.l <= tp
      }
      const sinirlar = secim ? [decT, bitis] : []
      kanit = await kanitKur(is.sembol, m1, B, sinirlar, deger, (k, M) => {
        const s = sirala(k)
        if (!secim) {
          for (const x of s) {
            const t = x[1]
            if (x[0] !== 'm') { if (t <= B) continue; if (geriMi(x[2])) { olay = 'back'; cikis = { fiyat: x[2], t, kural: 'ornek', kanit: x }; return true } if (t >= sonMs) { olay = 'expired'; cikis = { fiyat: null, t, kanit: x, kural: 'ornek' }; return true } continue }
            if (x[7] <= B) continue
            if (t >= sonMs) { olay = geriMi(x[2]) ? 'back' : 'expired'; cikis = { fiyat: olay === 'back' ? x[2] : null, t, kural: 'acilis', kanit: x }; return true }
            if (geriMi(x[2])) { olay = 'back'; cikis = { fiyat: x[2], t, kural: 'acilis', kanit: x }; return true }
            if (is.dir > 0 ? x[5] <= is.origin : x[4] >= is.origin) throw new Error('back dakikası örneklenmeliydi')
            if (x[7] >= sonMs - 1) { olay = 'expired'; cikis = { fiyat: null, t, kural: null, kanit: x }; return true }
          }
          return false
        }
        // karar öncesi geri dönüş olduysa (pilot turu kapatırdı) bu karar zamanlaması geçersiz
        for (const x of s) { if (x[0] !== 'm' && x[1] > B && x[1] < decT && geriMi(x[2])) { olay = 'gecersiz'; return true } }
        if (secim === 'birak') {
          for (const x of s) { if (x[0] !== 'm' && x[1] >= bitis) { olay = 'pass'; cikis = { fiyat: x[2], t: x[1], kural: 'ornek', kanit: x }; return true } if (x[0] === 'm' && x[1] >= bitis) { olay = 'pass'; cikis = { fiyat: x[2], t: x[1], kural: 'acilis', kanit: x }; return true } }
          return false
        }
        const c = yurut({ yon: is.dir, tp, sl: is.origin, girisMs: decT, bitisMs: bitis }, s)
        if (!c) return false
        if (c.void) { olay = 'void'; return true }
        olay = c.neden === 'TP' ? 'target' : c.neden === 'SL' ? 'stop' : 'time'
        cikis = c
        return true
      })
      if (olay === 'gecersiz' || olay === 'void') continue
      const kov = secim === 'gir' && Math.max(0, (is.dir * (decP - is.flagP)) / is.atr) >= 0.5
      const tip = !secim ? olay : secim === 'birak' ? 'pass' : olay
      const anahtar = istenen.has(tip) ? tip : kov && istenen.has('chase') ? 'chase' : null
      if (!anahtar || (ekten && anahtar !== 'back')) continue
      // pilot close(): hiP/loP/best ve oluşan 15m'ler AYNI kanıttan (zirve gösterim değeri)
      const s = sirala(kanit)
      const acilista = cikis && cikis.kural === 'acilis'
      let hiP = is.flagP, loP = is.flagP, best = decP
      const K15 = D15x[is.sembol].filter((r) => r[0] < B).map(P)
      const kova = new Map()
      for (const x of s) {
        const t = x[1]
        if (x[0] !== 'm' ? t <= B : x[7] <= B) continue
        if (cikis && (t > cikis.t || (x[0] === 'a' && cikis.kanit && t === cikis.t && x[3] > cikis.kanit[3]))) break
        const son = cikis && x === cikis.kanit
        const [lo, hi, o0, c0] = x[0] === 'm' ? (son && acilista ? [x[2], x[2], x[2], x[2]] : [x[4], x[3], x[2], x[5]]) : [x[2], x[2], x[2], x[2]]
        hiP = Math.max(hiP, hi); loP = Math.min(loP, lo)
        if (secim && (x[0] !== 'm' ? t > decT : x[7] > decT)) {
          if (x[0] !== 'm') best = is.dir > 0 ? Math.max(best, x[2]) : Math.min(best, x[2])
          else if (son && acilista) best = is.dir > 0 ? Math.max(best, x[2]) : Math.min(best, x[2])
          else if (x[1] <= decT) best = is.dir > 0 ? Math.max(best, x[5]) : Math.min(best, x[5])
          else if (bitis && x[7] >= bitis) best = is.dir > 0 ? Math.max(best, x[2]) : Math.min(best, x[2])
          else best = is.dir > 0 ? Math.max(best, x[3]) : Math.min(best, x[4])
        }
        const kb = t - (t % M15)
        const k = kova.get(kb) || { t: kb, o: o0, h: -Infinity, l: Infinity, c: c0, T: kb + M15 - 1 }
        k.h = Math.max(k.h, hi); k.l = Math.min(k.l, lo); k.c = c0
        kova.set(kb, k)
      }
      for (const k of [...kova.values()].sort((a, b2) => a.t - b2.t)) K15.push(k)
      const cikisMs = olay === 'expired' ? sonMs : cikis.t
      const kayit = await p5.evaluate((KS, is, secim, decT, decP, olay, cikisFiyati, cikisMs, K15, hiP, loP, best) => {
        const SIZE = 1000, ROUND_MS = 120 * 60000
        const ENV = { now: cikisMs }
        const f = new Function('ENV', 'CK', 'P05', 'Kin', 'curIn', `
          const K={};K[curIn.sym]=Kin;let cur=curIn,rounds=[],coolUntil=0;const IV_MS=900000,COOL=900000;
          const RD=globalThis.Date;const Date=class extends RD{static now(){return ENV.now}};
          const dayKey=ms=>{const d=new RD(ms);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
          const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const hesap=P05.hesap;function save(){}function render(){}
          ${KS.close.src}
          return {close,get rounds(){return rounds}};`)
        const c = { phase: secim === 'gir' ? 'pos' : secim === 'birak' ? 'pass' : 'flag', sym: is.sembol, dir: is.dir, atr: is.atr, th: is.th, origin: is.origin, originT: is.originT, flagT: is.flagT, flagP: is.flagP, hiP, loP, best }
        if (secim) {
          Object.assign(c, { decT, decP, deadline: decT + ROUND_MS })
          if (secim === 'gir') { const dist = Math.abs(decP - is.origin); const h = P05.hesap({ dir: is.dir, qty: SIZE / decP, entry: decP, stop: is.origin }); Object.assign(c, { sl: is.origin, tp: decP + is.dir * dist, qty: h.qty, risk: h.risk, riskGross: h.riskGross, feeIn: h.feeIn }) }
        }
        const h = f(ENV, CK, P05, K15, c)
        const mode = secim === 'gir' ? 'enter' : secim === 'birak' ? 'pass' : 'missed'
        const reason = olay === 'target' ? 'target' : olay === 'stop' ? 'stop' : olay === 'time' || olay === 'pass' ? 'time' : olay
        h.close(mode, reason, cikisFiyati)
        const r = h.rounds[0]; delete r.k
        return { r, be: secim === 'gir' ? P05.basabas(decP, is.dir, is.atr) : null }
      }, KS, is, secim, decT, decP, olay, cikis ? cikis.fiyat : null, cikisMs, K15, hiP, loP, best)
      const kayitMetin = Object.assign({}, kayit.r)
      if (kayit.r.decP != null) kayitMetin.pastATR = Math.max(0, (is.dir * (kayit.r.decP - is.flagP)) / is.atr)
      const kes = cikis && cikis.kanit ? s.filter((x) => x[1] <= cikis.t) : s
      p05.push({ ad: `p05-${anahtar}`, isaretKaynagi: ekten ? 'ek tarama 2026-09-22…09-28 (yalnız back için)' : 'tarama', isaret: is, zirveBaslangic: zirveBas, karar: secim ? { secim, decT, decP, fiyatKaynagi: '1s örnek (karar saniyesinin son işlemi)' } : null, kanit: kes, beklenen: { olay, cikisFiyati: cikis ? cikis.fiyat : null, cikisMs, cikisKurali: cikis ? cikis.kural || null : null, kayit: kayit.r, kayitMetin, basaBas: kayit.be } })
      istenen.delete(anahtar)
      console.log('P05 vaka', anahtar, olay, kes.length)
    }
  }
  if (istenen.size) throw new Error('P05 eksik: ' + [...istenen])
  const girisler = p05.filter((v) => v.karar && v.karar.secim === 'gir')
  const karneYap = (kayitlar) => p5.evaluate((KS, rs) => {
    const f = new Function('CK', 'P05', 'NOW', `
      const RD=globalThis.Date;const Date=class extends RD{static now(){return NOW}};
      const dayKey=ms=>{const d=new RD(ms);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
      const T=(en,tr)=>CK.t(en,tr);const f1=n=>n==null||!isFinite(n)?'—':n.toFixed(1);
      const f2=n=>n==null||!isFinite(n)?'—':(n>0?'+':n<0?'−':'')+Math.abs(n).toFixed(2);
      const mmss=ms=>{ms=Math.max(0,ms);const s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),z=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+z:m+':'+z};
      const CHASE=0.5;${KS.stats.src}\n${KS.cumle.src}
      return {stats,cumle};`)
    const h = f(CK, P05, rs.length ? rs[rs.length - 1].exitT : 0)
    const s = h.stats(rs)
    CK.setLang('en'); const en = h.cumle(s); CK.setLang('tr'); const tr = h.cumle(s); CK.setLang('en')
    return { stats: s, cumle: { en, tr } }
  }, KS, kayitlar)
  fs.writeFileSync(path.join(CIKTI, 'p05.json'), yaz({
    ad: 'P05 vektörü — çıkış = ilk gerçek örnek; pilotun kendi fonksiyonları (sayfa kaynağından birebir)',
    kalip: 'tp-sl-tur', ders: 'P05',
    pilot: { dosya: 'icerik/pilotlar/P05-T030-gec-giris.html', sha256: sha(path.join(PIL, 'P05-T030-gec-giris.html')), fonksiyonlar: Object.fromEntries(Object.entries(KS).map(([k, v]) => [k, `satır ${v.satir}`])), disaAcik: 'window.P05.hesap/basabas', sayfaHatalari: h5 },
    karar: 'Ders metni: ilk dokunan işlem kapatır (KARAR 10) · KARAR 42 c: TP dolumu SEVİYEDEN, SL tetikleyen işlemden · KARAR 33 aggTrades/VOID · KARAR 34 Wilder (`tarama.sma` denetim izi) · “işaretin ötesi” işaret fiyatından (`kayitMetin`; pilot :425 eşikten — `kayit`) · işaret anı = veri anı',
    kaynak: { cekildi: new Date().toISOString(), istekler: istekOzeti(cekilenler), not: 'Binance geçmiş kaydı. Kanıt biçimi P01 ile aynı. Tarama: 2026-09-29…10-01 her 15m kapanışında üç sembol (kurulum taşınır, açık tur/bekleme yok sayılır). Karar fiyatı = karar saniyesinin 1s örneği.' },
    pilotSabitleri: p05Sabit,
    kanitBicimi: { c: ['c', 'zamanMs', 'fiyat'], a: ['a', 'T', 'fiyat', 'aggId', 'adet'], m: ['m', 'openTime', 'open', 'high', 'low', 'close', 'volume', 'closeTime'] },
    degerlendirme: { anlar, mumlar15m: Object.fromEntries(SYMS.map((s) => [s, D15[s].filter((r) => r[0] < BAS + 3 * 86_400_000)])) },
    tarama,
    vakalar: p05,
    karne: { turlar: girisler.map((v) => v.ad), pilot: await karneYap(girisler.map((v) => v.beklenen.kayit)), metin: await karneYap(girisler.map((v) => v.beklenen.kayitMetin)), not: '`metin` = pilot stats()/cumle(), kayıtlarda yalnız pastATR ders metnine göre; `pilot` = pilot :425 — denetim izi' },
  }))
  console.log('P05 bitti', p05.length, 'hata', h5.length)
  await b.close()
})().catch((e) => { console.error('HATA', e); process.exit(1) })
