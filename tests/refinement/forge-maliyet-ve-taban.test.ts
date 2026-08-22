/**
 * 🔴 FORGE MALİYET + ŞANS FORMÜLLERİ — DOĞRU AMA KAPISIZDI (2026-08-22)
 *
 * ═══ KUSUR NEYDİ ══════════════════════════════════════════════════════════
 * `refinement.service.ts` üç saf formül taşıyor:
 *     calcP1xCost   = targetLevel × 1_000_000_000
 *     calcGoldCost  = targetLevel
 *     calcBaseChance: 100 (Standard) → 99 (Paragon +0) → −0.0748/seviye → 25 taban
 * Üçü de KODDA doğruydu; hiçbiri TESTTE çivili değildi.
 *
 * ═══ NASIL GÖRÜNÜYORDU ════════════════════════════════════════════════════
 * Yeşil bir süit. `grep -rn "0.0748" tests/` → 0 isabet: eğim, taban ve
 * `distFromParagon <= 0 → 99` dalı hiç sınanmıyordu. Var olan tek maliyet
 * kanıtı (`tests/refinement/refinement.test.ts` SEMBOL `p1xCost` /
 * `goldCost`) nextLevel = 1 üzerindeydi — ve n = 1'de `n × k` ile sabit `k`
 * AYIRT EDİLEMEZ. Yani `targetLevel * 1_000_000_000` yerine sabit
 * `1_000_000_000` (ya da `targetLevel` yerine sabit `1`) yazılsa süit YEŞİL
 * KALIRDI: ölçek sessizce çöker, kimse duymazdı ("Ölçek Sessiz Yuvarlar").
 *
 * ═══ NEDEN BU ÇÖZÜM ═══════════════════════════════════════════════════════
 * Ölçek ancak EN AZ ÜÇ farklı n ile ayırt edilir; eğim ancak İKİ komşu
 * seviyenin FARKI ile; taban ancak eğimin 25'in altına indiği seviyelerde.
 * Bunların hiçbiri HTTP'den ucuz ölçülemez (1000+ seviyeli item kurmak
 * pahalı ve kırılgan), bu yüzden üç fonksiyon `export` edildi — DAVRANIŞ
 * DEĞİŞMEDİ, tek rakama dokunulmadı (`git diff` yalnız `export` gösterir).
 * Export'un kendisi bir tuzak doğurur: kapı yalnız export'u ölçerse rotanın
 * o formülü KULLANDIĞINI ölçmemiş olur. Bu yüzden alttaki "BAĞ TANIĞI"
 * bloğu HTTP üzerinden koşar ve KASTEN nextLevel ≠ 1 seçer.
 *
 * ═══ ⚠ PLANIN BİR SINIR İDDİASI ÖLÇÜMLE ÇÜRÜDÜ ════════════════════════════
 * Kalem "calcBaseChance(1009) > 25 iken calcBaseChance(1010) === 25" diyordu.
 * ÖLÇÜLDÜ — YANLIŞ: taban 1009'dan ÇOK ÖNCE devreye giriyor.
 *     chance = 99 − (level − 10 − 1) × 0.0748  ⇒  25'e iniş: level ≈ 1000.3
 *     calcBaseChance(1000) = 25.0228  (> 25)
 *     calcBaseChance(1001) = 25       (taban)
 *     calcBaseChance(1009) = 25 · calcBaseChance(1010) = 25
 * Aşağıya GERÇEK kırılma noktası (1000 ↔ 1001) çivilendi. Formül
 * DEĞİŞTİRİLMEDİ — LFA/Forge sayıları DONUK; kapı sayıyı düzeltmez, dondurur.
 */
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import {
  calcP1xCost,
  calcGoldCost,
  calcBaseChance,
  STANDARD_MAX,
  PARAGON_MAX,
} from '../../src/features/refinement/refinement.service';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { resetDatabase } from '../utils/resetDatabase';

type TestUser = { idToken: string; localId: string };

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
let user1: TestUser;
const auth = (user: TestUser) => `Bearer ${user.idToken}`;

/* ── ALTIN TABLOLAR ──────────────────────────────────────────────────────────
 * Üç n ŞART: tek n ölçeği ayırt etmez, iki n bir doğrunun eğimini verir ama
 * "sabit mi lineer mi" sorusunu bir uç noktada bırakır. Üçüncüsü tavandan
 * (Ancient +0 = 1010) alındı ki büyük ölçek de kapsansın.                  */
const P1X_ALTIN: ReadonlyArray<readonly [number, number]> = [
  [1, 1_000_000_000],
  [7, 7_000_000_000],
  [1010, 1_010_000_000_000],
];

const GOLD_ALTIN: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [7, 7],
  [1010, 1010],
];

/**
 * Altın tabloyu koşar, KARŞILAŞTIRILAN kalem sayısını döndürür.
 *
 * ⚠ İçeride jest `expect`i KULLANILMAZ, kasten: aşağıdaki sentetik dedektör
 * kanıtı bu fonksiyonu `toThrow` ile yakalıyor ve yakalanan bir jest matcher
 * hatası koşucunun "suppressed errors" defterine düşüp suçsuz bir testi
 * kırmızıya çevirebilir. Kendi hatasını atar, kendi diliyle konuşur.
 */
function tabloyuKosla(
  fn: (n: number) => number,
  tablo: ReadonlyArray<readonly [number, number]>,
): number {
  // VAKUM: boş/kısa tablo "her şey geçti" diye YEŞİL kalamaz — `all([])` tuzağı.
  if (tablo.length < 3) {
    throw new Error(`VAKUM: altın tablo ${tablo.length} kalem — en az 3 şart`);
  }
  let sayilan = 0;
  for (const [girdi, beklenen] of tablo) {
    const bulunan = fn(girdi);
    if (bulunan !== beklenen) {
      throw new Error(`ÇİVİ KIRILDI: f(${girdi}) = ${bulunan}, beklenen ${beklenen}`);
    }
    sayilan += 1;
  }
  return sayilan;
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();
  user1 = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

// ═════════════════════════════════════════════════════════════════════════════
// VAKUM — DEDEKTÖRÜN KENDİSİ SINANIR (günün durumuna DEĞİL, sentetik girdiye
// çapalanır: bu blok kod düzelse de bozulsa da aynı şeyi kanıtlar)
// ═════════════════════════════════════════════════════════════════════════════
describe('VAKUM · kapı gerçekten ölçüyor mu', () => {
  it('ölçeği düşürülmüş SENTETİK formülü yakalar', () => {
    // `targetLevel * 1_000_000_000` yerine sabit `1_000_000_000` — bugünkü
    // süitin GÖREMEDİĞİ mutasyonun birebir taklidi.
    const olcegiDusurulmus = (_n: number): number => 1_000_000_000;
    expect(() => tabloyuKosla(olcegiDusurulmus, P1X_ALTIN)).toThrow(/ÇİVİ KIRILDI/);
  });

  it('kimlik yerine sabit dönen SENTETİK formülü yakalar', () => {
    // `calcGoldCost = targetLevel` yerine sabit `1`.
    const kimlikYerineSabit = (_n: number): number => 1;
    expect(() => tabloyuKosla(kimlikYerineSabit, GOLD_ALTIN)).toThrow(/ÇİVİ KIRILDI/);
  });

  it('BOŞ tabloyu "temiz" saymaz', () => {
    expect(() => tabloyuKosla(calcP1xCost, [])).toThrow(/VAKUM/);
  });

  it('altın tablolar en az üç örnek taşır', () => {
    expect(P1X_ALTIN.length).toBeGreaterThanOrEqual(3);
    expect(GOLD_ALTIN.length).toBeGreaterThanOrEqual(3);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 1 · ÖLÇEK — P1X maliyeti
// ═════════════════════════════════════════════════════════════════════════════
describe('calcP1xCost · ÖLÇEK', () => {
  it('targetLevel × 1e9 — üç farklı n ile çivili', () => {
    expect(tabloyuKosla(calcP1xCost, P1X_ALTIN)).toBe(P1X_ALTIN.length);
  });

  it('lineerdir — n katlanınca maliyet de katlanır (sabit formül elenir)', () => {
    expect(calcP1xCost(7)).toBe(calcP1xCost(1) * 7);
    expect(calcP1xCost(1010)).toBe(calcP1xCost(1) * 1010);
    expect(calcP1xCost(0)).toBe(0);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2 · GOLD maliyeti
// ═════════════════════════════════════════════════════════════════════════════
describe('calcGoldCost · ÖLÇEK', () => {
  it('targetLevel — üç farklı n ile çivili', () => {
    expect(tabloyuKosla(calcGoldCost, GOLD_ALTIN)).toBe(GOLD_ALTIN.length);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3 · ŞANS EĞRİSİ — Standard tavanı, Paragon +0 dalı, 0.0748 eğimi
// ═════════════════════════════════════════════════════════════════════════════
describe('calcBaseChance · EĞRİ', () => {
  it('Standard (0-9) her zaman %100', () => {
    expect(calcBaseChance(0)).toBe(100);
    expect(calcBaseChance(5)).toBe(100);
    expect(calcBaseChance(STANDARD_MAX - 1)).toBe(100);
  });

  it('STANDARD_MAX = 10 bir UÇURUMDUR: 100 → 99 (Paragon +0 dalı)', () => {
    // `if (distFromParagon <= 0) return 99;` dalı — bugüne dek SIFIR kez sınandı.
    expect(STANDARD_MAX).toBe(10);
    expect(calcBaseChance(STANDARD_MAX - 1)).toBe(100);
    expect(calcBaseChance(STANDARD_MAX)).toBe(99);
  });

  it('Paragon +1 hâlâ 99 — erime BİR SONRAKİ seviyede başlar', () => {
    expect(calcBaseChance(11)).toBe(99);
    expect(calcBaseChance(12)).toBeCloseTo(98.9252, 6);
  });

  it('eğim seviye başına TAM 0.0748 ve SABİT', () => {
    const adimlar = [11, 12, 13, 14, 15];
    // VAKUM: pencere en az üç fark üretmeli, yoksa "sabit eğim" iddiası boş.
    expect(adimlar.length - 1).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < adimlar.length - 1; i += 1) {
      expect(calcBaseChance(adimlar[i]) - calcBaseChance(adimlar[i + 1])).toBeCloseTo(0.0748, 6);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4 · TABAN (%25) VE GERÇEK KIRILMA NOKTASI
// ═════════════════════════════════════════════════════════════════════════════
describe('calcBaseChance · TABAN', () => {
  it('taban 1000 ↔ 1001 arasında devreye girer (ÖLÇÜLEN sınır)', () => {
    // Planın "1009 > 25" iddiası ölçümle çürüdü; gerçek kırılma BURASI.
    expect(calcBaseChance(1000)).toBeGreaterThan(25);
    expect(calcBaseChance(1000)).toBeCloseTo(25.0228, 4);
    expect(calcBaseChance(1001)).toBe(25);
  });

  it('taban ALTINA inilemez — uzak seviyelerde de tam 25', () => {
    expect(calcBaseChance(1009)).toBe(25);
    expect(calcBaseChance(2000)).toBe(25);
    expect(calcBaseChance(11010)).toBe(25); // Primal Ancient
  });

  it('PARAGON_MAX = 1010 sınırını GEÇMEK şansı SIFIRLAMAZ (tier-bağımsız eğri)', () => {
    // Ancient +0'a geçiş bir "yeni tier, yeni %99" değildir. Bir gün tier
    // sıfırlaması eklenirse burası kırılır.
    expect(PARAGON_MAX).toBe(1010);
    expect(calcBaseChance(PARAGON_MAX - 1)).toBe(25);
    expect(calcBaseChance(PARAGON_MAX)).toBe(25);
    expect(calcBaseChance(PARAGON_MAX + 1)).toBe(25);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5 · BAĞ TANIĞI — rota bu formülleri GERÇEKTEN kullanıyor mu
//     (export'u sınamak yetmez: kapı KULLANIMI ölçmeli)
// ═════════════════════════════════════════════════════════════════════════════
describe('BAĞ TANIĞI · GET /refinement/preview', () => {
  it('nextLevel = 11 — ölçek rotadan da görünür (sabit 1e9 / sabit 1 BURADA kırılır)', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 10 },
    });
    // VAKUM: fikstür yoksa aşağıdaki iddialar hiç koşmaz ve test sessizce geçerdi.
    expect(item).not.toBeNull();

    const res = await request(app)
      .get(`/refinement/preview/${item!.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.currentLevel).toBe(10);
    expect(res.body.data.nextLevel).toBe(11);
    // Hem formülle hem HAM sayıyla: formül tarafı bağı, ham sayı ölçeği tutar.
    expect(res.body.data.p1xCost).toBe(calcP1xCost(11));
    expect(res.body.data.p1xCost).toBe(11_000_000_000);
    expect(res.body.data.goldCost).toBe(calcGoldCost(11));
    expect(res.body.data.goldCost).toBe(11);
    // Paragon +0 dalı rotadan: mevcut süit yalnız 100'ü görüyordu.
    expect(res.body.data.baseChance).toBe(calcBaseChance(10));
    expect(res.body.data.baseChance).toBe(99);
  });

  it('taban seviyesi — %25 ve 1e12 ölçeği rotadan da CANLI', async () => {
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    expect(def).not.toBeNull();
    const yuksek = await prisma.userItem.create({
      data: { userId: USER_1_ID, itemId: def!.id, level: 1001, quantity: 1 },
    });

    const res = await request(app)
      .get(`/refinement/preview/${yuksek.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.currentLevel).toBe(1001);
    expect(res.body.data.baseChance).toBe(25);
    expect(res.body.data.p1xCost).toBe(calcP1xCost(1002));
    expect(res.body.data.p1xCost).toBe(1_002_000_000_000);
    expect(res.body.data.goldCost).toBe(calcGoldCost(1002));
    expect(res.body.data.goldCost).toBe(1002);
  });
});
