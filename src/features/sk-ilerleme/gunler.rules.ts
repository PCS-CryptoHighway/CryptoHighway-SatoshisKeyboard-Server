/**
 * gunler — son 28 gün ızgarası + ilk hafta, SAF (dal `sk-streak-gunler`, 2026-10-08)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `PLAN-STREAK-GUNLER-2026-10-08.md` K1–K4. M0 `streak` sayfasının LAST 28
 * DAYS ve THE FIRST WEEK bloklarının sunucu tarafı. Prototip (`Streak.tsx`)
 * ikisini de istemcide türetiyordu; burada hiçbir kutu türetilmez:
 *
 *  · `kept: true`  — o UTC gününde sunucu aktivite SAYDI: gün defteri
 *                    (`UserStreakDay`, tek yazar `recordActivity`) satırı ya da
 *                    gün bugünkü canlı sayaç penceresinde (`currentStreak`
 *                    ardışık gün, sonuncusu `lastActiveDate` — sayacın kendi
 *                    değişmezi, K3: kazanılmış günler defter öncesinde de görünür).
 *  · `kept: false` — defter o günü kapsıyordu (`kapsamBaslangici` ≤ gün) ve satır yok.
 *  · `kept: null`  — ölçülemedi: defter o gün yoktu ve gün pencere dışı (K2:
 *                    bilinmeyen gün "kaçırıldı" diye gösterilmez; istemci "—").
 *
 * İlk hafta: `FIRST_WEEK` satırları aynı görev sayaçlarından (`skAnlik`);
 * bu sunucuda sayacı olmayan sistem (Ranked, D8) `done: null` — web'in
 * `doneFromServer` yöntemi sunucuya taşındı (Linear: aynı şey aynı yerde).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Saat dışarıdan (`now`).
 */

import { DAY_MS, utcGun, utcGunAnahtari } from './deneme.rules'
import { FIRST_WEEK, type QuestSnapshot } from './growth.rules'

/** M0 · prototip: LAST 28 DAYS. */
export const SON_GUN_SAYISI = 28

export type GunKaydi = { day: string; kept: boolean | null }

export type GunTablosuGirdisi = {
  /** Sunucu saati (ms). */
  now: number
  /** Okunan seri (`etkinSeri`: kırık 0). */
  currentStreak: number
  /** `UserMissionProgress.lastActiveDate` (ms) — yoksa null. */
  lastActiveDate: number | null
  /** `etkinSeri().alive` — bugün ya da dün sayılmış. */
  alive: boolean
  /** Defter satırları (UTC epoch gün sayıları, `utcGun`). */
  kayitliGunler: ReadonlyArray<number>
  /** Defterin kapsamaya başladığı UTC gün (`utcGun`) — ölçülemediyse null. */
  kapsamBaslangici: number | null
}

/** Canlı sayacın kapladığı [ilk, son] gün aralığı; seri yoksa null. */
export function sayacPenceresi(g: Pick<GunTablosuGirdisi, 'currentStreak' | 'lastActiveDate' | 'alive'>): { ilk: number; son: number } | null {
  if (!g.alive || g.lastActiveDate == null || g.currentStreak < 1) return null
  const son = utcGun(g.lastActiveDate)
  return { ilk: son - (g.currentStreak - 1), son }
}

export function gunTablosu(g: GunTablosuGirdisi): GunKaydi[] {
  const bugun = utcGun(g.now)
  const kayit = new Set(g.kayitliGunler)
  const pencere = sayacPenceresi(g)
  const tablo: GunKaydi[] = []
  for (let geri = SON_GUN_SAYISI - 1; geri >= 0; geri--) {
    const gun = bugun - geri
    const penceredeMi = pencere != null && gun >= pencere.ilk && gun <= pencere.son
    const kept: boolean | null = kayit.has(gun) || penceredeMi ? true : g.kapsamBaslangici != null && gun >= g.kapsamBaslangici ? false : null
    tablo.push({ day: utcGunAnahtari(gun * DAY_MS), kept })
  }
  return tablo
}

export type HaftaSatiri = { day: number; id: string; title: string; done: boolean | null }

const SAYACLAR: ReadonlyArray<keyof QuestSnapshot> = ['closedTrades', 'profitableDayRun', 'forges', 'packs', 'craftTrades', 'streakDays', 'rewards']

/**
 * İlk hafta satırları. `bilinmeyen` = bu sunucuda sayacı olmayan alanlar: satırın
 * cevabı o alana bağlıysa `done: null` (0 ile sonsuz farklı sonuç verir).
 */
export function haftaDurumu(anlik: QuestSnapshot, bilinmeyen: ReadonlySet<keyof QuestSnapshot>): HaftaSatiri[] {
  const doldur = (deger: number): QuestSnapshot => {
    const s = { ...anlik }
    for (const alan of SAYACLAR) if (bilinmeyen.has(alan)) s[alan] = deger
    return s
  }
  return FIRST_WEEK.map((d) => {
    const alt = d.done(doldur(0))
    const ust = d.done(doldur(Number.MAX_SAFE_INTEGER))
    return { day: d.day, id: `week-${d.day}`, title: d.title, done: alt === ust ? alt : null }
  })
}
