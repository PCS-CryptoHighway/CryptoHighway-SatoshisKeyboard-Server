/* P15 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P15 · P15-PLAN-2026-11-06 d1 §3 + §6.
 *
 * Kalıp `sikisma` (P03 `cagri`'nin perp kardeşi). Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da. `window.P15`
 *   (:523) `fill` · `flowClass` verir; cümle `sentence` (:835) IIFE içinde → kaynaktan birebir çıkarılıp yardımcılarıyla
 *   (`t` :411 · `tdir/fOf/pnl/feeOf` :519-522 · `netSum` :679 · `feeSum` :681) boş sayfada değerlendirilir (P10 emsali).
 * Veri (uydurma yok; kayıt oynatma yok):
 *   (A) ZORUNLU EMİR: Binance USDⓈ-M kamu akışı `fstream …/market/stream?streams=<sym>@forceOrder` CANLI dinlenir
 *       (kamu geçmiş ucu yok, REST 404 — P15-PLAN §0). Dinleme aralığı ve kopuşları kayda girer (kapsam).
 *       Akış sınıfı vakaları: dinleme içindeki her kapanmış 15m mum penceresi × iki yön (yön parametredir, veri değil).
 *   (B) KIRILIM: perp son-işlem 15m mumu (`fapi/v1/klines`, mark değil — §4 S2) geçmişinde P03 kuralı (son 20 kapanmış
 *       mumun tepe/dibi, mum aralığın içinden açılır, içeriden dışarı geçer). Kırılım anı = seviyeyi geçen ilk perp işlemi
 *       (`fapi/v1/aggTrades`). Giriş = seçim anındaki son perp işlemi (motorun `aggTrades?limit=1` eşi, KARAR 42 a).
 *       Çıkış = kırılım mumundan sonraki 5. kapanış; TUTTU = o kapanış seviyenin ötesinde (P03 kuralı).
 *       Bu kırılımların akış penceresi dinleme dışındaysa akış okuması YOK → `part` (dürüst; pilot `flowClass(null)`).
 *   Taker payı (açık mumun `[9]/[5]`, okuma anına dek): geçmişte o anki kısmi mum yeniden kurulamaz → ölçülemedi.
 * Çalıştırma (repo kökünden; ağ + başsız Chrome): node tests/sk/train/uretec/p15-vektor-uret.cjs
 *   SK_P15_DINLE_DK (varsayılan 30) canlı dinleme süresi · SK_P15_GUN (varsayılan 1,8; en çok 1,9 — fapi aggTrades yalnız son 2 günü arar) kırılım taraması geçmişi. */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P15-T099-zorunlu-cikis.html'
const PILOT = path.join(PROJE, 'icerik/pilotlar', PIL_DOSYA)
const CIKTI = path.join(__dirname, '../vektorler/p15.json')
const FREST = 'https://fapi.binance.com/fapi/v1'
const FWS = 'wss://fstream.binance.com/market/stream?streams='
const SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']
const IV_MS = 15 * 60_000, M1 = 60_000, N = 20, M = 5
const DINLE_DK = Number(process.env.SK_P15_DINLE_DK || 30)
const GUN = Math.min(Number(process.env.SK_P15_GUN || 1.8), 1.9) // fapi aggTrades: arama penceresi son 2 gün (Binance -4166)
const SECIM_GECIKME_MS = [10_000, 30_000, 50_000] // seçim anı = kırılım + bu süre (oyuncu girdisi; CALL_S 60 içinde, mum kapanışını geçmez)
const KIRILIM_TAVANI = 12
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

const cekilenler = []
async function getJSON(u) {
  for (let d = 0; d < 5; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200) + ' ' + u); return await r.json() } catch (e) { if (d === 4) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
async function kl(sym, iv, start, end) {
  const out = []
  let s = start
  while (s < end) {
    const u = `${FREST}/klines?symbol=${sym}&interval=${iv}&startTime=${s}&endTime=${end - 1}&limit=1500`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (!a.length) break
    for (const k of a) out.push([k[0], +k[1], +k[2], +k[3], +k[4], +k[5], k[6]])
    s = a[a.length - 1][0] + 1
    if (a.length < 1500) break
  }
  return out
}
async function islemler(sym, start, end) {
  const out = []
  let u = `${FREST}/aggTrades?symbol=${sym}&startTime=${start}&endTime=${end - 1}&limit=1000`
  for (;;) {
    const a = await getJSON(u)
    cekilenler.push(u)
    for (const r of a) if (r.T < end) out.push({ a: r.a, p: +r.p, T: r.T })
    if (a.length < 1000 || a[a.length - 1].T >= end) break
    u = `${FREST}/aggTrades?symbol=${sym}&fromId=${a[a.length - 1].a + 1}&limit=1000`
  }
  return out
}
function istekOzeti(uclar) {
  const g = {}
  for (const u of uclar) { const x = new URL(u); const k = [x.origin + x.pathname, x.searchParams.get('symbol'), x.searchParams.get('interval') || '-'].join(' '); g[k] = (g[k] || 0) + 1 }
  return Object.entries(g).map(([k, n]) => ({ uc: k.split(' ')[0], sembol: k.split(' ')[1], aralik: k.split(' ')[2], istek: n }))
}
function yaz(o) {
  const ph = []
  const r = JSON.stringify(o, (k, v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || typeof x === 'string') && v.some((x) => typeof x === 'number') ? (ph.push(JSON.stringify(v)), `@@${ph.length - 1}@@`) : v), 1)
  return r.replace(/"@@(\d+)@@"/g, (_, i) => ph[+i]) + '\n'
}

/** (A) forceOrder canlı dinleme: gerçek olaylar + kapsam aralıkları (kopuş = yeni aralık). */
function dinle(dk) {
  return new Promise((coz) => {
    const olaylar = [], kapsam = []
    const bitis = Date.now() + dk * M1
    let ws = null, acik = null
    const ac = () => {
      if (Date.now() >= bitis) return bitir()
      ws = new WebSocket(FWS + SYMS.map((s) => s.toLowerCase() + '@forceOrder').join('/'))
      ws.onopen = () => { acik = Date.now() }
      ws.onmessage = (m) => {
        try {
          const d = JSON.parse(m.data).data
          if (!d || d.e !== 'forceOrder') return
          const o = d.o
          olaylar.push({ s: o.s, S: o.S, T: o.T, p: +o.ap || +o.p, q: +o.z || +o.q, usd: (+o.ap || +o.p) * (+o.z || +o.q) })
        } catch (e) { /* bozuk ileti sayılmaz */ }
      }
      ws.onclose = () => { if (acik != null) kapsam.push([acik, Date.now()]); acik = null; if (Date.now() < bitis) setTimeout(ac, 2000); else bitir() }
      ws.onerror = () => { try { ws.close() } catch (e) {} }
    }
    let bitti = false
    const bitir = () => { if (bitti) return; bitti = true; if (acik != null) { kapsam.push([acik, Date.now()]); acik = null } ; try { ws && ws.close() } catch (e) {} ; coz({ olaylar, kapsam }) }
    setTimeout(() => { if (acik != null) { kapsam.push([acik, Date.now()]); acik = null } ; bitti = true; try { ws.onclose = null; ws.close() } catch (e) {} ; coz({ olaylar, kapsam }) }, dk * M1 + 1000)
    ac()
  })
}
/** Pilot `flowOf` girdisi (kaynaktan birebir anlam): pencere [from,to] tek kapsam aralığı içinde değilse kısmi. */
function akisGirdisi(olaylar, kapsam, sym, dir, from, to) {
  let buy = 0, sell = 0, nb = 0, ns = 0
  for (const x of olaylar) if (x.s === sym && x.T >= from && x.T <= to) { if (x.S === 'BUY') { buy += x.usd; nb++ } else { sell += x.usd; ns++ } }
  const tam = kapsam.some(([a, b]) => a <= from && b >= to)
  return { tr: dir > 0 ? buy : sell, ot: dir > 0 ? sell : buy, ntr: dir > 0 ? nb : ns, not: dir > 0 ? ns : nb, part: !tam, from, to }
}

;(async () => {
  console.log('forceOrder dinleniyor', DINLE_DK, 'dk')
  const dinleme = await dinle(DINLE_DK)
  console.log('olay', dinleme.olaylar.length, 'kapsam', dinleme.kapsam.length)
  const simdi = Date.now()

  const HTML = fs.readFileSync(PILOT, 'utf8')
  const L = HTML.split('\n')
  const satir = (n) => L[n - 1]
  const fonk = (ad) => { const i = HTML.indexOf(`\nfunction ${ad}(`); let d = 0; for (let k = HTML.indexOf('{', i); k < HTML.length; k++) { if (HTML[k] === '{') d++; else if (HTML[k] === '}' && --d === 0) return HTML.slice(i + 1, k + 1) } throw new Error('yok ' + ad) }
  const bul = (bas) => { const i = L.findIndex((l) => l.startsWith(bas)); if (i < 0) throw new Error('satır yok ' + bas); return { src: L[i], no: i + 1 } }
  const KAYNAK = { t: bul('const t=(en,tr)=>'), tdir: bul('const tdir='), fOf: bul('const fOf='), pnl: bul('const pnl='), feeOf: bul('const feeOf='),
    netSum: bul('const netSum='), feeSum: bul('const feeSum='), sentence: { src: fonk('sentence'), no: L.findIndex((l) => l.startsWith('function sentence(')) + 1 } }

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + PILOT, { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  const sabitler = await p.evaluate(() => ({ FEE: P15.FEE, SIZE: P15.SIZE, IV: P15.IV, N: P15.N, M: P15.M, CALL_S: P15.CALL_S }))
  await p.evaluate((k) => { window.__P15C = new Function('fill', 'flowClass', `${k.t};${k.tdir};${k.fOf};${k.pnl};${k.feeOf};${k.netSum};${k.feeSum};${k.sentence};return {sentence};`)(P15.fill, P15.flowClass) },
    Object.fromEntries(Object.entries(KAYNAK).map(([a, v]) => [a, v.src])))

  // ═══ A · akış sınıfı (gerçek dinleme pencereleri) ═══
  const akis = []
  const [k0, k1] = [Math.min(...dinleme.kapsam.map((x) => x[0])), Math.max(...dinleme.kapsam.map((x) => x[1]))]
  for (let t = Math.ceil(k0 / IV_MS) * IV_MS - IV_MS; t + IV_MS <= k1; t += IV_MS) {
    for (const sym of SYMS) for (const dir of [1, -1]) {
      const g = akisGirdisi(dinleme.olaylar, dinleme.kapsam, sym, dir, t, t + IV_MS - 1)
      akis.push({ sym, dir, pencere: [t, t + IV_MS - 1], girdi: g, sinif: await p.evaluate((f) => P15.flowClass(f), g) })
    }
  }
  akis.push({ sym: null, dir: null, pencere: null, girdi: null, sinif: await p.evaluate(() => P15.flowClass(null)), not: 'okuma yok → part (pilot :493; Server okuyucu null/hata eşi)' })

  // ═══ B · kırılımlar (perp son-işlem 15m geçmişi) ═══
  const kirilimlar = []
  for (const sym of SYMS) {
    const k = (await kl(sym, '15m', simdi - GUN * 86_400_000 - N * IV_MS, simdi)).filter((r) => r[6] < simdi)
    for (let i = N; i + M < k.length && kirilimlar.filter((x) => x.sym === sym).length < KIRILIM_TAVANI / SYMS.length; i++) {
      const pen = k.slice(i - N, i), hi = Math.max(...pen.map((r) => r[2])), lo = Math.min(...pen.map((r) => r[3])), c = k[i]
      if (!(c[1] <= hi && c[1] >= lo)) continue
      const yukari = c[2] > hi, asagi = c[3] < lo
      if (!yukari && !asagi) continue
      // ilk geçişi dakika dakika bul (1m perp son-işlem mumu), sonra o dakikanın işlem kaydı
      const m1 = await kl(sym, '1m', c[0], c[0] + IV_MS)
      let kir = null
      for (const m of m1) {
        if (!(m[2] > hi || m[3] < lo)) continue
        for (const r of await islemler(sym, m[0], m[0] + M1)) { if (r.p > hi) { kir = { dir: 1, level: hi, ...r }; break } if (r.p < lo) { kir = { dir: -1, level: lo, ...r }; break } }
        if (kir) break
      }
      if (!kir) continue
      const gec = SECIM_GECIKME_MS[kirilimlar.length % SECIM_GECIKME_MS.length]
      const secimMs = Math.min(kir.T + gec, c[6])
      const once = (await islemler(sym, secimMs - 5000, secimMs + 1)).filter((r) => r.T <= secimMs)
      const giris = once.length ? once[once.length - 1] : null
      const cikisMum = k[i + M]
      const tuttu = kir.dir > 0 ? cikisMum[4] > kir.level : cikisMum[4] < kir.level
      const dolum = {}
      for (const [secim, yon] of [['ride', kir.dir], ['fade', -kir.dir]]) dolum[secim] = giris ? await p.evaluate((e, x, d) => P15.fill(e, x, d), giris.p, cikisMum[4], yon) : null
      const fl = dinleme.kapsam.some(([a, z]) => a <= c[0] && z >= secimMs) ? akisGirdisi(dinleme.olaylar, dinleme.kapsam, sym, kir.dir, c[0], secimMs) : null
      kirilimlar.push({
        sym, kirilimMumMs: c[0], aralik: { hi, lo, N }, dir: kir.dir, level: kir.level, kirilan: { a: kir.a, p: kir.p, T: kir.T },
        secimMs, giris: giris && { a: giris.a, p: giris.p, T: giris.T }, cikis: { mumMs: cikisMum[0], kapanis: cikisMum[4], kapanisMs: cikisMum[6] },
        tuttu, dolum, akis: fl, akisSinifi: await p.evaluate((f) => P15.flowClass(f), fl), takerPayi: null,
      })
      console.log('kırılım', sym, new Date(c[0]).toISOString(), kir.dir, tuttu ? 'TUTTU' : 'GERİ', fl ? 'akış' : 'part')
      i += M // aynı sembolde üst üste binen çağrı yok (tek aktif çağrı)
    }
  }
  if (!kirilimlar.some((x) => x.tuttu) || !kirilimlar.some((x) => !x.tuttu)) throw new Error('TUTTU ve GERİ DÖNDÜ ikisi de gerekli')

  // ═══ C · tur listesi → cümle (EN + TR) ═══
  const secimler = ['ride', 'fade', 'pass', 'ride', 'fade']
  const liste = (a) => a.slice(0, 5).map((x, i) => ({ sym: x.sym, dir: x.dir, level: x.level, choice: secimler[i], entry: secimler[i] === 'pass' ? null : x.giris && x.giris.p, exit: x.cikis.kapanis, held: x.tuttu, fl: x.akis, done: true }))
  const turlar = []
  for (let s = 0; s + 5 <= kirilimlar.length && turlar.length < 2; s += 5) {
    const l = liste(kirilimlar.slice(s, s + 5))
    const cumle = {}
    for (const dil of ['en', 'tr']) cumle[dil] = await p.evaluate((x, d) => { CK.setLang(d); return __P15C.sentence(x) }, l, dil)
    turlar.push({ ad: `tur-${turlar.length + 1}`, liste: l, cumle })
  }
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const siniflar = akis.reduce((o, x) => ((o[x.sinif] = (o[x.sinif] || 0) + 1), o), {})
  const v = {
    ad: 'P15 vektörü — sıkışan tarafın zorunlu çıkışı; pilotun kendi fonksiyonları, gerçek Binance USDⓈ-M kaydı',
    kalip: 'sikisma', ders: 'P15',
    pilot: { dosya: 'icerik/pilotlar/' + PIL_DOSYA, sha256: sha(PILOT), canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(path.join(PROJE, 'icerik/pilotlar/_canli.js')) },
      fonksiyonlar: 'window.P15.fill/flowClass (:523) · sentence + yardımcılar kaynaktan: ' + Object.entries(KAYNAK).map(([a, x]) => `${a} :${x.no}`).join(' · '), sayfaHatalari: hatalar },
    karar: 'P15-PLAN d1: perp son-işlem 15m (mark değil, §4 S2) · akış sınıfı okuma yok/kısmi → part, sıkışan $ > 0 ∧ > karşı $ → on, değilse off; eşik yok · giriş seçim anındaki son perp işlemi · çıkış 5. kapanış · TUTTU = seviye ötesi',
    kaynak: { cekildi: new Date(simdi).toISOString(), dinlemeDk: DINLE_DK, taramaGun: GUN, istekler: istekOzeti(cekilenler) },
    pilotSabitleri: sabitler,
    dinleme: { kapsam: dinleme.kapsam, olaySayisi: dinleme.olaylar.length, olaylar: dinleme.olaylar },
    akis, akisSiniflari: siniflar,
    kirilimlar, turlar,
    olculemedi: {
      ...(siniflar.on ? {} : { akisOn: 'dinleme süresinde ZORUNLU AKIŞ (on) penceresi oluşmadı; kural S-P15-2 birim testinde' }),
      takerPayi: 'geçmişte okuma anındaki kısmi mum ([9]/[5]) yeniden kurulamaz; canlı okuma S-P15-2/canlı pencerede',
      voidOffline: 'canlı kopuş üretilmedi; kural (kopusVoidEdilirMi) S-P15-2 testinde',
      secimsiz: 'seçimsiz çağrı (CALL_S dolar, yanıt yok) vektörde yok: turlar yalnız ride · fade · pass seçimleriyle kuruldu; seçimsiz akış (TurServisi.kararVerSunucu, sayılmaz) S-P15-2 testinde',
      kirilimAkis: kirilimlar.some((x) => x.akis) ? null : 'geçmiş kırılımların akış penceresi dinleme dışında → part (okuma yok, dürüst)',
    },
  }
  fs.writeFileSync(CIKTI, yaz(v))
  console.log('yazıldı', CIKTI, 'akış', JSON.stringify(siniflar), 'kırılım', kirilimlar.length, 'tur', turlar.length, 'olay', dinleme.olaylar.length)
})().catch((e) => { console.error(e); process.exit(1) })
