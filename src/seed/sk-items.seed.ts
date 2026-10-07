/**
 * SK (2.0) · M2 — tek envanterin SK eşyaları (2026-09-28, `M2-MIMARI-NOTU.md` §3.2).
 *
 * Kanonik hat `start.ts#seedMasterItems` bunu çağırır (T0-7 dersi: hiçbir
 * hattan çağrılmayan seed yeni ortamda eşyayı DOĞURMAZ). İdempotent: var olan
 * satıra dokunulmaz (`update: {}`).
 *
 *   · `SK_KEYBOARD` / `SK_MASTER` — örnek başına bir `UserItem` satırı
 *     (`quantity` 1, `level` = hesap içi seri no); kademe/seviye `SkKeyboard`da.
 *   · `SK_COSMETIC` — seri taşı ve paket kozmetikleri; hangi kozmetik olduğu
 *     çağıranın `UserItem.cosmeticVariant`/metadata'sında.
 *   · `H2O` — para yığını, `quantity` = centi-H2O (`para.rules` `H2O_UNIT_SCALE`).
 *   · `KEYS` bilerek YOK (h.42: basım yalnız sıralamadan, M3).
 *
 * `Item.metadata.sk = true` SK eşyalarını ayırır; görsel yok (`imageUrl` boş
 * dize — ekran eşyayı kendi sanatıyla çizer, uydurma ikon bağlanmaz).
 */
import type { PrismaClient } from '@prisma/client';

export const SK_ITEMS = [
  {
    itemCode: 'SK_KEYBOARD',
    name: "Satoshi's Keyboard",
    description: 'Your trading keyboard. Its tier and level set your leverage.',
    consumable: false,
    metadata: { sk: true, kind: 'KEYBOARD', stack: false },
  },
  {
    itemCode: 'SK_MASTER',
    name: 'Quantum Reforge Master',
    description: 'The Master of your keyboard ladder. Quantum Reforge raises it like a keyboard.',
    consumable: false,
    metadata: { sk: true, kind: 'MASTER', stack: false },
  },
  {
    itemCode: 'SK_COSMETIC',
    name: 'Keyboard Cosmetic',
    description: 'A cosmetic for your keyboard. It changes looks only, never power.',
    consumable: false,
    metadata: { sk: true, kind: 'COSMETIC', stack: false },
  },
  {
    itemCode: 'H2O',
    name: 'H2O',
    description: 'In-game currency for packs and Ranked batteries. Stored in hundredths.',
    consumable: true,
    metadata: { sk: true, kind: 'CURRENCY', unitScale: 100 },
  },
] as const;

export async function seedSkItems(prisma: PrismaClient): Promise<void> {
  for (const item of SK_ITEMS) {
    await prisma.item.upsert({
      where: { itemCode: item.itemCode },
      update: {},
      create: {
        itemCode: item.itemCode,
        name: item.name,
        description: item.description,
        consumable: item.consumable,
        imageUrl: '',
        status: 'ACTIVE',
        metadata: item.metadata,
      },
    });
  }
}
