/* P09 rejim vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P09 · P09-PLAN-2026-11-02 §3 sözleşmesi.
 *
 * Veri: Binance spot BTCUSDT 15m kamu kaydı (`data-api.binance.vision/api/v3/klines`, anahtarsız, uydurma yok).
 * Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da (icerik/pilotlar/P09-T012-trend-yatay.html ·
 *   `window.__P09` = boxOf · watr · verdict · fakes · sentence · hesap; pilot :707). Sayfanın ağı kapalıdır
 *   (WebSocket boş, http isteği iptal) → pilot OFFLINE kalır, yalnız saf fonksiyonlar çağrılır.
 * Kural (sözleşme §3, pilottan birebir): kutu = kilitten önce KAPANMIŞ son BOXN mum · pencere = kilit mumundan
 *   sonraki WIN mum · ATR = Wilder(14), kilitten önce kapanmış son NK mum (KARAR 34; pilot canlıda limit NK'nin
 *   son mumu oluşan mum olduğundan NK−1 kapanmış mumla hesaplar → `pilotCanli` ayrı alan, P04 `pilotSma` emsali).
 * Ürün alanları (pilot ekran hesabının aynısı, sabitler pilot :256'dan okunur): trendUst/trendAlt (:303-305
 *   `hi+AWAY·atr` / `lo−AWAY·atr`) · konum (posTxt :507: İÇERİDE / ±(uzaklık ÷ ATR)) · yonPayi (boxOf `dir`).
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p09-vektor-uret.cjs   (SK_P09_BITIS_MS ile pencere sabitlenebilir) */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P09-T012-trend-yatay.html'
const PILOT = path.join(PROJE, 'icerik/pilotlar', PIL_DOSYA)
const CANLI_JS = path.join(PROJE, 'icerik/pilotlar/_canli.js')
const CIKTI = path.join(__dirname, '../vektorler/p09.json')
const REST = 'https://data-api.binance.vision/api/v3'
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

// Pilot sabit satırı (:256) — değerler sayfa kaynağından okunur, buraya elle yazılmaz.
const HTML = fs.readFileSync(PILOT, 'utf8')
const SATIR = HTML.split('\n').findIndex((l) => l.startsWith("const SYM='BTCUSDT',IV='15m'")) + 1
if (!SATIR) throw new Error('pilot sabit satırı yok')
const KS = Object.fromEntries(
  HTML.split('\n')[SATIR - 1].replace(/^const /, '').replace(/;.*$/, '').split(',').map((x) => {
    const [k, v] = x.split('=')
    return [k, /^'/.test(v) ? v.slice(1, -1) : Function(`return ${v}`)()]
  }),
)
const { IVMS, NK, BOXN, WIN, AWAY } = KS
const uclar = []

async function al(params) {
  const u = new URL(`${REST}/klines`)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v))
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'CryptoHighway-Server/Train-vektor' } })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      uclar.push(u.toString())
      return await r.json()
    } catch (e) {
      if (i === 4) throw e
      await new Promise((z) => setTimeout(z, 2000))
    }
  }
}

;(async () => {
  // Bitiş: son KAPANMIŞ 15m mumun açılışı (ya da sabitlenmiş an). 1000 mum ≈ 10,4 gün.
  const simdi = Number(process.env.SK_P09_BITIS_MS || Date.now())
  const sonAcilis = Math.floor(simdi / IVMS) * IVMS - IVMS
  const ham = await al({ symbol: KS.SYM, interval: KS.IV, endTime: sonAcilis + IVMS - 1, limit: 1000 })
  const mumlar = ham.filter((k) => k[0] <= sonAcilis).map((k) => [k[0], +k[1], +k[2], +k[3], +k[4], k[6]])
  for (let i = 1; i < mumlar.length; i++) if (mumlar[i][0] !== mumlar[i - 1][0] + IVMS) throw new Error(`boşluk @${mumlar[i - 1][0]}`)
  const nes = (r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], T: r[5] })

  // Kilit anları: her 2 saatte bir, mumun 7. dakikası + 1 sn (kilit mumu ne kutuya ne pencereye girer).
  const ilkKilit = mumlar[NK][0] + 7 * 60_000 + 1000
  const kilitler = []
  for (let L = ilkKilit; ; L += 8 * IVMS) {
    const ws = Math.floor(L / IVMS) * IVMS + IVMS
    if (ws + (WIN - 1) * IVMS > sonAcilis) break
    kilitler.push(L)
  }

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + PILOT, { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))

  const okumalar = []
  for (const [i, L] of kilitler.entries()) {
    const once = mumlar.filter((r) => r[5] < L)
    const ws = Math.floor(L / IVMS) * IVMS + IVMS
    const pen = mumlar.filter((r) => r[0] >= ws && r[0] < ws + WIN * IVMS)
    const cs = [...once.slice(-NK), ...pen].map(nes)
    const csCanli = [...once.slice(-(NK - 1)), ...pen].map(nes)
    const r = await p.evaluate((cs, csCanli, L) => {
      const P = window.__P09
      return { hesap: P.hesap(cs, L), pilotCanli: P.hesap(csCanli, L), kutu: P.boxOf(cs.filter((c) => c.T < L)) }
    }, cs, csCanli, L)
    if (!r.hesap || r.hesap.sonuc === null) throw new Error(`kilit ${L}: hesap yok`)
    const h = r.hesap
    const z = { hi: h.box.hi, lo: h.box.lo, atr: h.atr }
    const konum = (fiyat) => (fiyat >= z.lo && fiyat <= z.hi
      ? { yer: 'ICERIDE', atr: 0 }
      : { yer: fiyat > z.hi ? 'UST' : 'ALT', atr: (fiyat > z.hi ? fiyat - z.hi : z.lo - fiyat) / z.atr })
    const son = pen[WIN - 1]
    okumalar.push({
      id: `k${i + 1}`,
      kilitMs: L,
      kutuSonMumMs: once[once.length - 1][0],
      winStart: ws,
      winEnd: ws + WIN * IVMS,
      kutu: { ust: h.box.hi, alt: h.box.lo, ilkMumMs: h.box.t0, sonMumMs: h.box.t1, ilkAcilis: once.slice(-BOXN)[0][1], sonKapanis: once[once.length - 1][4] },
      beklenen: {
        atr: h.atr,
        yukseklikAtr: h.hAtr,
        yonPayi: h.box.dir,
        trendUst: z.hi + AWAY * z.atr,
        trendAlt: z.lo - AWAY * z.atr,
        pencereMum: h.n,
        sahte: h.fake,
        st: h.sonuc,
        endClose: son[4],
        resT: son[5],
        sonKonum: konum(son[4]),
        araKonum: konum(pen[7][4]),
      },
      pilotCanli: { atr: r.pilotCanli.atr, yukseklikAtr: r.pilotCanli.hAtr, st: r.pilotCanli.sonuc },
    })
  }

  // Cümle vakaları: pilot sentence() iki dilde. Okuma seçimi belirlenimci (sıra tekse TREND, çiftse RANGE);
  // her daldan bir vaka aranır (pilot :610-630: dar/geniş → yönlü/yatay → sahte kırılım → yalnız isabet).
  const zler = okumalar.map((o, i) => ({ n: i + 1, call: i % 2 ? 'range' : 'trend', st: o.beklenen.st, hAtr: o.beklenen.yukseklikAtr, dir: o.beklenen.yonPayi, fake: o.beklenen.sahte, atr: o.beklenen.atr }))
  const puanli = zler.filter((x) => x.st === 'trend' || x.st === 'range')
  const dal = (t) => {
    const N = t.some((x) => x.hAtr <= KS.NARROW), W = t.some((x) => x.hAtr > KS.NARROW)
    const D = t.some((x) => x.dir >= KS.DIRY), F = t.some((x) => x.dir < KS.DIRY)
    const R = t.some((x) => x.st === 'range'), T = t.some((x) => x.st === 'trend')
    return N && W ? 'dar' : D && F ? 'yonlu' : R && T ? 'sahte' : null
  }
  const vakalar = [{ ad: 'tum', zs: zler }]
  const ara = (kosul) => {
    for (let a = 0; a < puanli.length; a++) for (let b2 = a + 1; b2 < puanli.length; b2++) for (let c = b2 + 1; c < puanli.length; c++) {
      const t = [puanli[a], puanli[b2], puanli[c]]
      if (dal(t) === kosul) return t
    }
    return null
  }
  for (const d of ['dar', 'yonlu', 'sahte', null]) {
    const t = ara(d)
    vakalar.push(t ? { ad: `dal-${d ?? 'yalnizIsabet'}`, zs: t } : { ad: `dal-${d ?? 'yalnizIsabet'}`, zs: null })
  }
  const kararsiz = zler.find((x) => x.st === 'mixed')
  if (kararsiz) vakalar.push({ ad: 'kararsiz-dahil', zs: [...puanli.slice(0, 3), kararsiz] })
  const cumleler = []
  for (const v of vakalar) {
    if (!v.zs) { cumleler.push({ ad: v.ad, bulunamadi: 'gerçek okumalarda bu dal oluşmadı' }); continue }
    const r = await p.evaluate((zs) => {
      const s = (dil) => { window.CK.setLang(dil); return window.__P09.sentence(zs) }
      const o = { en: s('en'), tr: s('tr') }
      window.CK.setLang('en')
      return o
    }, v.zs)
    cumleler.push({ ad: v.ad, dal: dal(v.zs.filter((x) => x.st === 'trend' || x.st === 'range')), okumalar: v.zs.map((x) => `k${x.n}`), secimler: v.zs.map((x) => x.call), beklenen: r })
  }
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const sayim = {}
  for (const o of okumalar) sayim[o.beklenen.st] = (sayim[o.beklenen.st] ?? 0) + 1
  const ph = []
  const yaz = (o) => JSON.stringify(o, (k, v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || typeof x === 'string') && v.some((x) => typeof x === 'number') ? (ph.push(JSON.stringify(v)), `@@${ph.length - 1}@@`) : v), 1).replace(/"@@(\d+)@@"/g, (_, i) => ph[+i]) + '\n'
  fs.writeFileSync(CIKTI, yaz({
    ad: 'P09 rejim (ALGI) vektörleri — pilot sayfasının kendi hesabı, gerçek BTCUSDT 15m mumları',
    kalip: 'rejim',
    ders: 'P09',
    kavram: 'T012',
    kaynakIzi: { kural: 'EP2GJ9NZ', akis: 'FKM9T2E7', aralik: 'MAVJMJWV', atr: 'AT5HM347', mum: 'FKHRHFWR' },
    karar: 'P09-PLAN-2026-11-02 §3 sözleşmesi · DERSLER KARAR 3 (dolum yok → ücret yok) · KARAR 5 (oyuncu yokken sunucu) · KARAR 10 (kural aynen) · KARAR 34 (Wilder ATR, kilitte dondurulur) · KARAR 140 (VOID okuma başına; bu vektörde kayıt boşluğu yok)',
    pilot: {
      dosya: `icerik/pilotlar/${PIL_DOSYA}`,
      sha256: sha(PILOT),
      canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(CANLI_JS) },
      sabitSatiri: SATIR,
      cagrilan: ['window.__P09.hesap (→ boxOf · watr · fakes · verdict)', 'window.__P09.boxOf', 'window.__P09.sentence (CK.setLang en/tr)'],
      degisiklik: 'Başsız Chrome (puppeteer-core, M0/domtest); WebSocket boş, http istekleri iptal → sayfa OFFLINE, saf fonksiyonlar değişmeden çağrıldı.',
      sayfaHatalari: hatalar,
    },
    kaynak: { endpointler: uclar, bitisMs: sonAcilis + IVMS - 1 },
    atrNotu: `beklenen.atr = Wilder ATR(14), kilitten önce kapanmış son NK=${NK} mum (sözleşme §3; atr.ts ile aynı tanım). pilotCanli = pilotun canlı hâli: /klines limit NK'nin son mumu oluşan mum → NK−1 kapanmış mum (kayıt; kural aynı, yalnız tohum uzunluğu farklı).`,
    sabitler: KS,
    mumBicimi: ['openTime', 'open', 'high', 'low', 'close', 'closeTime'],
    mumlar15m: mumlar,
    sayim,
    okumalar,
    cumleler,
  }))
  console.log(`p09 vektörü: ${okumalar.length} okuma ${JSON.stringify(sayim)} · cümle ${cumleler.map((c) => c.ad + (c.bulunamadi ? '✗' : '')).join(' ')} → ${path.relative(process.cwd(), CIKTI)}`)
})().catch((e) => { console.error(e); process.exit(1) })
