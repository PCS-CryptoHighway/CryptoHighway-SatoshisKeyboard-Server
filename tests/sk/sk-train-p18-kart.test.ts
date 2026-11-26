/**
 * S-P18-2 · `akis` kart durum makinesi (P18-PLAN §3 «Kart durum tablosu» · «Pencere ve açılış» · «Seçim» · «Süre dolumu» ·
 * «Tavan» · «Tembel» · «Hüküm gizliliği»; kabul c · e · f · g · h · i), DB'siz ve saf. X51 N3: terminal (VOID'li delikli) kart bir
 * daha okunmaz. Motor bağı (`akisEki`) ayrı testte.
 */
import {
  akisAcilisPenceresi,
  akisAdimi,
  akisBekleyenIs,
  akisDenemeUygula,
  akisGorunurDurum,
  akisKalibi,
  akisKartEkle,
  akisPiyasaPayi,
  akisSabitleri,
  akisSec,
  akisTurKararAni,
  akisTurKarnesi,
  akisTurSonu,
  type AkisKarti,
  type AkisOkumaKodu,
  type AkisOlcusu,
  type AkisSabitleri,
  type AkisTurDurumu,
} from '../../src/features/sk-train/kalip/akis'
import { AkisGorunurDurumSemasi, AkisKarariSemasi } from '../../src/features/sk-train/train.schema'

const WIN = 900_000
const W = 1_793_836_800_000
const GEC = 5_000 // motorun MUM_GECIKME_MS'i (çağıran verir)
const S = Object.fromEntries(
  Object.entries({
    IV: '15m', WIN_MS: 900000, IV1: '1m', ATR_N: 14, ATR_LOOK: 100, D_FLAT: 0.1, P_FLAT: 0.3, CALL_S: 60, ROUND: 6, DUE_MS: 10000,
    TRY_MAX: 10, RETRY_MS: 30000, TRY_MS: 300000, SYMS: 'BTCUSDT,ETHUSDT,SOLUSDT', READS: 'H,A,D,B', TEMBEL_SIRASI: 'H,A,D,B', PIYASA_PENCERESI: 672,
  }).map(([k, v]) => [k, { deger: v, kaynakIzi: 'TS000000' }]),
)
const C: AkisSabitleri = akisSabitleri(S)
const bos: AkisTurDurumu = { kartlar: [] }
const ol = (okuma: AkisOkumaKodu = 'H'): AkisOlcusu => ({
  o: 100, c: 104, v: 10, tb: 7, alinan: 7, satilan: 3, dX: 0.4, pX: 0.4, atr: 10, okuma,
  seri: Array.from({ length: 15 }, (_, i) => ({ dakikaMs: W + i * 60_000, birikimli: (i + 1) * 0.2 })),
})
const canli = (zamanMs: number) => ({ sembol: 'BTCUSDT', fiyat: 100, zamanMs })
const kod = (kod: string, http: number) => expect.objectContaining({ kod, http })
/** Bir kartı CAGRI'ya getir (kapanış + 5 sn'de ölçü + taze canlı). */
const cagrida = (d: AkisTurDurumu, okuma: AkisOkumaKodu = 'H', an = W + WIN + GEC): AkisTurDurumu => {
  const i = d.kartlar.length - 1
  return { kartlar: d.kartlar.map((k, j) => (j === i ? akisDenemeUygula(C, k, { olcu: ol(okuma), canli: canli(an) }, an) : k)) }
}
const kart = (W0: number, sym = 'BTCUSDT', d = bos) => akisKartEkle(C, d, { sym, W: W0, kapandi: false, simdiMs: W0 + 60_000 })

describe('X132 · akisPiyasaPayi (pilot kare 4 PAY)', () => {
  it('pay = okuma ÷ hükümlü pencere; KESİK paydada değil; hükümlü yoksa dördü null', () => {
    const h = (okuma: AkisOkumaKodu) => ({ okuma }), k = { kesik: true as const }
    expect(akisPiyasaPayi([])).toEqual({ H: null, A: null, D: null, B: null })
    expect(akisPiyasaPayi([k, k])).toEqual({ H: null, A: null, D: null, B: null })
    expect(akisPiyasaPayi([h('H'), h('H'), h('A'), h('B'), k, k, k])).toEqual({ H: 0.5, A: 0.25, D: 0, B: 0.25 })
    expect(akisPiyasaPayi([h('D')])).toEqual({ H: 0, A: 0, D: 1, B: 0 })
  })
})

describe('S-P18-2 · akis kart durum makinesi', () => {
  it('(c) açılış: W sunucu saatinden — kapanış + 10 sn sınırı (9,9 / 10,1 sn); oluşan pencere PENCERE, yeni kapanan KAYIT', () => {
    expect(akisAcilisPenceresi(C, W + WIN + 9_900)).toEqual({ W, kapandi: true })
    expect(akisAcilisPenceresi(C, W + WIN + 10_000)).toEqual({ W, kapandi: true })
    expect(akisAcilisPenceresi(C, W + WIN + 10_100)).toEqual({ W: W + WIN, kapandi: false })
    const p = akisKartEkle(C, bos, { sym: 'ETHUSDT', ...akisAcilisPenceresi(C, W + 300_000), simdiMs: W + 300_000 })
    const k = akisKartEkle(C, bos, { sym: 'ETHUSDT', ...akisAcilisPenceresi(C, W + WIN + 9_900), simdiMs: W + WIN + 9_900 })
    expect([p.kartlar[0]!.durum, p.kartlar[0]!.W, k.kartlar[0]!.durum, k.kartlar[0]!.W]).toEqual(['PENCERE', W, 'KAYIT', W])
    // İstemci W yollayamaz: gövde şeması katı.
    expect(AkisKarariSemasi.safeParse({ islem: 'kart', sym: 'BTCUSDT', W }).success).toBe(false)
    expect(AkisKarariSemasi.safeParse({ islem: 'kart', sym: 'BTCUSDT' }).success).toBe(true)
  })

  it('(c) tek etkin kart 409 KART_ACIK · aynı W ikinci kart 409 PENCERE_KULLANILDI (başka sembolle de; VOID / SEÇİLMEDİ sonrası da) · liste dışı sembol 400', () => {
    const d = kart(W)
    expect(() => kart(W + WIN, 'ETHUSDT', d)).toThrow(kod('KART_ACIK', 409))
    expect(() => kart(W, 'BTCUSDT', bos)).not.toThrow()
    expect(() => kart(W, 'XRPUSDT', bos)).toThrow(kod('INVALID_DECISION', 400))
    // SEÇİLMEDİ biten kart W'yi kapatır
    const c1 = cagrida(d)
    const secilmedi: AkisTurDurumu = { kartlar: [akisDenemeUygula(C, c1.kartlar[0]!, { olcu: null, canli: canli(W + WIN + 70_000) }, W + WIN + 70_000)] }
    expect(secilmedi.kartlar[0]!.durum).toBe('SECILMEDI')
    expect(() => kart(W, 'SOLUSDT', secilmedi)).toThrow(kod('PENCERE_KULLANILDI', 409))
    expect(kart(W + WIN, 'SOLUSDT', secilmedi).kartlar.map((k) => [k.n, k.W, k.durum])).toEqual([[1, W, 'SECILMEDI'], [2, W + WIN, 'PENCERE']])
    // VOID biten kart da
    const v = tavanaKadar(d.kartlar[0]!, null)
    expect([v.durum, v.voidNeden]).toEqual(['VOID', 'nodata'])
    expect(() => kart(W, 'ETHUSDT', { kartlar: [v] })).toThrow(kod('PENCERE_KULLANILDI', 409))
  })

  it('(f) bekleyen iş: PENCERE kapanış + gecikmeden önce yok · KAYIT 30 sn arayla · ölçü yazılıysa ağsız `canli` · CAGRI son andan sonra `sure` · terminal hiç (N3)', () => {
    const k = kart(W).kartlar[0]!
    expect([akisBekleyenIs(C, k, W + WIN + GEC - 1, GEC), akisBekleyenIs(C, k, W + WIN + GEC, GEC)]).toEqual([null, 'olc'])
    const k1 = akisDenemeUygula(C, k, { olcu: null, canli: canli(W + WIN + GEC) }, W + WIN + GEC)
    expect([k1.durum, k1.deneme, k1.ol]).toEqual(['KAYIT', 1, null])
    expect([akisBekleyenIs(C, k1, W + WIN + GEC + 29_999, GEC), akisBekleyenIs(C, k1, W + WIN + GEC + 30_000, GEC)]).toEqual([null, 'olc'])
    // Ölçü geldi ama canlı bayat → KAYIT, ölçü yazılı; sonraki iş ağsız `canli`
    const k2 = akisDenemeUygula(C, k1, { olcu: ol(), canli: null }, W + WIN + 35_000)
    expect([k2.durum, k2.deneme, k2.ol?.okuma, k2.sonKararMs, akisBekleyenIs(C, k2, W + WIN + 65_000, GEC)]).toEqual(['KAYIT', 2, 'H', null, 'canli'])
    const k3 = akisDenemeUygula(C, k2, { olcu: null, canli: canli(W + WIN + 64_000) }, W + WIN + 65_000)
    expect([k3.durum, k3.sonKararMs]).toEqual(['CAGRI', W + WIN + 64_000 + 60_000])
    expect([akisBekleyenIs(C, k3, k3.sonKararMs! - 1, GEC), akisBekleyenIs(C, k3, k3.sonKararMs!, GEC)]).toEqual([null, 'sure']) // #436: bitiş ms'si kapalı
    // Kapanışta açılan KAYIT kartı da ilk denemesini kapanış + gecikmede yapar
    const kk = akisKartEkle(C, bos, { sym: 'BTCUSDT', W, kapandi: true, simdiMs: W + WIN + 1_000 }).kartlar[0]!
    expect([akisBekleyenIs(C, kk, W + WIN + 1_000, GEC), akisBekleyenIs(C, kk, W + WIN + GEC, GEC)]).toEqual([null, 'olc'])
    // N3: terminal kartlar (VOID nodata · SEÇİLMEDİ · KİLİTLİ) bir daha okunmaz; uygulanırsa RangeError
    const v = tavanaKadar(k, null)
    const sec = akisSec(C, cagrida(kart(W)), 'H', W + WIN + GEC + 1).kartlar[0]!
    for (const t of [v, sec, { ...k3, durum: 'SECILMEDI' as const }]) {
      expect(akisBekleyenIs(C, t, W + 10 * WIN, GEC)).toBeNull()
      expect(() => akisDenemeUygula(C, t, { olcu: ol(), canli: canli(W + 10 * WIN) }, W + 10 * WIN)).toThrow(RangeError)
    }
  })

  it('(g) tavan: 10 deneme ∧ ilk denemeden 5 dk → VOID nodata (ikisi birden; biri yetmez) · ölçü yazılı ama canlı hiç taze değil → VOID offline', () => {
    const k = kart(W).kartlar[0]!
    const t0 = W + WIN + GEC
    // 10 deneme 30 sn arayla: 10. deneme ilk denemeden 270 sn sonra → henüz 5 dk değil
    let x = k
    for (let i = 0; i < 10; i++) x = akisDenemeUygula(C, x, { olcu: null, canli: canli(t0) }, t0 + i * 30_000)
    expect([x.durum, x.deneme]).toEqual(['KAYIT', 10])
    const y = akisDenemeUygula(C, x, { olcu: null, canli: canli(t0) }, t0 + 300_000)
    expect([y.durum, y.voidNeden, y.deneme, y.bitisMs]).toEqual(['VOID', 'nodata', 11, t0 + 300_000])
    // 5 dk geçti ama 9 deneme → sürer
    let z = k
    for (let i = 0; i < 9; i++) z = akisDenemeUygula(C, z, { olcu: null, canli: canli(t0) }, t0 + i * 60_000)
    expect([z.durum, z.deneme, z.sonDenemeMs! - z.ilkDenemeMs!]).toEqual(['KAYIT', 9, 480_000])
    const o = tavanaKadar(k, ol())
    expect([o.durum, o.voidNeden, o.ol?.okuma]).toEqual(['VOID', 'offline', 'H'])
  })

  it('(e) seçim: liste dışı 400 · CAGRI yok 409 WINDOW_CLOSED · kilit içi an 59,9 sn kilitler, 60,1 sn 409 · isabet = seçim = okuma · süre dolumu SEÇİLMEDİ / VOID offline', () => {
    const d = kart(W)
    expect(() => akisSec(C, d, 'H', W + WIN)).toThrow(kod('WINDOW_CLOSED', 409))
    const c = cagrida(d, 'A')
    const son = c.kartlar[0]!.sonKararMs!
    expect(son).toBe(W + WIN + GEC + 60_000)
    expect(() => akisSec(C, c, 'X', son - 100)).toThrow(kod('INVALID_DECISION', 400))
    expect(() => akisSec(C, c, 'A', son + 100)).toThrow(kod('WINDOW_CLOSED', 409))
    const ok = akisSec(C, c, 'A', son - 100).kartlar[0]!
    const iska = akisSec(C, c, 'H', son - 1).kartlar[0]!
    expect(() => akisSec(C, c, 'A', son)).toThrow(kod('WINDOW_CLOSED', 409)) // #436: bitiş ms'si kapalı
    expect([ok.durum, ok.secim, ok.isabet, ok.kilitMs, iska.isabet]).toEqual(['KILITLI', 'A', true, son - 100, false])
    const secilmedi = akisDenemeUygula(C, c.kartlar[0]!, { olcu: null, canli: canli(son + 1) }, son + 1)
    const offline = akisDenemeUygula(C, c.kartlar[0]!, { olcu: null, canli: null }, son + 1)
    expect([secilmedi.durum, secilmedi.voidNeden, offline.durum, offline.voidNeden]).toEqual(['SECILMEDI', null, 'VOID', 'offline'])
    expect(() => akisDenemeUygula(C, c.kartlar[0]!, { olcu: null, canli: null }, son - 1)).toThrow(RangeError) // çağrı sürüyor
    expect(akisDenemeUygula(C, c.kartlar[0]!, { olcu: null, canli: canli(son) }, son).durum).toBe('SECILMEDI') // #436: bitiş ms'si kapalı
  })

  it('(h)(i) tur: 6 sayılan kartla KAPANDI (etkin kart varken değil); VOID / SEÇİLMEDİ yer tutmaz; seri günü = 6. sayılan kartın kilit anı', () => {
    let d = bos
    const okumalar: AkisOkumaKodu[] = ['H', 'H', 'A', 'B', 'D', 'A', 'H']
    const secimler: AkisOkumaKodu[] = ['H', 'A', 'A', 'B', 'H', 'A', 'B']
    let kilitler: number[] = []
    for (let i = 0; i < 7; i++) {
      const Wi = W + i * 2 * WIN
      d = cagrida(akisKartEkle(C, d, { sym: C.semboller[i % 3]!, W: Wi, kapandi: false, simdiMs: Wi }), okumalar[i], Wi + WIN + GEC)
      if (i === 2) {
        // 3. kart SEÇİLMEDİ, 7. kart yerine sayılır
        d = { kartlar: d.kartlar.map((k) => (k.durum === 'CAGRI' ? akisDenemeUygula(C, k, { olcu: null, canli: canli(Wi + WIN + 70_000) }, Wi + WIN + 70_000) : k)) }
        continue
      }
      const an = Wi + WIN + GEC + 1_000
      kilitler.push(an)
      expect(akisTurSonu(C, d)).toBeNull() // çağrı açık
      const adim = akisAdimi(C, 'ACIK', akisSec(C, d, secimler[i]!, an))
      d = adim.durumVerisi
      expect(adim.durum).toBe(kilitler.length === 6 ? 'KAPANDI' : 'ACIK')
    }
    expect(akisTurKararAni(C, d)).toBe(kilitler[5])
    const karne = akisTurKarnesi(C, d.kartlar)
    // sayılan okumalar H,H,B,D,A,H → tembel H (3) · seçimler H,A,B,H,A,B → isabet: H✓ A✗ B✓ H✗ A✓ B✗ = 3 → kazandı değil (katı)
    expect(karne).toEqual({
      sayilan: 6, isabet: 3, tembel: { okuma: 'H', isabet: 3 }, kazandi: false,
      secim: { H: { n: 2, isabet: 1 }, A: { n: 2, isabet: 1 }, D: { n: 0, isabet: 0 }, B: { n: 2, isabet: 1 } },
      piyasa: { H: 3, A: 1, D: 1, B: 1 }, secilmedi: 1, void: { n: 0, nodata: 0, offline: 0 },
    })
    const adim = akisAdimi(C, 'ACIK', d)
    expect([adim.durum, adim.netP1x, (adim.sonuc as { kartKayitlari: AkisKarti[] }).kartKayitlari.length]).toEqual(['KAPANDI', 0, 7])
  })

  it('(d) hüküm gizliliği · görünür durum: etkin kartta okuma / dX / pX yok (bant + şerit + deneme var); defterde hüküm yalnız terminal kartta; `son` kilitten sonra', () => {
    const d = cagrida(kart(W), 'D')
    const g = akisGorunurDurum(C, d)
    expect(AkisGorunurDurumSemasi.safeParse({ ...g, turYeri: null }).success).toBe(true)
    const etkinMetin = JSON.stringify(g.etkinKart)
    for (const yasak of ['okuma', '"dX"', '"pX"', 'isabet', 'alinan', 'satilan']) expect(etkinMetin).not.toContain(yasak)
    expect([g.etkinKart?.durum, g.etkinKart?.bant, g.etkinKart?.seri.length, g.son, g.kartlar[0]?.okuma, g.kartlar[0]?.isabet]).toEqual([
      'CAGRI', { fiyatAlt: 97, fiyatUst: 103, farkAlt: -1, farkUst: 1 }, 15, null, null, null,
    ])
    // KAYIT (ölçü yok): deneme n / 10, bant null
    const kayit = { kartlar: [akisDenemeUygula(C, kart(W).kartlar[0]!, { olcu: null, canli: null }, W + WIN + GEC)] }
    expect(akisGorunurDurum(C, kayit).etkinKart).toEqual({ sym: 'BTCUSDT', W, durum: 'KAYIT', sonKararMs: null, bant: null, seri: [], deneme: { n: 1, tavan: 10 } })
    const kilitli = akisGorunurDurum(C, akisSec(C, d, 'H', W + WIN + GEC + 1))
    expect([kilitli.etkinKart, kilitli.son?.ol.okuma, kilitli.son?.isabet, kilitli.kartlar[0]?.okuma, kilitli.kartlar[0]?.secim]).toEqual([null, 'D', false, 'D', 'H'])
    expect(AkisGorunurDurumSemasi.safeParse({ ...kilitli, turYeri: null }).success).toBe(true)
  })

  it('kalıp nesnesi: `ac` ilk kartla turu açar (aralık "-", tur ACIK) · `sec` ile açılamaz · `kararVer` kart + seçim · iç karar katı', () => {
    const k = { islem: 'kart' as const, sym: 'ETHUSDT', W, kapandi: false, simdiMs: W + 1, anahtar: 'k1' }
    const a = akisKalibi.ac(S, k, null)
    expect([a.durum, a.sembol, a.aralik, a.durumVerisi.kartlar.length]).toEqual(['ACIK', 'ETHUSDT', '-', 1])
    expect(() => akisKalibi.ac(S, { islem: 'sec', okuma: 'H', anahtar: null }, null)).toThrow(kod('INVALID_DECISION', 400))
    expect(() => akisKalibi.dogrula(S, { islem: 'kart', sym: 'ETHUSDT' })).toThrow(kod('INVALID_DECISION', 400))
    const tur = { kalip: 'akis' as const, durum: 'ACIK' as const, sembol: 'ETHUSDT', aralik: '-', karar: k, durumVerisi: cagrida(a.durumVerisi), acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: true }
    const s = akisKalibi.kararVer!(S, tur, { islem: 'sec', okuma: 'H', anahtar: 's1' }, null, W + WIN + GEC + 2)
    expect([s.durum, s.durumVerisi.kartlar[0]!.durum]).toEqual(['ACIK', 'KILITLI'])
    const ikinci = akisKalibi.kararVer!(S, { ...tur, durumVerisi: s.durumVerisi }, { ...k, sym: 'SOLUSDT', W: W + WIN, anahtar: 'k2' }, null, W + WIN + 100)
    expect(ikinci.durumVerisi.kartlar.map((x) => [x.n, x.sym, x.durum])).toEqual([[1, 'ETHUSDT', 'KILITLI'], [2, 'SOLUSDT', 'PENCERE']])
    expect([akisKalibi.seferTamamMi!([{ durum: 'ACIK', durumVerisi: bos }], S), akisKalibi.seferTamamMi!([{ durum: 'KAPANDI', durumVerisi: bos }], S)]).toEqual([false, true])
  })
})

/** Kartı 10 deneme ∧ 5 dk boyunca (canlı yok) yürüt → tavan. */
function tavanaKadar(k: AkisKarti, olcu: AkisOlcusu | null): AkisKarti {
  let x = k
  const t0 = k.W + WIN + GEC
  for (let i = 0; i <= 10 && x.durum !== 'VOID'; i++) x = akisDenemeUygula(C, x, { olcu, canli: null }, t0 + i * 30_000)
  return x
}
