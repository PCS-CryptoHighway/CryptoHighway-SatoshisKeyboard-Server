/* P11 vektör üreticisi (ürün kodu değil; test fikstürü üretir) — C-P11 · P11-PLAN-2026-11-06 d2 §3 sözleşmesi.
 *
 * Kalıp `tp-sl-tur` (P01 kardeşi). Beklenen: pilotun KENDİ fonksiyonları başsız Chrome'da
 *   (`window.P11` :566 → plan · settle · minStop · stats · sentence · wilder; `CK.setLang` dil için).
 * Veri: Binance spot BTCUSDT kamu kaydı (anahtarsız, uydurma yok):
 *   1m + 15m kapanmış mum (ATR: girişten önce kapanmış son 500 mum, Wilder 14 — KARAR 34, `atr.ts` ATR_GECMISI),
 *   giriş = girişin saniyesindeki 1s kline kapanışı (o saniyenin son işlemi), çıkış kanıtı = P01 vektörünün
 *   hibrit biçimi: seviyeye DEĞMEYEN dakika 'm' (kapanmış 1m mum), değen ya da giriş dakikası 'a' (aggTrades).
 * Çıkış kuralı burada AYRICA yazıldı (kalıptan bağımsız): TP'ye değen ilk işlem → dolum SEVİYEDEN; SL'ye değen
 *   ilk işlem → dolum o işlemin fiyatından (KARAR 42 c; pilot `check()` :505).
 * Eşik (P11-PLAN d1 E1): pilot `minStop` = 2·FEE·e / (K·(1−FEE)); Server `basaBas` DEĞİL (o, bunun K katı).
 * Çalıştırma (repo kökünden; ağ + başsız Chrome, vektörü yeniden yazar):
 *   node tests/sk/train/uretec/p11-vektor-uret.cjs   (SK_P11_BAS_MS ile başlangıç sabitlenebilir) */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PROJE = process.env.SK_PROJE_KOKU || path.resolve(__dirname, '../../../../..')
const puppeteer = require(path.join(PROJE, 'M0/domtest/node_modules/puppeteer-core'))
const CHROME = process.env.CHROME_YOLU || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PIL_DOSYA = 'P11-T130-ucret-r.html'
const PIL = path.join(PROJE, 'icerik/pilotlar')
const CIKTI = path.join(__dirname, '../vektorler/p11.json')
const REST = 'https://data-api.binance.vision/api/v3'
const SYM = 'BTCUSDT'
const M1 = 60_000, M15 = 900_000
const ATR_GECMISI = 500
const BAS = Number(process.env.SK_P11_BAS_MS || Date.parse('2026-11-05T08:00:00Z'))
const GIRIS_ADIM = 10 * M1 // her 10 dk bir giriş anı
const GIRIS_SAYISI = 24 // 4 saat
const TUR_TAVANI = 6 * 3_600_000 // tur en çok 6 saat izlenir; kapanmazsa vektöre girmez
const STOPLAR = [0.5, 1, 2, 3]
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
async function aggTrades(start, end) {
  const out = []
  let u = `${REST}/aggTrades?symbol=${SYM}&startTime=${start}&endTime=${end - 1}&limit=1000`
  for (;;) {
    const a = await getJSON(u)
    cekilenler.push(u)
    for (const r of a) if (r.T < end) out.push(r)
    if (a.length < 1000 || a[a.length - 1].T >= end) break
    u = `${REST}/aggTrades?symbol=${SYM}&fromId=${a[a.length - 1].a + 1}&limit=1000`
  }
  return out
}
function istekOzeti(uclar) {
  const g = {}
  for (const u of uclar) {
    const x = new URL(u)
    const k = [x.origin + x.pathname, x.searchParams.get('interval') || '-'].join(' ')
    const o = g[k] || (g[k] = { istek: 0 })
    o.istek++
  }
  return Object.entries(g).map(([k, o]) => ({ uc: k.split(' ')[0], sembol: SYM, aralik: k.split(' ')[1], istek: o.istek }))
}
const nesne = (r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], T: r[6] })
/** Server `atr.ts › wilderAtr` ile aynı tanım (tohum = ilk 14 TR'nin ortalaması). Pilotun `wilder`'ıyla ayrıca karşılaştırılır. */
function wilder(ks, n = 14) {
  if (ks.length < n + 1) return null
  const tr = []
  for (let i = 1; i < ks.length; i++) { const p = ks[i - 1], c = ks[i]; tr.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c))) }
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n
  for (let i = n; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n
  return a
}
/** Kanıt yalnız her (mum, stop, sonuç) türünün İLK turunda ve ≤ KANIT_TAVANI satırsa saklanır (vektör boyu);
 * ötekiler sonuç + dokunan işlemle kalır (`kanit: null`, `kanitSayisi`). Yeniden üretimde de aynı süzgeç. */
const KANIT_TAVANI = 1500
function buda(turlar) {
  const goruldu = new Set()
  for (const t of turlar) {
    const k = `${t.iv}|${t.slAtr}|${t.sonuc.res}`
    if (t.kanit && !goruldu.has(k) && t.kanit.length <= KANIT_TAVANI) { goruldu.add(k); continue }
    t.kanit = null
  }
  return turlar
}
function yaz(o) {
  const ph = []
  const r = JSON.stringify(o, (k, v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'number' || typeof x === 'string') && v.some((x) => typeof x === 'number') ? (ph.push(JSON.stringify(v)), `@@${ph.length - 1}@@`) : v), 1)
  return r.replace(/"@@(\d+)@@"/g, (_, i) => ph[+i]) + '\n'
}

/** Çıkış: hibrit kanıtla ilk dokunuş (kalıptan bağımsız yazım). */
async function cikisBul(m1, giris, pl) {
  const kanit = []
  const M0 = giris.zamanMs - (giris.zamanMs % M1)
  for (let M = M0; M - M0 < TUR_TAVANI; M += M1) {
    const c = m1.get(M)
    if (!c) return null
    const degdi = c[2] >= pl.tp || c[3] <= pl.sl
    if (M === M0 || degdi) {
      const islemler = (await aggTrades(Math.max(M, giris.zamanMs + 1), M + M1)).filter((r) => r.T > giris.zamanMs)
      for (const r of islemler) {
        const p = +r.p
        kanit.push(['a', r.T, p, r.a])
        if (p >= pl.tp) return { neden: 'TP', fiyat: pl.tp, kural: 'seviye', dokunan: { a: r.a, p, T: r.T }, kanit }
        if (p <= pl.sl) return { neden: 'SL', fiyat: p, kural: 'islem', dokunan: { a: r.a, p, T: r.T }, kanit }
      }
    } else kanit.push(['m', ...c])
  }
  return null
}

;(async () => {
  if (process.env.SK_P11_YALNIZ_BUDA === '1') { // ağ yok: mevcut vektöre yalnız kanıt süzgecini uygular
    const v = JSON.parse(fs.readFileSync(CIKTI, 'utf8'))
    v.turlar = buda(v.turlar)
    fs.writeFileSync(CIKTI, yaz(v))
    return console.log('budandı', CIKTI)
  }
  const SON = BAS + GIRIS_SAYISI * GIRIS_ADIM + TUR_TAVANI
  const m1arr = await kl('1m', BAS - (ATR_GECMISI + 2) * M1, SON)
  const m15arr = await kl('15m', BAS - (ATR_GECMISI + 2) * M15, SON)
  const m1 = new Map(m1arr.map((r) => [r[0], r]))
  const seri = { '1m': m1arr, '15m': m15arr }
  const atrAt = (tf, T0) => {
    const k = seri[tf].filter((r) => r[6] < T0).slice(-ATR_GECMISI)
    if (k.length < ATR_GECMISI) throw new Error('ATR geçmişi eksik ' + tf)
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
  const sabitler = await p.evaluate(() => ({ FEE: P11.FEE, RISK: P11.RISK, K: P11.K, N: 10, TRY_MAX: P11.TRY_MAX, TIME_MAX: P11.TIME_MAX }))
  const kaydirici = await p.evaluate(() => { const e = document.querySelector('#sl'); return { min: +e.min, max: +e.max, adim: +e.step, varsayilan: +e.value } })

  // ═══ 1 · plan + «aynı ücret» + eşik (ilk giriş anı) ═══
  const g0 = await girisAl(BAS)
  const atr0 = { '1m': atrAt('1m', g0.zamanMs), '15m': atrAt('15m', g0.zamanMs) }
  for (const tf of ['1m', '15m']) {
    const sayfaAtr = await p.evaluate((k) => P11.wilder(k, 14), atr0[tf].mumlar.map(nesne))
    if (sayfaAtr !== atr0[tf].deger) throw new Error(`pilot wilder ≠ Server tanımı (${tf}): ${sayfaAtr} ${atr0[tf].deger}`)
  }
  const planlar = []
  for (const tf of ['1m', '15m']) for (const s of STOPLAR) planlar.push({ iv: tf, slAtr: s, plan: await p.evaluate((e, a, b2, t) => P11.plan(e, a, b2, t), g0.fiyat, atr0[tf].deger, s, tf) })
  const ayniUcret = planlar.filter((x) => x.slAtr === 1 || x.slAtr === 3).map((x) => ({ iv: x.iv, slAtr: x.slAtr, stopYuzde: x.plan.dp, ucretOrani: x.plan.fr, hedefNet: x.plan.nTp }))
  const esikler = []
  for (const tf of ['1m', '15m']) {
    const atr = atr0[tf].deger
    const ms = await p.evaluate((e, a) => P11.minStop(e, a), g0.fiyat, atr)
    const sinama = []
    for (const f of [0.99, 1, 1.01]) {
      const r = await p.evaluate((e, a, bb, t) => { const pl = P11.plan(e, a, bb, t); return { plan: pl, tp: P11.settle(pl, pl.tp) } }, g0.fiyat, atr, (f * ms.d) / atr, tf)
      sinama.push({ carpan: f, slAtr: (f * ms.d) / atr, tpNet: r.tp.net, isaret: f === 1 ? 0 : Math.sign(r.tp.net) })
    }
    esikler.push({ iv: tf, atr, esik: ms, basaBasD: (2 * sabitler.FEE * g0.fiyat) / (1 - sabitler.FEE), sinama })
  }

  // ═══ 2 · gerçek turlar ═══
  const turlar = []
  for (let k = 0; k < GIRIS_SAYISI; k++) {
    const T = BAS + k * GIRIS_ADIM
    const g = await girisAl(T)
    if (!g) continue
    for (const [tf, s] of [['1m', 0.5], ['1m', 1], ['1m', 2], ['1m', 3], ['15m', 0.5]]) {
      if (tf === '15m' && k % 6 !== 0) continue
      const atr = atrAt(tf, g.zamanMs)
      const pl = await p.evaluate((e, a, bb, t) => P11.plan(e, a, bb, t), g.fiyat, atr.deger, s, tf)
      const c = await cikisBul(m1, g, pl)
      if (!c) continue
      const kap = await p.evaluate((o, x) => P11.settle(o, x), pl, c.fiyat)
      turlar.push({
        ad: `p11-${tf}-${s}x-${k}`, giris: g, iv: tf, slAtr: s,
        atr: { deger: atr.deger, sonMumMs: atr.sonMumMs, mumSayisi: atr.mumSayisi },
        plan: pl, cikis: { neden: c.neden, fiyat: c.fiyat, kural: c.kural, dokunan: c.dokunan, ms: c.dokunan.T },
        sonuc: { res: c.neden, gross: kap.gross, fee: kap.fee, pnl: kap.net, frx: kap.fr, tf, kayma: c.neden === 'SL' ? pl.sl - c.fiyat : 0 },
        kanit: c.kanit, kanitSayisi: c.kanit.length,
      })
      console.log('tur', tf, s, k, c.neden, kap.net.toFixed(2), c.kanit.length)
    }
  }
  const tpEksi = turlar.filter((t) => t.sonuc.res === 'TP' && t.sonuc.gross > 0 && t.sonuc.pnl < 0)
  const tpArti = turlar.filter((t) => t.sonuc.res === 'TP' && t.sonuc.pnl > 0)
  const slKaymali = turlar.filter((t) => t.sonuc.res === 'SL' && t.sonuc.kayma > 0)
  const sl = turlar.filter((t) => t.sonuc.res === 'SL')
  const t15 = turlar.filter((t) => t.iv === '15m')
  for (const [ad, x] of [['ücretle eksiye dönen TP', tpEksi], ['net artı TP', tpArti], ['kaymalı SL', slKaymali], ['15m tur', t15]]) if (!x.length) throw new Error('vaka bulunamadı: ' + ad)

  // ═══ 3 · defter → stats + cümle (EN + TR) ═══
  const satir = (t, i) => ({ i: i + 1, tf: t.iv, res: t.sonuc.res, gross: t.sonuc.gross, fee: t.sonuc.fee, pnl: t.sonuc.pnl, frx: t.sonuc.frx, dp: t.plan.dp, kaynak: t.ad })
  const onlu = (a) => { const o = []; for (let i = 0; o.length < 10; i++) o.push(a[i % a.length]); return o.map(satir) }
  const s1m = sl.filter((t) => t.iv === '1m')
  const defterler = [
    { ad: 'tp-yok · tek mum', dal: ['tpYok', 'tekMum'], turlar: onlu(s1m) },
    { ad: 'ücretle eksiye dönen var · iki mum', dal: ['ucretleEksi', 'ikiMum'], turlar: onlu([...tpEksi.slice(0, 3), t15[0], ...s1m.slice(0, 3), ...tpArti.slice(0, 3)]) },
    { ad: 'hepsi kârda · tek mum', dal: ['hepsiKarda', 'tekMum'], turlar: onlu([...tpArti.filter((t) => t.iv === '1m').slice(0, 4), ...s1m.slice(0, 6)]) },
  ]
  for (const d of defterler) {
    d.stats = await p.evaluate((r) => P11.stats(r), d.turlar)
    d.cumle = {}
    for (const dil of ['en', 'tr']) d.cumle[dil] = await p.evaluate((r, l) => { CK.setLang(l); return P11.sentence(P11.stats(r)) }, d.turlar, dil)
  }
  if (defterler[0].stats.tp !== 0 || defterler[1].stats.lost < 1 || defterler[2].stats.lost !== 0 || defterler[2].stats.tp < 1) throw new Error('defter dalı tutmadı')
  if (!(defterler[1].stats.n1 && defterler[1].stats.n15) || defterler[0].stats.n15 || defterler[2].stats.n15) throw new Error('mum dalı tutmadı')
  await b.close()
  if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '))

  const pilotYolu = path.join(PIL, PIL_DOSYA), canliYolu = path.join(PIL, '_canli.js')
  const v = {
    ad: 'P11 vektörü — ücretin R içindeki yükü; pilotun kendi hesap fonksiyonları, gerçek BTCUSDT kaydı',
    kalip: 'tp-sl-tur',
    ders: 'P11',
    pilot: {
      dosya: 'icerik/pilotlar/' + PIL_DOSYA, sha256: sha(pilotYolu),
      canliJs: { dosya: 'icerik/pilotlar/_canli.js', sha256: sha(canliYolu) },
      fonksiyonlar: 'window.P11.plan/settle/minStop/stats/sentence/wilder (:566) · CK.setLang',
      sayfaHatalari: hatalar,
    },
    karar: 'P11-PLAN d2: eşik = pilot minStop = basaBas ÷ K (E1) · TP seviyeden, SL tetikleyen işlemden (KARAR 42 c) · ATR Wilder 500 kapanmış mum, seçili mumdan (KARAR 34) · izleme aralığı 1s (Y2) · VOID tur sayılmaz',
    kaynak: { cekildi: new Date().toISOString(), basMs: BAS, istekler: istekOzeti(cekilenler) },
    pilotSabitleri: { ...sabitler, kaydirici, IVLER: ['1m', '15m'], IV: '15m' },
    kanitBicimi: "['m', t, o, h, l, c, v, T] kapanmış 1m mum (dokunuş yok) · ['a', T, p, a] aggTrade (gerçek sıra)",
    girisOrnegi: { giris: g0, atr: { '1m': { deger: atr0['1m'].deger, sonMumMs: atr0['1m'].sonMumMs }, '15m': { deger: atr0['15m'].deger, sonMumMs: atr0['15m'].sonMumMs } } },
    planlar, ayniUcret, esikler, turlar: buda(turlar), defterler,
  }
  fs.writeFileSync(CIKTI, yaz(v))
  console.log('yazıldı', CIKTI, 'tur', turlar.length, 'tpEksi', tpEksi.length, 'tpArti', tpArti.length, 'slKaymali', slKaymali.length, '15m', t15.length)
})().catch((e) => { console.error(e); process.exit(1) })
