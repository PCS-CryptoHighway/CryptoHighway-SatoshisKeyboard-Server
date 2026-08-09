import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  seedGames,
  seedCategories,
  seedItems,
  seedMasterItems,
} from '../../src/seed/start';
import {
  TIER_GRANTS,
  ALL_BASE_EQUIPMENT_CODES,
  ALL_FUNCTION_EQUIPMENT_CODES,
  ALL_MASTER_CODES,
  TierGrantContent,
} from '../../src/features/subscription/grant/tier-grant.config';
import { EARLY_USER_REWARD_ITEMS } from '../../src/features/reward/early-user-reward.service';
import { DAILY_RETURN_CALENDAR } from '../../src/features/daily-return/daily-return.config';

/**
 * GRANT KATALOĞU × KANONİK SEED SÖZLEŞMESİ (T0-7, 2026-08-08).
 *
 * Canlı vaka: Ultimate abonelik satın alındı, Apple parayı kabul etti,
 * grant "ULTIMATE_MASTER not found" ile öldü. Kök neden: item'ı tanımlayan
 * seed dosyası HİÇBİR npm script'ine bağlı değildi — üretim eksiği elle
 * onarıldı ama yeni kurulan her ortam aynı hatayı yeniden doğuracaktı.
 * Mevcut abonelik testleri bunu YAPISAL olarak göremiyordu çünkü kendi
 * item'larını kendileri yaratıyordu.
 *
 * Bu test tam o körlüğü kapatır: KANONİK seed'i (src/seed/start.ts) koşar
 * ve grant yüzeylerinin İSTEDİĞİ her itemCode'un gerçekten doğduğunu sınar.
 * İstenen kodlar CONFIG'LERDEN TÜRETİLİR — elle liste yok; config'e eklenen
 * yeni bir kod seed'de yoksa bu test kendiliğinden kırmızıya döner.
 */

/** Bir tier/pack grant içeriğinin istediği tüm itemCode'lar. */
function codesFromGrantContent(content: TierGrantContent): string[] {
  const codes: string[] = [];
  if (content.gold > 0) codes.push('GOLD');
  if (content.boostScrolls > 0) codes.push('REFINEMENT_BOOST_SCROLL');
  if (content.copyScrolls > 0) codes.push('REFINEMENT_COPY_SCROLL');
  for (const line of content.equipment) codes.push(line.itemCode);
  for (const line of content.masters) codes.push(line.itemCode);
  return codes;
}

function allRequiredCodes(): string[] {
  const codes = new Set<string>();

  // 1. Abonelik tier grant'leri (first + monthly)
  for (const bundle of Object.values(TIER_GRANTS)) {
    for (const code of codesFromGrantContent(bundle.firstGrant)) codes.add(code);
    for (const code of codesFromGrantContent(bundle.monthly)) codes.add(code);
  }

  // 2. Starter pack grant'i
  // KALKAN §6-9: STARTER_PACK_GRANT söküldü — paket içeriğinin tek gerçeği
  // PackDefinition; onun çözülebilirliğini storefront-guard C2 tarar.

  // 3. Config'in kendi kanonik kod listeleri
  for (const code of ALL_BASE_EQUIPMENT_CODES) codes.add(code);
  for (const code of ALL_FUNCTION_EQUIPMENT_CODES) codes.add(code);
  for (const code of ALL_MASTER_CODES) codes.add(code);

  // 4. İlk-10.000 kurucu hediyesi (kayıt anında grant — signup-kritik)
  for (const code of EARLY_USER_REWARD_ITEMS) codes.add(code);

  // 5. Daily Return takvimi (28 gün, milestone item'ları)
  for (const slot of DAILY_RETURN_CALENDAR) {
    if (slot.gold > 0) codes.add('GOLD');
    for (const line of slot.items) codes.add(line.itemCode);
  }

  return [...codes].sort();
}

beforeAll(async () => {
  await resetDatabase();
  // KANONİK hat — testlerin kendi seed'i DEĞİL. Sözleşmenin sınadığı şey
  // tam olarak "gerçek kurulum bu kodları üretiyor mu" sorusudur.
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
}, 120000);

describe('Grant kataloğu × kanonik seed', () => {
  it('grant yüzeylerinin istediği HER itemCode kanonik seed ile doğar', async () => {
    const required = allRequiredCodes();
    expect(required.length).toBeGreaterThan(10); // türetme boş dönerse test kendini kandırmasın

    const existing = await prisma.item.findMany({
      where: { itemCode: { in: required } },
      select: { itemCode: true },
    });
    const existingSet = new Set(existing.map(i => i.itemCode));
    const missing = required.filter(code => !existingSet.has(code));

    // Kırmızıysa: kod bir config'e eklendi ama kanonik seed'e (item.seed.json
    // ya da start.ts#seedMasterItems) eklenmedi — ödeme SONRASI patlayan
    // "Item X not found" sınıfının doğum anı budur.
    expect(missing).toEqual([]);
  }, 60000);

  it('ULTIMATE_MASTER kanonik seed ile doğar (canlı vakanın kilidi)', async () => {
    // Yukarıdaki genel sözleşmenin içinde zaten var; bu test canlı vakayı
    // ADIYLA kilitler — genel test gevşetilirse bile bu satır konuşur.
    const item = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    expect(item).not.toBeNull();
    expect(item!.status).toBe('ACTIVE');
  }, 30000);
});
