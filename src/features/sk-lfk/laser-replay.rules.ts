/**
 * LASER replay — sunucu koşuyu tohumdan YENİDEN OYNAR (M4 · S5-a, 2026-09-29)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `M4-MIMARI-NOTU.md` §4.1 (`POST /sk/lfk/laser/finish`) · §9 D2
 * ("skoru hiçbir oyunda istemci vermez; LASER tam replay"). Kural kaynağı
 * `sk-arena/lfa.rules.ts` (prototip `lfa.ts` AYNEN) — burada yalnız okunur.
 * Oyun döngüsü prototip `src/screens/lfa/ReflexGame.tsx` (hit 168-201 ·
 * spawn 203-222 · fade 224-234 · breakCombo 125-142 · rollForDrop 144-166 ·
 * activate 266-284 · press 286-301 · start 320-356 · loop 364-381) ile
 * birebir aynı adımlardır; TEK fark zamandır:
 *
 *  ⏱ SÜREKLİ ZAMAN. Prototip olayları kare anında işler (`t >= nextSpawnAt`
 *    ilk karede doğar). Sunucu kare bilmez; o yüzden her olay KENDİ anında
 *    olur: hedef tam `nextSpawnAt`te (ya da yer açıldığı an) doğar, tam
 *    `bornAt + life`ta söner, combo tam `windowEnd`de kırılır. İstemci (I5-a)
 *    doğum anını KARE anından değil bu çizelgeden alır; ekranda bir sonraki
 *    karede çizer. Aynı anda birden çok olay: önce söner, sonra combo kırılır,
 *    sonra doğar (prototip döngü sırası 372-374); defter olayı o anın
 *    iç olaylarından SONRA işlenir (sönme sınırı `t - bornAt >= life`).
 *
 * Defter (istemcinin yolladığı, `SkLfkRun.hitsJson` aynen):
 *   hits   [{ i, tMs }]  — `i` = hedefin doğum sırası (targetCode(seed, i, …))
 *   misses [tMs]         — YANLIŞ TUŞ basışları (prototip `wrong`). Sönen
 *                          hedefler (prototip `misses`) SUNUCUDA sayılır.
 *   powers [{ itemId, tMs }] — 1/2/3 tuşlarıyla ateşlenen eşya güçleri
 *   endedMs              — istemcinin koşuyu bitirdiği an
 * Zamanlar koşu başından ms (koşu `start` sonrası geri sayımın bittiği an).
 *
 * VOID nedenleri (ödül yok, kayıt kalır — 422 `LASER_REPLAY_MISMATCH`):
 *   DEAD_TARGET   — vuruş o an yanmayan hedefe (sönmüş, doğmamış, zaten vurulmuş)
 *   PAST_CLOCK    — defter olayı `runMs`te ya da sonrasında · `endedMs > runMs + 500`
 *   WALL_CLOCK    — defter sunucunun ölçtüğü süreden uzun (`+ CLOCK_SLACK_MS`)
 *   UNKNOWN_POWER — güç, koşu başında takılı olmayan bir eşyadan
 *   BAD_LEDGER    — sayı değil / negatif zaman / `endedMs` son olaydan önce
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 *   (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */
import {
  LFA_BASE_BY_ID,
  REFLEX,
  comboWindowMs,
  gradeOf,
  hitPoints,
  loadoutEffects,
  maxTargetsAt,
  reflexQuality,
  rollDrop,
  runGold,
  targetCode,
  targetLifeMs,
  type LfaDrop,
  type LfaEffects,
  type LfaGrade,
  type LfaItemStats,
} from '../sk-arena/lfa.rules'
import { seedHash } from '../sk-cekirdek/hash.rules'

/** İlk hedef koşu başından bu kadar sonra doğar (prototip `ReflexGame.tsx:331` `nextSpawnAt: t + 250`). */
export const LASER_FIRST_SPAWN_MS = 250
/** `endedMs` en çok `runMs + 500` (not §4.1). */
export const LASER_END_SLACK_MS = 500
/** Defter süresi sunucunun ölçtüğü `finish − start` süresini en çok bu kadar aşabilir (saat kayması). */
export const LASER_CLOCK_SLACK_MS = 2_000
/** Açık koşu bu kadar içinde bitmezse VOID (not §4.5 "koşu 10 dk içinde bitmezse VOID"). */
export const LASER_RUN_TTL_MS = 10 * 60_000
/** Defter boyutu sınırları (45 s'de 150 ms aralıkla en çok ~300 hedef doğar). */
export const LASER_LEDGER_LIMITS = { hits: 400, misses: 2_000, powers: 3 } as const

export type LaserHit = { i: number; tMs: number }
export type LaserPower = { itemId: string; tMs: number }
export type LaserLedger = { hits: LaserHit[]; misses: number[]; powers?: LaserPower[]; endedMs: number }
export type LaserLoadoutItem = LfaItemStats & { id: string }

export type LaserVoidReason = 'DEAD_TARGET' | 'PAST_CLOCK' | 'WALL_CLOCK' | 'UNKNOWN_POWER' | 'BAD_LEDGER'

export type LaserReplayOk = {
  ok: true
  points: number
  hits: number
  /** Sönen hedefler (sunucu sayar). */
  misses: number
  /** Yanlış tuşlar (defterden). */
  wrong: number
  maxCombo: number
  avgReactionRatio: number
  quality: number
  grade: LfaGrade
  /** Koşu sonu gold'u (`runGold`, vuruş yoksa 0) — kesirli olabilir; tamsayıya ödeyen servis yuvarlar. */
  runGold: number
  /** Drop'lardan düşen gold toplamı. */
  pouchGold: number
  /** runGold + pouchGold */
  gold: number
  /** Atılan her drop zarı sırayla (en çok `REFLEX.maxRolls`), `none` dâhil. */
  drops: LfaDrop[]
  /** Hedef sayısı (doğan). */
  spawned: number
  effects: LfaEffects
}
export type LaserReplayVoid = { ok: false; reason: LaserVoidReason; atMs: number | null; detail: string }
export type LaserReplay = LaserReplayOk | LaserReplayVoid

export type LaserReplayArgs = {
  /** Sunucunun `start`ta verdiği koşu tohumu (prototip `worldSeed` rolü). */
  seed: string
  runId: string
  ledger: LaserLedger
  /** Koşu BAŞINDA takılı eşyalar (anlık görüntü). */
  loadout?: readonly LaserLoadoutItem[]
  /** Hesabın hiç LFK eşyası yoksa ilk drop kesin eşyadır (prototip `firstDropDone`). */
  forceFirstItem?: boolean
  /** Sunucunun ölçtüğü `finish − start` (ms); verilmezse duvar saati denetimi yapılmaz (saf vektörler). */
  serverElapsedMs?: number | null
}

/** Hedef tohumu: prototip `seedHash(`${worldSeed}:${id}`)` (`ReflexGame.tsx:328`). */
export function laserTargetSeed(seed: string, runId: string): number {
  return seedHash(`${seed}:${runId}`)
}

type Target = { index: number; code: string; bornAt: number; life: number }

type Run = {
  now: number
  targets: Target[]
  nextSpawnAt: number
  spawnIndex: number
  combo: number
  maxCombo: number
  windowMax: number
  windowEnd: number
  score: number
  hits: number
  misses: number
  wrong: number
  reactionSum: number
  rolls: number
  drops: LfaDrop[]
  pouchGold: number
  dropTier: number
  slowUntil: number
  overcharge: number
  lucky: boolean
  shield: boolean
  used: Set<string>
  forceItem: boolean
}

const gecersiz = (reason: LaserVoidReason, atMs: number | null, detail: string): LaserReplayVoid => ({ ok: false, reason, atMs, detail })
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

type Olay = { tMs: number; sira: number; kind: 'power'; itemId: string } | { tMs: number; sira: number; kind: 'hit'; i: number } | { tMs: number; sira: number; kind: 'wrong' }
/** Aynı ms'deki defter olaylarının sırası: güç, vuruş, yanlış tuş; sonra defterdeki sıra. */
const TUR_SIRASI = { power: 0, hit: 1, wrong: 2 } as const

/** Defteri tek zaman çizgisine dizer; biçim hatasında VOID. */
function olaylar(l: LaserLedger): Olay[] | LaserReplayVoid {
  if (!l || !Array.isArray(l.hits) || !Array.isArray(l.misses) || (l.powers !== undefined && !Array.isArray(l.powers)) || !sayiMi(l.endedMs)) {
    return gecersiz('BAD_LEDGER', null, 'ledger shape')
  }
  const out: Olay[] = []
  let sira = 0
  for (const p of l.powers ?? []) {
    if (!p || typeof p.itemId !== 'string' || !sayiMi(p.tMs) || p.tMs < 0) return gecersiz('BAD_LEDGER', null, 'power entry')
    out.push({ tMs: p.tMs, sira: sira++, kind: 'power', itemId: p.itemId })
  }
  for (const h of l.hits) {
    if (!h || !Number.isInteger(h.i) || h.i < 0 || !sayiMi(h.tMs) || h.tMs < 0) return gecersiz('BAD_LEDGER', null, 'hit entry')
    out.push({ tMs: h.tMs, sira: sira++, kind: 'hit', i: h.i })
  }
  for (const m of l.misses) {
    if (!sayiMi(m) || m < 0) return gecersiz('BAD_LEDGER', null, 'miss entry')
    out.push({ tMs: m, sira: sira++, kind: 'wrong' })
  }
  out.sort((a, b) => a.tMs - b.tMs || TUR_SIRASI[a.kind] - TUR_SIRASI[b.kind] || a.sira - b.sira)
  return out
}

/**
 * LASER koşusunu defterden yeniden oynar. Skor, not, gold ve drop'lar
 * YALNIZ buradan çıkar; istemcinin gösterdiği sayı önizlemedir (not §4.6).
 */
export function replayLaser(args: LaserReplayArgs): LaserReplay {
  const { ledger } = args
  const liste = olaylar(ledger)
  if (!Array.isArray(liste)) return liste
  const sonOlay = liste.length ? liste[liste.length - 1]!.tMs : 0
  if (ledger.endedMs < sonOlay) return gecersiz('BAD_LEDGER', ledger.endedMs, 'endedMs before the last ledger event')
  const tasan = liste.find((o) => o.tMs >= REFLEX.runMs)
  if (tasan) return gecersiz('PAST_CLOCK', tasan.tMs, `ledger event at or after runMs ${REFLEX.runMs}`)
  if (ledger.endedMs > REFLEX.runMs + LASER_END_SLACK_MS) return gecersiz('PAST_CLOCK', ledger.endedMs, `endedMs past runMs + ${LASER_END_SLACK_MS}`)
  if (args.serverElapsedMs != null && ledger.endedMs > args.serverElapsedMs + LASER_CLOCK_SLACK_MS) {
    return gecersiz('WALL_CLOCK', ledger.endedMs, `ledger longer than the server clock (${Math.round(args.serverElapsedMs)} ms + ${LASER_CLOCK_SLACK_MS})`)
  }

  const loadout = args.loadout ?? []
  const effects = loadoutEffects(loadout)
  const tohum = laserTargetSeed(args.seed, args.runId)
  const r: Run = {
    now: 0,
    targets: [],
    nextSpawnAt: LASER_FIRST_SPAWN_MS,
    spawnIndex: 0,
    combo: 0,
    maxCombo: 0,
    windowMax: comboWindowMs(0, effects.windowMs),
    windowEnd: 0,
    score: 0,
    hits: 0,
    misses: 0,
    wrong: 0,
    reactionSum: 0,
    rolls: 0,
    drops: [],
    pouchGold: 0,
    dropTier: 0,
    slowUntil: 0,
    overcharge: 0,
    lucky: false,
    shield: false,
    used: new Set(),
    forceItem: args.forceFirstItem === true,
  }

  // ── iç olaylar (prototip döngüsü, sürekli zamanda) ────────────────────────
  const breakCombo = (t: number) => {
    if (r.combo === 0) return
    if (r.shield) {
      r.shield = false
      r.windowEnd = t + r.windowMax
      return
    }
    r.combo = 0
    r.windowMax = comboWindowMs(0, effects.windowMs)
  }
  const spawn = (t: number) => {
    const code = targetCode(tohum, r.spawnIndex, r.targets.map((x) => x.code))
    const life = targetLifeMs(t, effects.lifePct) * (t < r.slowUntil ? 2 : 1)
    r.targets.push({ index: r.spawnIndex, code, bornAt: t, life })
    r.spawnIndex += 1
    r.nextSpawnAt = t + REFLEX.gapMs
  }
  const fade = (tg: Target) => {
    r.targets = r.targets.filter((x) => x !== tg)
    r.misses += 1
    r.windowEnd -= REFLEX.missPenaltyMs
  }
  /** Bir sonraki doğum anı: `nextSpawnAt`ten sonra yer olan ilk an (yer ancak vuruş/sönme ya da kademe sınırıyla açılır). */
  const dogumAni = (): number => {
    const c = Math.max(r.nextSpawnAt, r.now)
    if (r.targets.length < maxTargetsAt(c)) return c
    for (const b of [REFLEX.runMs / 3, (2 * REFLEX.runMs) / 3]) if (b > c && r.targets.length < maxTargetsAt(b)) return b
    return Infinity
  }
  /** `sinir`e kadar (dâhil ya da hariç) bütün iç olayları sırayla işler; `runMs` ve sonrası işlenmez. */
  const ilerle = (sinir: number, dahil: boolean) => {
    for (;;) {
      let sonme: Target | null = null
      for (const tg of r.targets) if (!sonme || tg.bornAt + tg.life < sonme.bornAt + sonme.life) sonme = tg
      const tSonme = sonme ? sonme.bornAt + sonme.life : Infinity
      const tKirilma = r.combo > 0 ? Math.max(r.windowEnd, r.now) : Infinity
      const tDogum = dogumAni()
      const t = Math.min(tSonme, tKirilma, tDogum)
      if (t >= REFLEX.runMs || (dahil ? t > sinir : t >= sinir)) return
      r.now = t
      if (t === tSonme) fade(sonme!)
      else if (t === tKirilma) breakCombo(t)
      else spawn(t)
    }
  }

  // ── defter olayları ──────────────────────────────────────────────────────
  const rollForDrop = () => {
    const drop = rollDrop({
      seed: args.seed,
      runId: args.runId,
      index: r.rolls++,
      combo: r.combo,
      bonusPct: effects.dropPct + (r.lucky ? 100 : 0),
      force: r.forceItem ? 'item' : null,
    })
    r.lucky = false
    r.drops.push(drop)
    if (drop.kind === 'gold') r.pouchGold += drop.gold
    else if (drop.kind === 'item') r.forceItem = false
  }
  const hit = (tg: Target, t: number) => {
    r.targets = r.targets.filter((x) => x !== tg)
    const reaction = t - tg.bornAt
    r.combo += r.overcharge > 0 ? 2 : 1
    if (r.overcharge > 0) r.overcharge -= 1
    r.maxCombo = Math.max(r.maxCombo, r.combo)
    r.hits += 1
    r.reactionSum += Math.min(1, reaction / tg.life)
    r.score += hitPoints(r.combo, reaction, tg.life, effects.pointsPct)
    r.windowMax = comboWindowMs(r.combo, effects.windowMs)
    r.windowEnd = t + r.windowMax / (1 - effects.drainPct / 100)
    const tier = Math.floor(r.combo / REFLEX.dropEvery)
    if (tier > r.dropTier) {
      r.dropTier = tier
      if (r.rolls < REFLEX.maxRolls) rollForDrop()
    }
  }

  for (const o of liste) {
    ilerle(o.tMs, true)
    r.now = Math.max(r.now, o.tMs)
    if (o.kind === 'power') {
      const it = loadout.find((x) => x.id === o.itemId)
      if (!it) return gecersiz('UNKNOWN_POWER', o.tMs, `item ${o.itemId} was not in the run's loadout`)
      if (r.used.has(it.id)) continue // prototip `activate`: ikinci ateş yok sayılır
      const active = LFA_BASE_BY_ID[it.baseId].active
      if (active.id === 'lock-on') continue // yalnız odak seansında çalışır; harcanmaz
      r.used.add(it.id)
      if (active.id === 'slow-glow') r.slowUntil = o.tMs + active.durationMs
      else if (active.id === 'overcharge') r.overcharge = 8
      else if (active.id === 'lucky-strike') r.lucky = true
      else r.shield = true
    } else if (o.kind === 'hit') {
      const tg = r.targets.find((x) => x.index === o.i)
      if (!tg) {
        const neden = o.i >= r.spawnIndex ? 'not lit yet' : 'already faded or hit'
        return gecersiz('DEAD_TARGET', o.tMs, `target ${o.i} ${neden}`)
      }
      hit(tg, o.tMs)
    } else {
      r.wrong += 1
      breakCombo(o.tMs)
    }
  }
  ilerle(REFLEX.runMs, false)

  const avgReactionRatio = r.hits > 0 ? r.reactionSum / r.hits : 1
  const quality = reflexQuality({ maxCombo: r.maxCombo, hits: r.hits, misses: r.misses, wrong: r.wrong, avgReactionRatio })
  const grade = gradeOf(quality)
  const endGold = r.hits > 0 ? runGold(grade, effects.goldPct) : 0
  return {
    ok: true,
    points: r.score,
    hits: r.hits,
    misses: r.misses,
    wrong: r.wrong,
    maxCombo: r.maxCombo,
    avgReactionRatio,
    quality,
    grade,
    runGold: endGold,
    pouchGold: r.pouchGold,
    gold: Math.round((endGold + r.pouchGold) * 100) / 100,
    drops: r.drops,
    spawned: r.spawnIndex,
    effects,
  }
}

/**
 * Temiz bir oyuncunun defteri: `n` hedefi doğdukları andan `reactionMs` sonra
 * vurur (vektörler ve testler için). Yalnız TEK HEDEF evresini (`runMs / 3`
 * öncesi, `maxTargetsAt = 1`) üretir: orada doğum anı kapalı biçimdedir
 * (`max(önceki doğum + gapMs, önceki vuruş)`); sonrası `replayLaser`ın işidir.
 * Döner: defter + her vuruşun doğum anı ve ömrü (puanı dışarıdan hesaplamak için).
 */
export function laserCleanLedger(n: number, reactionMs: number, loadout: readonly LaserLoadoutItem[] = []): { ledger: LaserLedger; born: number[]; life: number[] } {
  const effects = loadoutEffects(loadout)
  const born: number[] = []
  const life: number[] = []
  const hits: LaserHit[] = []
  let next = LASER_FIRST_SPAWN_MS
  let t = 0
  for (let i = 0; i < n; i++) {
    const b = Math.max(next, t)
    const l = targetLifeMs(b, effects.lifePct)
    if (reactionMs >= l || maxTargetsAt(b) > 1 || b + reactionMs >= REFLEX.runMs / 3) break
    born.push(b)
    life.push(l)
    t = b + reactionMs
    hits.push({ i, tMs: t })
    next = b + REFLEX.gapMs
  }
  return { ledger: { hits, misses: [], powers: [], endedMs: REFLEX.runMs }, born, life }
}
