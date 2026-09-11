/**
 * SEFER (THE OUTBOUND) — kalıcılık ve para yolunun nöbeti (2026-09-12).
 *
 * Saf kural `tests/sefer/sefer-hatti.test.ts`te zaten sınanıyor. Bu süit
 * KALICILIĞI ve PARA YOLUNU sınar: hattın bugüne kadar eksik olan yarısı.
 *
 * YEDİ YASA
 *  S1 FERAGAT GERÇEK      — seferdeki parça KUŞANILAMAZ (equip reddeder).
 *  S2 TEK SEFER           — aynı parça aynı anda iki sefere çıkamaz; kilit
 *                           `acikAnahtar` üstündeki `@unique`tir, bir
 *                           kontrol değil.
 *  S3 KAZANILMAMIŞ GEÇMEZ — `acquisition` kazanım izi taşımayan parça yola
 *                           çıkamaz (ekonomik getiri parayla alınamaz).
 *  S4 ERKEN TOPLAMA YOK   — `donus` geçmeden toplanamaz.
 *  S5 SÖZ DEĞİŞMEZ        — ödenen sayı GÖNDERİM anındaki kırılımdır; seri
 *                           sonradan değişse bile.
 *  S6 ÇİFT ÖDEME YOK      — aynı sefer iki kez toplanamaz (idempotent).
 *  S7 KAPANIŞ SERBEST BIRAKIR — toplanınca `acikAnahtar` NULL'a düşer ve
 *                           parça yeniden kuşanılabilir.
 */
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  seferDurumu,
  seferGonder,
  seferTopla,
  seferdeMi,
} from '../../src/features/sefer/sefer.service';

let USER = '';
let ITEM_ID = '';
let USER_ITEM = '';
let SATIN_ALINMIS = '';

async function bakiye(): Promise<string> {
  const core = await prisma.memoryCore.findUnique({ where: { userId: USER } });
  return core?.p1xBalance.toString() ?? '-1';
}

beforeAll(async () => {
  const t = Date.now();
  USER = `sefer${t}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id: USER,
      username: USER.toLowerCase(),
      email: `${USER.toLowerCase()}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(USER);

  // Seri günü 1 ⇒ bir slot açık ve EN KISA pencere 4 SAATTİR
  // (`SEFER_PENCERELERI`: 4h/gün1 · 8h/gün3 · 12h/gün7). 1 saat diye
  // bir pencere YOK — fikstür kanonu uydurmaz, okur.
  await prisma.userMissionProgress.upsert({
    where: { userId: USER },
    create: { userId: USER, currentStreak: 1 },
    update: { currentStreak: 1 },
  });

  // Fikstür: bir oyun + bir item + iki kopya (kazanılmış / satın alınmış).
  const game = await prisma.game.create({
    data: {
      name: `g${t}`,
      slug: `g${t}`,
      description: 'sefer test',
      status: 'ACTIVE',
      icon: '',
      gameCode: `G${t}`,
    },
  });
  const item = await prisma.item.create({
    data: {
      name: `i${t}`,
      itemCode: `SEFER_${t}`,
      gameId: game.id,
      description: 'sefer test',
      imageUrl: '',
      status: 'ACTIVE',
    },
  });
  ITEM_ID = item.id;

  const kazanilmis = await prisma.userItem.create({
    data: { userId: USER, itemId: ITEM_ID, level: 0, acquisition: 'EARNED_DROP', quantity: 1 },
  });
  USER_ITEM = kazanilmis.id;

  const satin = await prisma.userItem.create({
    data: { userId: USER, itemId: ITEM_ID, level: 1, acquisition: 'UNKNOWN', quantity: 1 },
  });
  SATIN_ALINMIS = satin.id;
});

afterAll(async () => {
  await prisma.sefer.deleteMany({ where: { userId: USER } });
  await prisma.userItem.deleteMany({ where: { userId: USER } });
  await prisma.item.deleteMany({ where: { id: ITEM_ID } });
  await prisma.$disconnect();
});

describe('SEFER · kalıcılık ve para yolu', () => {
  it('S3 · kazanım izi olmayan parça yola ÇIKMAZ', async () => {
    await expect(seferGonder(USER, SATIN_ALINMIS, 4)).rejects.toMatchObject({
      code: 'SEFER_KAZANILMAMIS',
    });
  });

  it('S2 · aynı parça iki sefere çıkamaz — YAPISAL kilit', async () => {
    const ilk = await seferGonder(USER, USER_ITEM, 4);
    expect(ilk.seferId).toBeTruthy();

    // ⚠ SERVİS SEVİYESİ YETMEZ: bugün slot tavanı 1 olduğu için ikinci
    //   gönderim zaten `SEFER_SLOT_YOK` ile düşer ve o red, kilidi ÖLÇMEZ.
    //   İlk yazımda test iki kodu da kabul ediyordu; `acikAnahtar`ı NULL'a
    //   çeviren mutasyon YEŞİL KALDI — iki farklı sebep aynı şekle sahipti.
    //   Kilit bu yüzden DOĞRUDAN indeks üstünde ölçülür.
    await expect(
      prisma.sefer.create({
        data: {
          userId: USER,
          userItemId: USER_ITEM,
          saat: 4,
          donus: new Date(Date.now() + 3600_000),
          kirilim: {},
          acikAnahtar: USER_ITEM,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('S1 · seferdeki parça KUŞANILAMAZ', async () => {
    await expect(seferdeMi(USER_ITEM)).resolves.toBe(true);
  });

  it('S4 · dönüş anı geçmeden toplanamaz', async () => {
    const d = await seferDurumu(USER);
    expect(d.acik).toHaveLength(1);
    await expect(seferTopla(USER, d.acik[0].id)).rejects.toMatchObject({
      code: 'SEFER_DONMEDI',
    });
  });

  it('S5+S6+S7 · söz değişmez · çift ödeme yok · kapanış serbest bırakır', async () => {
    const d = await seferDurumu(USER);
    const sefer = d.acik[0];
    const beklenen = sefer.kirilim.toplamP1x;

    // Saat okuması DIŞARIDAN gelir — zamanı beklemek yerine ileri sarıyoruz.
    const sonra = new Date(sefer.donus.getTime() + 1000);

    const oncekiBakiye = await bakiye();
    const ilk = await seferTopla(USER, sefer.id, sonra);
    expect(ilk.toplandi).toBe(true);
    expect(ilk.tekrar).toBe(false);
    // S5 — ödenen sayı GÖNDERİM anındaki kırılımdır.
    expect(ilk.odenenP1x).toBe(beklenen);

    const sonrakiBakiye = await bakiye();
    expect(Number(sonrakiBakiye) - Number(oncekiBakiye)).toBe(beklenen);

    // S6 — ikinci toplama ÖDEME YAPMAZ.
    const ikinci = await seferTopla(USER, sefer.id, sonra);
    expect(ikinci.tekrar).toBe(true);
    expect(await bakiye()).toBe(sonrakiBakiye);

    // S7 — kapanınca parça serbest.
    await expect(seferdeMi(USER_ITEM)).resolves.toBe(false);
    const kapali = await prisma.sefer.findUnique({ where: { id: sefer.id } });
    expect(kapali?.acikAnahtar).toBeNull();
    expect(kapali?.claimedAt).not.toBeNull();
  });

  it('S2b · kapandıktan SONRA aynı parça yeniden yollanabilir', async () => {
    const yeni = await seferGonder(USER, USER_ITEM, 4);
    expect(yeni.seferId).toBeTruthy();
    await prisma.sefer.update({
      where: { id: yeni.seferId },
      data: { claimedAt: new Date(), acikAnahtar: null },
    });
  });
});
