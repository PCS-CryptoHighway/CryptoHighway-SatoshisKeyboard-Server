/* eslint-disable @typescript-eslint/no-explicit-any --
 * Yorumlayıcı tipi bilinmeyen JSON düğümlerini ve kural fonksiyonlarının keyfi
 * dönüşlerini gezer; değerlerin tipi vektörde yazılıdır, derleyicide değil. */
/**
 * VEKTÖR YORUMLAYICISI — `tests/sk/vektorler/*.json` dilinin tek yorumu (M4 S5-0, 2026-09-28).
 *
 * Vektör dosyaları prototip testlerinin (`sk-prototype/tests/m7|m8|m9|m9-store.test.ts`)
 * BİREBİR portudur: her `it` bir vektör, her `expect` bir `iddia`. Dil bilerek küçük
 * tutuldu (biçim `sema.json`), çünkü üç tüketici aynı JSON'u okur: bu dosya (jest,
 * sunucu kuralları), prototip doğrulaması (aynı yorumlayıcı + prototip kaydı) ve
 * Swift harness (I5-0, `tools/sk-cekirdek`). Swift aynı düğümleri aynı anlamla yorumlar.
 *
 * ⚠ SAF: `prisma`/`express`/`jest` ithal etmez. Kural fonksiyonları dışarıdan
 *   `Kayit` ile verilir; kayıtta olmayan ad `KuralFarki` fırlatır — "sunucuda bu
 *   kural yok" ile "kural yanlış sonuç verdi" ayrı görünür.
 *
 * Anlam (vitest/jest ile aynı):
 *   toBe = Object.is · toEqual = derin eşitlik, `undefined` alan yok sayılır ·
 *   toBeCloseTo(b, n=2) = |a−b| < 10^−n / 2 · `degil: true` = `.not`
 */

export type Kayit = {
  fn: Record<string, ((...args: any[]) => any) | undefined>
  sabit: Record<string, any>
}

/** Kayıtta olmayan fonksiyon ya da sabit: kural FARKI (yanlış sonuç değil, eksik kural). */
export class KuralFarki extends Error {
  constructor(public readonly ad: string, public readonly kaynak: string) {
    super(`KURAL FARKI · \`${ad}\` bu kayıtta yok (${kaynak})`)
    this.name = 'KuralFarki'
  }
}

/** Bir iddianın tutmaması: gerçek ve beklenen değer mesajda. */
export class IddiaHatasi extends Error {
  constructor(msg: string) {
    super(msg)
    this.name = 'IddiaHatasi'
  }
}

type Ortam = Map<string, any>
type Ifade = any
type Adim = Record<string, any>

export type Vektor = {
  id: string
  tur: 'saf' | 'senaryo' | 'iskelet'
  kaynak: string
  grup: string
  ad: string
  adimlar: Adim[]
  niyet?: string
  sahip?: string
}

export type VektorDosyasi = {
  surum: number
  dosya: string
  aciklama: string
  sayim: Record<string, number>
  vektorler: Vektor[]
}

const YERLESIK: Record<string, (...a: any[]) => any> = {
  '@tarih': (iso: string) => Date.parse(iso),
  '@abs': (x: number) => Math.abs(x),
  '@max': (a: number[]) => Math.max(...a),
  '@uzunluk': (a: unknown[]) => a.length,
  '@topla': (a: number[]) => a.reduce((n, x) => n + x, 0),
  '@benzersiz': (a: unknown[]) => new Set(a).size,
  '@bitistir': (...a: unknown[][]) => a.flat(1),
}

const ISLEM: Record<string, (a: any, b: any) => any> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '%': (a, b) => a % b,
  '===': (a, b) => a === b,
  '!==': (a, b) => a !== b,
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
}

function goster(x: unknown): string {
  if (x === undefined) return 'undefined'
  if (Object.is(x, -0)) return '-0'
  try {
    const s = JSON.stringify(x)
    return s.length > 300 ? `${s.slice(0, 300)}…` : s
  } catch {
    return String(x)
  }
}

/** vitest/jest `toEqual`: derin; `undefined` değerli alan yokmuş gibi sayılır. */
export function derinEsit(a: any, b: any): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    // toEqual sayılarda +0/-0'ı ayırmaz
    return typeof a === 'number' && typeof b === 'number' && a === b
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => derinEsit(x, b[i]))
  const ka = Object.keys(a).filter((k) => a[k] !== undefined)
  const kb = Object.keys(b).filter((k) => b[k] !== undefined)
  if (ka.length !== kb.length) return false
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && derinEsit(a[k], b[k]))
}

class Yorumlayici {
  constructor(private readonly kayit: Kayit, private readonly kaynak: string) {}

  private yolAl(kok: any, yol: any[]): any {
    let x = kok
    for (const k of yol) {
      if (x === null || x === undefined) return undefined // `?.` gibi
      x = x[k]
    }
    return x
  }

  private sabit(ad: string): any {
    const [kok, ...yol] = ad.split('.')
    if (!(kok! in this.kayit.sabit)) throw new KuralFarki(kok!, this.kaynak)
    return this.yolAl(this.kayit.sabit[kok!], yol)
  }

  private fonksiyon(ad: string): (...a: any[]) => any {
    const f = ad.startsWith('@') ? YERLESIK[ad] : this.kayit.fn[ad]
    if (typeof f !== 'function') {
      if (ad.startsWith('@')) throw new Error(`bilinmeyen yerleşik ${ad} (${this.kaynak})`)
      throw new KuralFarki(ad, this.kaynak)
    }
    return f
  }

  private yerel(o: Ortam, ad: string, deger: any, govde: () => any): any {
    const onceVar = o.has(ad)
    const once = o.get(ad)
    o.set(ad, deger)
    try {
      return govde()
    } finally {
      if (onceVar) o.set(ad, once)
      else o.delete(ad)
    }
  }

  deger(e: Ifade, o: Ortam): any {
    if (e === null || typeof e !== 'object') return e
    if (Array.isArray(e)) return e.map((x) => this.deger(x, o))
    if ('$d' in e) {
      if (!o.has(e.$d)) throw new Error(`tanımsız değişken ${e.$d} (${this.kaynak})`)
      return o.get(e.$d)
    }
    if ('$sabit' in e) return this.sabit(e.$sabit)
    if ('$cagir' in e) {
      const f = this.fonksiyon(e.$cagir)
      const args = (e.args ?? []).map((x: Ifade) => this.deger(x, o))
      return f(...args)
    }
    if ('$al' in e) return this.yolAl(this.deger(e.$al, o), (e.yol ?? []).map((x: Ifade) => this.deger(x, o)))
    if ('$islem' in e) {
      const f = ISLEM[e.$islem]
      if (!f) throw new Error(`bilinmeyen işlem ${e.$islem} (${this.kaynak})`)
      return f(this.deger(e.a, o), this.deger(e.b, o))
    }
    if ('$birlestir' in e) return Object.assign({}, ...e.$birlestir.map((x: Ifade) => this.deger(x, o)))
    if ('$dizi' in e) {
      const { ad, bas, son, ifade } = e.$dizi
      const b = this.deger(bas, o)
      const s = this.deger(son, o)
      const out: any[] = []
      for (let i = b; i < s; i++) out.push(this.yerel(o, ad, i, () => this.deger(ifade, o)))
      return out
    }
    if ('$esle' in e) {
      const { dizi, ad, ifade } = e.$esle
      return (this.deger(dizi, o) as any[]).map((x) => this.yerel(o, ad, x, () => this.deger(ifade, o)))
    }
    if ('$filtre' in e) {
      const { dizi, ad, kosul } = e.$filtre
      return (this.deger(dizi, o) as any[]).filter((x) => this.yerel(o, ad, x, () => this.deger(kosul, o)))
    }
    if ('$bul' in e) {
      const { dizi, ad, kosul } = e.$bul
      return (this.deger(dizi, o) as any[]).find((x) => this.yerel(o, ad, x, () => this.deger(kosul, o)))
    }
    if ('$bulIndeks' in e) {
      const { dizi, ad, kosul } = e.$bulIndeks
      return (this.deger(dizi, o) as any[]).findIndex((x) => this.yerel(o, ad, x, () => this.deger(kosul, o)))
    }
    if ('$kosul' in e) return this.deger(e.$kosul.eger, o) ? this.deger(e.$kosul.ise, o) : this.deger(e.$kosul.degilse, o)
    const anahtar = Object.keys(e).find((k) => k.startsWith('$'))
    if (anahtar) throw new Error(`bilinmeyen düğüm ${anahtar} (${this.kaynak})`)
    // düz nesne: alanları ifadedir
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(e)) out[k] = this.deger(v, o)
    return out
  }

  iddia(d: Record<string, any>, o: Ortam, kaynak: string): void {
    const gercek = this.deger(d.gercek, o)
    const beklenen = 'beklenen' in d ? this.deger(d.beklenen, o) : undefined
    let tuttu: boolean
    switch (d.esle) {
      case 'toBe': tuttu = Object.is(gercek, beklenen); break
      case 'toEqual': tuttu = derinEsit(gercek, beklenen); break
      case 'toBeCloseTo': {
        const n = d.basamak ?? 2
        tuttu = gercek === beklenen || Math.abs(gercek - beklenen) < Math.pow(10, -n) / 2
        break
      }
      case 'toBeGreaterThan': tuttu = gercek > beklenen; break
      case 'toBeGreaterThanOrEqual': tuttu = gercek >= beklenen; break
      case 'toBeLessThan': tuttu = gercek < beklenen; break
      case 'toBeLessThanOrEqual': tuttu = gercek <= beklenen; break
      case 'toBeNull': tuttu = gercek === null; break
      case 'toHaveLength': tuttu = gercek != null && gercek.length === beklenen; break
      case 'toContain': tuttu = Array.isArray(gercek) && gercek.includes(beklenen); break
      default: throw new Error(`bilinmeyen eşleyici ${d.esle} (${kaynak})`)
    }
    if (d.degil) tuttu = !tuttu
    if (!tuttu) {
      throw new IddiaHatasi(`${kaynak}: ${d.degil ? 'not.' : ''}${d.esle} · gerçek ${goster(gercek)} · beklenen ${goster(beklenen)}${d.basamak !== undefined ? ` (basamak ${d.basamak})` : ''}`)
    }
  }

  adimlar(liste: Adim[], o: Ortam, sayac: { iddia: number }): void {
    for (const a of liste) this.adim(a, o, sayac)
  }

  adim(a: Adim, o: Ortam, sayac: { iddia: number }): void {
    const kaynak = a.kaynak ?? this.kaynak
    if ('iddia' in a) {
      this.iddia(a.iddia, o, kaynak)
      sayac.iddia++
    } else if ('ad' in a && 'ifade' in a) {
      o.set(a.ad, this.deger(a.ifade, o))
    } else if ('cagir' in a) {
      this.deger(a.cagir, o)
    } else if ('koy' in a) {
      const { hedef, yol, deger } = a.koy
      const anahtarlar = (yol as Ifade[]).map((x) => this.deger(x, o))
      const son = anahtarlar.pop()
      const kap = this.yolAl(o.get(hedef), anahtarlar)
      kap[son] = this.deger(deger, o)
    } else if ('ekle' in a) {
      ;(o.get(a.ekle.hedef) as any[]).push(this.deger(a.ekle.deger, o))
    } else if ('her' in a) {
      const h = a.her
      if ('ustunde' in h) {
        for (const x of this.deger(h.ustunde, o) as any[]) this.yerel(o, h.ad, x, () => this.adimlar(a.govde, o, sayac))
      } else {
        const b = this.deger(h.bas, o)
        const s = this.deger(h.son, o)
        for (let i = b; i < s; i++) this.yerel(o, h.ad, i, () => this.adimlar(a.govde, o, sayac))
      }
    } else if ('surece' in a) {
      const { ad, ifade } = a.surece
      for (o.set(ad, this.deger(ifade, o)); o.get(ad); o.set(ad, this.deger(ifade, o))) this.adimlar(a.govde, o, sayac)
    } else if ('eger' in a) {
      if (this.deger(a.eger, o)) this.adimlar(a.govde, o, sayac)
    } else {
      throw new Error(`bilinmeyen adım ${goster(Object.keys(a))} (${kaynak})`)
    }
  }
}

/** Bir vektörü koşar; dönen sayı geçen iddia sayısıdır (döngü içindekiler tek tek sayılır). */
export function kos(v: Vektor, kayit: Kayit): { iddia: number } {
  if (v.tur === 'iskelet') throw new Error(`${v.id} iskelettir; koşulmaz (sahibi ${v.sahip})`)
  const y = new Yorumlayici(kayit, v.kaynak)
  const sayac = { iddia: 0 }
  y.adimlar(v.adimlar, new Map(), sayac)
  if (sayac.iddia === 0) throw new Error(`${v.id}: hiç iddia koşmadı`)
  return sayac
}

/** Vektörün (döngüler açılmadan) yazılı `iddia` adımları — sayım ve iz denetimi için. */
export function yaziliIddialar(v: Vektor): Adim[] {
  const out: Adim[] = []
  const gez = (l: Adim[]) => {
    for (const a of l) {
      if ('iddia' in a) out.push(a)
      if (Array.isArray(a.govde)) gez(a.govde)
    }
  }
  gez(v.adimlar)
  return out
}
