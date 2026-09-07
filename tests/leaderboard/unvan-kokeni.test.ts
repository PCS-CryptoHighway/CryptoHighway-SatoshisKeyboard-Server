/**
 * UNVAN KÖKENİ — kazanılmış set ile SATIN ALINMIŞ set ekranda ayrılabilmeli.
 * PK-doktrin-19.
 *
 * ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
 * `IDENTITY_SETS` başlığı *"Unvan KAZANILIR, satılamaz"* diyordu — KOD onu
 * SÖYLEMİYORDU: yalnız 5 parçanın SAHİPLİĞİNE bakıyor, parçaların NASIL
 * geldiğine değil. Ve Reader'ın 2026-08-11 direktifi mevcut doktrinleri
 * KOSTÜM (satılabilir) ilan ediyor. Yani sıralamada gösterilen bir KİMLİK
 * UNVANI, satın alınabilir bir setten doğuyordu ve yorum bunu "kazanılır"
 * diye anlatıyordu ([[feedback_yorum_kodu_taklit_eder]]).
 *
 * ⚠ UNVAN KALDIRILMADI — kaldırmak, setleri toplamış her oyuncuyu bir gecede
 * unvansız bırakırdı (sessiz kayıp). Unvan artık KÖKENİNİ TAŞIYOR.
 *
 * ⚠ VE BU TEST DAVRANIŞI SINAR, METNİ DEĞİL: `identityTitleEarned` yalnız
 * BEŞİN BEŞİ DE kazanılmışsa true. "En az biri" yetseydi, dört parçayı satın
 * alıp birini kazanan oyuncu hepsini kazanana EŞİT görünürdü.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { kazanilmisMi } from '../../src/features/user/item/kazanim';
import {
  kimlikSatirlariniTopla,
  unvanHesapla,
} from '../../src/features/leaderboard/leaderboard.service';

const BUSHIDO = [
  'BUSHIDO_ZANSHIN_BLADE',
  'BUSHIDO_ENSO_BRUSH',
  'BUSHIDO_MUSHIN_KEYS',
  'BUSHIDO_FUDO_EMBER',
  'BUSHIDO_IKKEN_TAIKO',
];

let userId = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow();
  userId = u.id;
  // Set parçaları test tohumunda olmayabilir — fixture BURADA doğar
  // (ölçüldü: `Item` tablosu test seed'inde kurulmuyor).
  for (const code of BUSHIDO) {
    await prisma.item.upsert({
      where: { itemCode: code },
      update: {},
      create: {
        itemCode: code,
        name: code,
        description: 'PK-doktrin-19 fixture',
        imageUrl: 'https://example.invalid/i.png',
        status: 'ACTIVE',
      } as never,
    });
  }
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.userItem.deleteMany({ where: { userId } });
});

/** Beş parçayı verir; `kazanilanAdet` tanesi KAZANILMIŞ izle. */
async function seti(kazanilanAdet: number) {
  for (let i = 0; i < BUSHIDO.length; i++) {
    const kazanildi = i < kazanilanAdet;
    await prisma.$transaction(tx =>
      addUserItemByCode(
        tx, userId, BUSHIDO[i], 1, 0,
        kazanildi ? 'EARNED' : 'PURCHASE',
        kazanildi ? 'EARNED_RANK' : 'PURCHASED_CASH',
      ),
    );
  }
}

/**
 * SERVİSİN KENDİ KURALINI ÇAĞIRIR — kopyasını DEĞİL.
 * ⚠ İlk yazımda bu fonksiyon hesabı KENDİ kuruyordu; sonuç, servisin
 * hesabını bozan iki mutasyonun yalnız KAYNAK ÇİVİSİYLE yakalanmasıydı —
 * davranış testleri kendi kopyalarını sınadığı için YEŞİL kalıyordu
 * ([[feedback_nobet_sadakati]] · [[feedback_mutasyon_yesil_kalirsa]]).
 */
async function unvanKazanildiMi(): Promise<boolean> {
  const satirlar = await prisma.userItem.findMany({
    where: { userId, item: { itemCode: { in: BUSHIDO } } },
    select: { userId: true, acquisition: true, item: { select: { itemCode: true } } },
  });
  // ⚠ BESLEME DE SERVİSİN KENDİSİNDEN: kural doğru koşup beslemesi
  // boşaltılsa test yeşil kalırdı — bir mutasyon (`false && kazanilmisMi(…)`)
  // tam bunu yaptı ve METİN ÇİVİSİ de kandı, çünkü mutasyon o metni
  // KORUYORDU ([[feedback_varlik_sorgusu_kordur]]).
  const { codesByUser, kazanilanKodlar } = kimlikSatirlariniTopla(satirlar);
  return unvanHesapla(
    codesByUser.get(userId) ?? new Set(),
    kazanilanKodlar.get(userId),
  )?.earned === true;
}

/** Unvanın KENDİSİ verildi mi (köken ne olursa olsun). */
async function unvanVarMi(): Promise<boolean> {
  const satirlar = await prisma.userItem.findMany({
    where: { userId, item: { itemCode: { in: BUSHIDO } } },
    select: { userId: true, acquisition: true, item: { select: { itemCode: true } } },
  });
  const { codesByUser } = kimlikSatirlariniTopla(satirlar);
  return unvanHesapla(codesByUser.get(userId) ?? new Set())?.title !== undefined;
}

describe('unvan kökeni — kazanılmış ≠ satın alınmış', () => {
  it('🔴 VAKUM: fixture ayakta (5 parça da tabloda)', async () => {
    const n = await prisma.item.count({ where: { itemCode: { in: BUSHIDO } } });
    expect(n).toBe(5);
    expect(userId).toBeTruthy();
  });

  it('🔴 BEŞİN BEŞİ DE KAZANILMIŞ → unvan KAZANILMIŞ', async () => {
    await seti(5);
    expect(await unvanKazanildiMi()).toBe(true);
  });

  it('🔴 BEŞİ DE SATIN ALINMIŞ → unvan var AMA kazanılmış DEĞİL', async () => {
    await seti(0);
    // Unvanın KENDİSİ verilir (set tam) — kaldırmak sessiz kayıp olurdu.
    expect(await unvanVarMi()).toBe(true);
    // …ama KÖKEN ayrışır.
    expect(await unvanKazanildiMi()).toBe(false);
  });

  it('🔴 DÖRDÜ SATIN ALINMIŞ + BİRİ KAZANILMIŞ → kazanılmış DEĞİL', async () => {
    // "En az biri kazanılmış" kuralı olsaydı bu satır hepsini kazanana
    // EŞİT görünürdü. Kazanım kanıtı ancak TAM olduğunda kanıttır.
    await seti(1);
    expect(await unvanKazanildiMi()).toBe(false);
  });

  it('🔴 DÖRDÜ KAZANILMIŞ + BİRİ SATIN ALINMIŞ → hâlâ kazanılmış DEĞİL', async () => {
    await seti(4);
    expect(await unvanKazanildiMi()).toBe(false);
  });

  it('🔴 GÖÇ DÜRÜSTLÜĞÜ: `UNKNOWN` köken kazanım SAYILMAZ', async () => {
    // Göçte eski satırların kökeni UNKNOWN doğdu (uydurulmadı). O satırlar
    // rozet BASMAZ — yoksa göç, kimsenin kazanmadığı bir kanıt üretirdi.
    for (const code of BUSHIDO) {
      await prisma.$transaction(tx =>
        addUserItemByCode(tx, userId, code, 1, 0, 'EARNED', 'UNKNOWN'),
      );
    }
    expect(await unvanKazanildiMi()).toBe(false);
  });

  it('🔴 SET EKSİKSE unvan da kazanım da YOK', async () => {
    for (const code of BUSHIDO.slice(0, 4)) {
      await prisma.$transaction(tx =>
        addUserItemByCode(tx, userId, code, 1, 0, 'EARNED', 'EARNED_RANK'),
      );
    }
    expect(await unvanKazanildiMi()).toBe(false);
  });

  it('🔴 KAYNAK ÇİVİSİ — servis KÖKENİ GERÇEKTEN OKUYOR (kural değil, BESLEME)', async () => {
    // Yukarıdaki testler artık servisin KENDİ kuralını (`unvanHesapla`)
    // çağırıyor — yani KURAL davranışla çivili. Bu test kuralı DEĞİL,
    // ona giden BESLEMEYİ çiviler: `acquisition` `select`ten düşerse
    // `kazanilan` kümesi sessizce boşalır, kural doğru koşar ve yanlış
    // cevap verir — hiçbir davranış testi kırılmaz
    // ([[feedback_vakum_basari]]: boş kümede her iddia doğrudur).
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/leaderboard/leaderboard.service.ts'),
      'utf8',
    ) as string;
    expect(govde).toMatch(/acquisition:\s*true/);
    expect(govde).toContain('kazanilmisMi(ui.acquisition)');
    // Ve servis kuralı KENDİ ELİYLE tekrarlamıyor — tek yerden çağırıyor.
    expect(govde).toContain('unvanHesapla(owned, kazanilanKodlar.get(r._userId))');
  });
});
