#!/usr/bin/env node
/**
 * S-P14-2a kural fikstürü — P14 pilotunun KENDİ fonksiyonları (riskOf · curveRate · yeniSefer · dolum · voidAdim · isaretle ·
 * ozetle) Node `vm`de koşar; Server `zamana-yayma-p14.ts` aynı girdiyle `tests/sk/sk-train-kalip-p14.test.ts`te karşılaştırılır.
 *
 * Bu C-P14'ün vektörü DEĞİLDİR (o 538'in: gerçek adım fiyatları + başsız Chrome). Burada:
 * - Günlük geçmiş GERÇEK: P10 vektörünün BTC 1d kapanışları (Binance, `tests/sk/train/vektorler/p10.json`).
 * - Adım fiyatları kural vakası: gerçek günlük kapanışlar adım fiyatı olarak (zamanı kayık), `kuru` vakasında ise ucuz bölge
 *   için dip kapanışın yarısı (açıkça türetildi). Kural eşdeğerliği her girdide geçerli; gerçek-veri birebiri C-P14 vektöründe.
 *
 * - X44 `uretim-kayittan`: adım fiyatı VE kaynağı aynı gerçek BTC aggTrade'den (C-P14 vektörü `tests/sk/train/vektorler/p14.json`
 *   › `btc-pahali-yumusak-30x1d` dolumları: `a` · `p`; zamanı kayık, öteki vakalar gibi). Kaynak üretimin biçimiyle
 *   `gecmis-aggTrades:<a>` (`tp-sl-tur.ts › kaynakAdi`) → görünür durumun `kayit` bayrağı ve karnenin `kayittanAdim`ı
 *   üretim yolundan ölçülür (öteki vakalar P06 biçimi `aggTrade:1`). `girdi.kaynaklar[k]` yalnız bu vakada; yoksa alan yok.
 *
 * Kullanım: node tools/sk-icerik/p14-kural-uret.cjs [pilot.html]   (varsayılan ../icerik/pilotlar/P14-Y032-degerleme-hizi.html)
 */
'use strict'
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const crypto = require('crypto')

const KOK = path.join(__dirname, '../..')
const PILOT = process.argv[2] || path.join(KOK, '../icerik/pilotlar/P14-Y032-degerleme-hizi.html')
const CIKTI = path.join(KOK, 'tests/sk/train/p14-kural.json')

const html = fs.readFileSync(PILOT, 'utf8')
const sha256 = crypto.createHash('sha256').update(html).digest('hex')
const kes = (bas, son) => {
  const i = html.indexOf(bas)
  const j = html.indexOf(son, i)
  if (i < 0 || j < 0) throw new Error(`pilotta yok: ${bas}`)
  return html.slice(i, j)
}
const kod = [
  kes('const FEE=0.001;', '\n'),
  kes('const GAUGE={', '};') + '};',
  kes('const IVS={', '\n'),
  kes('function normCdf', 'window.P14='),
  'this.API={FEE,GAUGE,riskOf,curveRate,yeniSefer,dolum,voidAdim,isaretle,ozetle};',
].join('\n')
const bag = { Math, T: (en) => en }
vm.createContext(bag)
vm.runInContext(kod, bag)
const P = bag.API

const p10 = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p10.json'), 'utf8'))
const anahtar = Object.keys(p10.seriler).filter((k) => k.startsWith('BTC|')).sort().pop()
const gunler = p10.seriler[anahtar].map(([openTime, close, closeTime]) => ({ t: openTime, c: close, T: closeTime }))
if (gunler.length < 120) throw new Error('BTC serisi 120 gün değil')

const GUN = 864e5
const HAFIZA = 90
function vaka(ad, { start, pick, n, amount, adimFiyati, voidAdimlar = [], adimKaynagi }) {
  const t0 = gunler[HAFIZA - 1].T + 1 + 36e5 // geçmişin son gününden sonraki gün 01:00 UTC
  const hist = gunler.map((g) => ({ T: g.T, c: g.c }))
  const closesAt = (t) => hist.filter((c) => c.T < t).map((c) => c.c)
  const seed = gunler.filter((g) => g.T < t0).map((g) => [g.T, g.c])
  const fiyatlar = Array.from({ length: n + 1 }, (_, k) => adimFiyati(k))
  const r = P.yeniSefer({ sym: 'BTCUSDT', amount, n, iv: '1d', start, pick }, t0)
  P.isaretle(r, fiyatlar[0], t0) // yeniSefer low/high null; ilk dolumun isaretle'si aynı fiyatla (Server açılışta p ile kurar)
  P.dolum(r, fiyatlar[0], t0, 'live', P.riskOf(closesAt(t0), fiyatlar[0]))
  const gunSonlari = []
  for (let k = 1; k <= n; k++) {
    const t = t0 + k * GUN
    // arada kapanan günler: Server bunları 1m yolundan alır (günün son 1m mumu); pilot yol fiyatını işaretler
    const kapanan = gunler.filter((g) => g.T < t && g.T >= t - GUN)
    for (const g of kapanan) {
      P.isaretle(r, g.c, g.T)
      gunSonlari.push({ k, T: g.T, c: g.c })
    }
    if (k === n) break
    if (voidAdimlar.includes(k)) P.voidAdim(r, t)
    else P.dolum(r, fiyatlar[k], t + 500, 'record', P.riskOf(closesAt(t + 500), fiyatlar[k]))
  }
  const endT = t0 + n * GUN + 500, endP = fiyatlar[n]
  P.isaretle(r, endP, endT)
  const o = P.ozetle(r, endP)
  // Açılış adımı (k = 0) canlı fiyattır (`ac`), kaynağı Server'ın; kayıttan gelen adımlar 1…n.
  const kaynaklar = adimKaynagi ? Array.from({ length: n + 1 }, (_, k) => (k === 0 ? null : adimKaynagi(k))) : undefined
  return {
    ad, girdi: { start, pick, n, amount, t0, seed, fiyatlar, voidAdimlar, gunSonlari, endT, endP, ...(kaynaklar ? { kaynaklar } : {}) },
    pilot: { steps: r.steps, A: o.A, B: o.B, low: o.low, high: o.high, voids: o.voids, cheap: o.cheap },
  }
}

// X44: gerçek BTC aggTrade dolumları (C-P14 vektörü, Binance `aggTrades`; `a` kimlik, `p` fiyat) — üretim biçimli adım kaynağı.
const p14v = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p14.json'), 'utf8'))
const btcSefer = p14v.seferler.find((x) => x.ad === 'btc-pahali-yumusak-30x1d')
if (!btcSefer) throw new Error('p14 vektöründe btc-pahali-yumusak-30x1d yok')
const btcIslem = btcSefer.adimlar.map((a) => a.dolum).filter((d) => d && d.kaynak === 'aggTrade' && Number.isSafeInteger(d.a))
if (btcIslem.length < 15) throw new Error(`btc aggTrade dolumu ${btcIslem.length} (< 15)`)
const kapanis = (k) => gunler[HAFIZA + Math.min(k, gunler.length - HAFIZA - 1)].c
const dip = Math.min(...gunler.map((g) => g.c))
const vakalar = [
  vaka('gercek-yumusak-duz', { start: 'gentle', pick: 'flat', n: 14, amount: 5000, adimFiyati: kapanis }),
  vaka('gercek-yetis-hizli', { start: 'catch', pick: 'paced', n: 14, amount: 1000, adimFiyati: kapanis }),
  vaka('gercek-void-adim', { start: 'gentle', pick: 'paced', n: 7, amount: 10000, adimFiyati: kapanis, voidAdimlar: [3] }),
  // geçmişin kendi kapanışları, küçükten büyüğe (gerçek fiyatlar; puan 0–25 bandını ve eğrinin ara değerlerini gezer)
  vaka('gercek-dusuk-yuzdelik', { start: 'gentle', pick: 'paced', n: 14, amount: 5000, adimFiyati: (k) => [...gunler.slice(0, HAFIZA)].map((g) => g.c).sort((x, y) => x - y)[k * 2] }),
  vaka('ucuz-kuru', { start: 'catch', pick: 'paced', n: 60, amount: 1000, adimFiyati: () => dip / 2 }),
  vaka('uretim-kayittan', {
    start: 'gentle', pick: 'paced', n: 14, amount: 5000,
    adimFiyati: (k) => btcIslem[k].p,
    adimKaynagi: (k) => `gecmis-aggTrades:${btcIslem[k].a}`,
  }),
]
const cikti = {
  ad: 'P14 kural fikstürü (S-P14-2a)',
  pilot: { dosya: 'icerik/pilotlar/P14-Y032-degerleme-hizi.html', sha256 },
  gecmis: { kaynak: 'tests/sk/train/vektorler/p10.json', anahtar, gun: gunler.length },
  GAUGE: P.GAUGE, FEE: P.FEE,
  vakalar,
}
fs.writeFileSync(CIKTI, JSON.stringify(cikti) + '\n')
console.log(`✅ ${CIKTI} · pilot ${sha256.slice(0, 12)} · ${vakalar.length} vaka · ${vakalar.map((v) => `${v.ad}:${v.pilot.steps.length}`).join(' ')}`)
