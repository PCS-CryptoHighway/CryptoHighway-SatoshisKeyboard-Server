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
 * BİRLEŞİM (Server-3 dalgası, 2026-10-02): `odakKlavyesi` S2-b′'nin
 *   `kusanma.service` `kusanilmisKlavye(uid, now)`una bağlandı (bayrak +
 *   `trialIsle` + aynı kullanılabilirlik kuralı — terminalle TEK cevap). Terminalin
 *   maç dalı FOCUS pozisyonunu `odakKaldiraci(matchId)` ile açar (seansa donmuş
 *   kaldıraç; `terminal.service` `macKaldiraci`).
 */
import prisma, { type TxOnly } from '../../core/config/db';
import { kusanilmisKlavye, SK_TERMINAL_KLAVYE_BAYRAGI, type KusanilmisKlavye } from '../sk-klavye/kusanma.service';
import { displayName, leverageOf, type Tier } from '../sk-klavye/keyboard.rules';
import { FUN_KALDIRACI, funBataryasi, type Batarya } from '../sk-terminal/terminal.rules';

/** S2-b′'nin bayrağı (`kusanma.service` `SK_TERMINAL_KLAVYE_BAYRAGI`; tek tanım orada). */
export const KLAVYE_BAG_BAYRAGI = SK_TERMINAL_KLAVYE_BAYRAGI;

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

function klavyeden(k: KusanilmisKlavye): OdakKlavyesi {
  const tier = k.tier;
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
 * LSA seansının klavyesi — terminalin `kusanilmisKlavye`siyle aynı cevap
 * (bayrak kapalı / kuşanılı yok / kullanılamaz → varsayılan yuva). Seans
 * okunanı dondurur. Transaction DIŞINDA çağrılır (`trialIsle` kendi
 * transaction'ını açar).
 */
export async function odakKlavyesi(uid: string, now: Date): Promise<OdakKlavyesi> {
  const k = await kusanilmisKlavye(uid, now);
  return k ? klavyeden(k) : varsayilan();
}

/*
 * Kurul satırlarının kademesi artık `sk-arena/kurul.kademe.kurulaKademe`de
 * (`board.reader` `lfkBoard` onu çağırır; Merge Fall/Arena da aynı yardımcı —
 * LFK/Arena/Royale uçları, 2026-10-02). LASER'da puanı refleks belirler, klavye
 * değil (prototip `lfaBoard` yorumu): kademe yalnız kimlik, bayrağa bağlı değil.
 */

/**
 * Terminalin maç dalı için: FOCUS maçının donmuş kaldıracı (seans yoksa null).
 * Terminalin maç dalı FOCUS pozisyonunu bununla açar (`terminal.service` `macKaldiraci`).
 */
export async function odakKaldiraci(matchId: string, db: TxOnly | typeof prisma = prisma): Promise<number | null> {
  const s = await db.skFocusSession.findUnique({ where: { id: matchId }, select: { leverage: true } });
  return s ? Number(s.leverage) : null;
}
