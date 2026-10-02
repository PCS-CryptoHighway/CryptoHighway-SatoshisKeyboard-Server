/**
 * M4 kozmetik basımı — Merge Fall drop'ları + royale kürsüsü (M4 bağları · S5-c', 2026-10-02)
 *
 * M4-MIMARI-NOTU §8.4: "kozmetik drop `dropTier/rarity` kaydedilir, eşya M2
 * gelince basılır (geriye dönük, idempotent)". M2 kozmetik envanteri `sk`de
 * (`SK_COSMETIC` örneği: `level` = `SkWallet.serialCounter` seri no,
 * `cosmeticVariant` = kozmetik kimliği — paket ve seri taşı emsali).
 *
 *  · TEK YAZICI: bu dosya. Kayıt `SK_M4_COSMETIC` (`items` ile, para yok);
 *    anahtar Merge Fall'da OYUN başına bir (`sk-merge-fall-drops:<gameId>`,
 *    o oyunun bütün drop'ları tek kayıtta), royale'de koltuk başına bir
 *    (`sk-royale-cosmetic:<royaleId>:<uid>`).
 *  · İDEMPOTENT: anahtar varsa hiçbir şey basılmaz (yeni oyunun bitişi ile
 *    geriye dönük basım yarışırsa biri kazanır, `applyMutationTx` sahiplenmesi).
 *  · Seçim deterministiktir: Merge Fall `pickCosmetic(rarity, pickBps)` —
 *    zar sunucunun (`mfDrops`); royale `royaleKursuBps(royaleId, place)`.
 *    Aynı satır her zaman aynı kozmetiği verir; geriye dönük basım bitişte
 *    basılacak olanın AYNISIDIR.
 *  · Katalogda `SK_COSMETIC` yoksa (tohumlanmamış ortam) basım BEKLER, oyun
 *    düşmez: `KATALOG_YOK` döner, kayıt yazılmaz, sonraki okuma yeniden dener.
 */
import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { applyMutationTx } from '../memoryCore/economy.service';
import { COSMETIC_BY_ID, type Rarity } from '../sk-klavye/cosmetics.rules';
import { pickCosmetic } from '../sk-klavye/packs.rules';
import { royaleKursuBps } from './mac.rules';

export const MF_DROP_ANAHTARI = (gameId: string) => `sk-merge-fall-drops:${gameId}`;
export const ROYALE_KURSU_ANAHTARI = (royaleId: string, uid: string) => `sk-royale-cosmetic:${royaleId}:${uid}`;

export type BasimSonucu = 'BASILDI' | 'ZATEN' | 'KATALOG_YOK' | 'BOS';

/** Oyuncuya görünen kozmetik (prototip `OwnedCosmetic` + katalog satırı). */
export type KozmetikDto = { id: string; name: string; kind: string; rarity: Rarity; serial: number | null; season: number };

const NADIRLIKLER: readonly Rarity[] = ['common', 'rare', 'epic', 'relic'];
export const nadirlikMi = (x: unknown): x is Rarity => typeof x === 'string' && (NADIRLIKLER as readonly string[]).includes(x);

export function kozmetikDto(cosmeticId: string, serial: number | null): KozmetikDto | null {
  const def = COSMETIC_BY_ID[cosmeticId];
  if (!def) return null;
  return { id: def.id, name: def.name, kind: def.kind, rarity: def.rarity, serial, season: 1 };
}

/** Royale kürsüsünün kozmetiği (1. epic, 2.–3. rare; değilse null). */
export function royaleKursuKozmetigi(royaleId: string, place: number | null, rarity: string | null): string | null {
  if (place == null || !nadirlikMi(rarity)) return null;
  return pickCosmetic(rarity, royaleKursuBps(royaleId, place)).id;
}

/**
 * N kozmetik, tek kayıt. Sıra korunur: `kozmetikIdleri[i]` ↔ seri no
 * `ilkSeri + i`. Çağıranın transaction'ında koşar.
 */
export async function kozmetikleriBas(
  tx: TxOnly,
  a: { uid: string; anahtar: string; refId: string; kozmetikIdleri: readonly string[]; kazanim: 'EARNED_DROP' | 'EARNED_RANK'; etiket: string; aciklama: string },
): Promise<BasimSonucu> {
  if (a.kozmetikIdleri.length === 0) return 'BOS';
  if (await tx.economyMutation.findUnique({ where: { idempotencyKey: a.anahtar }, select: { id: true } })) return 'ZATEN';
  const esya = await tx.item.findUnique({ where: { itemCode: 'SK_COSMETIC' }, select: { id: true } });
  if (!esya) {
    logger.error('sk.m4.cosmetic_catalog_missing', { userId: a.uid, anahtar: a.anahtar });
    return 'KATALOG_YOK';
  }
  const n = a.kozmetikIdleri.length;
  const { serialCounter: son } = await tx.skWallet.upsert({
    where: { userId: a.uid },
    create: { userId: a.uid, serialCounter: n },
    update: { serialCounter: { increment: n } },
    select: { serialCounter: true },
  });
  const seriler = a.kozmetikIdleri.map((_, i) => son - n + 1 + i);
  const { replayed } = await applyMutationTx(tx, {
    userId: a.uid,
    kind: 'SK_M4_COSMETIC',
    source: 'GAMEPLAY',
    items: seriler.map((level) => ({ itemCode: 'SK_COSMETIC', quantity: 1, level })),
    acquisition: a.kazanim,
    acquisitionLabel: a.etiket,
    idempotencyKey: a.anahtar,
    refId: a.refId,
    description: a.aciklama,
  });
  if (replayed) return 'ZATEN';
  for (let i = 0; i < n; i++) {
    await tx.userItem.update({
      where: { user_item_unique_user_item: { userId: a.uid, itemId: esya.id, level: seriler[i]! } },
      data: { cosmeticVariant: a.kozmetikIdleri[i]! },
    });
  }
  return 'BASILDI';
}

/** Kaydın bastığı seri numaraları (sıra korunur); kayıt yoksa null. */
export async function basilanSeriler(anahtar: string): Promise<number[] | null> {
  const m = await prisma.economyMutation.findUnique({ where: { idempotencyKey: anahtar }, select: { itemsJson: true } });
  if (!m) return null;
  const items = Array.isArray(m.itemsJson) ? (m.itemsJson as Array<{ level?: number }>) : [];
  return items.map((x) => (typeof x?.level === 'number' ? x.level : 0));
}

/** Birden çok anahtarın basılmış olanları (tek sorgu). */
export async function basilmisAnahtarlar(anahtarlar: readonly string[]): Promise<Map<string, number[]>> {
  if (anahtarlar.length === 0) return new Map();
  const rows = await prisma.economyMutation.findMany({ where: { idempotencyKey: { in: [...anahtarlar] } }, select: { idempotencyKey: true, itemsJson: true } });
  return new Map(
    rows.map((r) => [r.idempotencyKey, (Array.isArray(r.itemsJson) ? (r.itemsJson as Array<{ level?: number }>) : []).map((x) => (typeof x?.level === 'number' ? x.level : 0))]),
  );
}

// ── Royale kürsüsü ───────────────────────────────────────────────────────────

/**
 * Koltuğun kürsü kozmetiği — `mac.service.odemeYap` ödemeyle AYNI
 * transaction'da çağırır (koltuk satırının `place`/`cosmeticRarity`si o
 * transaction'da az önce yazıldı). Düello kimliğinde koltuk yoktur → iş yok.
 */
export async function royaleKursuBas(tx: TxOnly, royaleId: string, uid: string): Promise<BasimSonucu> {
  const koltuk = await tx.skRoyaleSeat.findUnique({
    where: { royaleId_userId: { royaleId, userId: uid } },
    select: { place: true, cosmeticRarity: true, refunded: true },
  });
  if (!koltuk || koltuk.refunded) return 'BOS';
  const kozmetik = royaleKursuKozmetigi(royaleId, koltuk.place, koltuk.cosmeticRarity);
  if (!kozmetik) return 'BOS';
  return kozmetikleriBas(tx, {
    uid,
    anahtar: ROYALE_KURSU_ANAHTARI(royaleId, uid),
    refId: royaleId,
    kozmetikIdleri: [kozmetik],
    kazanim: 'EARNED_RANK',
    etiket: `Royale #${koltuk.place}`,
    aciklama: `SK royale podium #${koltuk.place}: ${kozmetik}`,
  });
}

/** Geriye dönük: oyuncunun basılmamış royale kürsüleri (`PENDING_M2` kayıtları). Basılan sayı döner. */
export async function bekleyenRoyaleKursuleri(uid: string, limit = 50): Promise<number> {
  const koltuklar = await prisma.skRoyaleSeat.findMany({
    where: { userId: uid, refunded: false, place: { not: null }, cosmeticRarity: { not: null } },
    select: { royaleId: true },
    orderBy: { joinedAt: 'asc' },
  });
  const basilmis = await basilmisAnahtarlar(koltuklar.map((k) => ROYALE_KURSU_ANAHTARI(k.royaleId, uid)));
  let basilan = 0;
  for (const k of koltuklar.filter((x) => !basilmis.has(ROYALE_KURSU_ANAHTARI(x.royaleId, uid))).slice(0, limit)) {
    const s = await prisma.$transaction((tx) => royaleKursuBas(tx, k.royaleId, uid));
    if (s === 'BASILDI') basilan += 1;
    if (s === 'KATALOG_YOK') break;
  }
  return basilan;
}
