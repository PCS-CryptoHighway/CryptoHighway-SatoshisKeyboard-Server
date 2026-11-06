/**
 * P14-PLAN §6 E4 (d) · §3 ders 9 — zamana-yayma kipi sabitlerden: P06 → `p06`, P14 → `p14`,
 * karışım ve hiçbiri → RangeError (ders yayına giremez; `seferTanimi` atar → `hazirlik` 404).
 * Servis uçları (liste/detay/sefer 404, kart kancası atmaz) `sk-train-k` E4 (a)(b)(c)'de.
 */
import type { DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import fs from 'fs'
import path from 'path'
import { P06_AYIRT_EDICI, P14_AYIRT_EDICI, zamanaYaymaKipi } from '../../src/features/sk-train/kalip/zamana-yayma-kip'

const s = (deger: string | number) => ({ deger, kaynakIzi: 'UCT88WB1' })
/** Yayındaki P06'nın gerçek sabitleri (ders JSON; kalıptaki `P06_SABITLERI` yalnız referans tablosu, `KUR_MUM_*` orada yok). */
const P06 = (JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/train/dersler/p06.json'), 'utf8')) as { sabitler: DersSabitleri }).sabitler
/** P14-PLAN §3 Sözleşme: P14 sabitleri (`PARCALAR` · `KUR_MUM_*` yok). */
const P14: DersSabitleri = {
  FEE: s(0.001), SEMBOLLER: s('BTCUSDT,ETHUSDT,SOLUSDT'), TUTARLAR: s('1000,5000,10000'), ADIMLAR: s('7,14,30,60'), ARALIKLAR: s('1m,1h,1d'),
  CFG_SYM: s('BTCUSDT'), CFG_AMOUNT: s(5000), CFG_N: s(30), CFG_IV: s('1d'), BERABERE: s(0.001),
  GOSTERGE_PENCERE: s('60,1000'), ALIM_BOLGESI: s(25), HIZ_EGRISI: s('0:10,10:5,25:1'), YETIS_KAT: s(2), MIN_DOLUM: s(1), BASLANGICLAR: s('gentle,catch'),
}
const cikar = (o: DersSabitleri, k: string): DersSabitleri => Object.fromEntries(Object.entries(o).filter(([a]) => a !== k))

describe('zamana-yayma kipi (E4 d)', () => {
  it('P06 sabitleri → p06 · P14 sabitleri → p14', () => {
    expect(zamanaYaymaKipi(P06)).toBe('p06')
    expect(zamanaYaymaKipi(P14)).toBe('p14')
  })

  it('karışım → RangeError: P06 + herhangi bir P14 anahtarı · P14 + herhangi bir P06 anahtarı', () => {
    for (const k of P14_AYIRT_EDICI) expect(() => zamanaYaymaKipi({ ...P06, [k]: P14[k]! })).toThrow(RangeError)
    for (const k of P06_AYIRT_EDICI) expect(() => zamanaYaymaKipi({ ...P14, [k]: P06[k]! })).toThrow(RangeError)
    expect(() => zamanaYaymaKipi({ ...P06, ...P14 })).toThrow(/kipi çözülemedi/)
  })

  it('hiçbiri → RangeError: boş · ortak anahtarlar · bir ayırt edici anahtarı eksik P06 ya da P14', () => {
    expect(() => zamanaYaymaKipi({})).toThrow(RangeError)
    expect(() => zamanaYaymaKipi({ FEE: s(0.001), CFG_N: s(7), CFG_IV: s('1d') })).toThrow(RangeError)
    for (const k of P06_AYIRT_EDICI) expect(() => zamanaYaymaKipi(cikar(P06, k))).toThrow(RangeError)
    for (const k of P14_AYIRT_EDICI) expect(() => zamanaYaymaKipi(cikar(P14, k))).toThrow(RangeError)
  })

  it('kalıtılmış anahtar sayılmaz (yalnız kendi alanı)', () => {
    expect(() => zamanaYaymaKipi(Object.create(P06) as DersSabitleri)).toThrow(RangeError)
  })

  it('seferTanimi kipi sorar: P06 · P14 aynı tanım (sefer = tek tur); karışım/hiçbiri atar (hazirlik → 404)', () => {
    const ek = trainKalipKaydi().find((k) => k.id === 'zamana-yayma')!
    const tanim = { baslangicP1x: 0, hedefTur: 1, aralik: '-' }
    expect([ek.seferTanimi!(P06, 'P06'), ek.seferTanimi!(P14, 'P14')]).toEqual([tanim, tanim])
    expect(() => ek.seferTanimi!({ ...P06, ADIMLAR: P14.ADIMLAR! }, 'P06')).toThrow(RangeError)
    expect(() => ek.seferTanimi!(cikar(P06, 'PARCALAR'), 'P06')).toThrow(RangeError)
  })
})
