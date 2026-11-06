/* P14 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P14 · P14-PLAN-2026-11-06 d1 §3 sözleşmesi.
 *
 * Kalıp `zamana-yayma`, P14 kipi (P06 kardeşi). Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da
 *   (`window.P14` :437 → riskOf · curveRate · yeniSefer · dolum · ozetle · GAUGE · FEE).
 * Veri: Binance spot kamu kaydı (anahtarsız, uydurma yok):
 *   gösterge = DOLUM ANINDAN önce kapanmış 1d mumların kapanışı (kapanış zamanı < dolum T; en çok son 1000, en az 60;
 *   P14-PLAN K4 · pilot `closesAt` `c.T < t`), adım dolumu = `T_k`'den sonraki ilk gerçek işlem (aggTrade, T ≥ T_k;
 *   kalıbın kayıt yolu, KARAR 42 b), bitiş = `START + n × aralık`'tan sonraki ilk gerçek işlem.
 * Sefer listesi aşağıda (SEFERLER): her biri gerçek bir geçmiş penceredir; vaka etiketleri (ucuz/orta/pahalı adım,
 *   YUMUŞAK/YETİŞ, dry, nobuy, nogauge, berabere, ücret farkı) ölçülen sonuçtan okunur. Bulunamayan vaka «ölçülemedi»
 *   diye vektöre yazılır (uydurma yok).
 * En kötü / en iyi an: pilot `isaretle` yalnız dolum anlarında çağrılır (vektörde canlı tik yok) → adım fiyatları üstünden.
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p14-vektor-uret.cjs */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P14-Y032-degerleme-hizi.html'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const DERS = path.join(__dirname, '../../../../src/content/sk/train/dersler/p14.json')
const CIKTI = path.join(__dirname, '../vektorler/p14.json')
const REST = 'https://data-api.binance.vision/api/v3'
const IV_MS = { '1m': 60_000, '1h': 3_600_000, '1d': 86_400_000 }
const GUN = 86_400_000
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const t = (s) => Date.parse(s)

// Gerçek geçmiş pencereler. `beklenen` yalnız seçimin nedeni; vaka etiketi ölçülen sonuçtan gelir.
const SEFERLER = [
  { ad: 'sol-ucuz-yetis-30x1d', sym: 'SOLUSDT', bas: t('2026-07-25T12:00:00Z'), n: 30, iv: '1d', amount: 1000, start: 'catch', pick: 'paced', beklenen: 'ucuz dönem, YETİŞ ×2 → nakit tükendi' },
  { ad: 'sol-ucuz-yetis-60x1d', sym: 'SOLUSDT', bas: t('2026-07-25T12:00:00Z'), n: 60, iv: '1d', amount: 5000, start: 'catch', pick: 'flat', beklenen: 'ucuzdan ortaya geçiş, uzun kuyruk' },
  { ad: 'eth-karisik-yumusak-30x1d', sym: 'ETHUSDT', bas: t('2026-04-20T12:00:00Z'), n: 30, iv: '1d', amount: 5000, start: 'gentle', pick: 'flat', beklenen: 'ortadan ucuza geçiş, YUMUŞAK' },
  { ad: 'btc-pahali-yumusak-30x1d', sym: 'BTCUSDT', bas: t('2025-01-10T12:00:00Z'), n: 30, iv: '1d', amount: 5000, start: 'gentle', pick: 'paced', beklenen: 'pahalı dönem → hızlı hiç almadı' },
  { ad: 'sol-yeni-liste-7x1d', sym: 'SOLUSDT', bas: t('2020-08-20T12:00:00Z'), n: 7, iv: '1d', amount: 1000, start: 'gentle', pick: 'paced', beklenen: 'liste 2020-08-11 → kapanmış gün < 60 → gösterge yok' },
  { ad: 'eth-ucuz-yetis-7x1h', sym: 'ETHUSDT', bas: t('2026-11-05T12:00:00Z'), n: 7, iv: '1h', amount: 1000, start: 'catch', pick: 'paced', beklenen: '1h adım, gösterge gün içinde sabit kapanışlarla' },
  { ad: 'btc-orta-yumusak-14x1m', sym: 'BTCUSDT', bas: t('2026-11-05T12:00:00Z'), n: 14, iv: '1m', amount: 5000, start: 'gentle', pick: 'flat', beklenen: '1m adım, orta bölge → alım yok' },
  // Günlük kapanış taramasında berabere adayıydı; gerçek dolumla tutmadı (vektörde olduğu gibi kalır: gerçek sefer).
  { ad: 'sol-yetis-14x1d-0824', sym: 'SOLUSDT', bas: t('2026-08-24T12:00:00Z'), n: 14, iv: '1d', amount: 1000, start: 'catch', pick: 'flat', beklenen: 'berabere adayıydı (günlük kapanış), gerçek dolumla tutmadı' },
  { ad: 'sol-yetis-7x1d-0827', sym: 'SOLUSDT', bas: t('2026-08-27T12:00:00Z'), n: 7, iv: '1d', amount: 1000, start: 'catch', pick: 'paced', beklenen: 'berabere adayıydı (günlük kapanış), gerçek dolumla tutmadı' },
  { ad: 'sol-yetis-7x1d-0824', sym: 'SOLUSDT', bas: t('2026-08-24T12:00:00Z'), n: 7, iv: '1d', amount: 5000, start: 'catch', pick: 'paced', beklenen: 'berabere adayıydı (günlük kapanış), gerçek dolumla tutmadı' },
  // Berabere: 3.318 gerçek pencere (2024-12+, aggTrade kaydı tutulan dönem) gerçek dolumla tarandı, |fark| ≤ nakit × BERABERE tutan ilk ikisi.
  // Başlangıç 00:00 UTC: dolum gün dönümünden hemen sonra → bir önceki gün kapanmış sayılır (K4 sınırı).
  { ad: 'sol-berabere-yumusak-7x1d', sym: 'SOLUSDT', bas: t('2026-07-28T00:00:00Z'), n: 7, iv: '1d', amount: 1000, start: 'gentle', pick: 'paced', beklenen: 'berabere (gerçek dolum taraması)' },
  { ad: 'eth-berabere-yetis-60x1d', sym: 'ETHUSDT', bas: t('2026-04-30T00:00:00Z'), n: 60, iv: '1d', amount: 1000, start: 'catch', pick: 'flat', beklenen: 'berabere (gerçek dolum taraması)' },
]

const cekilenler = []
async function getJSON(u) {
  for (let d = 0; d < 6; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json() } catch (e) { if (d === 5) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
async function gunluk(sym) {
  const out = []
  let s = 0
  for (;;) {
    const u = `${REST}/klines?symbol=${sym}&interval=1d&startTime=${s}&limit=1000`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (!a.length) break
    for (const k of a) out.push({ t: k[0], c: +k[4], T: k[6] })
    s = a[a.length - 1][0] + 1
    if (a.length < 1000) break
  }
  return out
}
/** `T0`'dan sonraki (T ≥ T0) ilk gerçek fiyat örneği. Önce aggTrade (kalıbın kayıt yolu); borsa kaydı tutmuyorsa
 * (aggTrades ~2024-11 öncesini vermiyor: kimlikle arama en eski tutulan işlemi döndürür) 1s mum = kalıbın canlı yolu
 * (ilk hacimli saniyenin kapanışı). Örnek T0'dan 1 saatten geç ise vektör durur (uydurma dolum yok). */
async function ilkIslem(sym, T0) {
  for (const pencere of [60_000, 3_600_000]) {
    const u = `${REST}/aggTrades?symbol=${sym}&startTime=${T0}&endTime=${T0 + pencere - 1}&limit=1`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (a.length && a[0].T >= T0 && a[0].T < T0 + 3_600_000) return { a: a[0].a, T: a[0].T, p: +a[0].p, kaynak: 'aggTrade' }
  }
  for (let s = T0; s < T0 + 3_600_000; s += 1_000_000) {
    const u = `${REST}/klines?symbol=${sym}&interval=1s&startTime=${s}&endTime=${Math.min(s + 999_999, T0 + 3_599_999)}&limit=1000`
    const a = await getJSON(u)
    cekilenler.push(u)
    const k = a.find((x) => +x[5] > 0)
    if (k) return { a: null, T: k[6], p: +k[4], saniye: k[0], kaynak: '1s' }
  }
  return null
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

;(async () => {
  const ders = JSON.parse(fs.readFileSync(DERS, 'utf8'))
  const S = (k) => ders.sabitler[k].deger
  const gunler = {}
  for (const sym of [...new Set(SEFERLER.map((s) => s.sym))]) gunler[sym] = await gunluk(sym)

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + path.join(PIL, PIL_DOSYA), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  const pilotSabitleri = await p.evaluate(() => ({ FEE: P14.FEE, GAUGE: P14.GAUGE }))

  // Ders sabitleri = pilot sabitleri (tek kaynak; sapma vektörü durdurur).
  const egri = String(S('HIZ_EGRISI')).split(',').map((x) => x.split(':').map(Number))
  const [minG, maxG] = String(S('GOSTERGE_PENCERE')).split(',').map(Number)
  const G = pilotSabitleri.GAUGE
  const esit = [
    ['FEE', S('FEE'), pilotSabitleri.FEE], ['GOSTERGE_PENCERE min', minG, G.minDays], ['GOSTERGE_PENCERE max', maxG, G.maxDays],
    ['ALIM_BOLGESI', S('ALIM_BOLGESI'), G.buyZone], ['HIZ_EGRISI', JSON.stringify(egri), JSON.stringify(G.curve)],
    ['YETIS_KAT', S('YETIS_KAT'), G.catchUp], ['MIN_DOLUM', S('MIN_DOLUM'), G.minFill],
  ]
  for (const [ad, a, c] of esit) if (a !== c) throw new Error(`ders sabiti ≠ pilot: ${ad} ${a} ${c}`)

  const seferler = []
  for (const s of SEFERLER) {
    const ivMs = IV_MS[s.iv]
    const adimlar = []
    for (let k = 0; k < s.n; k++) {
      const Tk = s.bas + k * ivMs
      const dol = await ilkIslem(s.sym, Tk)
      if (!dol) throw new Error(`işlem yok ${s.ad} adım ${k}`)
      const kap = gunler[s.sym].filter((g) => g.T < dol.T)
      adimlar.push({ k, Tk, dolum: dol, gunSayisi: kap.length, sonKapanisMs: kap.length ? kap[kap.length - 1].T : null, kapanislar: kap.slice(-maxG).map((g) => g.c) })
    }
    const bitisMs = s.bas + s.n * ivMs
    const bitis = await ilkIslem(s.sym, bitisMs)
    if (!bitis) throw new Error('bitiş işlemi yok ' + s.ad)
    const cfg = { sym: s.sym, amount: s.amount, n: s.n, iv: s.iv, start: s.start, pick: s.pick }
    const r = await p.evaluate((c, t0, ads, endP) => {
      const run = P14.yeniSefer(c, t0)
      const puanlar = []
      for (const a of ads) { const g = P14.riskOf(a.kapanislar, a.dolum.p); puanlar.push(g); P14.dolum(run, a.dolum.p, a.dolum.T, 'live', g) }
      return { run, puanlar, ozet: P14.ozetle(run, endP), egriler: puanlar.map((g) => ({ gentle: P14.curveRate(g ? g.risk : null, false), catch: P14.curveRate(g ? g.risk : null, true) })) }
    }, cfg, s.bas, adimlar, bitis.p)
    const d = r.ozet.B.pl - r.ozet.A.pl
    const tie = s.amount * S('BERABERE')
    const kaz = Math.abs(d) <= tie ? null : d > 0 ? 'paced' : 'flat'
    const satirlar = r.run.steps.map((st, i) => ({
      k: st.k, Tk: adimlar[i].Tk, dolum: adimlar[i].dolum, gunSayisi: adimlar[i].gunSayisi, sonKapanisMs: adimlar[i].sonKapanisMs,
      puan: r.puanlar[i] ? r.puanlar[i].risk : null, z: r.puanlar[i] ? r.puanlar[i].z : null, pencere: r.puanlar[i] ? r.puanlar[i].n : null,
      bolge: r.puanlar[i] == null ? null : r.puanlar[i].risk <= G.buyZone ? 'ucuz' : r.puanlar[i].risk >= 100 - G.buyZone ? 'pahali' : 'orta',
      pay: st.rate, payYumusak: r.egriler[i].gentle, payYetis: r.egriler[i].catch, aP: st.a, bP: st.b, not: st.note,
    }))
    seferler.push({ ad: s.ad, beklenen: s.beklenen, cfg: { ...cfg, basMs: s.bas, bitisMs }, adimlar: satirlar, bitis, ozet: r.ozet, fark: d, berabereEsigi: tie, onde: kaz })
    console.log(s.ad, 'A', r.ozet.A.pl.toFixed(2), 'B', r.ozet.B.pl.toFixed(2), 'fark', d.toFixed(2), kaz || 'berabere', 'notlar', [...new Set(satirlar.map((x) => x.not))].join(','))
  }
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  // Vaka kapsamı (ölçülen): bulunamayan «ölçülemedi».
  const adimlarHepsi = seferler.flatMap((s) => s.adimlar)
  const var_ = {
    'adım UCUZ': adimlarHepsi.some((a) => a.bolge === 'ucuz'),
    'adım ORTA': adimlarHepsi.some((a) => a.bolge === 'orta'),
    'adım PAHALI': adimlarHepsi.some((a) => a.bolge === 'pahali'),
    'YUMUŞAK alım': seferler.some((s) => s.cfg.start === 'gentle' && s.ozet.B.fills > 0),
    'YETİŞ alım': seferler.some((s) => s.cfg.start === 'catch' && s.ozet.B.fills > 0),
    'dry (nakit tükendi)': adimlarHepsi.some((a) => a.not === 'dry'),
    'nobuy (alım yok)': adimlarHepsi.some((a) => a.not === 'nobuy'),
    'nogauge (gösterge yok)': adimlarHepsi.some((a) => a.not === 'nogauge'),
    'hızlı hiç almadı': seferler.some((s) => s.ozet.B.fills === 0),
    'hızlı önde': seferler.some((s) => s.onde === 'paced'),
    'düz önde': seferler.some((s) => s.onde === 'flat'),
    'berabere': seferler.some((s) => s.onde === null),
    'iki planın ücret farkı': seferler.some((s) => Math.abs(s.ozet.A.fee - s.ozet.B.fee) > 1e-9),
    '1h aralık': seferler.some((s) => s.cfg.iv === '1h'),
    '1m aralık': seferler.some((s) => s.cfg.iv === '1m'),
  }
  const olculemedi = Object.entries(var_).filter(([, v]) => !v).map(([k]) => k)
  // Gösterge girdisi: her sembolün yalnız pencerelerin dokunduğu kapanışları (kapanış zamanı + fiyat).
  const enErken = {}
  for (const s of seferler) for (const a of s.adimlar) enErken[s.cfg.sym] = Math.min(enErken[s.cfg.sym] ?? Infinity, a.Tk)
  const gunlukKayit = Object.fromEntries(Object.entries(gunler).map(([sym, g]) => {
    const sonra = g.filter((x) => x.T < Math.max(...seferler.filter((s) => s.cfg.sym === sym).map((s) => s.bitis.T)))
    const bas = Math.max(0, sonra.findIndex((x) => x.T >= enErken[sym]) - maxG - 1)
    return [sym, sonra.slice(bas).map((x) => [x.T, x.c])]
  }))

  const pilotYolu = path.join(PIL, PIL_DOSYA), canliYolu = path.join(PIL, '_canli.js')
  const v = {
    ad: 'P14 vektörü — değerleme hızı; pilotun kendi hesap fonksiyonları, gerçek Binance kaydı',
    kalip: 'zamana-yayma',
    kip: 'p14',
    ders: 'P14',
    pilot: {
      dosya: 'icerik/pilotlar/' + PIL_DOSYA, sha256: sha(pilotYolu),
      canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(canliYolu) },
      fonksiyonlar: 'window.P14.riskOf/curveRate/yeniSefer/dolum/ozetle (:437)',
      sayfaHatalari: hatalar,
    },
    karar: 'P14-PLAN d1: puan dolum anından önce kapanmış günlerle (K4) · dolum T_k sonrası ilk gerçek işlem (kalıbın kuralı, pilotun 1m-mum kaydı ürüne girmedi) · not sırası nogauge → nobuy → dry · net = (coin × p + kalan) − nakit − ücret (K5) · önde = |d| ≤ tutar × BERABERE ise berabere',
    kaynak: { cekildi: new Date().toISOString(), istekler: istekOzeti(cekilenler) },
    sabitler: { FEE: S('FEE'), GOSTERGE_PENCERE: [minG, maxG], ALIM_BOLGESI: S('ALIM_BOLGESI'), HIZ_EGRISI: egri, YETIS_KAT: S('YETIS_KAT'), MIN_DOLUM: S('MIN_DOLUM'), BERABERE: S('BERABERE') },
    dolumBicimi: "{a: aggTrade id, T: işlem ms, p: fiyat, kaynak: 'aggTrade'} — T_k'den sonraki ilk işlem; borsa aggTrade tutmuyorsa {a: null, T: 1s mum kapanış ms, p: kapanış, saniye, kaynak: '1s'} (kalıbın canlı yolu)",
    gunlukBicimi: '[kapanış zamanı ms, kapanış] — puan girdisi: kapanış zamanı < dolum T olanların son ≤ 1000\'i',
    enKotuEnIyi: 'pilot isaretle yalnız dolum anlarında (vektörde canlı tik yok)',
    kapsam: var_,
    olculemedi,
    gunluk: gunlukKayit,
    seferler,
  }
  fs.writeFileSync(CIKTI, JSON.stringify(v, null, 1) + '\n')
  console.log('yazıldı', CIKTI, 'sefer', seferler.length, 'ölçülemedi', olculemedi.join(' · ') || 'yok')
})().catch((e) => { console.error(e); process.exit(1) })
