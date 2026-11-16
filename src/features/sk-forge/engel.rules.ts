/**
 * Quantum Reforge (SK motoru) — önizleme ve engel KODLARI, saf (M2 · S2-b, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §4.2. Matematik `sk-klavye/forge.rules.ts`te (prototipten
 * AYNEN); burası prototipin `store/forgeRules.ts` › `previewForge` denetimini
 * sunucunun diline çevirir: cümle yerine KOD (iOS `SKOrsEngelMetni` kodla
 * kendi kataloğundan okur) + EN/TR metin (katalogda anahtar yoksa, ya da
 * başka istemci için).
 *
 * ═══ SIRA (ilk tutan engel döner) ════════════════════════════════════════
 *   LEGEND_LOST → TRIAL → MAX → MASTER_* → MATERIAL_REQUIRED →
 *   MATERIAL_NOT_IDENTICAL → MATERIAL_IN_USE → NO_COPY_SCROLL →
 *   NO_BOOST_SCROLL → NO_GOLD → NO_FUNDS → NO_KEYS
 * `LEGEND_LOST` (DERSLER KARAR 28 b): kaybedilmiş Satoshi's Keyboard
 * (`legend && EMBER`) deneme DEĞİLDİR — bir ad, bir anlam. İkisi de reforge
 * edilemez, ama oyuncuya ayrı kodla ve ayrı cümleyle söylenir.
 *
 * ═══ KEYS (S2-k, 2026-10-02) ═════════════════════════════════════════════
 * M2'de KEYS bakiyesi yoktu (h.42: basım yalnız sıralamadan, M3) ve Standard
 * +10'dan sonraki her adım `KEYS_REQUIRED` ile kapalıydı — o kod bu yüzden
 * en öndeydi. M3 S3-A KEYS defterini kurdu (`SkWallet.keyUnits`,
 * `EconomyMutation.deltaKeyUnits`); KEYS artık gerçek bir bakiyedir ve
 * prototipin sırasına döner: KEYS bakiyesi gold ve sanal $'dan SONRA sorulur
 * (prototip `previewForge`). Kod `NO_KEYS` (ekonomi geçidinin ve efsanenin
 * kodu — bir ad, bir anlam); bakiye engeli ama 409 (geçit `NO_KEYS` 409'dur).
 * KEYS yalnız kesimdeki sıralama ödülünden basılır, satın alınamaz
 * (h.42; `KEYS_FORBIDDEN_SOURCES`). Cümle adımın bedelini, oyuncunun
 * bakiyesini ve KEYS'in tek kaynağını söyler.
 * DERSLER KARAR 55 (f), 2026-10-02: kaynak satırı İKİ hâllidir ve
 * `keysEarnable`dan okunur (`sk-kesim/kesim.kaynak` › `keysKazanilir`, async,
 * sahibi `sk-craft-kulvar`: KEYS ödeyen bir kulvar açık mı). Eski metin "kesimin açık mı olduğu
 * söylenmez" diyordu — bir bayrağı tahmin etmekten kaçınmak için; yüklem
 * tahmin değil, kesimin kendi açık-kulvar kaydıdır (açık olmayan kulvarı kesim
 * hesaplamaz). Yüklem yanlışken adımın bedeli YİNE gösterilir (adım eşyanın
 * merdiveni; gizlemek eksiltme olur), kaynak satırı "Craft sıralaması henüz
 * KEYS ödemiyor" der. Aynı satır KEYS harcayan her yüzeyde (forge, paket,
 * cüzdan) `keysKaynakSatiri`ndan gelir (rol kuralı).
 * `KEYS_REQUIRED` artık üretilmez (iOS kataloğunda kalan anahtar zararsız).
 *
 * ═══ MALZEME (S2-k) ══════════════════════════════════════════════════════
 * Prototipte malzeme "aynı eşya ya da Copy Scroll" (`material: 'copy' | <id>`).
 * `copy: true` = Copy Scroll. `copy: false` + `materialId` = aynı eşya:
 * aynı oyuncunun BAŞKA bir kalıcı (deneme değil, ACTIVE, efsane değil)
 * KLAVYESİ, aynı kademe, aynı + (prototip `copies`: yalnız klavye; Master'a
 * yalnız Copy Scroll). Açık pozisyon taşıyan kopya harcanamaz (prototip).
 * `copy: false` ve kopya yok = `MATERIAL_REQUIRED`.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`).
 */

import { DEMO, KEY_PER_KEYS } from '../sk-cekirdek/sk.config'
import { P1X_PER_DOLAR, sanalDolarMetni, type ParaDili } from '../sk-cekirdek/para.rules'
import { AYRAC, grupla, sayiMetni, type SayiDili } from '../sk-cekirdek/sayi.rules'
import {
  calibrateKeysFirst,
  capProblem,
  chanceBps,
  globalLevel,
  nextStep,
  stepCost,
  type ForgeItemKind,
  type ForgeParams,
  type ForgeStep,
  type Forgeable,
} from '../sk-klavye/forge.rules'
import { TIERS, tierName, type Tier } from '../sk-klavye/keyboard.rules'

const f = DEMO.forge

/** Prototip `config/forge.ts` › `FORGE_PARAMS` — birebir. */
export const FORGE_PARAMS: ForgeParams = {
  keysFirst: calibrateKeysFirst(f.targetDaysToPal, f.topTwoDailyKeys, f.keysRatio),
  keysRatio: f.keysRatio,
  goldBase: f.goldBase,
  usdBase: f.usdBase,
  growth: f.growth,
  chanceBps: f.chanceBps,
  transformChanceBps: f.transformChanceBps,
}

export type EngelKodu =
  | 'LEGEND_LOST'
  | 'TRIAL'
  | 'MAX'
  | 'MASTER_MISSING'
  | 'MASTER_LEVEL'
  | 'MASTER_TIER'
  | 'MATERIAL_REQUIRED'
  | 'MATERIAL_NOT_IDENTICAL'
  | 'MATERIAL_IN_USE'
  | 'NO_COPY_SCROLL'
  | 'NO_BOOST_SCROLL'
  | 'NO_GOLD'
  | 'NO_FUNDS'
  | 'NO_KEYS'

/** Bakiye engelleri vuruşta 402; kural engelleri 409 (iOS `SKOrsVurusHatasi`). */
export const BAKIYE_ENGELLERI: ReadonlySet<EngelKodu> = new Set(['NO_GOLD', 'NO_FUNDS'])

export type Engel = {
  kod: EngelKodu
  seviye?: number
  kademe?: Tier
  gold?: number
  usd?: number
  /** `NO_KEYS`: adımın bedeli ve oyuncunun bakiyesi (keyUnits). */
  keys?: number
  haveKeys?: number
  /** `NO_KEYS`: KEYS ödeyen bir kulvar açık mı (KARAR 55 f; kaynak satırının hâli). */
  keysEarnable?: boolean
}

/** 4 sabit hane: 1 KEYS = 1e8 keyUnits → 0,0001 KEYS = 1e4 keyUnits. */
const KEYS_ADIMI = KEY_PER_KEYS / 10_000

/**
 * Server'ın TEK KEYS biçimleyicisi (DERSLER KARAR 79; KARAR 52 i): keyUnits →
 * EN "1,120.4900 KEYS" · TR "1.120,4900 KEYS". Hane parametresi YOK — 4 sabit.
 * Yuvarlama iOS `SKKeysBicim.metin` ile bayt bayt: tam sayıyla 0,0001 KEYS'e,
 * yarım sıfırdan uzağa (kayan nokta `toFixed` 15.000 keyUnits'i 0,0001'e
 * indiriyordu, iOS 0,0002); sıfıra yuvarlanan negatif işaretsiz.
 */
export function keysMetni(keyUnits: number, dil: SayiDili): string {
  if (!Number.isFinite(keyUnits)) return '— KEYS'
  const m = Math.abs(Math.trunc(keyUnits))
  const n = m + KEYS_ADIMI / 2
  const onBinde = (n - (n % KEYS_ADIMI)) / KEYS_ADIMI // tam sayı bölmesi (`%` kesin)
  const tam = (onBinde - (onBinde % 10_000)) / 10_000
  const kesir = String(onBinde % 10_000).padStart(4, '0')
  const isaret = keyUnits < 0 && onBinde !== 0 ? '-' : ''
  const { binlik, ondalik } = AYRAC[dil]
  return `${isaret}${grupla(tam, binlik)}${ondalik}${kesir} KEYS`
}

/**
 * KEYS'in kaynağını söyleyen TEK satır (DERSLER KARAR 55 e–f; rol kuralı: KEYS
 * harcayan her yüzeyde aynı). `keysEarnable` = `keysKazanilir()`.
 * TR: KARAR 23 bağımsız TR denetimini bekler (yazan onaylamaz).
 */
export function keysKaynakSatiri(keysEarnable: boolean): { en: string; tr: string } {
  return keysEarnable
    ? {
        en: "KEYS are earned only from Ranked ranking at the daily cutoff; they can't be bought.",
        tr: 'KEYS yalnız Ranked sıralamasından, günlük kesimde kazanılır; satın alınamaz.',
      }
    : {
        en: "Ranked ranking doesn't pay KEYS yet; KEYS can't be bought.",
        tr: 'Ranked sıralaması henüz KEYS ödemiyor; KEYS satın alınamaz.',
      }
}

/**
 * Vuruş öncesi beyan (prototip `Recipe.tsx` alt satırı) — kotasyonun alanı,
 * her önizlemede aynı; TR'si ⓘ `forge.recipe`in terimleriyle.
 */
export const KAYIP_BEYANI = {
  en: 'On failure the item never burns. Materials are used up, costs are spent.',
  tr: 'Başarısızlıkta eşya asla yanmaz. Malzemeler tüketilir, bedeller harcanır.',
} as const

const tierIndex = (t: Tier) => TIERS.findIndex((x) => x.id === t)

/**
 * `capProblem`in KODU. Mantık `capProblem`le aynı; eşitlik nöbeti
 * `tests/sk/forge.test.ts` (her adım × her Master için null ⇔ null, metin ⇔ metin).
 */
export function masterEngeli(kind: ForgeItemKind, step: ForgeStep, master: Forgeable | null): Engel | null {
  if (kind === 'master' || step.type === 'max') return null
  if (!master) return { kod: 'MASTER_MISSING' }
  if (step.type === 'level' && globalLevel(step.to) > globalLevel(master)) {
    return { kod: 'MASTER_LEVEL', seviye: globalLevel(master) }
  }
  if (step.type === 'transform' && tierIndex(master.tier) < tierIndex(step.to.tier)) {
    return { kod: 'MASTER_TIER', kademe: step.to.tier }
  }
  return null
}

/** Gold adedi (KARAR 52 i): EN `1,000` · TR `1.000`; kesir varsa en çok 3 hane (eski `toLocaleString` şekli). */
const para = (n: number, dil: SayiDili) => sayiMetni(n, dil, { min: 0, max: 3 })

/** Sanal $ bedeli (KARAR 52): $ → cent, her dil kendi kuralıyla, iki hane. */
const dolar = (usd: number, dil: ParaDili) => sanalDolarMetni(Math.round(usd * P1X_PER_DOLAR), dil)

/**
 * Oyuncunun okuduğu tek satır, EN + TR. Master satırlarının EN'i
 * `capProblem`le BİREBİR (test). T18: mekaniğin adı Quantum Reforge; fiil
 * "reforge". TR'de Master/Scroll adları çevrilmez (kanonik ad); eşya TR'de
 * klavye, "Deneme klavyeleri" (KARAR 57 d); Satoshi's Keyboard kalır.
 * MASTER_TIER cümlesi de klavye der ("Paragon klavye için…"): EN cins isim
 * ("A Paragon keyboard"), eşya adı olarak basılmaz — RC-I9 istisnası bu satır
 * için kalktı (Blok 140 denetimi SOR-2, Blok 146).
 */
export function engelMetni(e: Engel): { en: string; tr: string } {
  switch (e.kod) {
    case 'LEGEND_LOST':
      // EN = i18n `ors:engel.kayip` / `ors:engel.trial` bayt bayt (düz kesme; Blok 146, denetim Not-3).
      return {
        en: "This Satoshi's Keyboard was lost to the next keeper. A lost keyboard can't be reforged.",
        tr: "Bu Satoshi's Keyboard sonraki koruyucuya kaybedildi. Kaybedilen klavye reforge edilemez.",
      }
    case 'TRIAL':
      return { en: "Trial keyboards can't be reforged.", tr: 'Deneme klavyeleri reforge edilemez.' }
    case 'MAX':
      return {
        en: 'Primal Ancient Legendary is the top of the ladder.',
        tr: 'Primal Ancient Legendary merdivenin tepesi.',
      }
    case 'MASTER_MISSING':
      return {
        en: 'You need a Quantum Reforge Master to reforge.',
        tr: 'Reforge için bir Quantum Reforge Master gerekir.',
      }
    case 'MASTER_LEVEL':
      return {
        en: `Your Master is at level ${e.seviye}. Reforge the Master first: no item goes above its level, so strike the Master, then the item.`,
        tr: `Master'ın seviyesi ${e.seviye}. Önce Master'ı reforge et: hiçbir eşya onun seviyesini geçemez; önce Master'a vur, sonra eşyaya.`,
      }
    case 'MASTER_TIER': {
      const t = tierName(e.kademe as Tier)
      return { en: `A ${t} keyboard needs a ${t} Master first.`, tr: `${t} klavye için önce ${t} Master gerekir.` }
    }
    case 'MATERIAL_REQUIRED':
      return {
        en: 'Every strike needs an identical item or a Copy Scroll.',
        tr: 'Her vuruş özdeş bir eşya ya da bir Copy Scroll ister.',
      }
    case 'MATERIAL_NOT_IDENTICAL':
      return { en: "That item isn't an identical copy.", tr: 'O eşya özdeş bir kopya değil.' }
    case 'MATERIAL_IN_USE':
      return { en: 'That copy carries an open position.', tr: 'O kopyada açık bir pozisyon var.' }
    // DERSLER KARAR 83: eksik + kaynak (KARAR 55 e kalıbı); tek kaynak bu fonksiyon —
    // i18n `ors:engel.copyyok/boostyok` (iOS yedek kataloğu) bununla bayt bayt aynı.
    case 'NO_COPY_SCROLL':
      return { en: 'No Copy Scroll left. Open a Scroll Pack.', tr: 'Copy Scroll kalmadı. Bir Scroll paketi aç.' }
    case 'NO_BOOST_SCROLL':
      return { en: 'No Boost Scroll left. Strike without one or open a Scroll Pack.', tr: 'Boost Scroll kalmadı. Onsuz vur ya da bir Scroll paketi aç.' }
    case 'NO_GOLD':
      return { en: `This step needs ${para(e.gold ?? 0, 'en')} gold.`, tr: `Bu adım ${para(e.gold ?? 0, 'tr')} gold ister.` }
    case 'NO_FUNDS':
      return {
        // KARAR 52 (g): TR'de birim bir kez — "sanal $X", "$X sanal dolar" değil.
        en: `This step needs ${dolar(e.usd ?? 0, 'en')} in virtual dollars.`,
        tr: `Bu adım sanal ${dolar(e.usd ?? 0, 'tr')} ister.`,
      }
    case 'NO_KEYS': {
      // KEYS'in tek kaynağı (h.42): kesimdeki Craft sıralama ödülü (Ranked kulvarları, haftalık,
      // aylık — `sk-kesim/kesim.rules.ts` `tip: 'keys'`); satın alınamaz. Kaynak satırı KARAR 55 (f).
      const k = (u: number | undefined, dil: SayiDili) => keysMetni(u ?? 0, dil)
      const kaynak = keysKaynakSatiri(e.keysEarnable === true)
      return {
        en: `This step needs ${k(e.keys, 'en')}. You have ${k(e.haveKeys, 'en')}. ${kaynak.en}`,
        tr: `Bu adım ${k(e.keys, 'tr')} ister. Sende ${k(e.haveKeys, 'tr')} var. ${kaynak.tr}`,
      }
    }
  }
}

export type OnizlemeGirdisi = {
  kind: ForgeItemKind
  item: Forgeable
  /** Kaybedilmiş Satoshi's Keyboard (`legend && EMBER`, KARAR 28). */
  lost: boolean
  /** Trial klavye ya da süresi bitmiş deneme (`!legend && EMBER`). */
  trial: boolean
  /** Oyuncunun en yüksek (etkin, trial olmayan) Master'ı; yoksa null. */
  master: Forgeable | null
  scrolls: { copy: number; boost: number }
  /**
   * Gold tam; `usdCents` MAIN havuzu, cent (100 P1X = 1 $ ⇒ P1X = cent);
   * `keyUnits` `SkWallet.keyUnits` (1 KEYS = `KEY_PER_KEYS`).
   */
  balances: { gold: number; usdCents: number; keyUnits: bigint }
  /** KARAR 55 (f): `keysKazanilir()` — saf dosya yüklemi okumaz, çağıran verir. */
  keysEarnable: boolean
  boost: boolean
  /** true = Copy Scroll; false = aynı eşya (`malzeme`). */
  copy: boolean
  /**
   * `copy: false` iken seçilen kopya: null = seçilmedi/bulunamadı ·
   * `ozdes` aynı kademe + aynı + ve harcanabilir · `acikPozisyon` üstünde
   * açık pozisyon var. `copy: true` iken bakılmaz.
   */
  malzeme: { ozdes: boolean; acikPozisyon: boolean } | null
}

export type Onizleme = {
  step: ForgeStep
  /** gold tam · usd CENT · keys en küçük birim (`KEY_PER_KEYS`). */
  cost: { gold: number; usd: number; keys: number }
  chanceBps: number
  engel: Engel | null
  masterOk: boolean
}

/** Malzeme engeli (yalnız kural; bakiye değil). */
function malzemeEngeli(g: OnizlemeGirdisi): Engel | null {
  if (g.copy) return g.scrolls.copy < 1 ? { kod: 'NO_COPY_SCROLL' } : null
  if (!g.malzeme) return { kod: 'MATERIAL_REQUIRED' }
  if (!g.malzeme.ozdes) return { kod: 'MATERIAL_NOT_IDENTICAL' }
  if (g.malzeme.acikPozisyon) return { kod: 'MATERIAL_IN_USE' }
  return null
}

/**
 * Prototip `previewForge`in sunucu hâli. Core NFT basımı (prototipin Paragon
 * dönüşümündeki H2O satırı) ÇİZİLMEZ — M2 §9 D8; dönüşüm yalnız kademeyi değiştirir.
 */
export function onizle(g: OnizlemeGirdisi): Onizleme {
  const step = nextStep(g.item)
  const c = stepCost(step, FORGE_PARAMS)
  const cost = { gold: c.gold, usd: c.usd * 100, keys: c.key }
  const chance = chanceBps(step, FORGE_PARAMS, g.boost)
  const masterOk = capProblem(g.kind, step, g.master) === null
  const kural: Engel | null = g.trial
    ? { kod: 'TRIAL' }
    : step.type === 'max'
      ? { kod: 'MAX' }
      : (masterEngeli(g.kind, step, g.master) ??
        malzemeEngeli(g) ??
        (g.boost && g.scrolls.boost < 1
          ? { kod: 'NO_BOOST_SCROLL' }
          : g.balances.gold < c.gold
            ? { kod: 'NO_GOLD', gold: c.gold }
            : g.balances.usdCents < cost.usd
              ? { kod: 'NO_FUNDS', usd: c.usd }
              : g.balances.keyUnits < BigInt(c.key)
                ? { kod: 'NO_KEYS', keys: c.key, haveKeys: Number(g.balances.keyUnits), keysEarnable: g.keysEarnable }
                : null))
  const engel: Engel | null = g.lost ? { kod: 'LEGEND_LOST' } : kural
  return { step, cost, chanceBps: chance, engel, masterOk }
}
