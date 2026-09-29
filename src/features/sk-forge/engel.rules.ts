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
 *   LEGEND_LOST → TRIAL → MAX → KEYS_REQUIRED → MASTER_* → MATERIAL_REQUIRED →
 *   NO_COPY_SCROLL → NO_BOOST_SCROLL → NO_GOLD → NO_FUNDS
 * `LEGEND_LOST` (DERSLER KARAR 28 b): kaybedilmiş Satoshi's Keyboard
 * (`legend && EMBER`) deneme DEĞİLDİR — bir ad, bir anlam. İkisi de reforge
 * edilemez, ama oyuncuya ayrı kodla ve ayrı cümleyle söylenir.
 * Prototipten tek sapma: KEYS en sondan öne alındı. h.42 KARAR — KEYS bakiyesi
 * M2'de YOK (basım yalnız sıralamadan, M3), yani KEYS isteyen adım hiçbir
 * bakiyeyle atılamaz; önce Master'ı istemek imkânsız bir yol gösterirdi
 * (Standard +10 Master de KEYS ister). iOS yerel önizlemesi de bu sırada.
 *
 * ═══ MALZEME ═════════════════════════════════════════════════════════════
 * Prototipte malzeme "aynı eşya ya da Copy Scroll". M2 sözleşmesi (§4.2
 * `copy: bool`) yalnız Copy Scroll'u taşır; aynı-eşya malzemesi bu taşta YOK
 * (istemci göndermez, sunucu almaz) → `copy: false` = `MATERIAL_REQUIRED`.
 * Eksiltme değil ertelemedir: DURUM › S2-b "açık" satırında.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`).
 */

import { DEMO } from '../sk-cekirdek/sk.config'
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
  | 'KEYS_REQUIRED'
  | 'MASTER_MISSING'
  | 'MASTER_LEVEL'
  | 'MASTER_TIER'
  | 'MATERIAL_REQUIRED'
  | 'NO_COPY_SCROLL'
  | 'NO_BOOST_SCROLL'
  | 'NO_GOLD'
  | 'NO_FUNDS'

/** Bakiye engelleri vuruşta 402; kural engelleri 409 (iOS `SKOrsVurusHatasi`). */
export const BAKIYE_ENGELLERI: ReadonlySet<EngelKodu> = new Set(['NO_GOLD', 'NO_FUNDS'])

export type Engel = { kod: EngelKodu; seviye?: number; kademe?: Tier; gold?: number; usd?: number }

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

const para = (n: number) => n.toLocaleString('en-US')

/**
 * Oyuncunun okuduğu tek satır, EN + TR. Master satırlarının EN'i
 * `capProblem`le BİREBİR (test). T18: mekaniğin adı Quantum Reforge; fiil
 * "reforge". TR'de Keyboard/Master/Scroll adları çevrilmez (kanonik ad).
 */
export function engelMetni(e: Engel): { en: string; tr: string } {
  switch (e.kod) {
    case 'LEGEND_LOST':
      return {
        en: "This Satoshi's Keyboard was lost to the next keeper. A lost keyboard can’t be reforged.",
        tr: "Bu Satoshi's Keyboard sonraki koruyucuya kaybedildi. Kaybedilen Keyboard reforge edilemez.",
      }
    case 'TRIAL':
      return { en: 'Trial keyboards can’t be reforged.', tr: 'Trial Keyboard reforge edilemez.' }
    case 'MAX':
      return {
        en: 'Primal Ancient Legendary is the top of the ladder.',
        tr: 'Primal Ancient Legendary merdivenin tepesi.',
      }
    case 'KEYS_REQUIRED':
      return {
        en: 'Standard ladder complete. The next step costs KEYS, and KEYS aren’t in the game yet.',
        tr: 'Standard merdiveni tamam. Sıradaki adım KEYS ister; KEYS henüz oyunda değil.',
      }
    case 'MASTER_MISSING':
      return {
        en: 'You need a Quantum Reforge Master to reforge.',
        tr: 'Reforge için bir Quantum Reforge Master gerekir.',
      }
    case 'MASTER_LEVEL':
      return {
        en: `Your Master is at level ${e.seviye}. Reforge the Master first: no item goes above its level, so strike the Master, then the item.`,
        tr: `Master’ın seviyesi ${e.seviye}. Önce Master’ı reforge et: hiçbir eşya onun seviyesini geçemez; önce Master’a vur, sonra eşyaya.`,
      }
    case 'MASTER_TIER': {
      const t = tierName(e.kademe as Tier)
      return { en: `A ${t} keyboard needs a ${t} Master first.`, tr: `${t} Keyboard için önce ${t} Master gerekir.` }
    }
    case 'MATERIAL_REQUIRED':
      return { en: 'Every strike uses a Copy Scroll.', tr: 'Her vuruş bir Copy Scroll kullanır.' }
    case 'NO_COPY_SCROLL':
      return { en: 'No Copy Scroll left.', tr: 'Copy Scroll kalmadı.' }
    case 'NO_BOOST_SCROLL':
      return { en: 'No Boost Scroll left. Strike without one.', tr: 'Boost Scroll kalmadı. Onsuz vur.' }
    case 'NO_GOLD':
      return { en: `This step needs ${para(e.gold ?? 0)} gold.`, tr: `Bu adım ${para(e.gold ?? 0)} gold ister.` }
    case 'NO_FUNDS':
      return {
        en: `This step needs $${para(e.usd ?? 0)} in virtual dollars.`,
        tr: `Bu adım $${para(e.usd ?? 0)} sanal dolar ister.`,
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
  /** Gold tam; `usdCents` MAIN havuzu, cent (100 P1X = 1 $ ⇒ P1X = cent). */
  balances: { gold: number; usdCents: number }
  boost: boolean
  copy: boolean
}

export type Onizleme = {
  step: ForgeStep
  /** gold tam · usd CENT · keys en küçük birim (`KEY_PER_KEYS`). */
  cost: { gold: number; usd: number; keys: number }
  chanceBps: number
  engel: Engel | null
  masterOk: boolean
}

/** Prototip `previewForge`in sunucu hâli (NFT basımı M2'de yok — D8). */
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
      : c.key > 0
        ? { kod: 'KEYS_REQUIRED' }
        : (masterEngeli(g.kind, step, g.master) ??
          (!g.copy
            ? { kod: 'MATERIAL_REQUIRED' }
            : g.scrolls.copy < 1
              ? { kod: 'NO_COPY_SCROLL' }
              : g.boost && g.scrolls.boost < 1
                ? { kod: 'NO_BOOST_SCROLL' }
                : g.balances.gold < c.gold
                  ? { kod: 'NO_GOLD', gold: c.gold }
                  : g.balances.usdCents < cost.usd
                    ? { kod: 'NO_FUNDS', usd: c.usd }
                    : null))
  const engel: Engel | null = g.lost ? { kod: 'LEGEND_LOST' } : kural
  return { step, cost, chanceBps: chance, engel, masterOk }
}
