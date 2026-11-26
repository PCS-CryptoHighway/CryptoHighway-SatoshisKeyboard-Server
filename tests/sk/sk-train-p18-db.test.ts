/**
 * SK TRAIN · P18 `akis` — motor bağı (`akisEki`) DB uçtan uca · S-P18-2 (2026-11-08)
 * `P18-PLAN-2026-11-06.md` §3 kabul (c) açılış · (d) gizlilik · (e) seçim · (f) durum tablosu motor üstünden · (g) tavan · (h) tur sonu ·
 * (i) seri günü. Mumlar C-P18 vektöründen (gerçek Binance kline, `tests/sk/train/vektorler/p18.json`); canlı kalıbın okuyucusundan
 * (kartın KENDİ sembolü). Gerçek `TurServisi` (test DB), gerçek `bekleyenTara` (worker tiki).
 */
import fs from 'fs'
import path from 'path'

import prisma from '../../src/core/config/db'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import type { TrainBildirimi } from '../../src/features/sk-train/bildirim'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { akisEkiKur } from '../../src/features/sk-train/kalip.kayit'
import { akisKalibi, type AkisKarti } from '../../src/features/sk-train/kalip/akis'
import { BEKLEYEN_FARK_TAVAN_MS, FarkOkumasiSuruyor, tikTutmayanFark, type FarkMumu, type FarkOkuyucu } from '../../src/features/sk-train/mum.service'
import { akisPiyasaMemoSifirla } from '../../src/features/sk-train/p18.okuma'
import { AkisGorunurDurumSemasi, AkisKarnesiSemasi, AkisOnizlemeDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema'
import { SK_TRAIN_SURE_TAVANI_BAYRAGI, TurServisi, motorOku, type KayitliKalip, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

type Satir1 = [number, string, string, string, string, string, string, number]
interface Vaka { id: string; sym: string; W: number; k15: Array<[number, string, string, string]> | null; k1: Satir1[] | null; pencere: Satir1 | null; urun: null | { okuma: string; dX: number; pX: number; atr: number } }
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p18.json'), 'utf8'))
const ICERIK = trainIcerigiOku()
const YAYIN: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P18' ? { ...d, durum: 'yayinda' } : d])) as TrainIcerigi['dersler'] }
const WIN = 900_000
const GEC = 5_000

/** Fark okuyucusu: vektörün mumları (15m: ATR dilimi h/l/c + pencere satırı · 1m: W'nin 15'i), kapanmış + 5 sn süzgeci. */
const M15 = new Map<string, Map<number, FarkMumu>>()
const M1 = new Map<string, Map<number, FarkMumu>>()
const koy = (m: Map<string, Map<number, FarkMumu>>, sym: string, x: FarkMumu) => (m.get(sym) ?? m.set(sym, new Map()).get(sym)!).set(x.acilisMs, x)
for (const v of V.vakalar as Vaka[]) {
  for (const [t, h, l, c] of v.k15 ?? []) if (!M15.get(v.sym)?.has(t)) koy(M15, v.sym, { acilisMs: t, o: c, h, l, c, hacim: '0', takerAlis: '0' })
  if (v.pencere) { const [t, o, h, l, c, hv, tb] = v.pencere; koy(M15, v.sym, { acilisMs: t, o, h, l, c, hacim: hv, takerAlis: tb }) }
  for (const [t, o, h, l, c, hv, tb] of v.k1 ?? []) koy(M1, v.sym, { acilisMs: t, o, h, l, c, hacim: hv, takerAlis: tb })
}
let okumaSayisi = 0
/** X103: yavaş Binance: kapı açılana dek okuma bitmez. */
let farkKapisi: { p: Promise<void>; ac: () => void } | null = null
let farkNull = false
const kapiKur = () => { let ac = () => undefined as void; const p = new Promise<void>((r) => { ac = r }); farkKapisi = { p, ac } }
const kapiAc = async () => { const k = farkKapisi; farkKapisi = null; k?.ac(); await new Promise((r) => setImmediate(r)) }
const fark: FarkOkuyucu = {
  async oku(sym, aralik, bas, n, simdiMs) {
    okumaSayisi += 1
    if (farkKapisi) await farkKapisi.p
    if (farkNull) return null
    const iv = aralik === '15m' ? WIN : 60_000
    const m = (aralik === '15m' ? M15 : M1).get(sym)
    if (!m) return null
    const out: FarkMumu[] = []
    for (let t = bas; t < bas + n * iv; t += iv) { const x = m.get(t); if (x && t + iv + GEC <= simdiMs) out.push(x) }
    return out
  },
  boyut: () => ({ girdi: 0, mum: 0 }),
}

let simdi = 0
let canliVar = true
/** Bayat semboller: canlı yalnız bu sembollerde yok (kartın KENDİ sembolü okunuyor mu). */
const bayat = new Set<string>()
/** Yarış bariyeri: `kalan` istek canlı okumasına gelene dek hepsi bekler (kilit dışı okuma ↔ kilitli yazım arasına iki istek girer). */
let bariyer: { kalan: number; ac?: () => void; p?: Promise<void> } | null = null
const canli = async (sym: string): Promise<CanliFiyat | null> => {
  if (bariyer) {
    const b = bariyer
    b.p ??= new Promise<void>((r) => (b.ac = r))
    if (--b.kalan <= 0) b.ac!()
    await b.p
  }
  return canliVar && !bayat.has(sym) ? { sembol: sym, fiyat: 100, zamanMs: simdi - 1_000 } : null
}
/** X63: motorun yolladığı zil kayıtları (gerçek `bildir` yerine yakalanır; olay + iki dil metni). */
const bildirimler: TrainBildirimi[] = []
const akisZilleri = () => bildirimler.filter((b) => b.olay.includes(':akis:')).map((b) => [b.olay.replace(/^tur:[^:]+:/, ''), b.aksiyon, b.metin.en.govde, b.metin.tr.govde])
const kalip = { ...akisKalibi, ...akisEkiKur({ canli: (s) => canli(s), fark: (s, a, b, n, t) => fark.oku(s, a, b, n, t) }) } as KayitliKalip
const ortam = (): TurOrtami => ({
  db: prisma, saat: () => simdi, tazeMs: TAZE_MS,
  canli: { son: async (s) => canli(s) },
  kaliplar: () => [kalip], icerik: () => YAYIN,
  bildir: async (b) => void bildirimler.push(b), pushIptal: async () => undefined, yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null }, mumlar: { getir: async () => null },
  farkMumlari: fark,
  bayrak: async (k: string) => k === SK_TRAIN_SURE_TAVANI_BAYRAGI,
})
const svc = new TurServisi(ortam())
const UID = 'sk_train_p18db_oyuncu_01'
const kart = (seferId: string, sym: string, anahtar: string) => svc.turAc(UID, seferId, { kalip: 'akis', karar: { islem: 'kart', sym } }, anahtar)
const sec = (seferId: string, okuma: string, anahtar: string) => svc.turAc(UID, seferId, { kalip: 'akis', karar: { islem: 'sec', okuma } }, anahtar)
const kartlar = async (turId: string) => (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as { kartlar: AkisKarti[] }).kartlar
const tara = async (an: number) => { simdi = an; return svc.bekleyenTara(new Date(an)) }
async function hata(f: () => Promise<unknown>): Promise<{ kod?: string; http?: number }> {
  try { await f() } catch (e) { return e as { kod?: string; http?: number } }
  throw new Error('hata bekleniyordu')
}
/** Ölçüsü olan vektör vakaları, W'ye göre artan, tekil W. */
const C_ATR_LOOK = 100
const OLCULU = (V.vakalar as Vaka[]).filter((v) => v.urun).sort((a, b) => a.W - b.W).filter((v, i, a) => i === 0 || a[i - 1]!.W !== v.W)

describe('P18 · akisEki DB uçtan uca', () => {
  beforeEach(async () => {
    await resetDatabase()
    await prisma.user.create({
      data: { id: UID, username: 'trp18db_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    })
    canliVar = true
    bariyer = null
    bayat.clear()
    okumaSayisi = 0
    farkKapisi = null
    farkNull = false
    bildirimler.length = 0
    akisPiyasaMemoSifirla()
  }, 60_000)
  afterAll(async () => prisma.$disconnect())

  it('(c)(d)(e)(f) kart: W sunucu saatinden, idem sembolsüz · kapanışta gerçek ölçü · çağrıda hüküm yok · seçim kilitler · ret kodları', async () => {
    const v = OLCULU[0]!
    simdi = v.W + 120_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, v.sym, 'k1')
    expect([tur.durum, tur.karar]).toEqual(['ACIK', { islem: 'kart', sym: v.sym, W: v.W }])
    // idem anahtarı sembolsüz (plan §3: pencere başına tek kart)
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).idemKey).toBe(`p18:${sefer.id}:${v.W}:k1`)
    // Açık sefer: ara karne cümlesi «tur bitmedi» (cümle yalnız tur kapanınca)
    const ara = AkisKarnesiSemasi.parse(SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id)).araKarne)
    expect([ara.tur.sayilan, ara.tur.cumle?.map((x) => x.anahtar), ara.ders.sayilan, ara.ders.cumle]).toEqual([0, ['turBitmedi'], 0, null])
    const tekrar = await kart(sefer.id, v.sym, 'k1') // aynı Idempotency-Key → aynı tur, ikinci kart yok
    expect([tekrar.tur.id, (await kartlar(tur.id)).length]).toEqual([tur.id, 1])
    expect(await hata(() => kart(sefer.id, v.sym === 'ETHUSDT' ? 'SOLUSDT' : 'ETHUSDT', 'k2'))).toMatchObject({ kod: 'KART_ACIK', http: 409 })
    expect(await hata(() => sec(sefer.id, 'H', 's0'))).toMatchObject({ kod: 'WINDOW_CLOSED', http: 409 })
    // Kapanış + 5 sn: bekleyen tarama ölçer (vektörle birebir), canlı taze → CAGRI
    await tara(v.W + WIN + GEC - 1)
    expect((await kartlar(tur.id))[0]!.durum).toBe('PENCERE')
    await tara(v.W + WIN + GEC)
    const k = (await kartlar(tur.id))[0]!
    expect([k.durum, k.ol?.okuma, k.ol?.dX, k.ol?.pX, k.ol?.atr, k.sonKararMs]).toEqual(['CAGRI', v.urun!.okuma, v.urun!.dX, v.urun!.pX, v.urun!.atr, simdi - 1_000 + 60_000])
    // Gizlilik: GET /sefer → görünür durumda hüküm yok; piyasa önizlemesinde W yok (etkin kart)
    const dto = SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id))
    const g = AkisGorunurDurumSemasi.parse(dto.turlar[0]!.gorunurDurum)
    expect([g.etkinKart?.durum, g.son, JSON.stringify(g.etkinKart).match(/okuma|"dX"|"pX"|isabet/)]).toEqual(['CAGRI', null, null])
    // Seçim: kartın sembolü bayatsa 409 MARKET_OFFLINE (kalıptan önce); taze → KİLİTLİ
    canliVar = false
    expect(await hata(() => sec(sefer.id, v.urun!.okuma, 's1'))).toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    canliVar = true
    simdi += 1_000
    const s = await sec(sefer.id, v.urun!.okuma, 's2')
    const g2 = AkisGorunurDurumSemasi.parse(s.tur.gorunurDurum)
    expect([s.tur.durum, g2.etkinKart, g2.son?.isabet, g2.son?.ol.okuma, g2.turYeri]).toEqual(['ACIK', null, true, v.urun!.okuma, { turNo: 1, yer: 1 }])
    const s2 = await sec(sefer.id, 'D', 's2') // aynı Idempotency-Key (ağ tekrarı) → no-op, seçim değişmez
    expect([s2.tur.id, (await kartlar(tur.id)).map((x) => [x.durum, x.secim])]).toEqual([tur.id, [['KILITLI', v.urun!.okuma]]])
    // Aynı W'ye ikinci kart (başka sembolle de) 409 PENCERE_KULLANILDI; çevrimdışı sembolle kart açılmaz
    simdi = v.W + WIN + 9_000
    expect(await hata(() => kart(sefer.id, 'SOLUSDT', 'k3'))).toMatchObject({ kod: 'PENCERE_KULLANILDI', http: 409 })
    simdi = v.W + WIN + 60_000
    canliVar = false
    expect(await hata(() => kart(sefer.id, 'SOLUSDT', 'k4'))).toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    expect(await hata(() => kart(sefer.id, 'XRPUSDT', 'k5'))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
  }, 120_000)

  it('N1 yön 1 (DENETIM-INIS-IP18): kart isteği cevapta düştü, aynı anahtarla gelen SEÇİM yutulmaz (kart tekrarı sayılmaz)', async () => {
    const v = OLCULU[0]!
    simdi = v.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, v.sym, 'K') // Server kartı K ile açtı, cevap istemciye ulaşmadı
    await tara(v.W + WIN + GEC)
    expect((await kartlar(tur.id))[0]!.durum).toBe('CAGRI')
    simdi += 1_000
    const s = await sec(sefer.id, v.urun!.okuma, 'K') // istemci saklı K ile seçer → seçim YAZILIR
    expect([s.tur.id, (await kartlar(tur.id)).map((x) => [x.durum, x.secim, x.anahtar, x.secimAnahtari])]).toEqual([tur.id, [['KILITLI', v.urun!.okuma, 'K', 'K']]])
    await sec(sefer.id, 'D', 'K') // aynı eylemin tekrarı hâlâ no-op
    await kart(sefer.id, v.sym, 'K') // kartın kendi tekrarı hâlâ no-op (kart sayısı 1)
    expect((await kartlar(tur.id)).map((x) => [x.durum, x.secim])).toEqual([['KILITLI', v.urun!.okuma]])
  }, 120_000)

  it('N1 yön 2 (DENETIM-INIS-IP18): seçim isteği cevapta düştü, aynı anahtarla gelen sonraki KART yutulmaz (seçim tekrarı sayılmaz)', async () => {
    const [ilk, ikinci] = [OLCULU[0]!, OLCULU.find((x) => x.W >= OLCULU[0]!.W + 2 * WIN)!]
    simdi = ilk.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, ilk.sym, 'K1')
    await tara(ilk.W + WIN + GEC)
    simdi += 1_000
    await sec(sefer.id, ilk.urun!.okuma, 'S') // Server seçimi S ile yazdı, cevap istemciye ulaşmadı
    simdi = ikinci.W + 60_000
    const k2 = await kart(sefer.id, ikinci.sym, 'S') // istemci saklı S ile sonraki pencerenin kartını yollar → kart AÇILIR
    expect([k2.tur.id, (await kartlar(tur.id)).map((x) => [x.W, x.durum, x.anahtar])]).toEqual([tur.id, [[ilk.W, 'KILITLI', 'K1'], [ikinci.W, 'PENCERE', 'S']]])
    await kart(sefer.id, ikinci.sym, 'S') // aynı eylemin tekrarı hâlâ no-op
    await sec(sefer.id, 'D', 'S') // seçimin kendi tekrarı hâlâ no-op (ilk kartın seçimi değişmez)
    expect((await kartlar(tur.id)).map((x) => [x.W, x.durum, x.secim])).toEqual([[ilk.W, 'KILITLI', ilk.urun!.okuma], [ikinci.W, 'PENCERE', null]])
  }, 120_000)

  it('(e)(f) canlı KARTIN sembolünden (tur sembolü ilk kartınki): bayat ilk-kart sembolü ikinci kartın çağrısını ve seçimini etkilemez', async () => {
    const [a, b] = [OLCULU.find((x) => x.sym === 'BTCUSDT')!, OLCULU.filter((x) => x.sym !== 'BTCUSDT')[2]!]
    const [ilk, ikinci] = a.W < b.W ? [a, b] : [b, a]
    simdi = ilk.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, ilk.sym, 'k1')
    await tara(ilk.W + WIN + GEC)
    simdi += 1_000
    await sec(sefer.id, 'H', 's1')
    simdi = ikinci.W + 60_000
    await kart(sefer.id, ikinci.sym, 'k2')
    bayat.add(ilk.sym) // turun sembolü bayat, kartınki taze
    await tara(ikinci.W + WIN + GEC)
    expect((await kartlar(tur.id))[1]!.durum).toBe('CAGRI')
    simdi += 1_000
    const s = await sec(sefer.id, 'A', 's2')
    expect((await kartlar(s.tur.id))[1]!.durum).toBe('KILITLI')
    // tersi: kartın sembolü bayat → çağrı açılmaz (KAYIT, ölçü yazılı), seçim yok
    bayat.clear()
  }, 120_000)

  it('(f) K7 ortak tik bütçesi (K1 kararı 11-08): aynı kapanışta aynı (sembol, W)\'yi bekleyen 9 kart → TEK hak + tek okuma, dokuzu da ilk tikte', async () => {
    const v = OLCULU[3]!
    simdi = v.W + 60_000
    const turlar: string[] = []
    for (let i = 0; i < 9; i++) {
      const uid = `${UID}_b${i}`
      await prisma.user.create({ data: { id: uid, username: `trp18b${i}`, email: null, isGuest: true, identities: { anonymous: [uid] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') } })
      const { sefer } = await svc.seferAc(uid, 'P18', 'en')
      turlar.push((await svc.turAc(uid, sefer.id, { kalip: 'akis', karar: { islem: 'kart', sym: v.sym } }, `b${i}`)).tur.id)
    }
    const o0 = okumaSayisi
    const r = await tara(v.W + WIN + GEC)
    const durumlar = async () => (await Promise.all(turlar.map(kartlar))).map((k) => k[0]!.durum)
    // ağ: ölçü başına iki okuma (15m + 1m), kart sayısından bağımsız
    expect([r.denenen, okumaSayisi - o0, (await durumlar()).filter((d) => d === 'CAGRI').length]).toEqual([1, 2, 9])
  }, 120_000)

  it('(f) K1 paylaşım doğruluğu: iki sembol × iki W, biri okunamıyor → her kart KENDİ (sembol, W) ölçüsünü alır; okunamayan ikili kendi okusaydı nasıl olacaksa (KAYIT, deneme 1); hak = ayrık ölçü sayısı', async () => {
    const btc = OLCULU.filter((x) => x.sym === 'BTCUSDT').slice(0, 2)
    const eth = OLCULU.filter((x) => x.sym === 'ETHUSDT').slice(0, 2)
    const vs = [...btc, ...eth]
    const okunamaz = eth[1]!
    const ek = akisEkiKur({ canli: (s) => canli(s), fark: async () => null })
    const S = YAYIN.dersler.get('P18')!.sabitler
    simdi = Math.max(...vs.map((v) => v.W)) + WIN + GEC
    let hak = 0
    const butce = { al: () => (hak++, true) }
    const farkMumlari = (s: string, a: string, b: number, n: number) => {
      const bu = vs.find((v) => v.sym === s && (a === '1m' ? v.W === b : v.W === b + C_ATR_LOOK * WIN))
      return bu === okunamaz ? Promise.resolve(null) : fark.oku(s, a, b, n, simdi)
    }
    // Aynı W'de başka sembol (SOL, bu W'de verisi yok): anahtarı sembolsüz paylaşım BTC ölçüsünü ona verirdi.
    const sol: Vaka = { ...btc[0]!, sym: 'SOLUSDT', urun: null }
    const adimlar = await Promise.all([...vs.flatMap((v) => [v, v]), sol].map((v) => {
      const kart = akisKalibi.ac(S, { islem: 'kart', sym: v.sym, W: v.W, kapandi: false, simdiMs: v.W, anahtar: null }, null)
      const tur = { kalip: 'akis' as const, durum: 'ACIK' as const, sembol: v.sym, aralik: '-', karar: {}, durumVerisi: kart.durumVerisi, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: true }
      return ek.bekleyenleriDene!({ sabitler: S, tur, simdiMs: simdi, kaynak: { getir: async () => null }, butce, farkMumlari }).then((a) => [v, a!.durumVerisi as { kartlar: AkisKarti[] }] as const)
    }))
    expect(hak).toBe(5) // 9 kart, 5 ayrık (sembol, W)
    for (const [v, d] of adimlar) {
      const k = d.kartlar[0]!
      if (v === okunamaz || v === sol) expect([k.durum, k.deneme, k.ol]).toEqual(['KAYIT', 1, null])
      else expect([k.durum, k.ol?.okuma, k.ol?.dX, k.ol?.pX, k.ol?.seri[0]?.dakikaMs]).toEqual(['CAGRI', v.urun!.okuma, v.urun!.dX, v.urun!.pX, v.W])
    }
  }, 120_000)

  it('İ2 yarış (X58): eşzamanlı iki kart — boş seferde ve açık turda — ikincisi 409 KART_ACIK; 200 ikiz yok, «sefer bitti» yok, 500 yok', async () => {
    const [a, b] = [OLCULU[4]!, OLCULU[5]!]
    simdi = a.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    // İki istek aynı sembolle (vektörde o W'nin verisi olan): kazanan hangisi olursa olsun ölçü gelir; kapı sembolden bağımsız.
    const yaris = async (sym: string, anahtarlar: [string, string]) => {
      bariyer = { kalan: 2 }
      const r = await Promise.allSettled([kart(sefer.id, sym, anahtarlar[0]), kart(sefer.id, sym, anahtarlar[1])])
      bariyer = null
      return r
    }
    const r1 = await yaris(a.sym, ['y1', 'y2'])
    const ok1 = r1.filter((x) => x.status === 'fulfilled')
    const red1 = r1.flatMap((x) => (x.status === 'rejected' ? [x.reason as { kod?: string; http?: number }] : []))
    expect([ok1.length, red1.map((e) => [e.kod, e.http])]).toEqual([1, [['KART_ACIK', 409]]])
    const tur = (ok1[0] as PromiseFulfilledResult<{ tur: { id: string } }>).value.tur
    expect((await kartlar(tur.id)).length).toBe(1)
    // Açık tur: ilk kart kilitlenir, sonraki pencerede yine eşzamanlı iki kart
    await tara(a.W + WIN + GEC)
    simdi += 1_000
    await sec(sefer.id, 'H', 's1')
    simdi = b.W + 60_000
    const r2 = await yaris(b.sym, ['y3', 'y4'])
    const red2 = r2.flatMap((x) => (x.status === 'rejected' ? [(x.reason as { kod?: string }).kod] : []))
    expect([r2.filter((x) => x.status === 'fulfilled').length, red2, (await kartlar(tur.id)).length]).toEqual([1, ['KART_ACIK'], 2])
    // N2 (536 notu): AYNI anahtarla eşzamanlı iki istek (ağ tekrarı yarışı) → ikisi de aynı tur, tek kart (409 değil)
    const v3 = OLCULU[8]!
    simdi = v3.W + 60_000
    const U3 = `${UID}_n2` // ayrı oyuncu: aynı oyuncunun açık seferi `seferAc`ta geri döner (önceki yarışın etkin kartı orada)
    await prisma.user.create({ data: { id: U3, username: 'trp18n2', email: null, isGuest: true, identities: { anonymous: [U3] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') } })
    const s3 = await svc.seferAc(U3, 'P18', 'en')
    const kart3 = () => svc.turAc(U3, s3.sefer.id, { kalip: 'akis', karar: { islem: 'kart', sym: v3.sym } }, 'ayni')
    bariyer = { kalan: 2 }
    const r3 = await Promise.all([kart3(), kart3()])
    bariyer = null
    expect([r3[0].tur.id === r3[1].tur.id, (await kartlar(r3[0].tur.id)).length]).toEqual([true, 1])
  }, 120_000)

  it('İ1 süre tavanı (P10 emsali): son kart bitiminden 14 gün − 1 dk açık, + 1 dk SURESI_DOLDU; karne rozet + `p18.sure.kapandi` {sayılan, 14}, cümle yok', async () => {
    const v = OLCULU[6]!
    simdi = v.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, v.sym, 'k1')
    await tara(v.W + WIN + GEC)
    simdi += 1_000
    await sec(sefer.id, 'H', 's1')
    const kilit = (await kartlar(tur.id))[0]!.bitisMs!
    const GUN = 86_400_000
    simdi = kilit + 14 * GUN - 60_000
    await svc.kopusTara(new Date(simdi))
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).durum).toBe('ACIK')
    simdi = kilit + 14 * GUN + 60_000
    await svc.kopusTara(new Date(simdi))
    const dto = SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id))
    const k = AkisKarnesiSemasi.parse(dto.karne).tur
    expect([dto.durum, k.rozet, k.sureSatiri, k.cumle, k.sayilan]).toEqual([
      'SURESI_DOLDU', 'SURESI_DOLDU', { anahtar: 'train:p18.sure.kapandi', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 14, ondalik: 0 } } }, null, 1,
    ])
    // T1: ders karnesi seferler arası — yeni seferin ara karnesinde tur 0, ders önceki seferin sayılan kartını taşır (sefer 1)
    const s2 = await svc.seferAc(UID, 'P18', 'en')
    expect(AkisKarnesiSemasi.parse(SeferDtoSemasi.parse(await svc.sefer(UID, s2.sefer.id)).araKarne).ders).toMatchObject({ sayilan: 1, sefer: 1, cumle: null })
    expect(AkisKarnesiSemasi.parse(SeferDtoSemasi.parse(await svc.sefer(UID, s2.sefer.id)).araKarne).tur.sayilan).toBe(0)
  }, 120_000)

  it('(f) süre dolumu: çağrının son anı geçti → canlı taze SEÇİLMEDİ (yer tutmaz) · bayat VOID offline', async () => {
    const [a, b] = [OLCULU[1]!, OLCULU[2]!]
    simdi = a.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, a.sym, 'k1')
    await tara(a.W + WIN + GEC)
    const son = (await kartlar(tur.id))[0]!.sonKararMs!
    await tara(son - 1) // sınır: henüz değil (#436: bitiş ms'si kapalı)
    expect((await kartlar(tur.id))[0]!.durum).toBe('CAGRI')
    await tara(son)
    expect((await kartlar(tur.id))[0]!.durum).toBe('SECILMEDI')
    simdi = b.W + 60_000
    await kart(sefer.id, b.sym, 'k2')
    await tara(b.W + WIN + GEC)
    const son2 = (await kartlar(tur.id))[1]!.sonKararMs!
    canliVar = false
    await tara(son2 + 1)
    const ks = await kartlar(tur.id)
    expect(ks.map((x) => [x.durum, x.voidNeden, x.etkin])).toEqual([['SECILMEDI', null, false], ['VOID', 'offline', false]])
    const g = AkisGorunurDurumSemasi.parse(SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum)
    expect([g.turYeri, g.kartlar.map((x) => x.durum)]).toEqual([null, ['SECILMEDI', 'VOID']])
    // X63: sunucunun kapattığı iki sonuç zile birer kayıt (push yok); tekrar tarama ikinci kayıt yazmaz.
    await tara(son2 + 60_000)
    expect(akisZilleri()).toEqual([
      ['akis:1:SECILMEDI', false, `Card #1 (${a.sym}): the call closed with no pick. Not counted.`, `Kart #1 (${a.sym}): çağrı seçimsiz kapandı. Sayılmaz.`],
      ['akis:2:VOID', false, `Card #2 (${b.sym}): the live feed was down, so the call could not be timed. VOID, no score.`, `Kart #2 (${b.sym}): canlı akış koptu, çağrı zamanlanamadı. VOID, puan yok.`],
    ])
  }, 120_000)

  describe('X103 · yavaş fark okuması tiki tutmaz', () => {
    const kapanis = async (i: number) => {
      const v = OLCULU[i]!
      simdi = v.W + 120_000
      const { sefer } = await svc.seferAc(UID, 'P18', 'en')
      const { tur } = await kart(sefer.id, v.sym, 'x103')
      okumaSayisi = 0
      return { v, tur, k: v.W + WIN + GEC }
    }

    it('okuma sürerken deneme yazılmaz, ağ isteği yinelenmez, tik 1 sn altında; bitince sonraki tikte CAGRI', async () => {
      const { v, tur, k } = await kapanis(0)
      kapiKur()
      const t0 = Date.now()
      await tara(k)
      expect(Date.now() - t0).toBeLessThan(1_000)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'PENCERE', deneme: 0, sonDenemeMs: null })
      const okuma = okumaSayisi
      expect(okuma).toBe(2) // 15m + 1m
      await tara(k + 1_000)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'PENCERE', deneme: 0 })
      expect(okumaSayisi).toBe(okuma)
      await kapiAc()
      await tara(k + 2_000)
      const y = (await kartlar(tur.id))[0]!
      expect([y.durum, y.deneme, y.ol?.okuma, okumaSayisi]).toEqual(['CAGRI', 1, v.urun!.okuma, okuma])
    }, 60_000)

    it('arkada null biten okuma bir kez teslim edilir: deneme 1, kart 30 sn dinlenir, araya yeni ağ isteği girmez', async () => {
      const { tur, k } = await kapanis(1)
      kapiKur()
      farkNull = true
      await tara(k)
      await kapiAc()
      await tara(k + 1_000)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'KAYIT', deneme: 1, ol: null, sonDenemeMs: k + 1_000 })
      const okuma = okumaSayisi
      await tara(k + 2_000)
      await tara(k + 30_999)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'KAYIT', deneme: 1 })
      expect(okumaSayisi).toBe(okuma)
      await tara(k + 31_000)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'KAYIT', deneme: 2 })
    }, 60_000)

    it('hiç bitmeyen okuma tavanda «cevap yok» sayılır: deneme yazılır, süre tavanı ve VOID yolu kapanmaz', async () => {
      const { tur, k } = await kapanis(2)
      kapiKur()
      await tara(k)
      await tara(k + BEKLEYEN_FARK_TAVAN_MS)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'PENCERE', deneme: 0 })
      await tara(k + BEKLEYEN_FARK_TAVAN_MS + 1)
      expect((await kartlar(tur.id))[0]).toMatchObject({ durum: 'KAYIT', deneme: 1, ol: null })
      await kapiAc()
    }, 60_000)

    it('tikTutmayanFark: reddedilen okuma null olur; sahipsiz okuma tavandan sonra atılır, aynı anahtar yeni okuma açar', async () => {
      let n = 0
      const oku = tikTutmayanFark(async () => { n += 1; throw new Error('ag') }, { beklemeMs: 5 })
      await expect(oku('BTCUSDT', '1m', 0, 1, 1_000)).resolves.toBeNull()
      await expect(oku('BTCUSDT', '1m', 0, 1, 1_000)).resolves.toBeNull()
      expect(n).toBe(2) // teslim edilen bir daha verilmez
      const bekleyen = new Promise<FarkMumu[] | null>(() => undefined)
      let m = 0
      const asili = tikTutmayanFark(() => (m += 1, bekleyen), { beklemeMs: 5, tavanMs: 100 })
      await expect(asili('BTCUSDT', '1m', 0, 1, 1_000)).rejects.toBeInstanceOf(FarkOkumasiSuruyor)
      await expect(asili('ETHUSDT', '1m', 0, 1, 1_201)).rejects.toBeInstanceOf(FarkOkumasiSuruyor) // başka anahtar: BTC satırını atar
      await expect(asili('BTCUSDT', '1m', 0, 1, 1_202)).rejects.toBeInstanceOf(FarkOkumasiSuruyor)
      expect(m).toBe(3)
    })
  })

  it('(g) N3 tavan: ölçüsü olmayan pencere 10 deneme ∧ 5 dk → VOID nodata; sonra bir daha okunmaz (fark okuması durur)', async () => {
    const v = (V.vakalar as Vaka[]).find((x) => !x.urun && x.pencere && x.sym === 'BTCUSDT')!
    simdi = v.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const { tur } = await kart(sefer.id, v.sym, 'k1')
    const t0 = v.W + WIN + GEC
    for (let i = 0; i < 10; i++) await tara(t0 + i * 30_000)
    expect((await kartlar(tur.id))[0]!).toMatchObject({ durum: 'KAYIT', deneme: 10, ol: null })
    await tara(t0 + 300_000)
    expect((await kartlar(tur.id))[0]!).toMatchObject({ durum: 'VOID', voidNeden: 'nodata', deneme: 11, etkin: false })
    expect(akisZilleri()).toEqual([
      ['akis:1:VOID', false, `Card #1 (${v.sym}): the exchange record for its window never came. VOID, no score.`, `Kart #1 (${v.sym}): penceresinin borsa kaydı gelmedi. VOID, puan yok.`],
    ])
    const once = okumaSayisi
    for (let i = 1; i <= 3; i++) await tara(t0 + 300_000 + i * 30_000)
    expect(okumaSayisi).toBe(once)
  }, 120_000)

  it('(h)(i) 6 sayılan kartla tur KAPANDI → sefer BITTI; karne (tembel · isabet · dağılım · cümle) · seri günü = 6. kilit', async () => {
    const vs = OLCULU.slice(0, 6)
    simdi = vs[0]!.W + 60_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    let turId = ''
    const kilitler: number[] = []
    for (const [i, v] of vs.entries()) {
      simdi = v.W + 60_000
      const r = await kart(sefer.id, v.sym, `k${i}`)
      turId = r.tur.id
      await tara(v.W + WIN + GEC)
      simdi += 2_000
      kilitler.push(simdi)
      const s = await sec(sefer.id, i % 2 ? 'B' : v.urun!.okuma, `s${i}`) // tek sıralılar tutar, çift sıralılar B
      expect(s.tur.durum).toBe(i === 5 ? 'KAPANDI' : 'ACIK')
    }
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })
    expect(t.kararAni?.getTime()).toBe(kilitler[5])
    const dto = SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id))
    const tum = AkisKarnesiSemasi.parse(dto.karne)
    const karne = tum.tur
    // T1: tek sefer → ders karnesi turunkiyle aynı sayılar, `sefer` 1, cümle (sayılan = ROUND) var
    expect([tum.ders.sayilan, tum.ders.isabet, tum.ders.sefer, tum.ders.cumle?.[0]?.anahtar, tum.puan]).toEqual([6, karne.isabet, 1, 'isabet', null])
    const okumalar = vs.map((v) => v.urun!.okuma)
    const isabet = vs.filter((v, i) => (i % 2 ? 'B' : v.urun!.okuma) === v.urun!.okuma).length
    expect([dto.durum, karne.sayilan, karne.isabet, karne.secilmedi, karne.void.n, karne.cumle?.[0]?.anahtar]).toEqual(['BITTI', 6, isabet, 0, 0, 'isabet'])
    expect(karne.piyasa).toEqual(Object.fromEntries(['H', 'A', 'D', 'B'].map((o) => [o, okumalar.filter((x) => x === o).length])))
    expect(karne.kazandi).toBe(isabet > karne.tembel!.isabet)
    // X63: oyuncunun kilidi (KİLİTLİ) zil değil — oyuncu ekranda görür; altı kilitte akış zili 0.
    expect(akisZilleri()).toEqual([])
    // X63: tembel okumanın adı `etiket` (train: i18n anahtarı), ham kod değil.
    expect(karne.cumle!.find((c) => c.anahtar === 'tembel')!.degerler.read).toEqual({ tur: 'etiket', deger: `train:p18.okuma.${karne.tembel!.okuma}`, ondalik: 0 })
  }, 180_000)

  it('(d) önizleme piyasa tablosu: kapanış + DUE_MS öncesi son pencere yok, sonra var; etkin kartın W\'si üç sembolde gizli', async () => {
    const pk = V.piyasaKline as Record<string, Array<[number, string, string, string, string, string, string]>>
    for (const [sym, rows] of Object.entries(pk)) for (const [t, o, h, l, c, hv, tb] of rows) koy(M15, sym, { acilisMs: t, o, h, l, c, hacim: hv, takerAlis: tb })
    const sonW = Math.max(...pk.BTCUSDT!.map((r) => r[0]))
    simdi = sonW + WIN + 9_000
    const { sefer } = await svc.seferAc(UID, 'P18', 'en')
    const o1 = AkisOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, {}))
    expect([o1.piyasa!.length, o1.piyasa!.some((x) => x.W === sonW)]).toEqual([3 * 671, false])
    // Vektörle birebir (K4): sonW hariç bütün satırlar C-P18 piyasa okumalarıyla aynı
    const pv = V.piyasa as Record<string, Array<[number, string, number, number]>>
    for (const x of o1.piyasa!) {
      const r = pv[x.sym]!.find((y) => y[0] === x.W)!
      expect('kesik' in x ? null : [x.okuma, x.dX, x.pX]).toEqual([r[1], r[2], r[3]])
    }
    // X132: PAY = okuma ÷ hükümlü pencere, tablonun AYNI satırlarından (vektörden bağımsız sayım; KESİK paydada değil)
    const say = (rows: Array<[number, string, number, number]>) => rows.reduce((m, r) => ({ ...m, [r[1]]: (m[r[1]] ?? 0) + 1 }), {} as Record<string, number>)
    const gorunen = Object.values(pv).flatMap((rows) => rows.filter((r) => r[0] !== sonW && r[1]))
    const n1 = say(gorunen)
    expect(o1.piyasaPayi).toEqual(Object.fromEntries(['H', 'A', 'D', 'B'].map((k) => [k, (n1[k] ?? 0) / gorunen.length])))
    expect(Object.values(o1.piyasaPayi!).reduce((a: number, x) => a + (x ?? 0), 0)).toBeCloseTo(1, 12)
    // Kapanış + 9 sn'de açılan kart W = sonW (KAYIT): kapanış + DUE_MS geçse de üç sembolde gizli (etkin kart)
    await kart(sefer.id, 'ETHUSDT', 'k1')
    simdi = sonW + WIN + 10_000
    const o2 = AkisOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, {}))
    expect([o2.piyasa!.length, o2.piyasa!.some((x) => x.W === sonW)]).toEqual([3 * 671, false])
    // Nöbet (`p18Izleme`) aynı kuralla: etkin kartın W'si hiçbir sembolün hükümlerinde yok; son 5 pencere
    const iz = SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id)).p18Izleme!
    expect([iz.length, iz.every((r) => r.hukumler.length === 5 && !r.hukumler.some((h) => h.W === sonW))]).toEqual([3, true])
    // Kartı olmayan başka oyuncu: aynı anda son pencere üç sembolde görünür
    const UID2 = 'sk_train_p18db_oyuncu_02'
    await prisma.user.create({ data: { id: UID2, username: 'trp18db_02', email: null, isGuest: true, identities: { anonymous: [UID2] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') } })
    const s2 = await svc.seferAc(UID2, 'P18', 'en')
    const o3 = AkisOnizlemeDtoSemasi.parse(await svc.onizleme(UID2, s2.sefer.id, {}))
    expect([o3.piyasa!.length, o3.piyasa!.filter((x) => x.W === sonW).length]).toEqual([3 * 672, 3])
    // X132: son pencere görününce PAY da onu sayar (gizli satır paya sızmaz, görünen satır paydan düşmez)
    const tum = Object.values(pv).flatMap((rows) => rows.filter((r) => r[1]))
    const n3 = say(tum)
    expect(o3.piyasaPayi).toEqual(Object.fromEntries(['H', 'A', 'D', 'B'].map((k) => [k, (n3[k] ?? 0) / tum.length])))
  }, 120_000)
})
