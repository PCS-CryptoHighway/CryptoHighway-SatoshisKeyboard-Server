/**
 * VEKTÖRLER — sunucu kural dosyaları prototip vektörlerine karşı (M4 S5-0 vektör dilimi, 2026-09-28).
 *
 * Kaynak: `tests/sk/vektorler/{lfk,merge-fall,arena,btc-fall}.json` — prototip
 * `m7` (13) · `m8` (10) · `m9` (12) · `m9-store` (5) BİREBİR port + 12 yeni vektör
 * iskeleti = 52. Aynı JSON prototipin kendi koduna karşı 40/40 yeşil koştu
 * (249 iddia; kanıt `DURUM.md` 2026-09-28 · vektör dilimi).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ; yalnız saf `*.rules.ts` okur.
 * ⚠ Kural dosyalarına DOKUNULMAZ. Sunucuda karşılığı olmayan kural bir
 *   KURAL FARKI'dır: aşağıdaki `KURAL_FARKLARI` listesinde adıyla durur ve
 *   test o farkı SABİTLER (eksik adlar tam bu küme + koşu `KuralFarki` ile
 *   durur). Fark kapanınca (ör. S5-c gerçek oyunculu board'u yazınca) bu
 *   test kırmızıya döner — o gün vektör farktan çıkar ve gerçekten koşar.
 *   "Yanlış sonuç veren kural" farkı bugün 0: kırmızı bir iddia buraya
 *   girmez, düz kırmızı kalır.
 * ⚠ İskeletler (`tur: iskelet`) `it.todo`dur; iddialarını sahibi yazar
 *   (S5-a LASER replay · S5-b MF replay · S5-c royale iptal + OFFLINE · S5-d BTC Fall).
 * ⚠ YENİ VEKTÖR (`yeniMi`: `tur` ≠ iskelet, prototip izi yok, `sahip` var):
 *   prototipte karşılığı yok → izi mimari notun satırıdır (`YENI_IZ`), adımları
 *   da o notun satırlarını taşır. Doldurulanlar: S5-a lfk 3 · S5-b merge-fall 3 ·
 *   S5-d btc-fall 9 (korunum 4 · zaman 2 · güç 2 · void 1), 2026-09-29.
 * ⚠ KAYIT DOSYA BAŞINA: `tierPoints` adı hem merge-fall hem btc-fall kuralında
 *   var (iki ayrı oyun, iki ayrı tablo) → btc-fall.json kendi kaydıyla koşar.
 */
import lfk from './vektorler/lfk.json'
import mergeFall from './vektorler/merge-fall.json'
import arena from './vektorler/arena.json'
import btcFall from './vektorler/btc-fall.json'
import sema from './vektorler/sema.json'
import { kos, KuralFarki, yaziliIddialar, type Kayit, type Vektor, type VektorDosyasi } from './vektorler/yorumlayici'

import * as lfaKural from '../../src/features/sk-arena/lfa.rules'
import * as mfKural from '../../src/features/sk-arena/merge-fall.rules'
import * as arenaKural from '../../src/features/sk-arena/arena.rules'
import * as macKural from '../../src/features/sk-arena/mac.rules' // S5-f: royale-iptal-01 · offline-409-01
import * as laserReplay from '../../src/features/sk-lfk/laser-replay.rules' // S5-a
import * as mfReplayKural from '../../src/features/sk-merge-fall/replay.rules' // S5-b
import { seedHash } from '../../src/features/sk-cekirdek/hash.rules'
import { visiblePath } from '../../src/features/sk-ilerleme/trial.rules'
import * as btcFallKural from '../../src/features/sk-arena/btc-fall.rules'
import { btcFallDenetle } from '../../src/features/photon/mergefall/v2.denetim'

const DOSYALAR: Array<[string, VektorDosyasi]> = [
  ['lfk.json', lfk as unknown as VektorDosyasi],
  ['merge-fall.json', mergeFall as unknown as VektorDosyasi],
  ['arena.json', arena as unknown as VektorDosyasi],
  ['btc-fall.json', btcFall as unknown as VektorDosyasi],
]

/** M4-MIMARI-NOTU §7 · §10 dilim kabulleri: lfk 16/16 · merge-fall 13/13 · arena 19 · btc-fall 9/9 (S5-d) = 57. */
const BEKLENEN_SAYIM: Record<string, Record<string, number>> = {
  'lfk.json': { m7: 13, yeni: 3, toplam: 16 },
  'merge-fall.json': { m8: 10, yeni: 3, toplam: 13 },
  'arena.json': { m9: 12, 'm9-store': 5, yeni: 2, toplam: 19 },
  'btc-fall.json': { yeni: 9, toplam: 9 },
}

const KAYIT: Kayit = {
  fn: Object.fromEntries(Object.entries({ ...lfaKural, ...mfKural, ...arenaKural, ...macKural, ...mfReplayKural, ...laserReplay, seedHash, visiblePath }).filter(([, f]) => typeof f === 'function')) as Kayit['fn'],
  sabit: { REFLEX: lfaKural.REFLEX, MF: mfKural.MF, PAL_TIER: mfKural.PAL_TIER, ARENA: arenaKural.ARENA },
}

/** btc-fall.json'un kaydı: S5-0 kural tablosu + S5-d tutarlılık denetimi. */
const KAYIT_BTC_FALL: Kayit = {
  fn: Object.fromEntries(Object.entries({ ...btcFallKural, btcFallDenetle }).filter(([, f]) => typeof f === 'function')) as Kayit['fn'],
  sabit: { BTC_FALL: btcFallKural.BTC_FALL, BTC_FALL_DENETIM: btcFallKural.BTC_FALL_DENETIM },
}
const kayitOf = (dosya: string): Kayit => (dosya === 'btc-fall.json' ? KAYIT_BTC_FALL : KAYIT)

/**
 * KURAL FARKLARI — sunucu kuralında karşılığı OLMAYAN vektörler (2026-09-28 ölçümü: 13).
 * Nedenler: `Server/DURUM.md` 2026-09-21 "Saf kurallar prototipten taşındı (A)" ›
 * "Taşınmayanlar" (sahte oyuncu üreten 17 fonksiyon çıkarıldı, KARAR "kurgusal
 * piyasa yapıcı YOK") · `buildCutoffRecord` prototipin store katmanıdır · `fmtOrdinal`
 * görünüm biçimidir · `store.*` prototipin tarayıcı deposudur.
 */
const KURAL_FARKLARI: Record<string, { eksik: string[]; neden: string; kapatan: string }> = {
  'lfk.m7.12': { eksik: ['buildCutoffRecord', 'lfaBoard'], neden: 'board sahte oyuncu üretir (taşınmadı); kesim kaydı store katmanı', kapatan: 'M3 board.reader + S5-a (gerçek oyunculu LFK günlük tablosu)' },
  'merge-fall.m8.09': { eksik: ['buildCutoffRecord', 'mergeFallBoard'], neden: 'board sahte oyuncu üretir (taşınmadı); kesim kaydı store katmanı', kapatan: 'M3 board.reader + S5-b' },
  'arena.m9.03': { eksik: ['leagueLadder'], neden: 'lig merdiveni sahte oyuncularla dolar (taşınmadı)', kapatan: 'S5-c (gerçek ELO satırlarından merdiven)' },
  'arena.m9.04': { eksik: ['duelOpponent'], neden: 'bot rakip (taşınmadı; §4 bot yok)', kapatan: 'S5-c kuyruk/eşleşme — vektör gerçek eşleşme iddiasına dönüşür' },
  'arena.m9.05': { eksik: ['duelOpponent'], neden: 'bot rakip (taşınmadı); `botPnlPct` sunucuda VAR ama vektör rakibi duelOpponent\'ten alır', kapatan: 'S5-c' },
  'arena.m9.07': { eksik: ['royaleBots'], neden: '19 bot royale lobisi (taşınmadı; §9 D6 ≥ 2 gerçek koltuk)', kapatan: 'S5-c (arena.yeni.royale-iptal-01)' },
  'arena.m9.10': { eksik: ['fmtOrdinal'], neden: 'sıra adı biçimi görünüm katmanı (prototip core/format); sunucu kural dosyasında yok', kapatan: 'Swift tüketici (I5-0/I5-d) — sunucu tüketicisinde kalıcı fark olabilir' },
  'arena.m9.11': { eksik: ['arenaBoard', 'buildCutoffRecord'], neden: 'board sahte oyuncu üretir (taşınmadı); kesim kaydı store katmanı', kapatan: 'M3 board.reader + S5-c' },
  'arena.m9-store.01': { eksik: ['store.getState', 'store.connectWallet', 'store.joinRoyale', 'store.markStreak', 'store.reset', 'store.royaleTick', 'store.setState'], neden: 'prototip tarayıcı deposu senaryosu; sunucuda karşılığı uçlar + DB', kapatan: 'S5-c iki hesap uçtan uca (royale)' },
  'arena.m9-store.02': { eksik: ['store.getState', 'store.connectWallet', 'store.joinRoyale', 'store.leaveRoyale', 'store.markStreak', 'store.reset', 'store.setState'], neden: 'prototip tarayıcı deposu senaryosu', kapatan: 'S5-c (koltuk iadesi)' },
  'arena.m9-store.03': { eksik: ['store.getState', 'store.connectWallet', 'store.joinRoyale', 'store.markStreak', 'store.reset', 'store.royaleTick', 'store.royaleTrade', 'store.setRoyaleFast', 'store.setState', 'store.startRoyaleNow'], neden: 'prototip tarayıcı deposu senaryosu (sunucu "startNow/fast" sunucu eylemi değil)', kapatan: 'S5-c' },
  'arena.m9-store.04': { eksik: ['store.getState', 'store.connectWallet', 'store.joinRoyale', 'store.markStreak', 'store.reset', 'store.setState'], neden: 'prototip tarayıcı deposu senaryosu (Daily Streak tetiği)', kapatan: 'S5-c + streak mutasyon kaynağı (§3.6)' },
  'arena.m9-store.05': { eksik: ['store.getState', 'store.connectWallet', 'store.duelTrade', 'store.finishDuel', 'store.markStreak', 'store.reset', 'store.setState', 'store.startDuel'], neden: 'prototip tarayıcı deposu senaryosu (düello pes etme)', kapatan: 'S5-c düello uçları' },
}

// ── şemanın listeleri doğrudan sema.json'dan (tek kaynak) ─────────────────
const semaDefs = (sema as any).$defs
const ESLEYICILER: string[] = semaDefs.adim.oneOf.find((a: any) => a.required.includes('iddia')).properties.iddia.properties.esle.enum
const ISLEMLER: string[] = semaDefs.ifade.anyOf.find((a: any) => a.required?.includes('$islem')).properties.$islem.enum
const DUGUMLER: string[] = semaDefs.ifade.anyOf.flatMap((a: any) => (a.required ?? []).filter((k: string) => k.startsWith('$')))
const ADIM_TURLERI: string[][] = semaDefs.adim.oneOf.map((a: any) => [...a.required].sort())
/** Prototip dosyalarında ilk `describe` satırı (m7:35 · m8:24 · m9:28 · m9-store:28); öncesi ortak yardımcıdır. */
const ILK_DESCRIBE: Record<string, number> = { m7: 35, m8: 24, m9: 28, 'm9-store': 28 }
const IZ = /^sk-prototype\/tests\/(m7|m8|m9|m9-store)\.test\.ts:(\d+)(?:-(\d+))?$/
/** Yeni (prototipsiz) vektörün ve her adımının izi: mimari notun satırı (ardından parantezli açıklama serbest). */
const YENI_IZ = /^CryptoHighway-SatoshisKeyboard\/M4-MIMARI-NOTU\.md:\d+(?: \(.*\))?$/

/**
 * Doldurulmuş "yeni" vektör (iskeletten çıkmış; prototip izi yok): sahibi ve
 * niyeti kalır; vektörün ve her adımının izi mimari notun satırıdır (`YENI_IZ`).
 * Tek kural (M4 birleşimi): S5-b `yeniMi` + S5-d `YENI_IZ` adım izi.
 */
const yeniMi = (v: Vektor) => v.tur !== 'iskelet' && !IZ.test(v.kaynak) && typeof v.sahip === 'string'

/** Vektördeki bütün `$cagir` adları (yerleşikler hariç). */
function cagrilar(x: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(x)) x.forEach((y) => cagrilar(y, out))
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>
    if (typeof o.$cagir === 'string' && !o.$cagir.startsWith('@')) out.add(o.$cagir)
    Object.values(o).forEach((y) => cagrilar(y, out))
  }
  return out
}

/** Yapı denetimi: bilinmeyen düğüm/adım/eşleyici/işlem yok; her adımın izi vektörün satır aralığında. */
function yapiHatalari(v: Vektor): string[] {
  const hata: string[] = []
  const yeni = yeniMi(v)
  const aralik = IZ.exec(v.kaynak)
  const [ilk, son] = aralik ? [Number(aralik[2]), Number(aralik[3] ?? aralik[2])] : [0, 0]
  const ifade = (e: unknown, yer: string): void => {
    if (Array.isArray(e)) return e.forEach((x) => ifade(x, yer))
    if (!e || typeof e !== 'object') return
    const o = e as Record<string, any>
    const d = Object.keys(o).filter((k) => k.startsWith('$'))
    if (d.length > 1) hata.push(`${yer}: bir düğümde iki $ anahtarı ${d}`)
    if (d.length === 1 && !DUGUMLER.includes(d[0]!)) hata.push(`${yer}: bilinmeyen düğüm ${d[0]}`)
    if (o.$islem !== undefined && !ISLEMLER.includes(o.$islem)) hata.push(`${yer}: bilinmeyen işlem ${o.$islem}`)
    Object.values(o).forEach((x) => ifade(x, yer))
  }
  const adimlar = (l: any[]): void => {
    for (const a of l) {
      const tur = Object.keys(a).sort()
      if (!ADIM_TURLERI.some((t) => t.every((k) => tur.includes(k)) && tur.every((k) => t.includes(k) || k === 'kaynak'))) hata.push(`bilinmeyen adım ${tur}`)
      const iz = IZ.exec(a.kaynak ?? '')
      if (yeni) {
        if (!YENI_IZ.test(a.kaynak ?? '')) hata.push(`izsiz adım ${JSON.stringify(a).slice(0, 80)}`)
      } else if (!iz) hata.push(`izsiz adım ${JSON.stringify(a).slice(0, 80)}`)
      else {
        if (!v.kaynak.startsWith(`sk-prototype/tests/${iz[1]}.test.ts:`)) hata.push(`${a.kaynak}: başka dosyaya iz`)
        const bas = Number(iz[2])
        const bit = Number(iz[3] ?? iz[2])
        // dosya başı ortak satırlar (ilk describe'dan önce: yardımcılar, beforeEach) her vektöre açıktır
        const ortak = bit < ILK_DESCRIBE[iz[1]!]!
        if (!ortak && (bas < ilk || bit > son)) hata.push(`${a.kaynak}: vektör aralığı ${ilk}-${son} dışında`)
      }
      if (a.iddia && !ESLEYICILER.includes(a.iddia.esle)) hata.push(`${a.kaynak}: bilinmeyen eşleyici ${a.iddia.esle}`)
      ifade(a.ifade ?? a.cagir ?? a.iddia ?? a.koy ?? a.ekle ?? a.her ?? a.surece ?? a.eger, a.kaynak)
      if (Array.isArray(a.govde)) adimlar(a.govde)
    }
  }
  adimlar(v.adimlar)
  return hata
}

describe('vektör dosyaları — yapı ve sayım', () => {
  it('57 vektör: lfk 16 · merge-fall 13 · arena 19 · btc-fall 9; başlıktaki sayım satırlarla eşit', () => {
    let toplam = 0
    for (const [ad, j] of DOSYALAR) {
      expect(j.surum).toBe(1)
      expect(j.dosya).toBe(ad)
      const sayim: Record<string, number> = { toplam: j.vektorler.length }
      for (const v of j.vektorler) {
        const grup = v.tur === 'iskelet' || yeniMi(v) ? 'yeni' : IZ.exec(v.kaynak)![1]!
        sayim[grup] = (sayim[grup] ?? 0) + 1
      }
      expect(sayim).toEqual(BEKLENEN_SAYIM[ad])
      expect(j.sayim).toEqual(BEKLENEN_SAYIM[ad])
      toplam += j.vektorler.length
    }
    expect(toplam).toBe(57)
  })

  it('kimlikler tekil; her port vektörü prototip iziyle, her iskelet sahibi ve niyetiyle', () => {
    const hepsi = DOSYALAR.flatMap(([, j]) => j.vektorler)
    expect(new Set(hepsi.map((v) => v.id)).size).toBe(hepsi.length)
    for (const v of hepsi) {
      if (v.tur === 'iskelet') {
        expect([v.sahip, typeof v.niyet, v.adimlar.length]).toEqual([expect.stringMatching(/^S5-[abcd]$/), 'string', 0])
      } else if (yeniMi(v)) {
        expect([v.sahip, typeof v.niyet]).toEqual([expect.stringMatching(/^S5-[abcd]$/), 'string'])
        expect(v.kaynak).toMatch(YENI_IZ)
        expect(yapiHatalari(v)).toEqual([])
        expect(yaziliIddialar(v).length).toBeGreaterThan(0)
      } else {
        expect(v.kaynak).toMatch(IZ)
        expect(yapiHatalari(v)).toEqual([])
        expect(yaziliIddialar(v).length).toBeGreaterThan(0)
      }
    }
  })

  it('farklar listesi yalnız var olan port vektörlerini adlandırır', () => {
    const portlar = new Set(DOSYALAR.flatMap(([, j]) => j.vektorler).filter((v) => v.tur !== 'iskelet').map((v) => v.id))
    for (const id of Object.keys(KURAL_FARKLARI)) expect(portlar.has(id)).toBe(true)
  })
})

for (const [ad, j] of DOSYALAR) {
  const KAYIT = kayitOf(ad)
  describe(`${ad} — sunucu kuralları`, () => {
    for (const v of j.vektorler) {
      if (v.tur === 'iskelet') {
        it.todo(`${v.id} · ${v.ad} (iskelet · ${v.sahip})`)
        continue
      }
      const fark = KURAL_FARKLARI[v.id]
      if (fark) {
        it(`${v.id} · KURAL FARKI (${fark.eksik.join(', ')}) → ${fark.kapatan}`, () => {
          const eksik = [...cagrilar(v.adimlar)].filter((f) => typeof KAYIT.fn[f] !== 'function').sort()
          expect(eksik).toEqual([...fark.eksik].sort())
          expect(() => kos(v, KAYIT)).toThrow(KuralFarki)
        })
        continue
      }
      it(`${v.id} · ${v.ad}`, () => {
        expect(cagrilar(v.adimlar).size).toBeGreaterThan(0)
        const r = kos(v, KAYIT)
        expect(r.iddia).toBeGreaterThanOrEqual(yaziliIddialar(v).length)
      })
    }
  })
}
