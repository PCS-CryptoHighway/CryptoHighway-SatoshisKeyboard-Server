/**
 * `/sk/path` — tek rehber: ilk adımlar + tutorials + trial (M2 · S2-d)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.8 · §9 D7 · D8. Adımlar `TRIAL_PATH` (15 satır)
 * × `MODULE_BUILT` × **bu sunucudaki modül bayrağı** × `done`. Bayrağı
 * olmayan modül (Merge Fall, düello, LFA odak, Ranked, manipülasyon,
 * royale, sıralama ödülü, efsane) bu oyunda YOKTUR → adımı görünmez (D8;
 * prototipin `MODULE_BUILT`ı her şeyi `true` sayar, orası prototipin
 * dünyası). Bitmemiş adımlardan en çok ÜÇÜ görünür, ilki "sıradaki"
 * (`rehberPenceresi`, D7); bitenler sayılır (`GUIDE n/N`).
 *
 * `done` yalnız gerçek satırdan: arcade = uzlaşmış giriş · forge =
 * `SkForgeLog` · paket = `SkPackOpening` · terminal = klavyeyle açılmış
 * pozisyon (`ActiveMission.keyboardRef`) · zaman adımları (Ancient 10 dk,
 * Legendary 20 dk, bitiş 30 dk) trial saatinden.
 *
 * Tutorials: iOS `TutorialHubView`ın beş girişi, kimlikle (başlığı istemci
 * kendi `.strings`inden yazar; sunucu yalnız sırayı ve varlığı söyler).
 */
import prisma from '../../core/config/db';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { MODULE_BUILT, type ModuleId } from '../sk-cekirdek/sk.config';
import { denemeDurumu, SK_DENEME_BAYRAGI, type DenemeDurumu } from './deneme.service';
import { rehberPenceresi } from './deneme.rules';
import { YOL_TR, metin, type Dil } from './ilerleme.metin.tr';
import { TRIAL_PATH, type PathCheck, type PathStep } from './trial.rules';

/** Modül → bu sunucuda onu açan bayrak(lar). Listede olmayan = oyunda yok. */
const MODUL_BAYRAKLARI: Partial<Record<ModuleId, string[]>> = {
  arcade: ['SK_ONBOARDING_ENABLED', 'SK_ARCADE_ENABLED'],
  forge: ['SK_FORGE_ENABLED'],
  packs: ['SK_PACKS_ENABLED'],
  terminal: ['SK_TERMINAL_ENABLED'],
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
  steps: YolAdimi[];
  progress: { done: number; total: number };
  tutorials: Array<{ id: (typeof TUTORIALS)[number] }>;
  serverNow: string;
}

async function yolKontrolu(uid: string): Promise<PathCheck> {
  const [arcade, forge, paket, islem] = await Promise.all([
    prisma.skArcadeEntry.findFirst({ where: { userId: uid, settledAt: { not: null } }, select: { id: true } }),
    prisma.skForgeLog.findFirst({ where: { userId: uid }, select: { id: true } }),
    prisma.skPackOpening.findFirst({ where: { userId: uid }, select: { id: true } }),
    prisma.activeMission.findFirst({ where: { userId: uid, keyboardRef: { not: null } }, select: { id: true } }),
  ]);
  return {
    arcadeSettled: arcade != null,
    forged: forge != null,
    packOpened: paket != null,
    traded: islem != null,
    // Modülü bu sunucuda olmayanlar: adımları zaten görünmez.
    craftTasted: false,
    boardsSeen: false,
    legendSeen: false,
    manipTried: false,
    lfaPlayed: false,
    mergePlayed: false,
    duelPlayed: false,
    royaleJoined: false,
  };
}

export async function yolDurumu(uid: string, now: Date = new Date(), dil: Dil = 'en'): Promise<YolDurumu> {
  const flags = await evaluateFlagsForUser(uid);
  const acik = (m: ModuleId) =>
    MODULE_BUILT[m] === true && (MODUL_BAYRAKLARI[m]?.every((b) => flags[b]?.enabled === true) ?? false);
  const trial = flags[SK_DENEME_BAYRAGI]?.enabled === true ? await denemeDurumu(uid, now) : null;
  const gecenDk = trial ? (now.getTime() - Date.parse(trial.startedAt)) / 60_000 : 0;
  const kontrol = await yolKontrolu(uid);

  const gorunur = TRIAL_PATH.filter((s) => acik(s.module));
  const { pencere, done, total } = rehberPenceresi(gorunur, (s: PathStep) => s.done(kontrol, gecenDk));
  return {
    trial,
    steps: pencere.map(({ adim, current }) => {
      const m = metin(dil, YOL_TR, adim.id, { title: adim.title, body: adim.body });
      return { id: adim.id, title: m.title, body: m.body, route: adim.route, done: false, current, replay: adim.replay ?? null };
    }),
    progress: { done, total },
    tutorials: TUTORIALS.map((id) => ({ id })),
    serverNow: now.toISOString(),
  };
}
