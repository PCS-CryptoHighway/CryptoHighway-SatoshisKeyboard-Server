/**
 * SK ZAR — doğrulanabilir zar, sunucu tarafı (M2 · S2-a, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §3.3. Matematik `sk-klavye/dice.rules.ts`te (prototipten
 * AYNEN); burası tohumu SAKLAR, atışı KAYDEDER, tohumu DÖNDÜRÜR ve AÇIĞA
 * ÇIKARIR. Forge (S2-b) ve paket (S2-c) zarı yalnız buradan atar.
 *
 * ═══ SÖZLEŞME ════════════════════════════════════════════════════════════
 *  · Oyuncu başına TEK açık tohum (`revealedAt` null; göçteki kısmi tekil).
 *    Hash'i vuruştan ÖNCE yüzeydedir; `serverSeed` açığa çıkana dek hiçbir
 *    DTO'ya girmez (`atisDTO` onu yalnız `revealedAt` doluysa verir).
 *  · Atış = `rollBps(serverSeed, clientSeed, nonce)`; nonce tohum başına
 *    0'dan sayar (`nonceCount` = sıradaki nonce). Her atış bir `SkRoll`
 *    satırıdır — `verifyRoll` GERÇEK kayıtta koşar, uydurma log yok.
 *  · `rotateAt` (20, `sk.config` `seedRotateEvery`) atıştan sonra tohum
 *    DÖNER: eski tohum `revealedAt` alır (geçmiş her atış yeniden
 *    hesaplanabilir), yenisi açılır ve hash'i hemen yüzeye çıkar.
 *  · Oyuncu tohumu (`SkWallet.clientSeed`) yoksa ilk atışta `randomSeedHex(8)`.
 *    Oyuncu değiştirirse sunucu tohumu ZORLA döner: açık tohum açığa çıkar,
 *    yenisi açılır (not §3.3).
 *
 * ═══ YARIŞ ═══════════════════════════════════════════════════════════════
 * Aynı oyuncunun iki atışı aynı nonce'u okuyamaz: her yazma yolu
 * transaction'ın başında oyuncuya özel `pg_advisory_xact_lock` alır (kilit
 * commit/rollback'te kendiliğinden düşer). Kilitsiz okuma-sonra-yazma iki
 * atışa aynı nonce'u verirdi ve `@@unique(seedId, nonce)` transaction'ı
 * zehirlerdi. Kilit yalnız o oyuncuyu bekletir.
 *
 * ⚠ Çağıran transaction'ı AÇAR (`zarAt(tx, …)`): bedel, zar ve sonuç tek
 *   `$transaction`da yazılır; zar düşerse bedel de geri sarılır.
 */
import { SkRollPurpose } from '@prisma/client';

import prisma, { type TxOnly } from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { DEMO } from '../sk-cekirdek/sk.config';
import { commitSeed, randomSeedHex, rollBps } from '../sk-klavye/dice.rules';

/** `sk.config` `forge.seedRotateEvery` — bu kadar atıştan sonra tohum döner. */
export const TOHUM_DONUS = DEMO.forge.seedRotateEvery;
/** Sunucu tohumu 16 bayt, oyuncu tohumu 8 bayt (prototip `store.ts`). */
const SUNUCU_TOHUMU_BAYT = 16;
const ISTEMCI_TOHUMU_BAYT = 8;
/** Oyuncunun yazdığı tohum: 8–64 hex (not §4.2). */
export const ISTEMCI_TOHUMU_DESENI = /^[0-9a-f]{8,64}$/;

type TohumSatiri = {
  id: string;
  serverSeed: string;
  hash: string;
  nonceCount: number;
  rotateAt: number;
  revealedAt: Date | null;
};

export interface AtisSonucu {
  rollId: string;
  seedId: string;
  nonce: number;
  clientSeed: string;
  bps: number;
  seedHash: string;
  /** Bu atış tohumu döndürdüyse true (eski tohum açığa çıktı). */
  rotated: boolean;
  /** Sıradaki atışın taahhüdü (dönüş olduysa YENİ tohumun hash'i). */
  nextSeedHash: string;
}

/** Oyuncu tohumunun ve açık tohumun yüzeydeki hâli — `serverSeed` YOK. */
export interface TohumDurumu {
  clientSeed: string;
  seed: { hash: string; nonceCount: number; rotateAt: number };
}

export interface AcilmisTohum {
  id: string;
  serverSeed: string;
  hash: string;
  revealedAt: string;
  nonceCount: number;
}

async function kilitle(tx: TxOnly, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-zar:${userId}`}::text))`;
}

async function yeniTohum(tx: TxOnly, userId: string): Promise<TohumSatiri> {
  const { serverSeed, hash } = commitSeed(randomSeedHex(SUNUCU_TOHUMU_BAYT));
  return tx.skSeed.create({ data: { userId, serverSeed, hash, rotateAt: TOHUM_DONUS } });
}

async function acikTohum(tx: TxOnly, userId: string): Promise<TohumSatiri> {
  const acik = await tx.skSeed.findFirst({ where: { userId, revealedAt: null } });
  return acik ?? yeniTohum(tx, userId);
}

async function istemciTohumu(tx: TxOnly, userId: string): Promise<string> {
  const c = await tx.skWallet.findUnique({ where: { userId }, select: { clientSeed: true } });
  if (c?.clientSeed) return c.clientSeed;
  const clientSeed = randomSeedHex(ISTEMCI_TOHUMU_BAYT);
  await tx.skWallet.upsert({ where: { userId }, create: { userId, clientSeed }, update: { clientSeed } });
  return clientSeed;
}

/**
 * Bir zar at, kaydet, gerekiyorsa tohumu döndür. Çağıranın transaction'ında
 * koşar (bedel → zar → sonuç tek yazım).
 */
export async function zarAt(
  tx: TxOnly,
  userId: string,
  opts: { purpose: SkRollPurpose; refId?: string | null; now?: Date },
): Promise<AtisSonucu> {
  await kilitle(tx, userId);
  const clientSeed = await istemciTohumu(tx, userId);
  const tohum = await acikTohum(tx, userId);
  const nonce = tohum.nonceCount;
  const bps = rollBps(tohum.serverSeed, clientSeed, nonce);
  const roll = await tx.skRoll.create({
    data: { userId, seedId: tohum.id, nonce, clientSeed, bps, purpose: opts.purpose, refId: opts.refId ?? null },
    select: { id: true },
  });

  const donus = nonce + 1 >= tohum.rotateAt;
  await tx.skSeed.update({
    where: { id: tohum.id },
    data: { nonceCount: nonce + 1, ...(donus ? { revealedAt: opts.now ?? new Date() } : {}) },
  });
  const sonraki = donus ? await yeniTohum(tx, userId) : tohum;

  return {
    rollId: roll.id,
    seedId: tohum.id,
    nonce,
    clientSeed,
    bps,
    seedHash: tohum.hash,
    rotated: donus,
    nextSeedHash: sonraki.hash,
  };
}

/** Yüzey: oyuncu tohumu + açık tohumun taahhüdü (yoksa açılır). */
export async function tohumDurumu(userId: string): Promise<TohumDurumu> {
  return prisma.$transaction(async (tx) => {
    await kilitle(tx, userId);
    const clientSeed = await istemciTohumu(tx, userId);
    const t = await acikTohum(tx, userId);
    return { clientSeed, seed: { hash: t.hash, nonceCount: t.nonceCount, rotateAt: t.rotateAt } };
  });
}

/**
 * Oyuncu tohumunu değiştir. Açık tohum AÇIĞA ÇIKAR ve yenisi açılır —
 * oyuncu tohumu bildiği bir sunucu taahhüdüne karşı seçemez (not §3.3).
 * Aynı tohum yeniden yazılırsa da döner (sade kural: her değişiklik döndürür).
 */
export async function istemciTohumunuDegistir(
  userId: string,
  girdi: string,
  now: Date = new Date(),
): Promise<TohumDurumu & { revealed: AcilmisTohum | null }> {
  const clientSeed = String(girdi ?? '').trim().toLowerCase();
  if (!ISTEMCI_TOHUMU_DESENI.test(clientSeed)) {
    throw new HttpError(400, 'Client seed must be 8 to 64 hex characters', undefined, 'INVALID_CLIENT_SEED');
  }
  return prisma.$transaction(async (tx) => {
    await kilitle(tx, userId);
    await tx.skWallet.upsert({ where: { userId }, create: { userId, clientSeed }, update: { clientSeed } });
    const eski = await tx.skSeed.findFirst({ where: { userId, revealedAt: null } });
    let revealed: AcilmisTohum | null = null;
    if (eski) {
      const r = await tx.skSeed.update({ where: { id: eski.id }, data: { revealedAt: now } });
      revealed = acilmisDTO(r);
    }
    const t = await yeniTohum(tx, userId);
    return { clientSeed, seed: { hash: t.hash, nonceCount: t.nonceCount, rotateAt: t.rotateAt }, revealed };
  });
}

function acilmisDTO(t: TohumSatiri): AcilmisTohum {
  return {
    id: t.id,
    serverSeed: t.serverSeed,
    hash: t.hash,
    revealedAt: (t.revealedAt as Date).toISOString(),
    nonceCount: t.nonceCount,
  };
}

/** Açığa çıkmış tohumlar (yeniden eskiye) + açık tohumun taahhüdü. */
export async function acikTohumlar(
  userId: string,
  limit = 20,
): Promise<{ revealed: AcilmisTohum[]; active: { hash: string; nonceCount: number; rotateAt: number } | null }> {
  const [acilmis, acik] = await Promise.all([
    prisma.skSeed.findMany({
      where: { userId, revealedAt: { not: null } },
      orderBy: { revealedAt: 'desc' },
      take: Math.min(Math.max(1, limit), 100),
    }),
    prisma.skSeed.findFirst({ where: { userId, revealedAt: null } }),
  ]);
  return {
    revealed: acilmis.map(acilmisDTO),
    active: acik ? { hash: acik.hash, nonceCount: acik.nonceCount, rotateAt: acik.rotateAt } : null,
  };
}

/**
 * Bir atışın yüzeydeki hâli. `serverSeed` YALNIZ tohum açığa çıktıysa dolu;
 * açık tohumun sırrı bu fonksiyondan hiçbir yolla sızmaz.
 */
export function atisDTO(
  roll: { nonce: number; clientSeed: string; bps: number },
  seed: { hash: string; serverSeed: string; revealedAt: Date | null },
): { nonce: number; clientSeed: string; bps: number; seedHash: string; serverSeed: string | null } {
  return {
    nonce: roll.nonce,
    clientSeed: roll.clientSeed,
    bps: roll.bps,
    seedHash: seed.hash,
    serverSeed: seed.revealedAt ? seed.serverSeed : null,
  };
}

