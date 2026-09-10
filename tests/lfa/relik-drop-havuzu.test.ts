/**
 * RELİK DROP HAVUZUNDA DEĞİLDİR — R2 "çıkar" (T23 · 2026-09-11 · READER_RUNBOOK 0j · indeks:6.4)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `resolveTieredDrop` havuzu ACTIVE + consumable=false TÜM eşyalardan seçiyordu.
 * Prod ölçümü (2026-09-10): 39 havuz eşyasının 15'i doktrin reliğiydi (%38).
 * Kimlik nesnesi rastgele düşüyor ve düştüğü an Gold'a satılabiliyordu —
 * onboarding'deki *"yaldız oyunda kazanılır, asla satın alınmaz"* cümlesi
 * yalan kalıyordu (abonelik combo'yu, combo drop'u büyütür: dolaylı satın alma).
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Havuz TEK KAYNAK (`kademeliDropHavuzu`) ve relik öneklerini DIŞLAR.
 * 2. 🔴 UÇTAN UCA: yalnız relikler + tek normal eşya varken drop DAİMA normal
 *    eşyayı verir (süzgeç yalnız yardımcıda değil, seçicinin KENDİSİNDE).
 * 3. 🔴 SAHİPLİK KORUNUR: süzgeç bir sorgu koşuludur; sahip olunan reliğe dokunmaz.
 * 4. VAKUM: havuz boş değil; önek listesi üç Order'la birebir (BUSHIDO · TEMPEST · TETSU).
 *
 * ⚠ LFA MEKANİĞİNE SIFIR TEMAS: tier/oran/level/quantum değişmedi — yalnız
 *   hangi eşyanın havuzda OLDUĞU. (Mühür: LFA mekaniği DONUK — bu bir üyelik süzgeci.)
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  DOKTRIN_RELIK_ONEKLERI,
  kademeliDropHavuzu,
  resolveDrop,
} from '../../src/features/lfa/lfa.drop';

const USER = 'relik-drop-havuzu-user';
const RELIKLER = ['BUSHIDO_TEST_KATANA', 'TEMPEST_TEST_MASK', 'TETSU_TEST_HAMMER'] as const;
const NORMAL = 'RELIK_TEST_NORMAL_BLADE';
let normalId = '';
let bushidoId = '';

const esya = (itemCode: string) =>
  prisma.item.create({
    data: {
      name: itemCode,
      imageUrl: 'https://example.com/item.png',
      itemCode,
      consumable: false,
      description: 'relik drop havuzu fixture',
      status: 'ACTIVE',
    },
  });

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: USER,
      username: USER,
      email: `${USER}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  for (const kod of RELIKLER) {
    const r = await esya(kod);
    if (kod === 'BUSHIDO_TEST_KATANA') bushidoId = r.id;
  }
  normalId = (await esya(NORMAL)).id;
  // Sahiplik: oyuncu bir reliğe ZATEN sahip — süzgeç buna dokunmamalı.
  await prisma.userItem.create({
    data: { userId: USER, itemId: bushidoId, level: 0, quantity: 1, origin: 'EARNED', acquisition: 'EARNED_EVENT' },
  });
}, 120_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('RELİK DROP HAVUZUNDA DEĞİLDİR', () => {
  it('VAKUM · havuz boş değil ve normal eşyayı taşıyor (süzgeç her şeyi silmiyor)', async () => {
    const havuz = await kademeliDropHavuzu();
    expect(havuz.length).toBeGreaterThan(0);
    expect(havuz.map(i => i.itemCode)).toContain(NORMAL);
  });

  it('🔴 1 · havuzda doktrin reliği SIFIR (üç önek de dışarıda)', async () => {
    const havuz = await kademeliDropHavuzu();
    const sizan = havuz.filter(i => DOKTRIN_RELIK_ONEKLERI.some(onek => i.itemCode.startsWith(onek)));
    expect(sizan.map(i => i.itemCode)).toEqual([]);
    // Ve fixture gerçekten üç reliği DB'ye koydu — dışlama boşluğa bakmıyor (vakum).
    expect(await prisma.item.count({ where: { itemCode: { in: [...RELIKLER] } } })).toBe(3);
  });

  it('🔴 2 · UÇTAN UCA: relikler + tek normal eşya → drop DAİMA normal eşyayı verir', async () => {
    for (const tier of ['Normal', 'Paragon', 'Ancient', 'Primal', 'Normal', 'Normal']) {
      const sonuc = await resolveDrop(USER, tier);
      expect(sonuc).not.toBeNull();
      expect(sonuc?.itemCode).toBe(NORMAL);
    }
    // Düşen eşya envantere yazıldı (mekanik dokunulmadı: level tier'a göre, sayı artar).
    const dusen = await prisma.userItem.findMany({ where: { userId: USER, itemId: normalId } });
    expect(dusen.reduce((t, u) => t + u.quantity, 0)).toBe(6);
  });

  it('🔴 3 · SAHİPLİK KORUNUR: sahip olunan relik havuz süzgecinden ETKİLENMEZ', async () => {
    await kademeliDropHavuzu();
    const sahip = await prisma.userItem.findFirst({ where: { userId: USER, itemId: bushidoId } });
    expect(sahip).not.toBeNull();
    expect(sahip?.quantity).toBe(1);
    // Relik satırı da DB'de duruyor — "çıkar" havuzdan çıkarmaktır, silmek değil.
    expect(await prisma.item.count({ where: { id: bushidoId, status: 'ACTIVE' } })).toBe(1);
  });

  it('4 · önek listesi Order sözlüğüyle birebir — üç Order, üç önek', () => {
    expect([...DOKTRIN_RELIK_ONEKLERI]).toEqual(['BUSHIDO_', 'TEMPEST_', 'TETSU_']);
  });
});
