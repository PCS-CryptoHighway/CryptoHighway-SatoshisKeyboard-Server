/* P08-perp vektör üreticisi (ürün kodu değil; test fikstürü üretir) — DERSLER KARAR 33 · 40 · 41 · 39 (P08 BITTI).
 *
 * Veri: Binance USDⓈ-M BTCUSDT perpetual kamu kaydı (anahtarsız, uydurma yok):
 *   mark 1m + 1h (`fapi/v1/markPriceKlines`) · son işlem 1m (`fapi/v1/klines`, yalnız kanıt) ·
 *   funding kayıtları (`fapi/v1/fundingRate`) · karar anlarının gerçek ilk işlemi (`fapi/v1/aggTrades`).
 * Beklenen: aşağıdaki KÂHİN — kalıptan (src/…/tasfiye.ts) BAĞIMSIZ yazıldı, kalıbı içe aktarmaz.
 *   Para formülleri pilotun kendi fonksiyonları (icerik/pilotlar/P08-T004-tasfiye.html :198-211
 *   liqOf · pnlOf · openFeeOf · closeFeeOf · resultOf · beOf; :374 changeLev; :380 onTick; :385 gapCheck;
 *   sha256 dosyada) MMR parametreli; KARAR 40 MMR 0.004 (pilot 0.005 `pilotMmr` ayrı alan).
 *   Piyasa (KARAR 40): dolum = perp son işlem, tetik = mark (kapanmış 1m mark mumu · karar anında işlenmemiş
 *   dakikanın mark uçları + canlı mark), ATR Wilder(14) mark 1h (KARAR 34).
 *   Funding (KARAR 41 · Binance FAQ 360033525031): tutar = adet × kayıt.markPrice × oran, > 0 LONG öder;
 *   önce kullanılabilir bakiyeden, yetmezse teminattan (çizgi kayar); dolum değil, ücret yok.
 *   BITTI (KARAR 39): canlı açılış ∧ açıkken kaldıraç değişti ∧ kapandı; IFLAS önce.
 * Karar anı = dakika başı + ilk işlem: canlı mark = o dakikanın mark AÇILIŞI (mark o saniyede);
 *   açık dakikanın kısmi uçları geçmiş kayıtta YOK → aralık yalnız kapanmış (işlenmemiş) dakika.
 * Çalıştırma (repo kökünden; ağ gerekir, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p08-vektor-uret.cjs            (SK_P08_BITIS_MS ile pencere sabitlenebilir) */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const REST = 'https://fapi.binance.com/fapi/v1'
const SYM = 'BTCUSDT'
const DK = 60_000, SAAT = 3_600_000
const FEE = 0.001, MMR = 0.004, PILOT_MMR = 0.005, BAL0 = 1000, UYARI_ATR = 1, ATR_N = 14, ATR_LIMIT = 60
const TEMINATLAR = [50, 100, 250]
const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const PILOT = path.join(PROJE, 'icerik/pilotlar/P08-T004-tasfiye.html')
const CIKTI = path.join(__dirname, '../vektorler/p08.json')
const uclar = []

let sonIstek = 0
async function al(uc, params) {
  const u = new URL(`${REST}/${uc}`)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v))
  for (let i = 0; i < 4; i++) {
    try {
      const bekle = sonIstek + 250 - Date.now() // kamu ağırlık sınırına saygı (429 ölçüldü)
      if (bekle > 0) await new Promise((z) => setTimeout(z, bekle))
      sonIstek = Date.now()
      const r = await fetch(u, { headers: { 'User-Agent': 'CryptoHighway-Server/Train-vektor' } })
      if (r.status === 429 || r.status === 418) { await new Promise((z) => setTimeout(z, 61_000)); throw new Error(`HTTP ${r.status}`) }
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      uclar.push(u.toString())
      return await r.json()
    } catch (e) {
      if (i === 3) throw e
      await new Promise((z) => setTimeout(z, 1500))
    }
  }
}
async function mumlar(uc, aralik, bas, son) {
  const ms = aralik === '1m' ? DK : SAAT
  const out = []
  for (let s = bas; s <= son; s += 1000 * ms) {
    const r = await al(uc, { symbol: SYM, interval: aralik, startTime: s, limit: 1000 })
    for (const x of r) if (x[0] >= s && x[0] <= son && x[0] < s + 1000 * ms) out.push([x[0], +x[1], +x[2], +x[3], +x[4], x[6]])
  }
  for (let i = 1; i < out.length; i++) if (out[i][0] !== out[i - 1][0] + ms) throw new Error(`${uc} ${aralik} boşluk @${out[i - 1][0]}`)
  return out
}

// ─── pilot formülleri (MMR parametreli; :198-211) ──────────────────────────
const liqOf = (side, E, L, mmr) => { if (side === 'long') { const p = (E * (1 - 1 / L)) / (1 - mmr); return p > 0 ? p : 0 } return (E * (1 + 1 / L)) / (1 + mmr) }
const liqM = (side, E, Q, M, mmr) => { if (side === 'long') { const p = (Q * E - M) / (Q * (1 - mmr)); return p > 0 ? p : 0 } return (Q * E + M) / (Q * (1 + mmr)) }
const distOf = (side, mark, liq, atr) => { const d = side === 'long' ? mark - liq : liq - mark; return { abs: d, pct: (d / mark) * 100, atr: atr ? d / atr : null } }
const pnlOf = (side, E, Q, x) => { const v = side === 'long' ? Q * (x - E) : Q * (E - x); return Math.abs(v) < 0.005 ? 0 : v }
const beOf = (side, E, atr) => { const x = side === 'long' ? (E * (1 + FEE)) / (1 - FEE) : (E * (1 - FEE)) / (1 + FEE); const d = Math.abs(x - E); return { fiyat: x, yuzde: (d / E) * 100, atr: atr ? d / atr : null } }
const degdi = (side, liq, p) => (side === 'long' ? liq > 0 && p <= liq : p >= liq)
const c = (usd) => { if (!(usd >= 0)) throw new Error('negatif $'); return Math.round(usd * 100) }
const cs = (usd) => { const v = usd < 0 ? -c(-usd) : c(usd); return v === 0 ? 0 : v }
const fee = (fiyat, adet) => c(Math.abs(fiyat * adet) * FEE)

// ─── Wilder ATR (KARAR 34; tanım) ───────────────────────────────────────────
function wilder(ms) {
  if (ms.length < ATR_N + 1) return null
  for (let i = 1; i < ms.length; i++) if (ms[i][0] !== ms[i - 1][5] + 1) return 'kesik'
  const tr = (a, b) => Math.max(b[2] - b[3], Math.abs(b[2] - a[4]), Math.abs(b[3] - a[4]))
  let t = 0
  for (let i = 1; i <= ATR_N; i++) t += tr(ms[i - 1], ms[i])
  let atr = t / ATR_N
  for (let i = ATR_N + 1; i < ms.length; i++) atr = (atr * (ATR_N - 1) + tr(ms[i - 1], ms[i])) / ATR_N
  return atr
}

// ─── KÂHİN ──────────────────────────────────────────────────────────────────
/**
 * spec: { ad, yon, kaldirac, teminat, bakiyeP1x, girisMs (dakika başı), kararlar: [{ms, islem:'kaldirac'|'kapat', kaldirac?}], sonMs? }
 * D: veri { m1: Map(openTime→satır), h1: satır[], funding: kayıt[], islem(ms) }
 */
function kahin(D, spec) {
  const g = D.islem(spec.girisMs)
  const E = g.p, T0 = g.T
  const markAc = D.m1.get(spec.girisMs)[1]
  const karar = T0 + 1000
  const kapanmis = D.h1.filter((h) => h[5] < karar).slice(-(ATR_LIMIT - 1))
  const hs = Math.floor(spec.girisMs / SAAT) * SAAT
  const onceki = []; for (let t = hs; t < spec.girisMs; t += DK) onceki.push(D.m1.get(t))
  const saatMumu = [hs, onceki.length ? onceki[0][1] : markAc, Math.max(markAc, ...onceki.map((x) => x[2])), Math.min(markAc, ...onceki.map((x) => x[3])), markAc, hs + SAAT - 1]
  const atr0 = wilder(kapanmis)
  if (typeof atr0 !== 'number') throw new Error(`${spec.ad}: ATR yok`)
  const N = spec.teminat * spec.kaldirac, Q = N / E
  const s = {
    yon: spec.yon, E, Q, N, L: spec.kaldirac, M: spec.teminat, liq: liqOf(spec.yon, E, spec.kaldirac, MMR), fo: fee(E, Q), bal0: spec.bakiyeP1x,
    fNet: 0, fTem: 0, fSat: [], atr: atr0, atrKesik: false, yeni: [], saat: { o: saatMumu[0], O: saatMumu[1], H: saatMumu[2], Lo: saatMumu[3], C: saatMumu[4], tam: true },
    uyarildi: false, enYakin: null, erken: false, degisim: null, sonrakiF: D.sonrakiFunding(T0),
  }
  if (spec.bakiyeP1x < c(s.M) + s.fo) return { red: 'bakiye' }
  if (degdi(s.yon, s.liq, markAc)) return { red: 'hemen' }
  const acMes = distOf(s.yon, markAc, s.liq, atr0)
  s.enYakin = acMes.atr; s.uyarildi = acMes.atr < UYARI_ATR
  const serbest = () => s.bal0 - s.fo + s.fNet - c(Math.max(0, s.M))
  const iz = (p) => { const d = distOf(s.yon, p, s.liq, s.atr); if (d.atr === null) return; s.enYakin = Math.min(s.enYakin, d.atr); if (d.atr < UYARI_ATR) s.uyarildi = true }
  const saatKapat = () => {
    const h = s.saat; s.saat = null
    if (s.atrKesik) return
    if (!h.tam) { s.atrKesik = true; return }
    const satir = [h.o, h.O, h.H, h.Lo, h.C, h.o + SAAT - 1]
    const yeni = [...s.yeni, satir].slice(-(ATR_LIMIT - 1))
    const a = wilder([...kapanmis, ...yeni].slice(-(ATR_LIMIT - 1)))
    if (typeof a !== 'number') { s.atrKesik = true; return }
    s.yeni = yeni; s.atr = a; s.atrMumMs = h.o
  }
  const saateKat = (m) => {
    const so = Math.floor(m[0] / SAAT) * SAAT
    if (s.saat && s.saat.o !== so) saatKapat()
    if (!s.saat) s.saat = { o: so, O: m[1], H: m[2], Lo: m[3], C: m[4], tam: m[0] === so }
    else { s.saat.H = Math.max(s.saat.H, m[2]); s.saat.Lo = Math.min(s.saat.Lo, m[3]); s.saat.C = m[4] }
    if (m[5] === so + SAAT - 1) saatKapat()
  }
  const kapan = (tasfiye, cikis, ms, kaynak) => {
    const fc = fee(cikis, s.Q), brut = cs(pnlOf(s.yon, E, s.Q, cikis)), tem = c(Math.max(0, s.M))
    const net = (tasfiye ? -tem : brut - fc) - s.fo + s.fNet
    const kalan = s.bal0 + net
    const ogrendi = !!s.degisim
    const enUcuz = c(50) + c(50 * 1 * FEE)
    return {
      kapanis: tasfiye ? 'tasfiye' : 'oyuncu', kapatan: tasfiye ? 'SUNUCU' : 'OYUNCU', cikis, cikisMs: ms, cikisKaynak: kaynak,
      tasfiyeFiyati: s.liq, kaldirac: s.L, teminat: s.M, acilisUcretiP1x: s.fo, cikisUcretiP1x: fc, brutP1x: brut, netP1x: net,
      kalanBakimP1x: tasfiye ? tem + brut - fc : 0, geriOdemeP1x: tasfiye ? 0 : tem + brut - fc, kalanBakiyeP1x: kalan,
      funding: { netP1x: s.fNet, teminattanP1x: s.fTem, satirlar: s.fSat },
      basaBas: beOf(s.yon, E, atr0), atr: { acilis: atr0, son: s.atr, kesik: s.atrKesik }, acilisMesafesi: acMes,
      enYakinAtr: tasfiye ? 0 : s.enYakin, uyarildi: s.uyarildi, erken: s.erken || (!tasfiye && s.uyarildi),
      kaldiracDegisimi: s.degisim, seferSonu: kalan < enUcuz ? 'IFLAS' : ogrendi ? 'BITTI' : null,
      sureMs: ms - T0, pilotMmr: { mmr: PILOT_MMR, tasfiyeFiyatiAcilis: liqOf(spec.yon, E, spec.kaldirac, PILOT_MMR) },
    }
  }
  const funding = (f) => {
    if (f.anMs !== s.sonrakiF) throw new Error(`${spec.ad}: funding sırası`)
    const tutar = s.Q * f.markPrice * f.oran
    const etki = cs(s.yon === 'long' ? -tutar : tutar)
    const tem = etki < 0 ? Math.max(0, -etki - Math.max(0, serbest())) : 0
    s.fNet += etki
    s.fSat.push({ anMs: f.anMs, kayitMs: f.kayitMs, oran: f.oran, markPrice: f.markPrice, tutarP1x: etki, teminattanP1x: tem, kaynak: `funding:${f.kayitMs}` })
    s.sonrakiF = f.sonrakiAnMs
    if (tem === 0) return null
    s.fTem += tem; s.M -= tem / 100; s.liq = liqM(s.yon, E, s.Q, Math.max(0, s.M), MMR)
    if (s.M <= 0 || degdi(s.yon, s.liq, f.markPrice)) return kapan(true, s.liq, f.anMs, `funding:${f.kayitMs}`)
    return null
  }
  // Olay akışı: mark mumları (girişin dakikasından) + funding anları + kararlar, zaman sırasında.
  let imlec = spec.girisMs // sıradaki mum
  const mumIsle = (m) => {
    if (m[5] >= T0) {
      const k = s.yon === 'long' ? m[3] : m[2]
      if (degdi(s.yon, s.liq, k)) return kapan(true, s.liq, Math.max(m[0], T0), `mark-1m:${m[0]}`)
      iz(k)
    }
    saateKat(m)
    return null
  }
  const ilerle = (sonAcilis) => { // openTime ≤ sonAcilis olan mumlar + aradaki funding anları
    while (imlec <= sonAcilis) {
      if (s.sonrakiF === imlec) { const r = funding(D.funding.find((f) => f.anMs === imlec)); if (r) return r }
      const m = D.m1.get(imlec)
      if (!m) throw new Error(`${spec.ad}: mark mumu yok ${imlec}`)
      const r = mumIsle(m); if (r) return r
      imlec += DK
    }
    return null
  }
  const olaylar = []
  for (const k of spec.kararlar || []) {
    const M0 = k.ms
    const r = ilerle(M0 - 2 * DK); if (r) return { ...r, kararOncesi: k.ms }
    if (s.sonrakiF <= M0) return { red: 'funding-bekliyor' }
    const ar = D.m1.get(M0 - DK)
    if (imlec <= M0 - DK) { const kk = s.yon === 'long' ? ar[3] : ar[2]; if (degdi(s.yon, s.liq, kk)) return kapan(true, s.liq, Math.max(M0 - DK, T0), `mark-1m:${M0 - DK}`); iz(kk) }
    const mk = D.m1.get(M0)[1], tr = D.islem(M0)
    if (degdi(s.yon, s.liq, mk)) return kapan(true, s.liq, M0, 'mark-canli')
    iz(mk)
    if (k.islem === 'kapat') return kapan(false, tr.p, tr.T, `perp-son-islem:${tr.a}`)
    // pilot changeLev
    if (k.kaldirac === s.L) continue
    const free = serbest() / 100
    let L = k.kaldirac, M = s.N / L, kisildi = false
    if (M - s.M > free) { L = Math.ceil(s.N / (s.M + free)); M = s.N / L; kisildi = true }
    const yeni = liqOf(s.yon, E, L, MMR)
    if (degdi(s.yon, yeni, mk)) return { red: 'kaldirac-hemen' }
    if (L === s.L) continue
    s.degisim = { onceki: s.L, sonraki: L, istenen: k.kaldirac, kisildi, teminatSonra: M, tasfiyeSonra: yeni }
    if (s.uyarildi && L < s.L) s.erken = true
    s.M = M; s.L = L; s.liq = yeni
    olaylar.push(k)
  }
  const r = ilerle(spec.sonMs ?? D.sonMs)
  return r ?? { acik: true }
}

// ─── ana ────────────────────────────────────────────────────────────────────
;(async () => {
  const simdi = Date.now()
  const BITIS = +(process.env.SK_P08_BITIS_MS || Math.floor(simdi / SAAT) * SAAT - SAAT) // son kapanmış saat sonu
  const GUN = +(process.env.SK_P08_GUN || 1.85) // fapi aggTrades zaman araması yalnız son 2 gün (ölçüldü: -4166)
  const BAS = BITIS - GUN * 24 * SAAT
  const m1 = await mumlar('markPriceKlines', '1m', BAS - SAAT, BITIS - DK)
  const h1 = await mumlar('markPriceKlines', '1h', BAS - 70 * SAAT, BITIS - SAAT)
  const funding = (await al('fundingRate', { symbol: SYM, startTime: BAS - 9 * SAAT, endTime: BITIS + 16 * SAAT, limit: 1000 }))
    .map((x) => ({ kayitMs: x.fundingTime, anMs: Math.floor(x.fundingTime / DK) * DK, oran: +x.fundingRate, markPrice: +x.markPrice }))
  // Her kaydın SONRAKİ anı: bir sonraki kayıt; son kayıtta (gelecek) borsanın canlı `nextFundingTime`ı (ölçüldü).
  const canliSonraki = (await al('premiumIndex', { symbol: SYM })).nextFundingTime
  funding.forEach((f, i) => { f.sonrakiAnMs = funding[i + 1]?.anMs ?? canliSonraki })
  if (!(funding[funding.length - 1].sonrakiAnMs > funding[funding.length - 1].anMs)) throw new Error('canlı nextFundingTime son kayıttan sonra değil')
  const islemOnbellek = new Map()
  const islemler = {}
  // Arama aşaması: dakikanın perp 1m AÇILIŞI (= o dakikanın ilk işlem fiyatı) vekil; seçilen anların gerçek
  // işlemi (fiyat · zaman · kimlik) sonra çekilir ve sonuç gerçek işlemle YENİDEN hesaplanır (koşul tutmazsa aday düşer).
  const perp1m = await mumlar('klines', '1m', BAS, BITIS - DK)
  const P = new Map(perp1m.map((x) => [x[0], x]))
  let vekil = false
  const D = {
    m1: new Map(m1.map((x) => [x[0], x])), h1, funding, sonMs: BITIS - 2 * DK,
    /** `ms` anında borsanın ilan ettiği sıradaki funding anı (premiumIndex.nextFundingTime'ın geçmişteki değeri = sonraki kayıt). */
    sonrakiFunding: (ms) => { const f = funding.find((x) => x.anMs > ms); if (f) return f.anMs; return canliSonraki },
    islem: (ms) => {
      if (vekil && !islemOnbellek.has(ms)) return { a: 0, p: P.get(ms)[1], T: ms }
      const x = islemOnbellek.get(ms)
      if (!x) throw new Error(`işlem önceden çekilmedi: ${ms}`)
      return x
    },
  }
  const islemCek = async (ms) => {
    if (islemOnbellek.has(ms)) return
    const r = await al('aggTrades', { symbol: SYM, startTime: ms, endTime: ms + DK - 1, limit: 1 })
    const x = { a: r[0].a, p: +r[0].p, T: r[0].T }
    if (!(x.T >= ms && x.T < ms + 4000)) throw new Error(`ilk işlem dakika başında değil: ${ms}`)
    islemOnbellek.set(ms, x); islemler[ms] = x
  }
  const dene = async (spec, kosul = () => true) => {
    vekil = true
    let r
    try { r = kahin(D, spec) } finally { vekil = false }
    if (r.red || r.acik || !kosul(r)) return r.red || r.acik ? r : { red: 'kosul' }
    await islemCek(spec.girisMs)
    for (const k of spec.kararlar || []) await islemCek(k.ms)
    return kahin(D, spec)
  }
  // Funding anından hemen sonraki dakikalara karar koyma (kayıt bekleme penceresi).
  const fundingYakin = (ms) => funding.some((f) => ms >= f.anMs - DK && ms <= f.anMs + 3 * DK)
  const aday = (bas, adim) => { const l = []; for (let t = bas; t < BITIS - 30 * DK; t += adim) if (!fundingYakin(t)) l.push(t); return l }
  const ilk = BAS + 2 * SAAT

  async function bul(ad, f, adaylar) {
    for (const t of adaylar) {
      const spec = f(t)
      if (!spec) continue
      const r = await dene(spec, spec.kosul)
      if (r.ok === false || r.red || r.acik) continue
      if (spec.kosul && !spec.kosul(r)) continue
      delete spec.kosul
      return { spec, beklenen: r }
    }
    throw new Error(`vektör bulunamadı: ${ad}`)
  }
  const vektorler = []
  const ekle = (v) => { vektorler.push({ ad: v.spec.ad, girdi: v.spec, beklenen: v.beklenen }); console.log(v.spec.ad, v.beklenen.kapanis, v.beklenen.netP1x, v.beklenen.seferSonu, 'funding', v.beklenen.funding.satirlar.length) }
  const saatlik = aday(ilk, 37 * DK)
  ekle(await bul('long-50x-100-tasfiye', (t) => ({ ad: 'long-50x-100-tasfiye', yon: 'long', kaldirac: 50, teminat: 100, bakiyeP1x: 100_000, girisMs: t, kararlar: [], kosul: (r) => r.kapanis === 'tasfiye' && r.cikisKaynak.startsWith('mark-1m:') }), saatlik))
  ekle(await bul('short-50x-250-tasfiye', (t) => ({ ad: 'short-50x-250-tasfiye', yon: 'short', kaldirac: 50, teminat: 250, bakiyeP1x: 100_000, girisMs: t, kararlar: [], kosul: (r) => r.kapanis === 'tasfiye' }), saatlik))
  ekle(await bul('long-10x-kaldirac-40x-tasfiye', (t) => ({ ad: 'long-10x-kaldirac-40x-tasfiye', yon: 'long', kaldirac: 10, teminat: 100, bakiyeP1x: 100_000, girisMs: t, kararlar: [{ ms: t + 30 * DK, islem: 'kaldirac', kaldirac: 40 }], kosul: (r) => r.kapanis === 'tasfiye' && r.seferSonu === 'BITTI' }), saatlik.filter((t) => !fundingYakin(t + 30 * DK))))
  ekle(await bul('long-25x-250-kapat-kar', (t) => ({ ad: 'long-25x-250-kapat-kar', yon: 'long', kaldirac: 25, teminat: 250, bakiyeP1x: 100_000, girisMs: t, kararlar: [{ ms: t + 90 * DK, islem: 'kapat' }], kosul: (r) => r.kapanis === 'oyuncu' && r.netP1x > 0 && r.funding.satirlar.length === 0 }), saatlik.filter((t) => !fundingYakin(t + 90 * DK))))
  ekle(await bul('short-10x-50-kapat-zarar', (t) => ({ ad: 'short-10x-50-kapat-zarar', yon: 'short', kaldirac: 10, teminat: 50, bakiyeP1x: 100_000, girisMs: t, kararlar: [{ ms: t + 120 * DK, islem: 'kapat' }], kosul: (r) => r.kapanis === 'oyuncu' && r.netP1x < 0 && r.funding.satirlar.length === 0 }), saatlik.filter((t) => !fundingYakin(t + 120 * DK))))
  // funding anları: 1× çizgisiz LONG bir funding anını geçer
  const fAnlari = funding.filter((f) => f.anMs > ilk + 3 * SAAT && f.anMs < BITIS - 4 * SAAT).map((f) => f.anMs)
  ekle(await bul('long-1x-50-cizgisiz-funding', (an) => ({ ad: 'long-1x-50-cizgisiz-funding', yon: 'long', kaldirac: 1, teminat: 50, bakiyeP1x: 100_000, girisMs: an - 2 * SAAT, kararlar: [{ ms: an + SAAT, islem: 'kapat' }], kosul: (r) => r.funding.satirlar.length === 1 }), fAnlari))
  ekle(await bul('short-5x-250-iki-funding', (an) => ({ ad: 'short-5x-250-iki-funding', yon: 'short', kaldirac: 5, teminat: 250, bakiyeP1x: 100_000, girisMs: an - SAAT, kararlar: [{ ms: an + 8 * SAAT + SAAT, islem: 'kapat' }], kosul: (r) => r.kapanis === 'oyuncu' && r.funding.satirlar.length === 2 }), fAnlari.filter((a) => a + 9 * SAAT < BITIS - SAAT)))
  // funding teminattan: kullanılabilir bakiye ödemeye yetmez → kalanı teminattan, çizgi kayar
  ekle(await bul('funding-teminattan-cizgi-kayar', (an) => {
    const f = funding.find((x) => x.anMs === an)
    const yon = f.oran > 0 ? 'long' : 'short' // ödeyen taraf
    const M = 250, L = 20
    return { ad: 'funding-teminattan-cizgi-kayar', yon, kaldirac: L, teminat: M, bakiyeP1x: c(M) + 500 + 10, girisMs: an - 30 * DK, kararlar: [{ ms: an + 30 * DK, islem: 'kapat' }], kosul: (r) => r.funding.teminattanP1x > 0 && r.kapanis === 'oyuncu' }
  }, fAnlari))
  // kıl payı: uyarı (< 1 ATR) sonra oyuncu kapatır → ERKEN
  ekle(await bul('long-50x-100-kil-payi-erken', (t) => ({ ad: 'long-50x-100-kil-payi-erken', yon: 'long', kaldirac: 50, teminat: 100, bakiyeP1x: 100_000, girisMs: t, kararlar: [{ ms: t + 60 * DK, islem: 'kapat' }], kosul: (r) => r.kapanis === 'oyuncu' && r.uyarildi && r.erken && r.enYakinAtr > 0 }), saatlik.filter((t) => !fundingYakin(t + 60 * DK))))
  // kısılan kaldıraç: 50× $250 → 1× isteği bakiye yetmediği için kısılır
  ekle(await bul('long-50x-250-kisilan-kaldirac', (t) => ({ ad: 'long-50x-250-kisilan-kaldirac', yon: 'long', kaldirac: 50, teminat: 250, bakiyeP1x: 100_000, girisMs: t, kararlar: [{ ms: t + 10 * DK, islem: 'kaldirac', kaldirac: 1 }, { ms: t + 70 * DK, islem: 'kapat' }], kosul: (r) => r.kapanis === 'oyuncu' && r.kaldiracDegisimi && r.kaldiracDegisimi.kisildi && r.seferSonu === 'BITTI' }), saatlik.filter((t) => !fundingYakin(t + 10 * DK) && !fundingYakin(t + 70 * DK))))

  // son işlem çizgiyi geçti, mark geçmedi → tasfiye YOK (tetik mark). Perp son işlem 1m mumlarıyla aranır.
  let kanit = null
  for (const t of saatlik) {
    vekil = true
    const r = kahin(D, { ad: 'x', yon: 'long', kaldirac: 50, teminat: 100, bakiyeP1x: 100_000, girisMs: t, kararlar: [], sonMs: t + 6 * SAAT })
    const g = D.islem(t), liq = liqOf('long', g.p, 50, MMR)
    vekil = false
    const son = r.acik ? t + 6 * SAAT : r.cikisMs
    for (let m = t + DK; m < son - DK && !kanit; m += DK) {
      const p = P.get(m), k = D.m1.get(m)
      if (p && k && p[3] <= liq && k[3] > liq) kanit = { girisMs: t, dakika: m, perpLow: p[3], markLow: k[3], liq }
    }
    if (kanit) break
    for (const yon of ['short']) {
      const liqS = liqOf('short', g.p, 50, MMR)
      for (let m = t + DK; m < son - DK && !kanit; m += DK) {
        const p = P.get(m), k = D.m1.get(m)
        if (p && k && p[2] >= liqS && k[2] < liqS) kanit = { girisMs: t, dakika: m, perpHigh: p[2], markHigh: k[2], liq: liqS, yon }
      }
    }
    if (kanit) break
  }
  if (kanit) {
    const yon = kanit.yon || 'long'
    const kapatMs = kanit.dakika + 3 * DK
    if (!fundingYakin(kapatMs)) {
      await islemCek(kanit.girisMs)
      await islemCek(kapatMs)
      const spec = { ad: `${yon}-50x-100-son-islem-degdi-mark-degmedi`, yon, kaldirac: 50, teminat: 100, bakiyeP1x: 100_000, girisMs: kanit.girisMs, kararlar: [{ ms: kapatMs, islem: 'kapat' }] }
      const r = kahin(D, spec)
      if (r.kapanis === 'oyuncu') { vektorler.push({ ad: spec.ad, girdi: spec, beklenen: r, kanit: { ...kanit, perpMumu: P.get(kanit.dakika), markMumu: D.m1.get(kanit.dakika) } }); console.log(spec.ad, r.netP1x) }
    }
  }
  if (!kanit) console.log('son-işlem/mark ayrışması: bu pencerede bulunamadı')

  // İFLAS seferi: 50× ardışık tasfiyeler, bakiye en ucuz açılışın altına inene dek. Çizgi teminattan
  // bağımsızdır (yalnız kaldıraç) → aralık çizelgeleme: sıradaki tur, öncekinden sonra açılıp EN ERKEN
  // tasfiye olan (en çok tur veren açgözlü seçim); adaylar vekille, seçilen gerçek işlemle yeniden hesaplanır.
  const iflas = []
  let bal = c(BAL0), t = ilk
  const adaylar = aday(ilk, 3 * DK)
  while (bal >= c(50) + c(50 * FEE)) {
    const M = bal >= c(250) + c(250 * 50 * FEE) ? 250 : bal >= c(100) + c(100 * 50 * FEE) ? 100 : 50
    let en = null
    vekil = true
    for (const tt of adaylar) {
      if (tt < t || (en && tt >= en.r.cikisMs)) continue
      for (const yon of ['long', 'short']) {
        const spec = { ad: `iflas-${iflas.length + 1}-${yon}-50x-${M}`, yon, kaldirac: 50, teminat: M, bakiyeP1x: bal, girisMs: tt, kararlar: [] }
        const r = kahin(D, spec)
        if (r.kapanis === 'tasfiye' && (!en || r.cikisMs < en.r.cikisMs)) en = { spec, r }
      }
    }
    vekil = false
    if (!en) throw new Error(`iflas seferi: veri yetmedi (tur ${iflas.length + 1}, bakiye ${bal})`)
    await islemCek(en.spec.girisMs)
    const r = kahin(D, en.spec)
    if (r.kapanis !== 'tasfiye') { adaylar.splice(adaylar.indexOf(en.spec.girisMs), 1); continue } // gerçek işlemle tutmadı: aday düşer
    iflas.push({ ad: en.spec.ad, girdi: en.spec, beklenen: r })
    bal = r.kalanBakiyeP1x
    t = Math.ceil((r.cikisMs + 5 * DK) / DK) * DK
    console.log(en.spec.ad, bal, r.seferSonu, new Date(en.spec.girisMs).toISOString(), '→', new Date(r.cikisMs).toISOString())
  }

  // Dosya: yalnız vektörlerin dokunduğu dakikalar (+ ATR saatleri)
  const tum = [...vektorler, ...iflas]
  const basMin = Math.min(...tum.map((v) => Math.floor(v.girdi.girisMs / SAAT) * SAAT))
  const sonMax = Math.max(...tum.map((v) => v.beklenen.cikisMs)) + 3 * DK
  const out = {
    ad: 'P08 tasfiye kalıbı vektörleri — USDⓈ-M perp (dolum son işlem · tetik mark · funding gerçek kayıt) · kâhin üretici',
    ders: 'P08 · T004 · tasfiye',
    karar: 'DERSLER KARAR 3 · 10 · 33 · 34 · 39 (P08 BITTI) · 40 (MMR 0.004, perp+mark) · 41 (funding) · LKQGRXRH · FNV27F6M · FK0Z4763',
    uretec: { dosya: 'tests/sk/train/uretec/p08-vektor-uret.cjs', sha256: crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex') },
    pilot: { dosya: 'icerik/pilotlar/P08-T004-tasfiye.html', sha256: fs.existsSync(PILOT) ? crypto.createHash('sha256').update(fs.readFileSync(PILOT)).digest('hex') : null, fonksiyonlar: 'liqOf · distOf · pnlOf · openFeeOf · closeFeeOf · resultOf · beOf (:198-211) · changeLev (:374) · onTick (:380) · gapCheck (:385) — MMR parametreli' },
    sabitler: { FEE, MMR, pilotMmr: PILOT_MMR, BAL0, UYARI_ATR, ATR_N, ATR_LIMIT },
    kaynak: { cekildi: new Date(simdi).toISOString(), pencere: { basMs: BAS, bitisMs: BITIS }, istekSayisi: uclar.length, uclar: [...new Set(uclar.map((u) => { const x = new URL(u); return x.origin + x.pathname + '?interval=' + (x.searchParams.get('interval') || '-') }))] },
    mumBicimi: ['openTime', 'open', 'high', 'low', 'close', 'closeTime'],
    markMumlari1h: h1,
    markMumlari1m: m1.filter((x) => x[0] >= basMin && x[0] <= sonMax),
    funding,
    islemler,
    vektorler,
    iflasSeferi: { baslangicP1x: c(BAL0), turlar: iflas, beklenenBakiyeP1x: bal },
  }
  fs.writeFileSync(CIKTI, JSON.stringify(out) + '\n')
  console.log('yazıldı', CIKTI, fs.statSync(CIKTI).size, 'bayt ·', vektorler.length, 'vektör ·', iflas.length, 'iflas turu · istek', uclar.length)
})().catch((e) => { console.error(e); process.exit(1) })
