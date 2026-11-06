/* P12 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P12 · P12-PLAN-2026-11-06 §3 + DENETIM-P12-PLAN + C-P12-HAZIRLIK.
 *
 * Kalıp `tp-sl-tur` (P01/P11 kardeşi). Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da
 *   (`window.P12` :519 → plan · settle · stats · sentence · wilder; `CK.setLang` dil için).
 * Veri: Binance spot BTCUSDT kamu kaydı (anahtarsız, uydurma yok): 15m kapanmış mum (ATR: girişten önce kapanmış
 *   son 500 mum, Wilder 14 — KARAR 34), 1m mum (dokunuş yok kanıtı), aggTrades (gerçek işlem sırası).
 *   Giriş = girişin saniyesindeki 1s kline kapanışı (o saniyenin son işlemi), t0 = o kline'ın kapanış anı.
 * Çıkış kuralı burada AYRICA yazıldı (pilot `check()` :479 birebir, kalıptan bağımsız):
 *   işlem sırasıyla, `T < t0` atlanır (pilot NOT-1) · `p ≥ tp` → TP @ seviye · `p ≤ sl` → SL @ p ·
 *   istek (`req`) dolu ∧ `T ≥ req` → HAND @ p (KARAR 42 a: istekten sonraki ilk gerçek işlem).
 * İzleme (pilot `watch()` :487): yalnız HAND; `T > t1` ilk `p ≥ tp` → TP · `p ≤ sl` → SL; pencerede değmezse null (izleniyor).
 * Sınır vakaları (orkestra KARARI, C-P12-HAZIRLIK §5): «net tam 0» ve «HAND+TP aynı işlem» uydurulmaz; gerçek kayıtta
 *   yoksa «ölçülemedi» yazılır. `T == t0` (DENETIM-P12-PLAN K7): pilot sayar, Server `t <= girisMs` atlar → gerçek
 *   kayıtta t0 ile aynı milisaniyedeki işlemler sayılıp kaydedilir.
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p12-vektor-uret.cjs   (SK_P12_BAS_MS ile başlangıç sabitlenebilir) */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P12-T067-kayip-aynasi.html'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const CIKTI = path.join(__dirname, '../vektorler/p12.json')
const REST = 'https://data-api.binance.vision/api/v3'
const SYM = 'BTCUSDT'
const M1 = 60_000, M15 = 900_000, SA = 3_600_000
const ATR_GECMISI = 500
const BAS = Number(process.env.SK_P12_BAS_MS || Date.parse('2026-11-04T00:00:00Z'))
const GIRIS_ADIM = SA // her saat bir giriş anı
const GIRIS_SAYISI = 24
const ELLE_DK = [5, 20, 45] // elle kapatma isteği girişten bu kadar dakika sonra (giriş sırasına göre döner)
const TUR_TAVANI = 12 * SA
const IZLEME_TAVANI = 24 * SA
const KANIT_TAVANI = 1500
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

const cekilenler = []
async function getJSON(u) {
  for (let d = 0; d < 5; d++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json() } catch (e) { if (d === 4) throw e; await new Promise((r) => setTimeout(r, 2000)) }
  }
}
async function kl(iv, start, end) {
  const out = []
  let s = start
  while (s < end) {
    const u = `${REST}/klines?symbol=${SYM}&interval=${iv}&startTime=${s}&endTime=${end - 1}&limit=1000`
    const a = await getJSON(u)
    cekilenler.push(u)
    if (!a.length) break
    for (const k of a) out.push([k[0], +k[1], +k[2], +k[3], +k[4], +k[5], k[6]])
    s = a[a.length - 1][0] + 1
    if (a.length < 1000) break
  }
  return out
}
const aggOnbellek = new Map()
async function dakikaIslemleri(M) {
  if (aggOnbellek.has(M)) return aggOnbellek.get(M)
  const out = []
  let u = `${REST}/aggTrades?symbol=${SYM}&startTime=${M}&endTime=${M + M1 - 1}&limit=1000`
  for (;;) {
    const a = await getJSON(u)
    cekilenler.push(u)
    for (const r of a) if (r.T < M + M1) out.push({ a: r.a, p: +r.p, T: r.T })
    if (a.length < 1000 || a[a.length - 1].T >= M + M1) break
    u = `${REST}/aggTrades?symbol=${SYM}&fromId=${a[a.length - 1].a + 1}&limit=1000`
  }
  aggOnbellek.set(M, out)
  return out
}
function istekOzeti(uclar) {
  const g = {}
  for (const u of uclar) {
    const x = new URL(u)
    const k = [x.origin + x.pathname, x.searchParams.get('interval') || '-'].join(' ')
    g[k] = (g[k] || 0) + 1
  }
  return Object.entries(g).map(([k, n]) => ({ uc: k.split(' ')[0], sembol: SYM, aralik: k.split(' ')[1], istek: n }))
}
const nesne = (r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], T: r[6] })
/** Server `atr.ts › wilderAtr` ile aynı tanım. Pilotun `wilder`'ıyla ayrıca karşılaştırılır. */
function wilder(ks, n = 14) {
  if (ks.length < n + 1) return null
  const tr = []
  for (let i = 1; i < ks.length; i++) { const p = ks[i - 1], c = ks[i]; tr.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c))) }
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n
  for (let i = n; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n
  return a
}
function yaz(o) {
  const ph = []
  const r = JSON.stringify(o, (k, v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || typeof x === 'string') && v.some((x) => typeof x === 'number') ? (ph.push(JSON.stringify(v)), `@@${ph.length - 1}@@`) : v), 1)
  return r.replace(/"@@(\d+)@@"/g, (_, i) => ph[+i]) + '\n'
}
/** Kanıt yalnız her (sonuç, izleme) türünün İLK turunda ve ≤ KANIT_TAVANI satırsa saklanır (vektör boyu). */
function buda(turlar) {
  const goruldu = new Set()
  for (const t of turlar) {
    const k = `${t.sonuc.res}|${t.izleme ? t.izleme.sonra : '-'}`
    const tamam = t.kanit && t.kanit.length <= KANIT_TAVANI && (!t.izleme || !t.izleme.kanit || t.izleme.kanit.length <= KANIT_TAVANI)
    if (tamam && !goruldu.has(k)) { goruldu.add(k); continue }
    t.kanit = null
    if (t.izleme) t.izleme.kanit = null
  }
  return turlar
}

/** Tur çıkışı (pilot `check()` sırası). `req` null → yalnız TP/SL. */
async function cikisBul(m1, t0, pl, req) {
  const kanit = []
  let t0Esit = 0
  const M0 = t0 - (t0 % M1)
  for (let M = M0; M - M0 < TUR_TAVANI; M += M1) {
    const c = m1.get(M)
    if (!c) return null
    const istekDakikasi = req != null && M + M1 > req
    const degdi = c[2] >= pl.tp || c[3] <= pl.sl
    if (M === M0 || degdi || istekDakikasi) {
      for (const r of await dakikaIslemleri(M)) {
        if (r.T < t0) continue // pilot NOT-1
        if (r.T === t0) t0Esit++
        kanit.push(['a', r.T, r.p, r.a])
        if (r.p >= pl.tp) return { res: 'TP', fiyat: pl.tp, kural: 'seviye', dokunan: r, istektenSonra: req != null && r.T >= req, kanit, t0Esit }
        if (r.p <= pl.sl) return { res: 'SL', fiyat: r.p, kural: 'islem', dokunan: r, istektenSonra: req != null && r.T >= req, kanit, t0Esit }
        if (req != null && r.T >= req) return { res: 'HAND', fiyat: r.p, kural: 'istekten-sonraki-ilk-islem', dokunan: r, istektenSonra: true, kanit, t0Esit }
      }
    } else kanit.push(['m', ...c])
  }
  return null
}
/** Kapanış sonrası izleme (pilot `watch()`): `T > t1` ilk değen seviye; pencerede değmezse null. */
async function izle(m1, t1, pl) {
  const kanit = []
  const M0 = t1 - (t1 % M1)
  for (let M = M0; M - M0 < IZLEME_TAVANI; M += M1) {
    const c = m1.get(M)
    if (!c) return { sonra: null, sonraMs: null, neden: 'mum-yok', kanit }
    if (M === M0 || c[2] >= pl.tp || c[3] <= pl.sl) {
      for (const r of await dakikaIslemleri(M)) {
        if (r.T <= t1) continue
        kanit.push(['a', r.T, r.p, r.a])
        if (r.p >= pl.tp) return { sonra: 'TP', sonraMs: r.T, dokunan: r, kanit }
        if (r.p <= pl.sl) return { sonra: 'SL', sonraMs: r.T, dokunan: r, kanit }
      }
    } else kanit.push(['m', ...c])
  }
  return { sonra: null, sonraMs: null, neden: 'pencere-doldu', pencereMs: IZLEME_TAVANI, kanit }
}

;(async () => {
  if (process.env.SK_P12_YALNIZ_BUDA === '1') {
    const v = JSON.parse(fs.readFileSync(CIKTI, 'utf8'))
    v.turlar = buda(v.turlar)
    fs.writeFileSync(CIKTI, yaz(v))
    return console.log('budandı', CIKTI)
  }
  const SON = BAS + GIRIS_SAYISI * GIRIS_ADIM + TUR_TAVANI + IZLEME_TAVANI
  const m15 = await kl('15m', BAS - (ATR_GECMISI + 2) * M15, Date.now())
  const m1arr = await kl('1m', BAS, Date.now() - 2 * M1)
  const m1 = new Map(m1arr.map((r) => [r[0], r]))
  const atrAt = (T0) => {
    const k = m15.filter((r) => r[6] < T0).slice(-ATR_GECMISI)
    if (k.length < ATR_GECMISI) throw new Error('ATR geçmişi eksik')
    return { mumlar: k, deger: wilder(k.map(nesne)), sonMumMs: k[k.length - 1][0], mumSayisi: k.length }
  }
  const girisAl = async (T) => {
    const s = (await kl('1s', T, T + 1000))[0]
    if (!s || !(s[5] > 0)) return null
    return { zamanMs: s[6], fiyat: s[4] }
  }

  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { constructor() {} close() {} send() {} } })
  await p.setRequestInterception(true)
  p.on('request', (r) => (r.url().startsWith('file:') ? r.continue() : r.abort()))
  const hatalar = []
  p.on('pageerror', (e) => hatalar.push(String(e)))
  await p.goto('file://' + path.join(PIL, PIL_DOSYA), { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 300))
  const sabitler = await p.evaluate(() => ({ FEE: P12.FEE, RISK: P12.RISK, K: P12.K, B: P12.B, N: 10, IV: '15m', TRY_MAX: P12.TRY_MAX, TIME_MAX: P12.TIME_MAX }))

  // ═══ 1 · plan (ilk giriş) ═══
  const g0 = await girisAl(BAS)
  const atr0 = atrAt(g0.zamanMs)
  const sayfaAtr = await p.evaluate((k) => P12.wilder(k, 14), atr0.mumlar.map(nesne))
  if (sayfaAtr !== atr0.deger) throw new Error(`pilot wilder ≠ Server tanımı: ${sayfaAtr} ${atr0.deger}`)
  const plan0 = await p.evaluate((e, a) => P12.plan(e, a), g0.fiyat, atr0.deger)

  // ═══ 2 · gerçek turlar (tut + elle) ═══
  const turlar = []
  // Çekim anına yakın iki giriş (yalnız elle): izlemesi çekime kadar çözülmezse gerçekten «izleniyor» (after null).
  const SONA_YAKIN = [120, 60, 20, 10].map((dk) => Math.floor((Date.now() - dk * M1) / M1) * M1)
  const girisAnlari = [...Array.from({ length: GIRIS_SAYISI }, (_, k) => BAS + k * GIRIS_ADIM), ...SONA_YAKIN]
  for (let k = 0; k < girisAnlari.length; k++) {
    const sonaYakin = k >= GIRIS_SAYISI
    const g = await girisAl(girisAnlari[k])
    if (!g) continue
    const atr = atrAt(g.zamanMs)
    const pl = await p.evaluate((e, a) => P12.plan(e, a), g.fiyat, atr.deger)
    for (const kip of sonaYakin ? ['elle'] : ['tut', 'elle']) {
      const req = kip === 'elle' ? g.zamanMs + (sonaYakin ? 3 : ELLE_DK[k % ELLE_DK.length]) * M1 : null
      const c = await cikisBul(m1, g.zamanMs, pl, req)
      if (!c) continue
      const kap = await p.evaluate((o, x) => P12.settle(o, x), pl, c.fiyat)
      const t1 = Math.max(c.dokunan.T, g.zamanMs)
      const iz = c.res === 'HAND' ? await izle(m1, t1, pl) : null
      turlar.push({
        ad: `p12-${kip}-${k}`, kip, giris: g, req, atr: { deger: atr.deger, sonMumMs: atr.sonMumMs, mumSayisi: atr.mumSayisi },
        plan: pl, cikis: { res: c.res, fiyat: c.fiyat, kural: c.kural, dokunan: c.dokunan, istektenSonra: c.istektenSonra },
        sonuc: { res: c.res, t0: g.zamanMs, t1, gross: kap.gross, fee: kap.fee, pnl: kap.net, kayma: c.res === 'SL' ? pl.sl - c.fiyat : 0 },
        t0Esit: c.t0Esit, kanit: c.kanit, kanitSayisi: c.kanit.length,
        izleme: iz && { sonra: iz.sonra, sonraMs: iz.sonraMs, dokunan: iz.dokunan || null, neden: iz.neden || null, kanit: iz.kanit, kanitSayisi: iz.kanit.length },
      })
      console.log('tur', kip, k, c.res, kap.net.toFixed(2), iz ? iz.sonra : '-', c.kanit.length)
    }
  }
  const tur = (f) => turlar.filter(f)
  const TP = tur((t) => t.sonuc.res === 'TP'), SLk = tur((t) => t.sonuc.res === 'SL' && t.sonuc.kayma > 0), HAND = tur((t) => t.sonuc.res === 'HAND')
  for (const [ad, x] of [['TP', TP], ['kaymalı SL', SLk], ['HAND', HAND]]) if (!x.length) throw new Error('vaka bulunamadı: ' + ad)
  const izTP = HAND.filter((t) => t.izleme.sonra === 'TP'), izSL = HAND.filter((t) => t.izleme.sonra === 'SL'), izNull = HAND.filter((t) => t.izleme.sonra === null)
  const istekSeviye = tur((t) => t.kip === 'elle' && t.sonuc.res !== 'HAND' && t.cikis.istektenSonra)
  const t0EsitTurlar = tur((t) => t.t0Esit > 0)

  // ═══ 3 · izleme VOID: KURAL sınaması (veri değil) ═══
  // Gerçek bir HAND turunun izlemesinde seviyeye değen dakika işlem kaydı OLMADAN (yalnız 'm') verilirse sıra bilinemez →
  // VOID «veri yok» (KARAR 42 b; pilot TEST.failAgg eşi). Kanıt gerçek mumdan, eksiklik bilerek.
  let izVoid = null
  const vk = izTP[0] || izSL[0]
  if (vk && vk.izleme.kanit) {
    const M = vk.izleme.sonraMs - (vk.izleme.sonraMs % M1)
    izVoid = { kaynakTur: vk.ad, aciklama: 'kural sınaması: değen dakika işlem kaydı yerine yalnız 1m mumla → sıra bilinemez → VOID (KARAR 42 b)', kanit: [...vk.izleme.kanit.filter((x) => x[0] === 'm' || x[1] < M), ['m', ...m1.get(M)]], beklenen: 'VOID' }
  }

  // ═══ 4 · defter → stats + cümle (EN + TR) ═══
  const satir = (t, i) => ({ i: i + 1, res: t.sonuc.res, t0: t.sonuc.t0, t1: t.sonuc.t1, gross: t.sonuc.gross, fee: t.sonuc.fee, pnl: t.sonuc.pnl,
    after: t.sonuc.res === 'HAND' ? (t.izleme.sonra === null ? null : t.izleme.sonra) : undefined, kaynak: t.ad })
  const onlu = (a) => { if (!a.length) return null; const o = []; for (let i = 0; o.length < 10; i++) o.push(a[i % a.length]); return o.map(satir) }
  const kaz = (t) => t.sonuc.pnl > 0, kay = (t) => t.sonuc.pnl <= 0
  const adaylar = [
    { ad: 'karışık · elle var', turlar: onlu([...TP.slice(0, 3), ...SLk.slice(0, 3), ...HAND.slice(0, 4)]) },
    { ad: 'hepsi kazanç', turlar: onlu(turlar.filter(kaz)) },
    { ad: 'hepsi kayıp (kazanç yok → oran null)', turlar: onlu(turlar.filter(kay)) },
    { ad: 'elle yok', turlar: onlu(turlar.filter((t) => t.sonuc.res !== 'HAND')) },
    { ad: 'elle kazanç → TP · elle kayıp → SL', turlar: onlu([...izTP.filter(kaz), ...izSL.filter(kay), ...TP.slice(0, 2)]) },
    { ad: 'izleniyor', turlar: izNull.length ? onlu([...izNull, ...TP.slice(0, 2), ...SLk.slice(0, 2)]) : null },
  ]
  const defterler = []
  for (const d of adaylar) {
    if (!d.turlar) { defterler.push({ ad: d.ad, olculemedi: 'gerçek turlarda bu dal için tur yok' }); continue }
    d.stats = await p.evaluate((r) => P12.stats(r), d.turlar)
    d.cumle = {}
    for (const dil of ['en', 'tr']) d.cumle[dil] = await p.evaluate((r, l) => { CK.setLang(l); return P12.sentence(P12.stats(r)) }, d.turlar, dil)
    defterler.push(d)
  }
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const pilotYolu = path.join(PIL, PIL_DOSYA), canliYolu = path.join(PIL, '_canli.js')
  const v = {
    ad: 'P12 vektörü — kayıp aynası; pilotun kendi hesap fonksiyonları, gerçek BTCUSDT kaydı',
    kalip: 'tp-sl-tur',
    ders: 'P12',
    pilot: {
      dosya: 'icerik/pilotlar/' + PIL_DOSYA, sha256: sha(pilotYolu),
      canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(canliYolu) },
      fonksiyonlar: 'window.P12.plan/settle/stats/sentence/wilder (:519) · CK.setLang', sayfaHatalari: hatalar,
    },
    karar: 'P12-PLAN §3 · KARAR 42 a/b/c (HAND = istekten sonraki ilk işlem; TP seviyeden; SL tetikleyen işlemden) · ATR Wilder 500 kapanmış 15m mum (KARAR 34) · sınır vakaları uydurulmaz (orkestra 2026-11-06)',
    kaynak: { cekildi: new Date().toISOString(), basMs: BAS, istekler: istekOzeti(cekilenler) },
    pilotSabitleri: { ...sabitler, ELLE_DK, TUR_TAVANI, IZLEME_TAVANI },
    kanitBicimi: "['m', t, o, h, l, c, v, T] kapanmış 1m mum (dokunuş yok) · ['a', T, p, a] aggTrade (gerçek sıra)",
    girisOrnegi: { giris: g0, atr: { deger: atr0.deger, sonMumMs: atr0.sonMumMs }, plan: plan0 },
    sinirlar: {
      netTamSifir: 'vektöre girmez (orkestra KARARI): ücret her dolumda alınır, gerçek turda net tam 0 çıkmaz; S-P12-2 birim testinde işaretli tek satır',
      hwSifir: 'kazanç yok → oran null: «hepsi kayıp» defteri (gerçek turlar)',
      elleIleSeviyeAyniIslem: istekSeviye.length ? { tur: istekSeviye.map((t) => t.ad), not: 'istekten sonraki ilk işlem seviyeye değdi → TP/SL kazanır (pilot sırası)' } : 'ölçülemedi: gerçek kayıtta istekten sonraki ilk işlem seviyeye değmedi; kural S-P12-2 testinde',
      tEsitT0: t0EsitTurlar.length
        ? { turSayisi: t0EsitTurlar.length, turlar: t0EsitTurlar.map((t) => ({ ad: t.ad, adet: t.t0Esit })), not: 'pilot T == t0 işlemi sayar (T < t0 atlar), Server t <= girisMs atlar (tp-sl-tur.ts:762); bu işlemler seviyeye değmediği için iki kural bu turlarda aynı sonucu verir' }
        : 'ölçülemedi: gerçek kayıtta t0 (giriş 1s kline kapanış anı) ile aynı milisaniyede işlem yok; ayrışma kuralı S-P12-2 testinde',
      izlemeVoid: izVoid || 'ölçülemedi: kanıtlı izleme turu yok',
    },
    turlar: buda(turlar), defterler,
  }
  fs.writeFileSync(CIKTI, yaz(v))
  console.log('yazıldı', CIKTI, 'tur', turlar.length, 'TP', TP.length, 'SLkaymali', SLk.length, 'HAND', HAND.length, 'izTP', izTP.length, 'izSL', izSL.length, 'izNull', izNull.length, 'istekSeviye', istekSeviye.length, 't0Esit', t0EsitTurlar.length)
})().catch((e) => { console.error(e); process.exit(1) })
