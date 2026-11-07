/**
 * X15 · P11 DOLUM FİKSTÜRÜ (2026-11-07, orkestra; iOS 547 I-P11a 375 ölçümü: bilet SIZE + dolum ücreti satırı)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: iOS'un P11 375 fikstürü (`SKP11aGenislikFiksturu.biletTuru`) `dolumlar: []` taşıyordu — Server'da gerçek dolum
 * biçimli fikstür yoktu, bilet SIZE «—» kalıyordu. Bu dosya `tests/sk/train/p11-dolum-fikstur.json`ı üretir ve denetler.
 *
 * Elle yazılmış SAYI yok. Kaynaklar (hepsi Server'ın KENDİ kodu + gerçek BTCUSDT vektörü):
 *   · tur: `tests/sk/train/vektorler/p11.json` › turlar › `p11-1m-0.5x-0` (iOS `acikGorunur`la AYNI tur: en dar stoplu
 *     1m tur; giriş = Binance 1s canlı örneği 80358.96 @ 1793865600999, ATR 500 gerçek 1m mumun Wilder'ı)
 *   · giriş dolumu: kalıbın `ac`ı (`tpSlKalibi.ac`, kaynak `canli-1s`, ücret `dolumUcretiP1x`)
 *   · çıkış dolumu: kalıbın motoru (`BellekTurMotoru.mumlariIsle`) vektörün gerçek kanıtıyla (aggTrade + kapanmış 1m mum)
 *   · DB satırı + DTO: üretimin `dolumDogrula` → `dolumVerisi` (Dec(36,6)) → `turDtoTemiz` (`_motor` sökülür) → `TurDtoSemasi`
 *   · görünür durum: `tpSlGorunurDurum` (iOS `sk_p11_karne_fikstur.json › acikGorunur` ile aynı çağrı)
 * Yalnız tur ZARFININ kimlik alanları (id · seferId · userId · idemKey · sira) sabit test değeridir; `olusturuldu`/`kararAni`
 * girişin gerçek anıdır. Ekranda kimlik gösterilmez.
 *
 * Koşum: `SK_FIKSTUR_YAZ=1` → dosyayı yazar; yoksa üretilen ile dosya bayt bayt aynı olmalı (kayma nöbeti).
 *   F1 DTO şemadan geçer; açık turda tek BUY dolumu `canli-1s`, fiyat = vektör girişi, adet = pilot planı (6 ondalık)
 *   F2 tur `ucretP1x` = dolum ücretleri toplamı; giriş ücreti pilot planıyla ≤ 1 cent (P03 cent kuralı, işlem başına)
 *   F3 kapanan tur: BUY + SELL; çıkış gerçek aggTrade (`gecmis-aggTrades:<a>`), TP; toplam ücret pilot `fee`yle ≤ 2 cent
 *   F4 dosya = üretilen (yeniden üretim aynı baytı verir)
 */
import fs from 'fs'
import path from 'path'

import type { SkTrainDolum, SkTrainTur } from '@prisma/client'
import { Prisma } from '@prisma/client'

import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { BellekTurMotoru, type BellekTur, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { aggTradeOrnegi, ornekMi, tpSlGorunurDurum, tpSlKalibi, type P11Karari, type TpSlDurumu } from '../../src/features/sk-train/kalip/tp-sl-tur'
import { DolumDtoSemasi, TurDtoSemasi, type TurDto } from '../../src/features/sk-train/train.schema'
import { dolumDogrula, dolumVerisi, motorBaslangicSonucu, turDtoTemiz } from '../../src/features/sk-train/tur.service'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type H = any
const KOK = path.join(__dirname, '../..')
const CIKTI = path.join(__dirname, 'train/p11-dolum-fikstur.json')
const DERS = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p11.json'), 'utf8'))
const V: H = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p11.json'), 'utf8'))
const S: DersSabitleri = DERS.sabitler
const TUR_ADI = 'p11-1m-0.5x-0'
const T: H = V.turlar.find((x: H) => x.ad === TUR_ADI)

type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
const kanitCoz = (x: H[]): Mum => (x[0] === 'a' ? aggTradeOrnegi({ a: x[3], p: x[2], q: 0, T: x[1] }) : mum(x.slice(1) as Satir))
const karari = (t: H): P11Karari => ({ ders: 'P11', iv: t.iv, slAtr: t.slAtr, tpAtr: 2 * t.slAtr, atr: t.atr.deger, atrMumMs: t.atr.sonMumMs, atrMumSayisi: t.atr.mumSayisi, atrAraligi: t.iv })
const canli = { sembol: 'BTCUSDT', fiyat: T.giris.fiyat, zamanMs: T.giris.zamanMs }

/** Bellek turu → üretimin DB satırı biçimi (`tur.service` create + `jsonbYaz`), kimlikler sabit test değeri. */
function satir(b: BellekTur, durumVerisi: unknown): SkTrainTur & { dolumlar: SkTrainDolum[] } {
  const motor = motorBaslangicSonucu(durumVerisi, T.giris.zamanMs, S)
  return {
    id: 'fikstur-p11-tur', seferId: 'fikstur-p11-sefer', userId: 'fikstur-p11-oyuncu', sira: 1, kalip: b.kalip, durum: b.durum,
    sembol: b.sembol, aralik: b.aralik,
    acilisMumMs: b.acilisMumMs === null ? null : BigInt(b.acilisMumMs), kapanisMumMs: b.kapanisMumMs === null ? null : BigInt(b.kapanisMumMs),
    kararJson: JSON.parse(JSON.stringify(b.karar)), sonucJson: { ...(b.sonuc ?? {}), ...motor } as Prisma.JsonValue,
    netP1x: b.netP1x === null ? null : BigInt(b.netP1x), ucretP1x: BigInt(b.ucretP1x), oyuncuKarari: true,
    kararAni: new Date(T.giris.zamanMs), kapatan: b.kapatan, sinyalId: null, idemKey: 'fikstur-p11',
    olusturuldu: new Date(T.giris.zamanMs), kapandi: b.kapandiMs === null ? null : new Date(b.kapandiMs),
    dolumlar: b.dolumlar.map((d, i) => ({ id: `fikstur-p11-dolum-${i + 1}`, turId: 'fikstur-p11-tur', ...dolumVerisi(dolumDogrula(d)) })),
  } as unknown as SkTrainTur & { dolumlar: SkTrainDolum[] }
}

function uret() {
  // Açık tur: kalıbın `ac`ı (servisin `turAcIc`iyle aynı girdi) → bellek motoru turu.
  let simdi = T.giris.zamanMs + 400
  const motor = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tpSlKalibi] })
  const sefer = motor.seferAc({ userId: 'fikstur-p11-oyuncu', dersId: 'P11', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 10, sabitler: S })
  const t = motor.turAc({ seferId: sefer.id, kalip: 'tp-sl-tur', karar: karari(T), canli, idemKey: 'fikstur-p11', oyuncuKarari: true })
  const acikB = structuredClone(motor.turlar.get(t.id)!)
  const ac = tpSlKalibi.ac(S, karari(T), canli)
  const gorunur = tpSlGorunurDurum(S, ac.durumVerisi as TpSlDurumu, karari(T), null, true)
  const acik: TurDto = TurDtoSemasi.parse(turDtoTemiz(satir(acikB, acikB.durumVerisi), undefined, gorunur as Record<string, unknown>))
  // Kapanan tur: aynı turun gerçek kanıtı (aggTrade + kapanmış 1m mum) motordan geçer.
  const kanit = (T.kanit as H[][]).map(kanitCoz).sort((a: Mum, b: Mum) => a.openTime - b.openTime || (ornekMi(a) && ornekMi(b) ? a.sira - b.sira : 0))
  simdi = kanit[kanit.length - 1]!.closeTime + 5_000
  motor.mumlariIsle(t.id, kanit)
  const kapB = motor.turlar.get(t.id)!
  const kapanan: TurDto = TurDtoSemasi.parse(turDtoTemiz(satir(kapB, kapB.durumVerisi), undefined, null))
  return {
    kaynak:
      `Server · tests/sk/sk-train-p11-dolum-fikstur.test.ts · vektör tests/sk/train/vektorler/p11.json › ${TUR_ADI} (gerçek BTCUSDT; ` +
      'giriş Binance 1s canlı örneği, çıkış gerçek aggTrade) · tpSlKalibi.ac + BellekTurMotoru · dolumDogrula → dolumVerisi → turDtoTemiz · ' +
      'kimlik alanları (id · sira) sabit test değeri; kapanan turun gorunurDurum alanı bu fikstürde null (ölçülmedi, yalnız dolum içindir)',
    acik,
    kapanan,
  }
}

const URETILEN = uret()

describe('X15 · P11 dolum fikstürü (gerçek dolum biçimi)', () => {
  it('F1 açık tur: şemadan geçer; tek BUY dolumu canli-1s, fiyat = vektör girişi, adet = pilot planı (6 ondalık)', () => {
    const { acik } = URETILEN
    expect([acik.durum, acik.kalip, acik.aralik, acik.dolumlar.length, acik.sonuc]).toEqual(['ACIK', 'tp-sl-tur', '1s', 1, null])
    const d = DolumDtoSemasi.parse(acik.dolumlar[0])
    expect([d.yon, d.kaynak, d.fiyat, d.zaman]).toEqual(['BUY', 'canli-1s', '80358.96', new Date(T.giris.zamanMs).toISOString()])
    expect(d.adet).toBe(new Prisma.Decimal(T.plan.qty.toFixed(6)).toString())
    expect(acik.gorunurDurum).toMatchObject({ ders: 'P11', iv: '1m', giris: T.giris.fiyat, girisMs: T.giris.zamanMs })
  })

  it('F2 tur ücreti = dolum ücretleri toplamı; giriş ücreti pilot planıyla ≤ 1 cent', () => {
    const { acik } = URETILEN
    expect(acik.ucretP1x).toBe(acik.dolumlar.reduce((a, d) => a + d.ucretP1x, 0))
    // pilot planı: giriş ücreti = qty × entry × FEE ($) → P1X = cent
    const pilotGirisCent = T.plan.qty * T.plan.entry * Number(S.FEE!.deger) * 100
    expect(Math.abs(acik.dolumlar[0]!.ucretP1x - pilotGirisCent)).toBeLessThanOrEqual(1)
  })

  it('F3 kapanan tur: BUY + SELL; çıkış gerçek aggTrade, TP; toplam ücret pilot fee ile ≤ 2 cent; net = tur netP1x', () => {
    const { kapanan } = URETILEN
    expect([kapanan.durum, kapanan.dolumlar.map((d) => d.yon)]).toEqual(['KAPANDI', ['BUY', 'SELL']])
    const cikis = kapanan.dolumlar[1]!
    expect(cikis.kaynak).toMatch(/^gecmis-aggTrades:\d+$/)
    expect(cikis.zaman).toBe(new Date(T.cikis.ms).toISOString())
    expect(Math.abs(kapanan.ucretP1x - T.sonuc.fee * 100)).toBeLessThanOrEqual(2)
    expect(kapanan.ucretP1x).toBe(kapanan.dolumlar.reduce((a, d) => a + d.ucretP1x, 0))
    expect(kapanan.sonuc).toMatchObject({ ders: 'P11' })
    expect(kapanan.netP1x).not.toBeNull()
  })

  it('F4 dosya = üretilen (SK_FIKSTUR_YAZ=1 yeniden yazar; yoksa kayma kırmızı)', () => {
    const metin = JSON.stringify(URETILEN, null, 1) + '\n'
    if (process.env.SK_FIKSTUR_YAZ === '1') fs.writeFileSync(CIKTI, metin)
    expect(fs.readFileSync(CIKTI, 'utf8')).toBe(metin)
  })
})
