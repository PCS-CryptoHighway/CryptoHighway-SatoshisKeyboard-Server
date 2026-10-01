/**
 * LFK/LSA ↔ kuşanılmış klavye — TEK okuma noktası (M4 · S5-a′, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prototip `store.ts` `startFocus` (1688-1719): seans kaldıracı kuşanılmış
 * klavyenin `leverageOf(tier, plus)`ı, bataryası `batteryCost('play',
 * leverage).gold`; ikisi de seansa DONAR (`FocusSession.leverage`) ve seansın
 * her pozisyonu o kaldıraçla açılır (`focusTrade` 1730+). LFK kurul satırı da
 * klavyenin kademesini taşır (`Leaderboards.tsx:123` `kb?.tier ?? 'standard'`).
 *
 * Bu dosya "şu an hangi klavye" sorusunu sk-lfk için TEK yerde cevaplar:
 *  · Kullanılabilir klavye = KEYBOARD (Master değil), ACTIVE (EMBER değil),
 *    deneme sürüyorsa bitişi gelecekte. Değilse varsayılan yuva Standard +0
 *    (terminalin `VARSAYILAN_KLAVYE`si, 1,0×) — herkesin bugün oynadığı yuva.
 *  · Batarya terminalin K1 kuralı (`funBataryasi`): kaldıraç × 1 gold, kesir
 *    AŞAĞI, en az 1 (gold tamsayıdır; prototipin ondalık gold'u yok).
 *  · KALDIRAÇ BAĞI `SK_TERMINAL_KLAVYE_ENABLED` arkasında (kapalı doğar): bu
 *    bayrak terminalin klavyeye bağlanmasıdır (S2-b′ `sk-klavye/kusanma.*`).
 *    Kapalıyken LSA bugünkü gibi Standard +0 — terminal pozisyonu klavyeye
 *    bağlanmadan bataryayı kaldıraçla almak oyuncuya bedelsiz yük olurdu.
 *
 * ⚠ BİRLEŞİM (orkestra): S2-b′ `kusanma.service` `kusanilmisKlavye(uid, now)`
 *   (bayrak + `trialIsle` + aynı kullanılabilirlik kuralı) `sk`ye inince
 *   `odakKlavyesi`nin gövdesi ona bağlanır — tek satır, burada. Terminalin maç
 *   dalı FOCUS pozisyonunu `odakKaldiraci(matchId)` ile açar (S2-b′ maç
 *   pozisyonunu bilerek varsayılan yuvada bıraktı: "maç kaldıracı M4 dilimlerinin
 *   işi"); bayrak o satır inmeden açılmaz.
 */
import { SkKeyboardStatus, type SkKeyboard } from '@prisma/client';

import prisma, { type TxOnly } from '../../core/config/db';
import { skModulAcikMi } from '../sk/sk.service';
import { ENUM_TIER } from '../sk-klavye/klavye.service';
import { displayName, leverageOf, type Tier } from '../sk-klavye/keyboard.rules';
import { FUN_KALDIRACI, funBataryasi, type Batarya } from '../sk-terminal/terminal.rules';

/** S2-b′'nin bayrağı (`kusanma.service` `SK_TERMINAL_KLAVYE_BAYRAGI` ile aynı ad). */
export const KLAVYE_BAG_BAYRAGI = 'SK_TERMINAL_KLAVYE_ENABLED';

export interface OdakKlavyesi {
  /** `SkKeyboard.id`; null = varsayılan yuva (Standard +0). */
  keyboardId: string | null;
  tier: Tier;
  plus: number;
  serial: number | null;
  name: string;
  leverage: number;
  battery: Batarya;
}

type KlavyeAlani = Pick<SkKeyboard, 'id' | 'kind' | 'status' | 'trialEndsAt' | 'tier' | 'plus' | 'serial' | 'legend'>;

const kullanilabilir = (k: Pick<SkKeyboard, 'kind' | 'status' | 'trialEndsAt'>, now: Date) =>
  k.kind === 'KEYBOARD' && k.status === SkKeyboardStatus.ACTIVE && (k.trialEndsAt == null || k.trialEndsAt > now);

function varsayilan(): OdakKlavyesi {
  return {
    keyboardId: null,
    tier: 'standard',
    plus: 0,
    serial: null,
    name: displayName({ tier: 'standard', plus: 0 }),
    leverage: FUN_KALDIRACI,
    battery: funBataryasi(FUN_KALDIRACI),
  };
}

function klavyeden(k: KlavyeAlani): OdakKlavyesi {
  const tier = ENUM_TIER[k.tier];
  const leverage = leverageOf(tier, k.plus);
  return {
    keyboardId: k.id,
    tier,
    plus: k.plus,
    serial: k.serial,
    name: displayName({ tier, plus: k.plus, legend: k.legend }),
    leverage,
    battery: funBataryasi(leverage),
  };
}

/**
 * LSA seansının klavyesi. `db` verilirse (odak başlatma transaction'ı) okuma
 * onun içinde koşar; seans okunanı dondurur.
 */
export async function odakKlavyesi(uid: string, now: Date, db: TxOnly | typeof prisma = prisma): Promise<OdakKlavyesi> {
  if (!(await skModulAcikMi(uid, KLAVYE_BAG_BAYRAGI))) return varsayilan();
  const k = await db.skKeyboard.findFirst({ where: { userId: uid, equipped: true } });
  return k && kullanilabilir(k, now) ? klavyeden(k) : varsayilan();
}

/**
 * Kurul satırlarının kademesi: her oyuncunun kullanılabilir kuşanılmış
 * klavyesi, yoksa Standard +0 (prototip `kb?.tier ?? 'standard'`, `plus ?? 0`).
 * LASER'da puanı refleks belirler, klavye değil (prototip `lfaBoard` yorumu) —
 * kademe yalnız kimlik; bu yüzden bayrağa bağlı değildir.
 */
export async function kurulKlavyeleri(userIds: readonly string[], now: Date): Promise<Map<string, { tier: Tier; plus: number }>> {
  const m = new Map<string, { tier: Tier; plus: number }>();
  if (userIds.length === 0) return m;
  const satirlar = await prisma.skKeyboard.findMany({ where: { userId: { in: [...new Set(userIds)] }, equipped: true } });
  for (const k of satirlar) if (kullanilabilir(k, now)) m.set(k.userId, { tier: ENUM_TIER[k.tier], plus: k.plus });
  for (const id of userIds) if (!m.has(id)) m.set(id, { tier: 'standard', plus: 0 });
  return m;
}

/**
 * Terminalin maç dalı için: FOCUS maçının donmuş kaldıracı (seans yoksa null).
 * Bugün çağıran yok — S2-b′ birleşince terminal FOCUS pozisyonunu bununla açar.
 */
export async function odakKaldiraci(matchId: string, db: TxOnly | typeof prisma = prisma): Promise<number | null> {
  const s = await db.skFocusSession.findUnique({ where: { id: matchId }, select: { leverage: true } });
  return s ? Number(s.leverage) : null;
}
