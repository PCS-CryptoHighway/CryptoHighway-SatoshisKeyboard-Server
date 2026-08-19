/**
 * 🔴 FORGE ↔ EKİPMAN BAĞI — KUŞANILI ITEM SESSİZCE ÇIKARILIYOR (2026-08-18)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * The Reader'ın [203] tarifi: *"envanter - equipment - forge - activityScreen
 * - LFAScreen **bağ kurabilmeli**"*. Bağın navigasyon yarısı B1/B3 ile
 * kapandı; bu dosya **veri yarısını** ölçüyor — ve orada iki kırık buldu.
 *
 * ── KIRIK 1 · BAŞARIYLA DÖVDÜĞÜN KUŞANILI ITEM SLOTUNDAN SİLİNİYOR ────────
 * `refineItem` başarı dalı (`refinement.service.ts`):
 *     await burnItem(tx, targetItem.id, 1);          // hedefin KENDİSİ yakılır
 *     ...create({ ... level: nextLevel, quantity: 1 })  // YENİ satır
 * `burnItem` son kopyada `userItem.delete()` çağırıyor. Şema:
 *     userItem UserItem @relation(..., onDelete: Cascade)   // schema.prisma
 * → `UserItemEquipment` satırı **cascade ile sessizce siliniyor**.
 *
 * Sonuç: oyuncu kuşanılı silahını **başarıyla** güçlendiriyor ve o an
 * **çıplak kalıyor** — hiçbir yerde söylenmeden. Standard seviyelerde
 * (`calcBaseChance(level < 10) === 100`) bu **%100 tekrarlanabilir**, yani
 * bir kenar durum değil: Copy Scroll ile ilk dövmede yaşanır.
 *
 * ── KIRIK 2 · KUŞANILI ITEM FEDA LİSTESİNDE ÇIKIYOR ───────────────────────
 * `getSacrificeCandidates` yalnız `itemId` + `level` + `quantity > 0` filtresi
 * uyguluyor; **ekipman kontrolü YOK**. Oyuncuya kuşandığı item feda adayı
 * olarak sunuluyor ve seçerse aynı cascade onu slotundan siliyor.
 *
 * ── NEDEN ÖNEMLİ ──────────────────────────────────────────────────────────
 * Bu, B1/B3'te kapatılan kopmanın **veri seviyesindeki ikizi**: tören biter,
 * oyuncu bir şey kazandığını sanır, ve sistem sessizce bir şey **alır**.
 * `feedback_language_tone` çerçevesiyle: yalan değil ama **söylenmemiş bir
 * kayıp** — ve ödeyen oyuncunun (Ultimate Master abonelikten gelir) hakkına
 * dokunuyor.
 *
 * ÇİVİLENEN: dövme, hangi dalda olursa olsun, oyuncunun **ekipman kaydını
 * bozmaz**; hedef seviye atladıysa slot YENİ kayda taşınır.
 */
import prisma from '../../src/core/config/db';
import { refineItem, getSacrificeCandidates } from '../../src/features/refinement/refinement.service';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { resetDatabase } from '../utils/resetDatabase';

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const LFA = 'lfa';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();
}, 60000);

/** Hedef stack'i tazeden okur (id seviye atlayınca DEĞİŞİR — bu testin konusu). */
async function stack(level: number) {
  const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
  return prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level } },
  });
}

async function equipCount() {
  return prisma.userItemEquipment.count({ where: { userId: USER_1_ID, gameSlug: LFA } });
}

beforeEach(async () => {
  await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
});

describe('forge ↔ ekipman bağı', () => {
  it('🔴 KUŞANILI hedef BAŞARIYLA dövülünce slot BOŞALMAZ', async () => {
    const hedef = await stack(0);
    expect(hedef).not.toBeNull();
    expect(hedef!.quantity).toBe(1); // tek kopya — burnItem DELETE'e düşer

    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: hedef!.id, gameSlug: LFA, slot: 1 },
    });
    expect(await equipCount()).toBe(1);

    // Standard seviye → `calcBaseChance(0) === 100` → RNG YOK, garanti başarı.
    // Copy Scroll kullanılıyor ki feda item'ı ayrı bir değişken olmasın:
    // bu test YALNIZ hedefin yakılmasını ölçüyor.
    const res = await refineItem(USER_1_ID, {
      userItemId: hedef!.id,
      useCopyScroll: true,
    } as any);
    expect(res.success).toBe(true);
    expect(res.newLevel).toBe(1);

    // ⚠ BUGÜNKÜ DAVRANIŞ: 0 — cascade slotu sessizce siliyor.
    expect(await equipCount()).toBe(1);
  });

  it('🔴 slot YENİ (seviye atlamış) kayda taşınır — eski id ölü', async () => {
    const hedef = await stack(1); // önceki test +1'e çıkardı
    expect(hedef).not.toBeNull();

    await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: hedef!.id, gameSlug: LFA, slot: 1 },
    });

    const res = await refineItem(USER_1_ID, {
      userItemId: hedef!.id,
      useCopyScroll: true,
    } as any);
    expect(res.success).toBe(true);

    const yeni = await stack(2);
    const kayit = await prisma.userItemEquipment.findFirst({
      where: { userId: USER_1_ID, gameSlug: LFA, slot: 1 },
    });
    // Kuşanılan şey "aynı item, bir üst seviye" — oyuncunun elinden hiçbir
    // şey alınmadı, tersine güçlendi. Slot ONU göstermeli.
    expect(kayit).not.toBeNull();
    expect(kayit!.userItemId).toBe(yeni!.id);
  });

  // ⚠ BU TESTİN İLK YAZIMI YANLIŞTI VE ÖLÇÜM DÜZELTTİ.
  // "+10 stack (quantity 2) kuşanılı → listede olmamalı" diye yazmıştım;
  // KURAL cerrahi ve o vaka ZARARSIZ: iki kopyadan biri yakılınca `burnItem`
  // decrement yapar, satır YAŞAR, ekipman bozulmaz, oyuncu hâlâ +10 giyer.
  // Onu listeden çıkarmak iki kopyalı oyuncunun MEŞRU bir yeteneğini alırdı.
  // Aşağıdaki iki test gerçek ayrımı çiviliyor.
  it('🔴 SİLİNECEK + kuşanılı stack feda adayı olarak SUNULMAZ', async () => {
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    // Hedef PARAGON (+12) → `getMinSacrificeLevel(12) === STANDARD_MAX (10)`,
    // yani +10 stack FARKLI bir satır olarak feda edilebilir. O satırın
    // quantity'si 1 olursa yakma DELETE'e düşer ve cascade slotu siler.
    await prisma.userItem.updateMany({
      where: { userId: USER_1_ID, itemId: def!.id, level: 10 },
      data: { quantity: 1 },
    });
    const hedef = await prisma.userItem.upsert({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 12 } },
      update: { quantity: 1 },
      create: { userId: USER_1_ID, itemId: def!.id, level: 12, quantity: 1 },
    });
    const on = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 10 } },
    });
    expect(on!.quantity).toBe(1);

    await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
    // önce: kuşanılı DEĞİLKEN listede OLMALI (aksi hâlde test kendi kendini kandırır)
    const oncesi = await getSacrificeCandidates(USER_1_ID, hedef.id);
    expect(oncesi.some(a => a.id === on!.id)).toBe(true);

    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: on!.id, gameSlug: LFA, slot: 2 },
    });
    const sonrasi = await getSacrificeCandidates(USER_1_ID, hedef.id);
    expect(sonrasi.some(a => a.id === on!.id)).toBe(false);
  });

  it('kuşanılı ama ÇOK KOPYALI stack listede KALIR — yetenek alınmaz', async () => {
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    await prisma.userItem.updateMany({
      where: { userId: USER_1_ID, itemId: def!.id, level: 10 },
      data: { quantity: 2 },
    });
    const on = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 10 } },
    });
    const hedef = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 12 } },
    });

    await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: on!.id, gameSlug: LFA, slot: 2 },
    });

    const adaylar = await getSacrificeCandidates(USER_1_ID, hedef!.id);
    // Yakma decrement yapar (2 → 1), satır yaşar, ekipman bozulmaz.
    expect(adaylar.some(a => a.id === on!.id)).toBe(true);
  });

  it('🔴 SİLİNECEK + kuşanılı fedayı sunucu 400 ile REDDEDER', async () => {
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    await prisma.userItem.updateMany({
      where: { userId: USER_1_ID, itemId: def!.id, level: 10 },
      data: { quantity: 1 },
    });
    const on = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 10 } },
    });
    const hedef = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 12 } },
    });

    await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: on!.id, gameSlug: LFA, slot: 2 },
    });

    // Liste onu göstermiyor ama API doğrudan çağrılabilir — kapı ORADA da olmalı.
    await expect(
      refineItem(USER_1_ID, {
        userItemId: hedef!.id,
        sacrificeUserItemId: on!.id,
      } as any),
    ).rejects.toMatchObject({ code: 'SACRIFICE_ITEM_EQUIPPED' });

    // Ve red SONRASI hiçbir şey alınmamış olmalı (transaction geri sarar).
    const kalan = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 10 } },
    });
    expect(kalan!.quantity).toBe(1);
    expect(await equipCount()).toBe(1);
  });
  it('🔴 İKİZ: AYNI-STACK fedasında (quantity 2) slot BOŞALMAZ', async () => {
    // ═══ BU TEST BİR İKİZİN KANITIDIR ═══════════════════════════════════════
    // Yukarıdaki "KUŞANILI hedef başarıyla dövülünce slot boşalmaz" testi
    // TEK KOPYA yolunu çiviliyordu ve geçiyordu. Ama geri-kurma kapısı
    // `targetItem.quantity === 1` ile yazılmıştı ve o değer tx'in BAŞINDA
    // okunmuş bir bellek görüntüsüydü. Aynı-stack fedası yolunda satır
    // ARADA değişiyor ve kapı bunu göremiyordu:
    //
    //   quantity=2, hedef = feda = AYNI satır (bu meşru ve bilerek serbest)
    //     burnItem(feda)   → 2 → 1   (satır yaşar)
    //     burnItem(hedef)  → TAZE okur, 1 görür → satırı SİLER
    //                      → cascade UserItemEquipment'i götürür
    //     kapı: bellekteki ESKİ 2 ile karşılaştırır → false → GERİ KURMAZ
    //
    // Oyuncu silahını BAŞARIYLA +N+1'e çıkarır ve o anda çıplak kalır.
    // Standard'da garanti başarı olduğu için %100 tekrarlanabilir.
    // [[feedback-ikiz-ekran]]: tek yerde kapatılan kusur ikizinde yaşar.
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    await prisma.userItem.updateMany({
      where: { userId: USER_1_ID, itemId: def!.id, level: 10 },
      data: { quantity: 2 },
    });
    const on = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 10 } },
    });
    expect(on!.quantity).toBe(2);

    await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: on!.id, gameSlug: LFA, slot: 3 },
    });

    // Hedef VE feda aynı stack — liste onu sunuyor (üstteki test çiviliyor).
    const res = await refineItem(USER_1_ID, {
      userItemId: on!.id,
      sacrificeUserItemId: on!.id,
    } as any);
    expect(res.success).toBe(true);

    // Eski satır GERÇEKTEN öldü (2 − 1 feda − 1 hedef = 0)…
    const eski = await prisma.userItem.findUnique({ where: { id: on!.id } });
    expect(eski).toBeNull();

    // …ve slot yükseltilmiş stack'i gösteriyor. BOŞ DEĞİL.
    const yeni = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level: 11 } },
    });
    expect(yeni).not.toBeNull();
    const kayit = await prisma.userItemEquipment.findFirst({
      where: { userId: USER_1_ID, gameSlug: LFA, slot: 3 },
    });
    expect(kayit).not.toBeNull();
    expect(kayit!.userItemId).toBe(yeni!.id);
  });

  it('quantity 3 → hedef yakılınca satır YAŞAR, ekipman taşınmaz (yanlış alarm yok)', async () => {
    // Kapının TERS yönü. Satır hayattaysa ekipman ZATEN doğru yerdedir ve
    // ikinci bir kayıt açmak ÇİFT KUŞANMA üretirdi — düzeltmenin kendi
    // yanlış alarmını engelleyen test budur.
    //
    // ⚠ KURGU DÜZELTİLDİ: ilk yazımda +12 stack'e Copy Scroll veriyordum ve
    // servis haklı olarak reddetti ("Copy Scroll only works for Standard").
    // Testin konusu tier kuralı değil, geri-kurma kapısı — o yüzden vaka
    // STANDARD seviyeye taşındı ve aynı-stack fedasıyla koşuluyor.
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    const SEVIYE = 5;
    await prisma.userItem.deleteMany({
      where: { userId: USER_1_ID, itemId: def!.id, level: { in: [SEVIYE, SEVIYE + 1] } },
    });
    const hedef = await prisma.userItem.create({
      data: { userId: USER_1_ID, itemId: def!.id, level: SEVIYE, quantity: 3 },
    });

    await prisma.userItemEquipment.deleteMany({ where: { userId: USER_1_ID } });
    await prisma.userItemEquipment.create({
      data: { userId: USER_1_ID, userItemId: hedef.id, gameSlug: LFA, slot: 4 },
    });

    const res = await refineItem(USER_1_ID, {
      userItemId: hedef.id,
      sacrificeUserItemId: hedef.id, // aynı stack: 3 → 2 (feda) → 1 (hedef)
    } as any);
    expect(res.success).toBe(true);

    const kalan = await prisma.userItem.findUnique({ where: { id: hedef.id } });
    expect(kalan).not.toBeNull(); // satır YAŞIYOR
    expect(kalan!.quantity).toBe(1);

    // Ekipman ESKİ satırda kalır ve TEK kayıttır — çift kuşanma yok.
    const kayitlar = await prisma.userItemEquipment.findMany({
      where: { userId: USER_1_ID, gameSlug: LFA },
    });
    expect(kayitlar).toHaveLength(1);
    expect(kayitlar[0].userItemId).toBe(hedef.id);
  });
});
