/**
 * TRAIN · S-P08 — tasfiye (P08) oyuncuya görünen parçalar · 2026-11-02
 * P08-PLAN §3 S-P08 kabul (a)–(g) · §4 S2 · S4 · S6.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  G — canlı görünür durum (a): pilotun pozisyon satırı formülleri (`distOf` · `tone` · `resultOf`) bağımsız yazımla;
 *      «şimdi kapatsan» net = aynı fiyatla kapanışın defter net'i (kalıbın kapanışı); canlı yoksa canlı alanlar null.
 *  O — önizleme (b): açılış dalı = kalıbın açılışı (aynı fiyat → aynı çizgi/ücret); kaldıraç dalı = kalıbın kararı
 *      (aynı fonksiyon; kısıldı · RED); dal kuralları ve 400'ler.
 *  C — karne + cümle (c): 10 şablonun hepsi bir dala bağlı; karne alanları; pozisyon açıkken cümle null.
 *  D — kararGorunur (d) · B — kart bitişi (e) · Z — zil/push (§4 S6) · V — pilot kanıt örnekleri (f).
 *
 * Defterler/mumlar burada SENTETİK girdidir (kural testi; vektör değil — adı geçtiği yerde «sentetik»): ATR sabit
 * 1.000 $ olsun diye 59 eş saatlik mum. Pilotun kanıt örnekleri (V) pilot sayfasının kendi tablosundan.
 */
import fs from 'fs'
import path from 'path'

import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { BellekTurMotoru, dolumUcretiP1x, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import {
  TASFIYE_ONIZLEME_SANIYEDE,
  tasfiyeGorunurDurum,
  tasfiyeKarnesi,
  tasfiyeOlayZilleri,
  tasfiyeOnizlemesi,
  trainKalipKaydi,
} from '../../src/features/sk-train/kalip.kayit'
import { brutKz, isaretliP1x, tasfiyeFiyati, tasfiyeKalibi, type P08Durum } from '../../src/features/sk-train/kalip/tasfiye'
import { tasfiyeCumleleri, sablonTutuculari, type TasfiyeCumleGirdisi } from '../../src/features/sk-train/sonuc.cumlesi'
import { KART_BITISLERI, PIYASA_KAPALI_NEDENLERI, TasfiyeGorunurDurumSemasi, TasfiyeOnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema'
import type { OnizlemeBaglami, SeferTurOzeti } from '../../src/features/sk-train/tur.service'

const KOK = path.join(__dirname, '../..')
const DERS = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p08.json'), 'utf8'))
const S: DersSabitleri = Object.fromEntries(Object.entries(DERS.sabitler as Record<string, { deger: number | string; kaynakIzi: string }>).map(([a, s]) => [a, { deger: s.deger, kaynakIzi: s.kaynakIzi }]))
const EN: Record<string, string> = DERS.metin.en.sonucCumleleri
const TR: Record<string, string> = DERS.metin.tr.sonucCumleleri

const H = 3_600_000
const T0 = Date.UTC(2026, 10, 2, 10, 20, 0)
/** Sentetik: 59 kapanmış saat, her biri 64.000 ± 500 → Wilder ATR 1.000 $. */
const MUMLAR = Array.from({ length: 59 }, (_, i) => {
  const t = Math.floor(T0 / H) * H - (59 - i) * H
  return [t, 64000, 64500, 63500, 64000, t + H - 1] as [number, number, number, number, number, number]
})
const canli = (islem: number, mark = islem, zamanMs = T0): CanliFiyat => ({
  sembol: 'BTCUSDT', fiyat: islem, zamanMs, kaynak: 'perp-son-islem:1', mark: { fiyat: mark, zamanMs, sonrakiFundingMs: T0 + 2 * H },
})

function pozisyon(yon: 'long' | 'short', kaldirac: number, teminat: number, giris = 64000, bakiyeP1x = 100_000) {
  let saat = T0
  const motor = new BellekTurMotoru({ saat: () => saat, tazeMs: TAZE_MS, kaliplar: [tasfiyeKalibi] })
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P08', icerikSurumu: 1, sabitler: S, baslangicP1x: bakiyeP1x, hedefTur: null })
  const karar = { yon, kaldirac, teminat, baglam: { bakiyeP1x, atrMumlari: MUMLAR, saatMumu: null } }
  const tur = motor.turAc({ seferId: sefer.id, kalip: 'tasfiye', karar, canli: canli(giris), idemKey: 'k', oyuncuKarari: true })
  return { motor, tur, saatAyarla: (ms: number) => void (saat = ms) }
}

// ═══ G — canlı görünür durum (a) ═══════════════════════════════════════════

describe('G · gorunurDurum canlı alanlar (a)', () => {
  it('pilot `distOf` · `tone` · ücret satırı bağımsız yazımla; mesafe/bant/uyarı MARK\'tan, şimdi-kapat SON İŞLEM\'den', () => {
    const { tur } = pozisyon('long', 25, 100)
    const d = tur.durumVerisi as P08Durum
    expect(d.atr).toBe(1000)
    // 25x long çizgi ≈ 61.686,7 (MMR 0,004), ATR 1.000 → mark 64.800 ≈ 3,1 · 63.500 ≈ 1,8 · 62.200 ≈ 0,5 ATR
    for (const [islem, mark] of [[64810, 64800], [63520, 63500], [62190, 62200]] as const) {
      const g = tasfiyeGorunurDurum(S, d, canli(islem, mark))
      expect(TasfiyeGorunurDurumSemasi.parse(g)).toEqual(g)
      const pct = ((mark - d.tasfiye) / mark) * 100
      const atr = (mark - d.tasfiye) / 1000
      expect([g.markFiyat, g.sonIslem]).toEqual([mark, islem])
      expect(g.mesafe!.yuzde).toBeCloseTo(pct, 10)
      expect(g.mesafe!.atr).toBeCloseTo(atr, 10)
      expect(g.bant).toBe(atr < 1 ? 'zarar' : atr < 3 ? 'amber' : 'veri') // pilot `tone`: <1 dn · <3 vurgu · up
      expect(g.uyari).toBe(atr < 1)
      const cikis = Math.round(d.adet * islem * 0.001 * 100) // pilot `closeFeeOf` (cent)
      expect(g.ucretP1x).toBe(d.acilisUcretiP1x + cikis)
      expect(g.kzNetP1x).toBe(Math.round(d.adet * (islem - 64000) * 100) - d.acilisUcretiP1x - cikis)
      expect(g.tasfiyeBekliyor).toBe(false)
    }
    expect([tasfiyeGorunurDurum(S, d, canli(62190, 62200)).bant, tasfiyeGorunurDurum(S, d, canli(63520, 63500)).bant, tasfiyeGorunurDurum(S, d, canli(64810, 64800)).bant]).toEqual(['zarar', 'amber', 'veri'])
    expect([tasfiyeGorunurDurum(S, d, null).olcekAtr, tasfiyeGorunurDurum(S, d, null).esikAtr]).toEqual([6, { uyari: 1, veri: 3 }])
  })

  it('«şimdi kapatsan» net = aynı fiyatla kapanışın defter net\'i (kalıbın kapanışı); ücret = açılış + çıkış ücreti', () => {
    const { motor, tur } = pozisyon('short', 10, 250)
    const g = tasfiyeGorunurDurum(S, tur.durumVerisi as P08Durum, canli(63210.4, 63215))
    const kapali = motor.kararVer(tur.id, { islem: 'kapat' }, canli(63210.4, 63215))
    expect(kapali.durum).toBe('KAPANDI')
    expect(g.kzNetP1x).toBe(kapali.netP1x)
    expect(g.ucretP1x).toBe((kapali.sonuc as { ucretP1x: number }).ucretP1x)
    // funding defteri «şimdi kapatsan»a girer (kapanış net'iyle aynı)
    const d2 = { ...(tur.durumVerisi as P08Durum), fundingNetP1x: -35 }
    expect(tasfiyeGorunurDurum(S, d2, canli(63210.4, 63215)).kzNetP1x).toBe(g.kzNetP1x! - 35)
  })

  it('mark çizgiyi geçti → tasfiyeBekliyor (ara hâl, kapanış işleyicide); canlı yoksa canlı alanlar null, iskelet aynı', () => {
    const { tur } = pozisyon('long', 50, 100)
    const d = tur.durumVerisi as P08Durum
    expect(tasfiyeGorunurDurum(S, d, canli(d.tasfiye + 5, d.tasfiye - 1)).tasfiyeBekliyor).toBe(true)
    const yok = tasfiyeGorunurDurum(S, d, null)
    expect(yok).toMatchObject({ markFiyat: null, sonIslem: null, mesafe: null, bant: null, uyari: null, kzNetP1x: null, ucretP1x: null, tasfiyeBekliyor: null })
    expect(Object.keys(yok)).toEqual(Object.keys(tasfiyeGorunurDurum(S, d, canli(64000))))
    expect(yok).toMatchObject({ yon: 'long', giris: 64000, kaldirac: 50, teminatP1x: 10000, buyuklukP1x: 500000, atr: { deger: 1000, kesik: false } })
  })
})

// ═══ O — önizleme (b) ════════════════════════════════════════════════════════

function baglam(ek: Partial<OnizlemeBaglami> & { sorgu?: Record<string, unknown> } = {}): OnizlemeBaglami {
  return {
    dersId: 'P08', sabitler: S, sorgu: {}, simdiMs: T0, bakiyeP1x: 100_000,
    kapanmisMumlar: async () => MUMLAR.map((m) => ({ openTime: m[0], open: m[1], high: m[2], low: m[3], close: m[4], volume: 0, closeTime: m[5] })),
    canli: async () => null,
    acikTur: async () => null,
    perpCanli: async () => canli(64000, 63990),
    ...ek,
  }
}

describe('O · önizleme (b)', () => {
  it('açılış dalı = kalıbın açılışı: aynı fiyatla çizgi, büyüklük, açılış ücreti, mark mesafesi; varsayılan 25x / $100 / long', async () => {
    const o = await tasfiyeOnizlemesi(baglam())
    expect(TasfiyeOnizlemeDtoSemasi.parse(o)).toEqual(o)
    if (o.dal !== 'acilis') throw new Error('dal')
    expect([o.secim, o.varsayilan]).toEqual([{ yon: 'long', kaldirac: 25, teminat: 100 }, { yon: 'long', kaldirac: 25, teminat: 100 }])
    expect(o.secenekler).toEqual({ kaldiracMin: 1, kaldiracMax: 50, kaldiracAdim: 1, teminatlar: [50, 100, 250] })
    const { tur } = pozisyon('long', 25, 100)
    const d = tur.durumVerisi as P08Durum
    expect([o.giris, o.tasfiyeFiyati, o.acilisUcretiP1x, o.buyuklukP1x, o.atr]).toEqual([d.giris, d.tasfiye, d.acilisUcretiP1x, 250000, 1000])
    expect(o.mesafe!.atr).toBeCloseTo((63990 - d.tasfiye) / 1000, 10)
    expect([o.bakiyeYeter, o.red, o.canli]).toEqual([true, false, { sonIslem: 64000, mark: 63990 }])
  })

  it('açılış: bakiye yetmez · mark şimdiden çizginin ötesinde (RED) · canlı/ATR yoksa null · 400 (aralık dışı · teklif edilmeyen teminat · fazla alan)', async () => {
    const az = await tasfiyeOnizlemesi(baglam({ bakiyeP1x: 10_000, sorgu: { teminat: '100', kaldirac: '10', yon: 'short' } }))
    expect(az.dal === 'acilis' && [az.bakiyeYeter, az.secim]).toEqual([false, { yon: 'short', kaldirac: 10, teminat: 100 }])
    const red = await tasfiyeOnizlemesi(baglam({ sorgu: { kaldirac: '50' }, perpCanli: async () => canli(64000, 62500) }))
    expect(red.dal === 'acilis' && red.red).toBe(true)
    const yok = await tasfiyeOnizlemesi(baglam({ perpCanli: async () => null, kapanmisMumlar: async () => null }))
    expect(yok).toMatchObject({ canli: null, atr: null, giris: null, adet: null, tasfiyeFiyati: null, acilisUcretiP1x: null, mesafe: null, bakiyeYeter: null, red: null, buyuklukP1x: 250000 })
    const kod = (b: OnizlemeBaglami) => tasfiyeOnizlemesi(b).then(() => null, (e: { kod: string; http: number }) => [e.kod, e.http])
    expect(await kod(baglam({ sorgu: { kaldirac: '51' } }))).toEqual(['INVALID_DECISION', 400])
    expect(await kod(baglam({ sorgu: { teminat: '75' } }))).toEqual(['INVALID_DECISION', 400])
    expect(await kod(baglam({ sorgu: { sembol: 'ETHUSDT' } }))).toEqual(['INVALID_DECISION', 400])
  })

  it('kaldıraç dalı = kalıbın kararı (aynı fonksiyon): yeni çizgi · teminat · ek teminat; kısıldı (gerçek L\'); RED; açılış alanı 400', async () => {
    const { motor, tur } = pozisyon('long', 25, 100, 64000, 15_000) // serbest bakiye az → düşük kaldıraç kısılır
    const acik = async () => ({ durum: 'ACIK' as const, durumVerisi: motor.turlar.get(tur.id)!.durumVerisi })
    const o = await tasfiyeOnizlemesi(baglam({ acikTur: acik, sorgu: { kaldirac: '10' } }))
    if (o.dal !== 'kaldirac') throw new Error('dal')
    const sonra = motor.kararVer(tur.id, { islem: 'kaldirac', kaldirac: 10 }, canli(64000, 63990))
    const d = sonra.durumVerisi as P08Durum
    expect([o.kaldirac, o.kisildi, o.tasfiyeFiyati, o.teminatP1x]).toEqual([d.kaldirac, true, d.tasfiye, Math.round(d.teminat * 100)])
    expect(o.istenen).toBe(10)
    expect(o.kaldirac).toBeGreaterThan(10)
    expect(o.ekTeminatP1x).toBe(Math.round((d.teminat - 100) * 100))
    expect(o.mevcut).toEqual({ kaldirac: 25, teminatP1x: 10000, tasfiyeFiyati: tasfiyeFiyati('long', 64000, 25, 0.004) })
    // 50x long çizgi ≈ 62.971: son işlem çizginin üstünde, mark altında → RED mark'tan (tetik)
    const r = await tasfiyeOnizlemesi(baglam({ acikTur: acik, sorgu: { kaldirac: '50' }, perpCanli: async () => canli(63500, 62900) }))
    expect(r.dal === 'kaldirac' && [r.red, r.ekTeminatP1x < 0]).toEqual([true, true])
    const m = await tasfiyeOnizlemesi(baglam({ acikTur: acik, sorgu: { kaldirac: '30' }, perpCanli: async () => null }))
    expect(m.dal === 'kaldirac' && [m.red, m.mesafe, m.canli]).toEqual([null, null, null])
    const kod = (b: OnizlemeBaglami) => tasfiyeOnizlemesi(b).then(() => null, (e: { kod: string; http: number }) => [e.kod, e.http])
    expect(await kod(baglam({ acikTur: acik, sorgu: { kaldirac: '30', teminat: '100' } }))).toEqual(['INVALID_DECISION', 400])
    expect(await kod(baglam({ acikTur: acik, sorgu: {} }))).toEqual(['INVALID_DECISION', 400])
  })

  it('kayıt: önizleme tavanı kaydırıcı ritmi (saniyede 4 → 240/dk)', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'tasfiye')!
    expect([k.onizlemeDakikaTavani!(S), TASFIYE_ONIZLEME_SANIYEDE]).toEqual([240, 4])
  })
})

// ═══ C — karne + cümle (c) ═══════════════════════════════════════════════════

/** Dev DB'deki gerçek bir P08 kapanışının `sonuc` gövdesi (2026-11-02 canlı pencere, oyuncu kapanışı) — alan kümesi = `TasfiyeSonucSemasi`. */
const TAM_KAPANIS = {
  kapanis: 'oyuncu', yon: 'long', kaldirac: 25, teminatP1x: 5000, buyuklukP1x: 125000, giris: 77955.5, cikis: 78105.3, tasfiyeFiyati: 75137.8313253012,
  brutP1x: 240, acilisUcretiP1x: 125, cikisUcretiP1x: 125, ucretP1x: 250, netP1x: -10, funding: { netP1x: 0, teminattanP1x: 0, satirlar: [] },
  piyasa: 'usdm-perp', acilisKaynagi: 'perp-son-islem:3504326388', cikisKaynagi: 'perp-son-islem:3504331771', markAcilis: 77955.5,
  kalanBakimP1x: 0, geriOdemeP1x: 5115, kalanBakiyeP1x: 98416,
  basaBas: { fiyat: 78111.56706706707, hareket: 156.0670670670661, yuzde: 0.20020020020019894, atr: 0.5704062222923535 },
  acilisMesafesi: { abs: 2817.668674698798, pct: 3.6144578313253044, atr: 10.298237639820456 },
  enYakinAtr: 10.117541515440005, uyarildi: false, erken: false, kaldiracDegisti: false,
  atr: { acilis: 273.6068804436642, son: 273.6068804436642, mumMs: 1793599200000, aralik: '1h', n: 14, tanim: 'wilder', kesik: false },
  sureMs: 610426,
  kaynakIzleri: { ucret: 'UCT88WB1', funding: 'FNV27F6M', piyasa: 'FK0Z4763', tasfiyeCikisUcreti: 'LKQGRXRH', tasfiyeFormulu: 'LKP727M5', bakimOrani: 'MJDHV22M', tasfiyeDolumu: 'EK1N4HZ1', atr: 'AT5HM347' },
  seferSonu: null,
}

const girdi = (ek: Partial<TasfiyeCumleGirdisi> = {}): TasfiyeCumleGirdisi => ({
  kapanis: 'oyuncu', cikis: 64640, netP1x: 3995, acilisMesafesi: { pct: 1.52, atr: 3.4 }, enYakinAtr: 2.1, sureMs: 125_000,
  cikisKaynagi: 'perp-son-islem:7', kaldiracDegisti: false, erken: false, ...ek,
})

describe('C · tasfiye cümlesi + karne (c)', () => {
  it('10 şablonun hepsi bir dala bağlı; değer tutucuları şablonla birebir (EN = TR)', () => {
    const anahtarlar = new Set<string>()
    const dallar = [
      girdi(),
      girdi({ kapanis: 'tasfiye', cikisKaynagi: 'mark-1m:1', kaldiracDegisti: true, erken: true }),
      girdi({ kapanis: 'tasfiye', cikisKaynagi: 'funding:1' }),
    ]
    for (const g of dallar) {
      for (const s of tasfiyeCumleleri(g)) {
        anahtarlar.add(s.anahtar)
        expect([s.anahtar, Object.keys(s.degerler).sort()]).toEqual([s.anahtar, sablonTutuculari(EN[s.anahtar]!)])
        expect([s.anahtar, sablonTutuculari(TR[s.anahtar]!)]).toEqual([s.anahtar, sablonTutuculari(EN[s.anahtar]!)])
      }
    }
    expect([...anahtarlar].sort()).toEqual(Object.keys(EN).sort())
  })

  it('dallar pilot sırasıyla: oyuncu kapanışı (çıkış · net · en yakın ATR) · tasfiye (çıkış · açılış mesafesi · ATR · süreyle geçti; funding kaynaklı: süresiz) · kaldıraç · uyarı', () => {
    expect(tasfiyeCumleleri(girdi()).map((s) => s.anahtar)).toEqual(['senKapattin', 'kapanisNet', 'enYakin'])
    const t = tasfiyeCumleleri(girdi({ kapanis: 'tasfiye', cikis: 63035.18, cikisKaynagi: 'mark-canli', kaldiracDegisti: true, erken: true }))
    expect(t.map((s) => s.anahtar)).toEqual(['borsaKapatti', 'acilisMesafesi', 'acilisAtr', 'fiyatGectiSure', 'kaldiracDegisti', 'uyaridanSonra'])
    expect(t[0]!.degerler.exit).toEqual({ tur: 'fiyat', deger: 63035.18, ondalik: 2 })
    expect(t[1]!.degerler.pct).toEqual({ tur: 'yuzde', deger: 1.52, ondalik: 2 })
    expect(t[3]!.degerler.dur).toEqual({ tur: 'sure', deger: 125_000, ondalik: 0 })
    expect(tasfiyeCumleleri(girdi({ kapanis: 'tasfiye', cikisKaynagi: 'funding:9' })).map((s) => s.anahtar)).toContain('fiyatGecti')
    const o = tasfiyeCumleleri(girdi({ enYakinAtr: 123.4 }))
    expect([o[1]!.degerler.pnl, o[2]!.degerler.atr]).toEqual([{ tur: 'para', deger: 3995, ondalik: 2 }, { tur: 'kat', deger: 123.4, ondalik: 0 }]) // pilot `atrN` ≥100 tamsayı
    expect(tasfiyeCumleleri(girdi({ enYakinAtr: null }))[2]!.degerler.atr!.deger).toBeNull()
  })

  it('karne: kapanan pozisyon (VOID sayılmaz) · Σ net · bakiye · sefer sonu · öğrenildi · erken · son sonuç; açıkken cümle null', () => {
    const t = (durum: SeferTurOzeti['durum'], netP1x: number | null, sonuc: Record<string, unknown> | null): SeferTurOzeti => ({ durum, oyuncuKarari: true, netP1x, sonuc })
    // P08 KUYRUK #4: karne `son`u katı `TasfiyeSonucSemasi` — cümle girdisi tam kapanış gövdesinin (dev DB'deki gerçek bir P08 kapanışı) üstüne yazılır
    const tam = (g: TasfiyeCumleGirdisi): Record<string, unknown> => ({ ...TAM_KAPANIS, ...g, acilisMesafesi: { ...TAM_KAPANIS.acilisMesafesi, ...g.acilisMesafesi } })
    const s1 = { ...tam(girdi()), acilisKaynagi: 'perp-son-islem:1', seferSonu: null }
    const s2 = { ...tam(girdi({ kapanis: 'tasfiye', cikisKaynagi: 'mark-canli', kaldiracDegisti: true, erken: true, netP1x: -10500 })), acilisKaynagi: 'perp-son-islem:2', seferSonu: 'BITTI' }
    const k = tasfiyeKarnesi({ baslangicP1x: 100_000, turlar: [t('KAPANDI', 3995, s1), t('VOID', null, { void: 'veri yok' }), t('KAPANDI', -10500, s2)] })!
    expect(k).toMatchObject({ pozisyon: 2, netP1x: -6505, bakiyeP1x: 93_495, seferSonu: 'BITTI', ogrenildi: true, erken: true, son: s2, puan: null })
    expect((k.cumle as { anahtar: string }[]).map((x) => x.anahtar)).toEqual(tasfiyeCumleleri(s2 as unknown as TasfiyeCumleGirdisi).map((x) => x.anahtar))
    expect(tasfiyeKarnesi({ baslangicP1x: 100_000, turlar: [t('KAPANDI', 3995, s1), t('ACIK', null, null)] })!.cumle).toBeNull()
    expect(tasfiyeKarnesi({ baslangicP1x: 100_000, turlar: [t('KAPANDI', 3995, { ...s1, acilisKaynagi: 'mum:1', kaldiracDegisti: true })] })!.ogrenildi).toBe(false) // canlı açılış değil
    expect(tasfiyeKarnesi({ baslangicP1x: 100_000, turlar: [t('ACIK', null, null)] })).toBeNull()
  })
})

// ═══ D · B · Z — karar görünümü, kart, zil ═══════════════════════════════════

describe('D · B · Z — kararGorunur · kart bitişi · zil/push', () => {
  const k = trainKalipKaydi().find((x) => x.id === 'tasfiye')!

  it('D: istemciye yalnız seçim (bakiye/ATR mumları DB\'de kalır)', () => {
    expect(k.kararGorunur!({ yon: 'short', kaldirac: 10, teminat: 250, baglam: { bakiyeP1x: 1, atrMumlari: [], saatMumu: null } })).toEqual({ yon: 'short', kaldirac: 10, teminat: 250 })
  })

  it('B: kart bitişi «pozisyon» (sefer koşulla biter, KARAR 39); öteki kalıplarda kanca yok', () => {
    expect(k.kartBitis!(S)).toBe('pozisyon')
    expect(trainKalipKaydi().filter((x) => x.kartBitis).map((x) => x.id)).toEqual(['tasfiye'])
    // her bitiş değerinin katalog anahtarı var (EN + TR)
    const kat = (dil: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8'))
    for (const b of KART_BITISLERI) expect([b, typeof kat('en')[`kart.bitis.${b}`], typeof kat('tr')[`kart.bitis.${b}`]]).toEqual([b, 'string', 'string'])
  })

  it('Z: borsa kapattıysa (tasfiye) zil push taşır, oyuncu kapanışı taşımaz; funding anı yalnız zil olayı (işaretli tutar)', () => {
    expect([k.turZiliAksiyon!({ kapanis: 'tasfiye' }), k.turZiliAksiyon!({ kapanis: 'oyuncu' }), k.turZiliAksiyon!(null)]).toEqual([true, false, false])
    const once = { fundingSatirlari: [{ anMs: 1, tutarP1x: -5 }] } as unknown as P08Durum
    const sonra = { fundingSatirlari: [{ anMs: 1, tutarP1x: -5 }, { anMs: 2, tutarP1x: 12 }] } as unknown as P08Durum
    expect(tasfiyeOlayZilleri(once, sonra)).toEqual([
      { olay: 'funding:2', anMs: 2, cumle: { anahtar: 'train:tasfiye.olay.funding', degerler: { p1: { tur: 'para', deger: 12, ondalik: 2 } } }, veri: { anMs: '2', tutarP1x: '12' } },
    ])
    expect(tasfiyeOlayZilleri(sonra, sonra)).toEqual([])
    expect(tasfiyeOlayZilleri(null, sonra)).toEqual([])
  })
})

// ═══ N — 409 MARKET_OFFLINE nedeni (d1 Z1) ═══════════════════════════════════

describe('N · MARKET_OFFLINE makinece okunur neden (d1 Z1)', () => {
  it('tasfiye kalıbının her MARKET_OFFLINE atışı `neden` taşır; perp/karar-öncesi yolu ve settling de; hepsi PIYASA_KAPALI_NEDENLERI içinde', () => {
    const oku = (f: string) => fs.readFileSync(path.join(KOK, 'src/features/sk-train', f), 'utf8')
    const tasfiye = oku('kalip/tasfiye.ts')
    const atislar = tasfiye.split('\n').filter((l) => l.includes("TrainHatasi('MARKET_OFFLINE'"))
    expect(atislar.length).toBeGreaterThanOrEqual(5)
    for (const l of atislar) expect([l.trim(), /neden: '[A-Z_]+'/.test(l)]).toEqual([l.trim(), true])
    const kodlar = [tasfiye, oku('tur.service.ts'), oku('kalip.kayit.ts')].flatMap((s) => [...s.matchAll(/neden: '([A-Z_]+)'/g)].map((m) => m[1]!))
    for (const k of ['SAAT_OTURUYOR', 'FUNDING_BEKLIYOR', 'CANLI_BAYAT', 'ATR_YOK']) expect(kodlar).toContain(k)
    // 400 INVALID_DECISION nedenleri (piyasa kapanışı değil) — X57 `ESZAMANLI`: anlık tavanı (eşzamanlı çizim).
    const piyasa = kodlar.filter((k) => !['MAXZ', 'FIYATI_KAPSIYOR', 'FIYATA_YAKIN', 'TUR_DOLU', 'ERTESI_GUN', 'ESZAMANLI'].includes(k))
    expect(piyasa.filter((k) => !(PIYASA_KAPALI_NEDENLERI as readonly string[]).includes(k))).toEqual([])
  })
})

// ═══ V — pilot kanıt örnekleri (f) ═══════════════════════════════════════════

describe('V · pilot kanıt örnekleri (P08:112-114, :172; MMR pilot 0,005 — KARAR 34 ayrı alan)', () => {
  const FEE = 0.001
  const adet = (100 * 50) / 64000 // 0,078125

  it('LONG 50x $100 @ 64.000: +%1 → net +$39,95 · −%1 → −$59,95 (kalıbın brüt + dolum ücreti kuralı)', () => {
    const net = (cikis: number) => isaretliP1x(brutKz('long', 64000, adet, cikis)) - dolumUcretiP1x(64000, adet, FEE) - dolumUcretiP1x(cikis, adet, FEE)
    expect([net(64640), net(63360)]).toEqual([3995, -5995])
  })

  it('tasfiye dökümü: çizgi 63.035,18 · fiyat kaybı −75,38 · çıkış ücreti −4,92 · kalan bakım −19,70 = −100,00 teminat · net −105,00', () => {
    const cizgi = tasfiyeFiyati('long', 64000, 50, 0.005)
    expect(Math.round(cizgi * 100) / 100).toBe(63035.18)
    const brut = isaretliP1x(brutKz('long', 64000, adet, cizgi))
    const cikis = dolumUcretiP1x(cizgi, adet, FEE)
    expect([brut, -cikis, -(10000 + brut - cikis)]).toEqual([-7538, -492, -1970])
    expect(-10000 - dolumUcretiP1x(64000, adet, FEE)).toBe(-10500)
  })

  it('formül üçlüsü: 64.000 LONG 25x → 61.748,74 · SHORT 10x → 70.049,75 · LONG 1x → 0 (tasfiye yok)', () => {
    const r = (v: number) => Math.round(v * 100) / 100
    expect([r(tasfiyeFiyati('long', 64000, 25, 0.005)), r(tasfiyeFiyati('short', 64000, 10, 0.005)), tasfiyeFiyati('long', 64000, 1, 0.005)]).toEqual([61748.74, 70049.75, 0])
  })
})
