/**
 * `/sk/path` — tek rehber: ilk adımlar + tutorials + trial (M2 · S2-d)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.8 · §9 D7 · D8. Adımlar `TRIAL_PATH` (15 satır)
 * × `MODULE_BUILT` × **bu sunucudaki modül bayrağı** × `done`. Bayrağı
 * olmayan modül (Ranked, manipülasyon, sıralama ödülü, efsane) bu oyunda
 * YOKTUR → adımı görünmez; M4'ün dördü bayrağı kapalıyken görünmez (D8;
 * prototipin `MODULE_BUILT`ı her şeyi `true` sayar, orası prototipin
 * dünyası). Bitmemiş adımlardan en çok ÜÇÜ görünür, ilki "sıradaki"
 * (`rehberPenceresi`, D7); bitenler sayılır (`GUIDE n/N`).
 *
 * `done` yalnız gerçek satırdan: arcade = uzlaşmış giriş · forge =
 * `SkForgeLog` · paket = `SkPackOpening` · terminal = klavyeyle açılmış
 * pozisyon (`ActiveMission.keyboardRef`) · zaman adımları (Ancient 10 dk,
 * Legendary 20 dk, bitiş 30 dk) trial saatinden.
 *
 * M4 (S5-c', 2026-10-02): Merge Fall · düello · LFA · royale adımları M4
 * modül bayraklarına bağlandı (`sk.config` `MODULE_FLAG`, not §3.4) ve
 * bitti kontrolleri gerçek satırdan (prototip `store/progress.ts:29-32`):
 * LFA = biten LASER koşusu ya da LSA odak seansı (DONE) · Merge Fall = DONE
 * oyun · düello = biten (DONE) düello · royale = alınmış koltuk (bugün
 * oturan ya da geçmişte; başlamadan kalkılan koltuk satırı silinir).
 *
 * Tutorials: iOS `TutorialHubView`ın beş girişi, kimlikle (başlığı istemci
 * kendi `.strings`inden yazar; sunucu yalnız sırayı ve varlığı söyler).
 */
import prisma from '../../core/config/db';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { MODULE_BUILT, MODULE_FLAG, type ModuleId } from '../sk-cekirdek/sk.config';
import { denemeDurumu, SK_DENEME_BAYRAGI, type DenemeDurumu } from './deneme.service';
import { rehberPenceresi } from './deneme.rules';
import { SAYACI_OLMAYAN, skAnlik } from './gorev.service';
import { haftaDurumu, type HaftaSatiri } from './gunler.rules';
import { HAFTA_TR, YOL_TR, metin, type Dil } from './ilerleme.metin.tr';
import { TRIAL_PATH, type PathCheck, type PathStep } from './trial.rules';

/** Modül → bu sunucuda onu açan bayrak(lar). Listede olmayan = oyunda yok. */
const MODUL_BAYRAKLARI: Partial<Record<ModuleId, string[]>> = {
  arcade: ['SK_ONBOARDING_ENABLED', 'SK_ARCADE_ENABLED'],
  forge: ['SK_FORGE_ENABLED'],
  packs: ['SK_PACKS_ENABLED'],
  terminal: ['SK_TERMINAL_ENABLED'],
  // M4 · S5-c': dört modül kendi bayrağıyla (tek kaynak `MODULE_FLAG`).
  lfa: [MODULE_FLAG.lfa!],
  mergeFall: [MODULE_FLAG.mergeFall!],
  duel: [MODULE_FLAG.duel!],
  royale: [MODULE_FLAG.royale!],
};

export const TUTORIALS = ['lfa', 'streak', 'forge', 'tier', 'subscription'] as const;

export interface YolAdimi {
  id: string;
  title: string;
  body: string;
  route: string | null;
  done: boolean;
  current: boolean;
  /** Rehberden geri çağrılabilen deneme klavyesi (varsa). */
  replay: string | null;
}

export interface YolDurumu {
  trial: DenemeDurumu | null;
  /** Pencere (D7): bitmemişlerden en çok üçü, ilki `current`. Üst çubuk çipi bunu okur. */
  steps: YolAdimi[];
  /**
   * Tam liste (sk-streak-gunler, K5): bu sunucuda görünür TÜM adımlar `TRIAL_PATH`
   * sırasıyla, `done` gerçek, `current` pencerenin ilki. M0 Streak sayfası
   * "YOUR FIRST STEPS · N OF total" bunu çizer; `all.length === progress.total`.
   */
  all: YolAdimi[];
  progress: { done: number; total: number };
  /**
   * İlk hafta (sk-streak-gunler, K4): `FIRST_WEEK` satırları, `done` görev
   * sayaçlarından (`skAnlik`); sayacı olmayan sistem `null` (Ranked, D8).
   */
  week: HaftaSatiri[];
  tutorials: Array<{ id: (typeof TUTORIALS)[number] }>;
  serverNow: string;
}

async function yolKontrolu(uid: string): Promise<PathCheck> {
  const [arcade, forge, paket, islem, laser, odak, mf, duel, koltuk] = await Promise.all([
    prisma.skArcadeEntry.findFirst({ where: { userId: uid, settledAt: { not: null } }, select: { id: true } }),
    prisma.skForgeLog.findFirst({ where: { userId: uid }, select: { id: true } }),
    prisma.skPackOpening.findFirst({ where: { userId: uid }, select: { id: true } }),
    prisma.activeMission.findFirst({ where: { userId: uid, keyboardRef: { not: null } }, select: { id: true } }),
    prisma.skLfkRun.findFirst({ where: { userId: uid, status: 'DONE' }, select: { id: true } }),
    prisma.skFocusSession.findFirst({ where: { userId: uid, status: 'DONE' }, select: { id: true } }),
    prisma.skMergeFallGame.findFirst({ where: { userId: uid, status: 'DONE' }, select: { id: true } }),
    prisma.skDuel.findFirst({ where: { status: 'DONE', OR: [{ aUserId: uid }, { bUserId: uid }] }, select: { id: true } }),
    prisma.skRoyaleSeat.findFirst({ where: { userId: uid }, select: { royaleId: true } }),
  ]);
  return {
    arcadeSettled: arcade != null,
    forged: forge != null,
    packOpened: paket != null,
    traded: islem != null,
    lfaPlayed: laser != null || odak != null,
    mergePlayed: mf != null,
    duelPlayed: duel != null,
    royaleJoined: koltuk != null,
    // Modülü bu sunucuda olmayanlar: adımları zaten görünmez.
    craftTasted: false,
    boardsSeen: false,
    legendSeen: false,
    manipTried: false,
  };
}

export async function yolDurumu(uid: string, now: Date = new Date(), dil: Dil = 'en'): Promise<YolDurumu> {
  const flags = await evaluateFlagsForUser(uid);
  const acik = (m: ModuleId) =>
    MODULE_BUILT[m] === true && (MODUL_BAYRAKLARI[m]?.every((b) => flags[b]?.enabled === true) ?? false);
  const trial = flags[SK_DENEME_BAYRAGI]?.enabled === true ? await denemeDurumu(uid, now) : null;
  const gecenDk = trial ? (now.getTime() - Date.parse(trial.startedAt)) / 60_000 : 0;
  const [kontrol, anlik] = await Promise.all([yolKontrolu(uid), skAnlik(uid, now)]);

  const gorunur = TRIAL_PATH.filter((s) => acik(s.module));
  const bitti = (s: PathStep) => s.done(kontrol, gecenDk);
  const { pencere, done, total } = rehberPenceresi(gorunur, bitti);
  const siradaki = pencere[0]?.adim.id ?? null;
  const satir = (adim: PathStep, current: boolean, done: boolean): YolAdimi => {
    const m = metin(dil, YOL_TR, adim.id, { title: adim.title, body: adim.body });
    return { id: adim.id, title: m.title, body: m.body, route: adim.route, done, current, replay: adim.replay ?? null };
  };
  return {
    trial,
    steps: pencere.map(({ adim, current }) => satir(adim, current, false)),
    all: gorunur.map((adim) => satir(adim, adim.id === siradaki, bitti(adim))),
    progress: { done, total },
    week: haftaDurumu(anlik, SAYACI_OLMAYAN).map((w) => ({ ...w, title: metin(dil, HAFTA_TR, w.id, { title: w.title, body: '' }).title })),
    tutorials: TUTORIALS.map((id) => ({ id })),
    serverNow: now.toISOString(),
  };
}
