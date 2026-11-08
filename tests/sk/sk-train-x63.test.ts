/**
 * X63 (orkestra 11-08, S-P18-3 öncesi zorunlu) — DB'siz nöbet.
 *  (1) Yeni `CumleDegeri` türü `etiket`: `deger` = `train:` i18n anahtarı, istemci t() ile çizer (KARAR 61: istemci eşleme kuralı yok).
 *      P18 `tembel.read` → `train:p18.okuma.<kod>` · P16 `tembel.path` → `train:p16.yolKisa.<yol>`; anahtarlar iki katalogda.
 *  (2) P18 olay zilleri: yalnız sunucunun kapattığı kart sonuçları (VOID nodata · VOID offline · SEÇİLMEDİ); KİLİTLİ zil değil.
 *  (3) `p18.void.offline` P18'in kendi satırı (orkestra baytı).
 */
import fs from 'fs'
import path from 'path'
import type { AkisKarti } from '../../src/features/sk-train/kalip/akis'
import { akisOlayCumlesi, akisOlayZilleri, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { CUMLE_DEGER_TURLERI, etiketDegeri, p16Cumleleri, p18Cumleleri, type CumleSatiri } from '../../src/features/sk-train/sonuc.cumlesi'
import { CumleSatiriSemasi } from '../../src/features/sk-train/train.schema'
import { cumleMetni, olayZilMetni } from '../../src/features/sk-train/zil.metni'

const KOK = path.join(__dirname, '../..')
const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>
const [EN, TR] = [oku('en'), oku('tr')]
const ders = (id: string) => {
  const j = JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/train/dersler/${id}.json`), 'utf8'))
  return { en: j.metin.en.sonucCumleleri as Record<string, string>, tr: j.metin.tr.sonucCumleleri as Record<string, string> }
}
const OKUMALAR = ['H', 'A', 'D', 'B'] as const
const YOLLAR = ['DOGRUDAN', 'GERI_TEST', 'DINLENME', 'BASARISIZ'] as const

const kart = (k: Partial<AkisKarti>): AkisKarti => ({
  n: 1, sym: 'BTCUSDT', W: 0, acilisMs: 0, durum: 'PENCERE', ol: null, sonKararMs: null, deneme: 0, ilkDenemeMs: null, sonDenemeMs: null,
  secim: null, kilitMs: null, isabet: null, voidNeden: null, bitisMs: null, etkin: true, anahtar: null, secimAnahtari: null, ...k,
})

describe('X63 · etiket değer türü', () => {
  it('tür listede; şema yalnız `train:` önekli anahtarı kabul eder (ham kod, boş, null değil)', () => {
    expect(CUMLE_DEGER_TURLERI).toContain('etiket')
    const s = (deger: unknown) => CumleSatiriSemasi.safeParse({ anahtar: 'tembel', degerler: { read: { tur: 'etiket', deger, ondalik: 0 } } }).success
    expect([s('train:p18.okuma.A'), s('train:p16.yolKisa.GERI_TEST')]).toEqual([true, true])
    expect([s('A'), s('p18.okuma.A'), s(''), s(null), s(3), s('train:'), s('train:P18.x')]).toEqual([false, false, false, false, false, false, false])
    // öteki türler etkilenmez
    expect(CumleSatiriSemasi.safeParse({ anahtar: 'tembel', degerler: { read: { tur: 'metin', deger: 'A', ondalik: 0 } } }).success).toBe(true)
  })

  it('P18 `tembel.read` dört okumada `etiket` `train:p18.okuma.<kod>`; anahtar iki katalogda; zil yolu oyuncunun dilinde çizer', () => {
    const c = ders('p18')
    for (const o of OKUMALAR) {
      const satirlar = p18Cumleleri({ sayilan: 6, isabet: 3, tembel: { okuma: o, isabet: 2 }, secilen: '1/2/3/0', piyasa: '2/2/1/1' })
      for (const x of satirlar) expect(CumleSatiriSemasi.safeParse(x).success).toBe(true)
      const t = satirlar.find((x) => x.anahtar === 'tembel')!
      expect(t.degerler.read).toEqual({ tur: 'etiket', deger: `train:p18.okuma.${o}`, ondalik: 0 })
      expect([EN[`p18.okuma.${o}`], TR[`p18.okuma.${o}`]].every((v) => typeof v === 'string' && v.length > 0)).toBe(true)
      expect(cumleMetni(t, c.en, 'en')).toBe(`Picking ${EN[`p18.okuma.${o}`]} every time would hit 2.`)
      expect(cumleMetni(t, c.tr, 'tr')).toBe(`Her seferinde ${TR[`p18.okuma.${o}`]} seçmek 2 tutturdu.`)
    }
  })

  it('P18 `dagilim`: dörder sayı aynen + harf dizisi `onEtiket` `train:p18.okumaKisa` (pilot H/A/D/B · U/E/A/D); zil yolu önüne yazar', () => {
    const d = p18Cumleleri({ sayilan: 6, isabet: 3, tembel: null, secilen: '1/2/3/0', piyasa: '2/2/1/1' }).find((x) => x.anahtar === 'dagilim')!
    const k = 'train:p18.okumaKisa'
    expect(d.degerler).toEqual({ picked: { tur: 'metin', deger: '1/2/3/0', ondalik: 0, onEtiket: k }, market: { tur: 'metin', deger: '2/2/1/1', ondalik: 0, onEtiket: k } })
    expect(CumleSatiriSemasi.safeParse(d).success).toBe(true)
    // pilot `rI`: EN H/A/D/B · TR U/E/A/D (P18-T095:732)
    expect([EN['p18.okumaKisa'], TR['p18.okumaKisa']]).toEqual(['H/A/D/B', 'U/E/A/D'])
    const c = ders('p18')
    expect(cumleMetni(d, c.en, 'en')).toBe('You picked H/A/D/B 1/2/3/0; the market did H/A/D/B 2/2/1/1.')
    expect(cumleMetni(d, c.tr, 'tr')).toBe('Seçimin U/E/A/D 1/2/3/0; piyasa U/E/A/D 2/2/1/1 yaptı.')
  })

  it('onEtiket şeması: yalnız `train:` önekli anahtar; katalogda olmayan önEtiket zilde satırı düşürür (ham anahtar basılmaz)', () => {
    const s = (onEtiket: unknown) => CumleSatiriSemasi.safeParse({ anahtar: 'dagilim', degerler: { picked: { tur: 'metin', deger: '1/2/3/0', ondalik: 0, onEtiket }, market: { tur: 'metin', deger: '1', ondalik: 0 } } }).success
    expect([s('train:p18.okumaKisa'), s(undefined)]).toEqual([true, true])
    expect([s('H/A/D/B'), s(''), s(null), s('p18.okumaKisa')]).toEqual([false, false, false, false])
    const t: CumleSatiri = { anahtar: 'dagilim', degerler: { picked: { tur: 'metin', deger: '1/2/3/0', ondalik: 0, onEtiket: 'train:p18.yok' }, market: { tur: 'metin', deger: '1', ondalik: 0 } } }
    expect([cumleMetni(t, ders('p18').en, 'en'), cumleMetni(t, ders('p18').tr, 'tr')]).toEqual([null, null])
  })

  it('koşul (a) nöbeti: kaynaktaki her `onEtiket` / `etiketDegeri` `train:` anahtarı (şablonlu olanların her açılımı) EN + TR katalogda', () => {
    const kaynak = fs.readdirSync(path.join(KOK, 'src/features/sk-train'), { recursive: true }).map(String).filter((f) => f.endsWith('.ts'))
      .map((f) => fs.readFileSync(path.join(KOK, 'src/features/sk-train', f), 'utf8')).join('\n')
    const sabit = [...kaynak.matchAll(/onEtiket: '(train:[^']+)'/g)].map((m) => m[1]!)
    const sablon = [...kaynak.matchAll(/etiketDegeri\(`(train:[^`$]+)\$\{[^}]+\}`\)/g)].map((m) => m[1]!)
    expect(sabit).toEqual(['train:p18.okumaKisa'])
    expect(sablon.sort()).toEqual(['train:p16.yolKisa.', 'train:p18.okuma.'])
    const acilim: Record<string, readonly string[]> = { 'train:p16.yolKisa.': YOLLAR, 'train:p18.okuma.': OKUMALAR }
    const hepsi = [...sabit, ...sablon.flatMap((o) => acilim[o]!.map((x) => o + x))]
    const eksik = hepsi.flatMap((k) => [EN, TR].flatMap((j, i) => (j[k.slice('train:'.length)] ? [] : [`${['en', 'tr'][i]}:${k}`])))
    expect(eksik).toEqual([])
  })

  it('P16 `tembel.path` dört yolda `etiket` `train:p16.yolKisa.<yol>`; anahtar iki katalogda; zil yolu çizer', () => {
    const c = ders('p16')
    for (const y of YOLLAR) {
      const t = p16Cumleleri({ sayilan: 6, puanlanan: 5, isabet: 3, tembel: { yol: y, isabet: 2 }, kararsiz: 1, secilen: '1/2/3/0', piyasa: '2/2/1/1' }).find((x) => x.anahtar === 'tembel')!
      expect(t.degerler.path).toEqual({ tur: 'etiket', deger: `train:p16.yolKisa.${y}`, ondalik: 0 })
      expect(CumleSatiriSemasi.safeParse(t).success).toBe(true)
      expect(cumleMetni(t, c.en, 'en')).toBe(`Picking ${EN[`p16.yolKisa.${y}`]} every time would hit 2.`)
      expect(cumleMetni(t, c.tr, 'tr')).toBe(`Her seferinde ${TR[`p16.yolKisa.${y}`]} seçmek 2 tutturdu.`)
    }
  })

  it('katalogda olmayan etiket anahtarı uydurma metinle çizilmez (null)', () => {
    const t: CumleSatiri = { anahtar: 'tembel', degerler: { read: etiketDegeri('train:p18.okuma.YOK'), lazy: { tur: 'sayi', deger: 2, ondalik: 0 } } }
    expect([cumleMetni(t, ders('p18').en, 'en'), cumleMetni(t, ders('p18').tr, 'tr')]).toEqual([null, null])
  })
})

describe('X63 · P18 olay zilleri', () => {
  it('kanca kayıtlı (akis)', () => {
    expect(typeof trainKalipKaydi().find((k) => k.id === 'akis')?.olayZilleri).toBe('function')
  })

  it('yalnız etkin → SEÇİLMEDİ / VOID nodata / VOID offline; KİLİTLİ, değişmeyen, yeni ve terminal→terminal kart zil değil; an sırası', () => {
    const once = { kartlar: [
      kart({ n: 1, durum: 'CAGRI' }), kart({ n: 2, durum: 'KAYIT', sym: 'ETHUSDT' }), kart({ n: 3, durum: 'CAGRI', sym: 'SOLUSDT' }),
      kart({ n: 4, durum: 'CAGRI' }), kart({ n: 5, durum: 'KAYIT' }), kart({ n: 6, durum: 'VOID', voidNeden: 'nodata', etkin: false }),
      kart({ n: 7, durum: 'PENCERE' }),
    ] }
    const sonra = { kartlar: [
      kart({ n: 1, durum: 'SECILMEDI', bitisMs: 300, etkin: false }),
      kart({ n: 2, durum: 'VOID', voidNeden: 'nodata', sym: 'ETHUSDT', bitisMs: 100, etkin: false }),
      kart({ n: 3, durum: 'VOID', voidNeden: 'offline', sym: 'SOLUSDT', bitisMs: 200, etkin: false }),
      kart({ n: 4, durum: 'KILITLI', secim: 'H', bitisMs: 50, etkin: false }),
      kart({ n: 5, durum: 'CAGRI' }),
      kart({ n: 6, durum: 'VOID', voidNeden: 'nodata', etkin: false }),
      kart({ n: 7, durum: 'PENCERE' }),
      kart({ n: 8, durum: 'VOID', voidNeden: 'offline', bitisMs: 10, etkin: false }), // öncekinde yok → geçiş değil
    ] }
    const z = akisOlayZilleri(once, sonra)
    expect(z.map((x) => [x.olay, x.cumle.anahtar, x.anMs, x.veri])).toEqual([
      ['akis:2:VOID', 'train:p18.olay.nodata', 100, { kartN: '2', kartDurumu: 'VOID' }],
      ['akis:3:VOID', 'train:p18.olay.offline', 200, { kartN: '3', kartDurumu: 'VOID' }],
      ['akis:1:SECILMEDI', 'train:p18.olay.secilmedi', 300, { kartN: '1', kartDurumu: 'SECILMEDI' }],
    ])
    expect(akisOlayZilleri(sonra, sonra)).toEqual([])
    expect(akisOlayZilleri(null, sonra)).toEqual([])
    // kayıt kancası aynı sonucu verir
    expect(trainKalipKaydi().find((k) => k.id === 'akis')!.olayZilleri!({} as never, once, sonra)).toEqual(z)
  })

  it('cümle: p1 kart sırası, p2 sembol; iki dilde çözülür; KİLİTLİ ve etkin kart cümlesiz', () => {
    const ders18 = ders('p18')
    const metin = (k: Partial<AkisKarti>) => olayZilMetni(akisOlayCumlesi(kart({ n: 4, sym: 'ETHUSDT', ...k }))!, 'P18', ders18)!
    expect(metin({ durum: 'VOID', voidNeden: 'nodata' })).toEqual({
      en: { baslik: 'Train · P18', govde: 'Card #4 (ETHUSDT): the exchange record for its window never came. VOID, no score.' },
      tr: { baslik: 'Train · P18', govde: 'Kart #4 (ETHUSDT): penceresinin borsa kaydı gelmedi. VOID, puan yok.' },
    })
    expect(metin({ durum: 'VOID', voidNeden: 'offline' }).tr.govde).toBe('Kart #4 (ETHUSDT): canlı akış koptu, çağrı zamanlanamadı. VOID, puan yok.')
    expect(metin({ durum: 'SECILMEDI' }).en.govde).toBe('Card #4 (ETHUSDT): the call closed with no pick. Not counted.')
    for (const durum of ['KILITLI', 'PENCERE', 'KAYIT', 'CAGRI'] as const) expect(akisOlayCumlesi(kart({ durum }))).toBeNull()
  })
})

describe('X63 · katalog', () => {
  it('`p18.void.offline` orkestra baytı; beş yeni satır EN + TR aynı yer tutucularla; Onay 255 ONAY → onaysız defterde değil', () => {
    expect([EN['p18.void.offline'], TR['p18.void.offline']]).toEqual([
      'VOID: the live feed was down, so the call could not be timed. No score.',
      'VOID: canlı akış koptu, çağrı zamanlanamadı. Puan yok.',
    ])
    const yeni = ['p18.olay.nodata', 'p18.olay.offline', 'p18.olay.secilmedi', 'p18.okumaKisa', 'p18.void.offline']
    const yt = (v: string) => (v.match(/\{\{p\d\}\}/g) ?? []).sort()
    for (const k of yeni) expect([k, yt(TR[k]!)]).toEqual([k, yt(EN[k]!)])
    const manifest = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8'))
    expect(yeni.filter((k) => manifest.i18n.onaysiz.tr.includes(`train:${k}`))).toEqual([])
  })
})
