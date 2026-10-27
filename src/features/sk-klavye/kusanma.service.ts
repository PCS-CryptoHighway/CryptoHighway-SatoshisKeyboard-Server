/**
 * Klavye kuşanma — terminalin kaldıracı kuşanılmış klavyeden (S2-b', 2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * M2 notu :84 G3 + :162: SK açılışında kaldıraç kuşanılmış `SkKeyboard`ın
 * `leverageOf(tier, plus)`ıdır. Bu dosya iki şeyi yapar: terminale "şu an
 * hangi klavye kuşanılı" sorusunun TEK cevabını verir (`kusanilmisKlavye`) ve
 * oyuncunun kuşanmayı değiştirmesini sağlar (`kusan`). Sahibi ⓘ
 * `terminal.equip` (Design doc · Keyboard and forge):
 *   · "Each keyboard carries its own position, its own batteries and its own
 *     leverage." → klavye başına tek açık pozisyon (terminal servisi denetler).
 *   · "Open positions stay on the keyboard that opened them when you switch."
 *     → açık pozisyonun klavyesi DEĞİŞTİRİLEMEZ: kuşanmayı değiştirmek
 *     pozisyonu taşımaz; pozisyon `keyboardRef`iyle açıldığı klavyede kalır,
 *     kaldıracı açılıştaki sayıdır (satırda donmuş). Prototip de kuşanmayı
 *     açık pozisyon yüzünden reddetmez (`store.ts:830`, "Close it or equip
 *     another keyboard" `OrderPanel.tsx:120`).
 *   · Deneme kuralları: deneme klavyesi yalnız deneme SÜRERKEN kuşanılır
 *     (bitmişse 409 `TRIAL_ENDED`); Ranked'e giremez (terminal 409
 *     `TRIAL_IN_RANKED`). Kuşanmadan önce `trialIsle` koşar: bitişi geçen
 *     deneme EMBER olur, kuşanılı olan düştüyse oyuncunun kendi klavyesi
 *     kuşanılır (S2-d kuralı, burada yeniden yazılmaz).
 *   · Efsane kuralları (DERSLER KARAR 28): kaybedilmiş Satoshi's Keyboard
 *     (`legend && EMBER`) kuşanılamaz → 409 `LEGEND_LOST`; bekçideki efsane
 *     klavye kuşanılabilir. Master kuşanılmaz → 400 `MASTER_NOT_EQUIPPABLE`.
 *
 * Tek kuşanılmış klavye veritabanında da korunur: `SkKeyboard_one_equipped_per_user`
 * kısmi tekil indeksi (M2 göçü). Eşzamanlı iki kuşanma (ya da kuşanma +
 * `trialIsle`) yarışırsa kaybeden 409 `EQUIP_BUSY` alır, iki klavye kuşanılı
 * kalmaz.
 *
 * Bayrak: `SK_TERMINAL_KLAVYE_ENABLED` (kapalı doğar). Kapalıyken uçlar 404
 * ve terminal bugünkü varsayılan yuvada (Standard +0, 1,0×) açar — iOS klavye
 * yuvası ve ⓘ metni bayrakla birlikte açılır.
 */
import { Prisma, SkKeyboardStatus, type SkKeyboard } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { skModulAcikMi } from '../sk/sk.service';
import { trialIsle } from '../sk-ilerleme/deneme.service';
import { ENUM_TIER, kayipBekciNolari, klavyeDTO, type SkKeyboardDTO } from './klavye.service';
import type { Tier } from './keyboard.rules';

export const SK_TERMINAL_KLAVYE_BAYRAGI = 'SK_TERMINAL_KLAVYE_ENABLED';

/** Terminalin gördüğü klavye (sk-terminal `TerminalKlavyesi` ile yapısal olarak aynı). */
export type KusanilmisKlavye = {
  id: string;
  tier: Tier;
  plus: number;
  serial: number;
  legend: boolean;
  trialEndsAt: number | null;
};

export const kusanilmisGorunum = (k: Pick<SkKeyboard, 'id' | 'tier' | 'plus' | 'serial' | 'legend' | 'trialEndsAt'>): KusanilmisKlavye => ({
  id: k.id,
  tier: ENUM_TIER[k.tier],
  plus: k.plus,
  serial: k.serial,
  legend: k.legend,
  trialEndsAt: k.trialEndsAt?.getTime() ?? null,
});

const kullanilabilir = (k: Pick<SkKeyboard, 'kind' | 'status' | 'trialEndsAt'>, now: Date) =>
  k.kind === 'KEYBOARD' && k.status === SkKeyboardStatus.ACTIVE && (k.trialEndsAt == null || k.trialEndsAt > now);

/**
 * Terminalin klavyesi. `null` = varsayılan yuva (bayrak kapalı, kuşanılmış
 * klavye yok ya da kuşanılı olan artık kullanılamaz). Önce `trialIsle`: bitmiş
 * denemeyle pozisyon açılmaz.
 */
export async function kusanilmisKlavye(uid: string, now: Date): Promise<KusanilmisKlavye | null> {
  if (!(await skModulAcikMi(uid, SK_TERMINAL_KLAVYE_BAYRAGI))) return null;
  await trialIsle(uid, now);
  const k = await prisma.skKeyboard.findFirst({ where: { userId: uid, equipped: true } });
  return k && kullanilabilir(k, now) ? kusanilmisGorunum(k) : null;
}

/** Açılış transaction'ının içinde: kuşanılı klavye hâlâ aynı mı (kilit altında, FOR SHARE). */
export async function kusanilmisKilitli(tx: Prisma.TransactionClient, uid: string, now: Date): Promise<KusanilmisKlavye | null> {
  const [satir] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "SkKeyboard" WHERE "userId" = ${uid} AND equipped FOR SHARE`;
  if (!satir) return null;
  const k = await tx.skKeyboard.findUniqueOrThrow({ where: { id: satir.id } });
  return kullanilabilir(k, now) ? kusanilmisGorunum(k) : null;
}

const bulunamadi = () => new HttpError(404, 'Keyboard not found', undefined, 'KEYBOARD_NOT_FOUND');

export interface KusanmaDurumu {
  /** Kuşanılmış klavye; null = varsayılan yuva (Standard +0, 1,0×). */
  equipped: SkKeyboardDTO | null;
  /** Kuşanılabilir klavyeler (kalıcı + süren deneme + bekçideki efsane), seri artan. */
  keyboards: Array<SkKeyboardDTO & { openPositionId: string | null }>;
  /** Kuşanılı klavyedeki (yoksa varsayılan yuvadaki) açık Fun pozisyonu — "One position per keyboard". */
  openPositionId: string | null;
}

/**
 * Açık terminal pozisyonları (maç dışı), klavye başına: `keyboardRef` → pozisyon id. null anahtar = varsayılan yuva.
 * Yalnız terminalin kendi satırları (`source: 'SK_TERMINAL'`): S1-h30'un Classic SK_1 satırı (kaynak
 * MARKETPLACE, klavyesiz) yuvayı doldurmaz — terminal açılışının "klavye başına tek açık" kuralıyla aynı.
 */
async function acikPozisyonlar(uid: string): Promise<Map<string | null, string>> {
  const acik = await prisma.activeMission.findMany({
    where: { userId: uid, rulesVersion: 'SK_1', source: 'SK_TERMINAL', status: 'OPEN', matchId: null },
    select: { id: true, keyboardRef: true },
    orderBy: { openedAt: 'asc' },
  });
  // M1-D'nin `'std-default'`i de varsayılan yuvadır (`terminal.adapter` › `klavyeYuvasiKosulu`).
  return new Map(acik.map((r) => [r.keyboardRef === 'std-default' ? null : r.keyboardRef, r.id]));
}

/** GET /sk/keyboard/equipped */
export async function kusanmaDurumu(uid: string, now: Date = new Date()): Promise<KusanmaDurumu> {
  await trialIsle(uid, now);
  const [satirlar, acik] = await Promise.all([
    prisma.skKeyboard.findMany({ where: { userId: uid, kind: 'KEYBOARD' }, orderBy: { serial: 'asc' } }),
    acikPozisyonlar(uid),
  ]);
  const ek = { kayipBekciNolari: await kayipBekciNolari(prisma, uid) };
  const kusanilabilir = satirlar.filter((k) => kullanilabilir(k, now));
  const kusanili = kusanilabilir.find((k) => k.equipped) ?? null;
  return {
    equipped: kusanili ? klavyeDTO(kusanili, ek) : null,
    keyboards: kusanilabilir.map((k) => ({ ...klavyeDTO(k, ek), openPositionId: acik.get(k.id) ?? null })),
    openPositionId: acik.get(kusanili?.id ?? null) ?? null,
  };
}

/** POST /sk/keyboard/equip — aynı klavye tekrar gelirse 200 aynı cevap (idempotent). */
export async function kusan(uid: string, keyboardId: string, now: Date = new Date()): Promise<KusanmaDurumu> {
  await trialIsle(uid, now);
  try {
    await prisma.$transaction(async (tx) => {
      const [satir] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "SkKeyboard" WHERE id = ${keyboardId} AND "userId" = ${uid} FOR UPDATE`;
      if (!satir) throw bulunamadi();
      const k = await tx.skKeyboard.findUniqueOrThrow({ where: { id: satir.id } });
      if (k.kind !== 'KEYBOARD') {
        throw new HttpError(400, 'Only a keyboard can be equipped', undefined, 'MASTER_NOT_EQUIPPABLE');
      }
      if (k.legend && k.status === SkKeyboardStatus.EMBER) {
        throw new HttpError(409, "This Satoshi's Keyboard was lost to the next keeper", undefined, 'LEGEND_LOST');
      }
      if (!kullanilabilir(k, now)) {
        throw new HttpError(409, 'This trial keyboard has gone back to the Quantum Reforge', undefined, 'TRIAL_ENDED');
      }
      if (k.equipped) return;
      await tx.skKeyboard.updateMany({ where: { userId: uid, equipped: true }, data: { equipped: false } });
      await tx.skKeyboard.update({ where: { id: k.id }, data: { equipped: true } });
    });
  } catch (e) {
    // `SkKeyboard_one_equipped_per_user`: eşzamanlı bir kuşanma önce yazdı.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new HttpError(409, 'Another equip is in progress; try again', undefined, 'EQUIP_BUSY');
    }
    throw e;
  }
  return kusanmaDurumu(uid, now);
}
