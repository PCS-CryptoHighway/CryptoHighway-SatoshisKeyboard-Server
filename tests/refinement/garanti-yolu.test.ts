/**
 * 🔴 %100 GARANTİ YOLU — YAYINLANMIŞ BİR TAAHHÜT, SIFIR NÖBET (2026-09-09)
 *
 * ═══ KUSUR NEYDİ ══════════════════════════════════════════════════════════
 * "Quantum Reforge %100 garantilidir" cümlesi bu projede bir cila değil bir
 * UYUM TAAHHÜDÜDÜR. Yazılı olduğu yerler ölçüldü:
 *   · docs/privacy-policy.md — "deterministic 100%-guaranteed upgrade path:
 *     committing maximum resources (an equal-level sacrifice item plus
 *     5 Boost Scrolls) always succeeds"
 *   · Apple inceleme notu + DisclaimerViewModel (EN+TR)
 *   · Oyuncu metni `tier.tut.ancient.desc` — taahhüdü ARİTMETİKLE söylüyor:
 *     "25 + 50 + 25 = 100"
 * Taahhüdü fiilen taşıyan üç sayı `refinement.service.ts` içindeydi:
 *   BOOST_CHANCE_PER_SCROLL = 5 · MAX_BOOST_SCROLLS = 5 · EQUAL_LEVEL_BONUS = 50
 *
 * ═══ NASIL GÖRÜNÜYORDU ════════════════════════════════════════════════════
 * Yeşil bir süit. KAPSAM + YÖNTEM ile ölçüldü (2026-09-09):
 *   grep -rln "isGuaranteed|effectiveChance|BOOST_CHANCE|boostItemCount|
 *              EQUAL_LEVEL_BONUS|MAX_BOOST_SCROLLS" tests/   →  SIFIR dosya
 * tests/refinement/ altında beş dosya vardı; `forge-maliyet-ve-taban.test.ts`
 * YALNIZ taban eğrisini (calcBaseChance) çiviliyor, boost/equal aritmetiğine
 * HİÇ dokunmuyordu. Yani `5` → `4` tek karakterlik bir değişiklik oyun
 * sonunda tavanı 95'te bırakır (25 + 50 + 5×4 = 95), taahhüdü YALANA çevirir
 * ve BÜTÜN SÜİT YEŞİL KALIRDI.
 *
 * ═══ NEDEN BU KAPI ════════════════════════════════════════════════════════
 * Ölçüm (bu commit, gerçek `calcBaseChance` ile, 0..11009 = refine
 * edilebilir 11.010 iç seviyenin TAMAMI):
 *   scroll'suz garanti .....    667 seviye
 *   1 / 2 / 3 / 4 scroll ...  66 / 67 / 67 / 67 seviye
 *   5 SCROLL ZORUNLU ....... 10.076 seviye  (%91,5 — TÜM Ancient + TÜM Primal)
 *   ulaşılamaz seviye ......      0        (kurban + 5 scroll HER YERDE 100)
 * Yani bu üç sabit "denge ayarı" değil, GARANTİNİN KENDİSİDİR; oyun sonunda
 * son 25 puanı kapatan tek kol Boost Scroll'dur.
 *
 * ⚠ RAKAMLAR DONUK. Bu kapı sayıyı DÜZELTMEZ, DONDURUR (LFA/Forge mekaniği
 *   değiştirilmez). Kapı iki katmanda birden ölçer, kasten:
 *     · SABİT katmanı — aritmetik yasa (mutasyon A ve B burada kırılır)
 *     · BAĞ TANIĞI    — rota o sabitleri GERÇEKTEN kullanıyor mu (HTTP)
 *   Yalnız sabitleri ölçmek "export'u sınamak"tır; yalnız rotayı ölçmek
 *   eğrinin ucunu kaçırır.
 *
 * ═══ ⚠ KAPSAM SINIRI (gizlenmiyor) ════════════════════════════════════════
 * Bu kapı ORANI ölçer: taahhüt edilen kaynakla oyuncuya gösterilen ve
 * hesaplanan yüzde. `refineItem` içindeki ZAR ATIŞINI (`Math.random()`)
 * ölçmez — onun için tohumlanabilir bir rastgelelik kaynağı gerekir ve o
 * AYRI bir kalemdir. Ölçülen yüzey doğru yüzeydir: uyum taahhüdü
 * "%100 gösterildiğinde gerçekten 100'dür" cümlesidir ve `effectiveChance`
 * 100'e ulaştığında `Math.random() * 100 <= 100` her zaman doğrudur.
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import {
  calcBaseChance,
  STANDARD_MAX,
  PARAGON_MAX,
  BOOST_CHANCE_PER_SCROLL,
  MAX_BOOST_SCROLLS,
  EQUAL_LEVEL_BONUS,
} from '../../src/features/refinement/refinement.service';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { zarTutar } from '../../src/features/refinement/refinement.service';
import { resetDatabase } from '../utils/resetDatabase';

type TestUser = { idToken: string; localId: string };

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const ANCIENT_MAX = 11010; // servis-özel; refine edilebilir en yüksek iç seviye 11009
let user1: TestUser;
const auth = (user: TestUser) => `Bearer ${user.idToken}`;

/**
 * Servisin 8. adımının BİREBİR modeli:
 *   effectiveChance = min(baseChance + equalBonus + boostCount × per, 100)
 * `per` / `eq` / `maxs` PARAMETRE — böylece dedektörün kendisi sentetik
 * (koddan bağımsız) girdiyle sınanabilir. Standard'da `equalLevelBonus`
 * servis tarafında HİÇ set edilmiyor (yalnız non-standard dalda) — model
 * o dalı da taklit eder, yoksa "yasa" gerçeğin değil kendisinin kopyası olur.
 */
function tavanSans(level: number, per: number, eq: number, maxs: number): number {
  const taban = calcBaseChance(level);
  const esit = level < STANDARD_MAX ? 0 : eq;
  return Math.min(taban + esit + maxs * per, 100);
}

/** Bugünkü kod sabitleriyle tavan. */
const bugunkuTavan = (level: number): number =>
  tavanSans(level, BOOST_CHANCE_PER_SCROLL, EQUAL_LEVEL_BONUS, MAX_BOOST_SCROLLS);

/* Merdivenin her bölgesinden birer tanık: Standard · Paragon +0 · erime
 * bölgesi · scroll'un yük taşımaya başladığı ilk seviye (667) · 5 scroll'un
 * zorunlu olduğu ilk seviye (934) · taban bölgesi · Ancient +0 · Primal'in
 * bir altı. Tek seviye "garanti var" demez; merdiven der.               */
const MERDIVEN: ReadonlyArray<number> = [
  0,
  STANDARD_MAX - 1,
  STANDARD_MAX,
  100,
  666,
  667,
  933,
  934,
  1001,
  PARAGON_MAX,
  5000,
  ANCIENT_MAX - 1,
];

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();
  user1 = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

// ═════════════════════════════════════════════════════════════════════════════
// VAKUM · DEDEKTÖRÜN KENDİSİ SINANIR
// Sentetik girdiye çapalanır: bu blok kod düzelse de bozulsa da AYNI şeyi
// kanıtlar — "yasa" gerçekten ayırt ediyor mu, yoksa her şeye 100 mü diyor.
// ═════════════════════════════════════════════════════════════════════════════
describe('VAKUM · kapı gerçekten ayırt ediyor mu', () => {
  it('scroll başına 4 puan SENTETİK dünyada garanti ÜRETMEZ (95 < 100)', () => {
    // 25 + 50 + 5×4 = 95 — beş scroll'un TAMAMI yakılsa bile taahhüt düşer.
    expect(tavanSans(PARAGON_MAX, 4, 50, 5)).toBe(95);
    expect(tavanSans(PARAGON_MAX, 4, 50, 5)).toBeLessThan(100);
    // Aynı sentetik dünyada dört scroll: 25 + 50 + 4×4 = 91.
    expect(tavanSans(PARAGON_MAX, 4, 50, 4)).toBe(91);
  });

  it('eşit-seviye bonusu 45 olan SENTETİK dünyada garanti ÜRETMEZ (95 < 100)', () => {
    expect(tavanSans(PARAGON_MAX, 5, 45, 5)).toBe(95);
  });

  it('MERDİVEN boş değil ve her bölgeden tanık taşır', () => {
    // `all([])` tuzağı: boş merdiven üzerinde "hepsi 100" iddiası BOŞTUR.
    expect(MERDIVEN.length).toBeGreaterThanOrEqual(8);
    expect(MERDIVEN.some(l => l < STANDARD_MAX)).toBe(true);
    expect(MERDIVEN.some(l => calcBaseChance(l) === 25)).toBe(true);
    expect(MERDIVEN.some(l => calcBaseChance(l) > 25 && calcBaseChance(l) < 100)).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// YASA-1 · GARANTİ VARDIR
//   "Eşit-seviye kurban + MAX_BOOST_SCROLLS scroll" HER refine edilebilir
//   seviyede tam %100 verir. Ulaşılamaz seviye YOKTUR.
//   ⇒ mutasyon: BOOST_CHANCE_PER_SCROLL 5→4  ·  EQUAL_LEVEL_BONUS 50→45
// ═════════════════════════════════════════════════════════════════════════════
describe('YASA-1 · azami taahhüt HER seviyede %100', () => {
  it('merdivenin her basamağında tavan tam 100', () => {
    for (const level of MERDIVEN) {
      expect(bugunkuTavan(level)).toBe(100);
    }
  });

  it('TÜM merdiven taranır — 11.010 seviyenin 11.010’unda 100 (ulaşılamaz: 0)', () => {
    let ulasilamaz = 0;
    let sayilan = 0;
    for (let level = 0; level < ANCIENT_MAX; level += 1) {
      sayilan += 1;
      if (bugunkuTavan(level) < 100) ulasilamaz += 1;
    }
    expect(sayilan).toBe(11010); // VAKUM: döngü gerçekten koştu
    expect(ulasilamaz).toBe(0);
  });

  it('taahhüdün aritmetiği oyuncu metniyle AYNI: 25 + 50 + 25 = 100', () => {
    // `tier.tut.ancient.desc` bunu oyuncuya bu üç sayıyla söylüyor.
    expect(calcBaseChance(PARAGON_MAX)).toBe(25);
    expect(EQUAL_LEVEL_BONUS).toBe(50);
    expect(MAX_BOOST_SCROLLS * BOOST_CHANCE_PER_SCROLL).toBe(25);
    expect(25 + EQUAL_LEVEL_BONUS + MAX_BOOST_SCROLLS * BOOST_CHANCE_PER_SCROLL).toBe(100);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// YASA-2 · "BEŞ" RAKAMI YÜK TAŞIYOR
//   Tabanda 4 scroll YETMEZ (95). Ve merdivenin %91,5'i 5 scroll olmadan
//   %100'e ULAŞAMAZ — yani beşinci scroll bir süs değil, garantinin kilidi.
//   ⇒ mutasyon: BOOST_CHANCE_PER_SCROLL 5→4 (91) · EQUAL_LEVEL_BONUS 50→45 (90)
// ═════════════════════════════════════════════════════════════════════════════
describe('YASA-2 · dördüncü scroll garanti VERMEZ', () => {
  it('tabanda (Ancient +0) 4 scroll 95’te kalır, 5 scroll 100 yapar', () => {
    const taban = calcBaseChance(PARAGON_MAX);
    const dortlu = taban + EQUAL_LEVEL_BONUS + 4 * BOOST_CHANCE_PER_SCROLL;
    const besli = taban + EQUAL_LEVEL_BONUS + 5 * BOOST_CHANCE_PER_SCROLL;
    expect(dortlu).toBe(95);
    expect(dortlu).toBeLessThan(100);
    expect(besli).toBe(100);
  });

  it('5 scroll ZORUNLU olan seviye sayısı ölçülür: 10.076 (%91,5)', () => {
    /* ⚠ Bu sayı BUGÜNKÜ eğrinin (0.0748 eğimi + 25 tabanı) ölçümüdür.
     * Kırmızıya dönerse hata değil HABERDİR: garanti yolunun maliyeti
     * değişmiştir ve defterdeki cümle YENİDEN ÖLÇÜLMELİDİR. */
    const dagilim: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (let level = 0; level < ANCIENT_MAX; level += 1) {
      let k = 0;
      while (
        k <= MAX_BOOST_SCROLLS &&
        tavanSans(level, BOOST_CHANCE_PER_SCROLL, EQUAL_LEVEL_BONUS, k) < 100
      ) {
        k += 1;
      }
      dagilim[k] += 1;
    }
    expect(dagilim[0]).toBe(667);
    expect(dagilim[1]).toBe(66);
    expect(dagilim[2]).toBe(67);
    expect(dagilim[3]).toBe(67);
    expect(dagilim[4]).toBe(67);
    expect(dagilim[5]).toBe(10076);
    // Toplam merdiveni kapatmalı — kayıp seviye "sessizce" yok sayılamaz.
    const toplam = Object.values(dagilim).reduce((a, b) => a + b, 0);
    expect(toplam).toBe(ANCIENT_MAX);
    expect(dagilim[5] / ANCIENT_MAX).toBeGreaterThan(0.9);
  });

  it('scroll’un yük taşımaya BAŞLADIĞI sınır: 666 garantili, 667 değil', () => {
    expect(tavanSans(666, BOOST_CHANCE_PER_SCROLL, EQUAL_LEVEL_BONUS, 0)).toBe(100);
    expect(tavanSans(667, BOOST_CHANCE_PER_SCROLL, EQUAL_LEVEL_BONUS, 0)).toBeLessThan(100);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// YASA-3 · TAVAN KIRPILIR
//   Uydurma sorgu parametresiyle 5'ten fazla scroll'un karşılığı GÖSTERİLEMEZ;
//   negatif sayı da bonus üretmez. (Preview bir SÖZLEŞMEDİR: gösterilen oran
//   taahhütten önce yazılıdır — "kutu değil" savunmasının dayanağı budur.)
//   ⇒ mutasyon: MAX_BOOST_SCROLLS 5→6 (boostBonus 25 yerine 30, oran 50→55)
// ═════════════════════════════════════════════════════════════════════════════
describe('YASA-3 · MAX_BOOST_SCROLLS tavanı kırpar (BAĞ TANIĞI · HTTP)', () => {
  it('tavan 5’tir — yayınlanmış taahhüdün saydığı sayı', () => {
    expect(MAX_BOOST_SCROLLS).toBe(5);
    expect(BOOST_CHANCE_PER_SCROLL).toBe(5);
  });

  it('boostCount=99 kırpılır: boostBonus 25, oran 50 (495 değil)', async () => {
    const ancient = await ancientItemiKur();
    const res = await request(app)
      .get(`/refinement/preview/${ancient.id}?boostCount=99&equalSacrifice=false`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.baseChance).toBe(25);
    // Kırpma OLMASAYDI: boostBonus 495 · effectiveChance min(520,100) = 100.
    expect(res.body.data.boostBonus).toBe(MAX_BOOST_SCROLLS * BOOST_CHANCE_PER_SCROLL);
    expect(res.body.data.boostBonus).toBe(25);
    expect(res.body.data.effectiveChance).toBe(50);
    expect(res.body.data.isGuaranteed).toBe(false);
  });

  it('boostCount=-3 bonus ÜRETMEZ (alt kırpma)', async () => {
    const ancient = await ancientItemiKur();
    const res = await request(app)
      .get(`/refinement/preview/${ancient.id}?boostCount=-3&equalSacrifice=false`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.boostBonus).toBe(0);
    expect(res.body.data.effectiveChance).toBe(25);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// YASA-4 · GARANTİ BEDAVA DEĞİL (VAKUM DALI)
//   Kurbansız/scroll'suz yol Ancient'ta 25'te kalır; yalnız kurban 75 verir.
//   Bu yasa OLMADAN YASA-1 "her şey zaten 100" ile de yeşil kalırdı.
// ═════════════════════════════════════════════════════════════════════════════
describe('YASA-4 · çıplak yol garanti VERMEZ (BAĞ TANIĞI · HTTP)', () => {
  it('scroll yok + kurban yok → Ancient’ta %25, isGuaranteed false', async () => {
    const ancient = await ancientItemiKur();
    const res = await request(app)
      .get(`/refinement/preview/${ancient.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.currentTier).toBe('ANCIENT');
    expect(res.body.data.equalBonus).toBe(0);
    expect(res.body.data.boostBonus).toBe(0);
    expect(res.body.data.effectiveChance).toBe(25);
    expect(res.body.data.isGuaranteed).toBe(false);
  });

  it('yalnız eşit-seviye kurban → %75, hâlâ garanti DEĞİL', async () => {
    const ancient = await ancientItemiKur();
    const res = await request(app)
      .get(`/refinement/preview/${ancient.id}?equalSacrifice=true`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.equalBonus).toBe(EQUAL_LEVEL_BONUS);
    expect(res.body.data.effectiveChance).toBe(75);
    expect(res.body.data.isGuaranteed).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BAĞ TANIĞI · ROTA SABİTLERİ GERÇEKTEN KULLANIYOR MU
//   Sabitleri ölçmek "export'u ölçmek"tir. Burası taahhüdün OYUNCUNUN
//   GÖRDÜĞÜ yüzeyden — preview yanıtından — okunduğunu kanıtlar.
// ═════════════════════════════════════════════════════════════════════════════
describe('BAĞ TANIĞI · GET /refinement/preview → isGuaranteed', () => {
  it('Ancient +0: kurban + 5 scroll → 100 ve isGuaranteed TRUE', async () => {
    const ancient = await ancientItemiKur();
    const res = await request(app)
      .get(`/refinement/preview/${ancient.id}?boostCount=5&equalSacrifice=true`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.currentLevel).toBe(PARAGON_MAX);
    expect(res.body.data.baseChance).toBe(25);
    expect(res.body.data.equalBonus).toBe(EQUAL_LEVEL_BONUS);
    expect(res.body.data.boostBonus).toBe(MAX_BOOST_SCROLLS * BOOST_CHANCE_PER_SCROLL);
    expect(res.body.data.effectiveChance).toBe(100);
    expect(res.body.data.isGuaranteed).toBe(true);
  });

  it('Paragon +0 (seed fikstürü): kurban + 5 scroll → 100 ve TRUE', async () => {
    const paragon = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: STANDARD_MAX },
    });
    // VAKUM: fikstür yoksa aşağısı hiç koşmaz ve test sessizce geçerdi.
    expect(paragon).not.toBeNull();

    const res = await request(app)
      .get(`/refinement/preview/${paragon!.id}?boostCount=5&equalSacrifice=true`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.baseChance).toBe(99);
    expect(res.body.data.effectiveChance).toBe(100);
    expect(res.body.data.isGuaranteed).toBe(true);
  });

  it('rota ile SABİT modeli aynı sayıyı verir (üç bölgede)', async () => {
    const ancient = await ancientItemiKur();
    const hedefler: Array<{ id: string; level: number }> = [{ id: ancient.id, level: PARAGON_MAX }];

    const paragon = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: STANDARD_MAX },
    });
    const standard = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 0 },
    });
    expect(paragon).not.toBeNull();
    expect(standard).not.toBeNull();
    hedefler.push({ id: paragon!.id, level: STANDARD_MAX });
    hedefler.push({ id: standard!.id, level: 0 });

    // VAKUM: üç bölge de gerçekten dolaşıldı mı?
    expect(hedefler).toHaveLength(3);
    let dolasilan = 0;
    for (const hedef of hedefler) {
      const res = await request(app)
        .get(`/refinement/preview/${hedef.id}?boostCount=5&equalSacrifice=true`)
        .set('Authorization', auth(user1));
      expect(res.status).toBe(200);
      // Standard'da servis `equalSacrifice` senaryosunu preview'de uygular;
      // tavan zaten 100 olduğu için model ile rota yine aynı yerde buluşur.
      expect(res.body.data.effectiveChance).toBe(bugunkuTavan(hedef.level));
      expect(res.body.data.isGuaranteed).toBe(true);
      dolasilan += 1;
    }
    expect(dolasilan).toBe(3);
  });
});

/** Ancient +0 (iç seviye 1010, taban %25) hedefi — yoksa yaratır. */
async function ancientItemiKur() {
  const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
  if (!def) throw new Error('VAKUM: ULTIMATE_MASTER tanımı yok — fikstür kurulmamış');
  const mevcut = await prisma.userItem.findFirst({
    where: { userId: USER_1_ID, itemId: def.id, level: PARAGON_MAX },
  });
  if (mevcut) return mevcut;
  return prisma.userItem.create({
    data: { userId: USER_1_ID, itemId: def.id, level: PARAGON_MAX, quantity: 1 },
  });
}

/**
 * ═══ YASA-4 · İCRA — "%100" GÖSTERİLDİĞİNDE ZAR GERÇEKTEN 100'E ATILIR ═══
 *
 * 🔴 BU BÖLÜM BİR ÇÜRÜTME TURUNDAN DOĞDU (2026-09-10).
 * Yukarısı ORANI çiviliyordu: önizlemenin gösterdiği yüzde 100'e ulaşıyor mu.
 * Zar satırı kapsam DIŞINDAYDI ve bu dosyanın kendi notu bunu
 * *"tohumlanabilir rastgelelik ayrı bir kalemdir"* diye gerekçelendiriyordu.
 * Gerekçe genel olarak doğru ama GARANTİ DALI için yanlıştı: `Math.random()`
 * her zaman < 1 olduğundan bu dal tohum GEREKTİRMEZ — deterministiktir.
 *
 * VE ASIL RİSK OPERATÖR DEĞİLDİ. `<` de `<=` de 100'de garanti verir.
 * Asıl risk zarın BAŞKA BİR SAYIYA karşı atılmasıydı: sağ taraf sessizce
 * `baseChance`e kayarsa önizleme "%100" yazmaya devam eder, oyuncu beş
 * scroll'u yakar ve %25'e karşı zar atar. VİTRİN İLE BANKA AYRIŞIR ve
 * hiçbir şey bunu söylemez.
 */
describe('YASA-4 · icra — garanti dalı zar tutmak ZORUNDA', () => {
  it('effectiveChance 100 iken zar HER rng değerinde tutar (tohum gerekmez)', () => {
    // `Math.random()` ∈ [0,1) ⇒ üst uç dahil değil; yine de sınırı sınıyoruz.
    for (const r of [0, 0.5, 0.999999999, 1 - Number.EPSILON]) {
      expect(zarTutar(100, () => r)).toBe(true);
    }
  });

  it('gerçek Math.random ile 200 atışın 200\'ü tutar (icra tanığı)', () => {
    let tutan = 0;
    for (let i = 0; i < 200; i += 1) if (zarTutar(100)) tutan += 1;
    expect(tutan).toBe(200);
  });

  it('VAKUM: zar kayıtsız DEĞİL — 0 şansta hiçbir atış tutmaz', () => {
    // Bu olmadan `return true` yazan bir zar da yukarıdaki iki testi geçerdi.
    let tutan = 0;
    for (let i = 0; i < 200; i += 1) if (zarTutar(0)) tutan += 1;
    // rng tam 0 dönerse 0*100 <= 0 doğrudur; 200 atışta beklenen ~0.
    expect(tutan).toBeLessThanOrEqual(1);
  });

  it('zar SAĞ TARAFI okur: 25\'te tutma oranı ~%25, 100 DEĞİL', () => {
    // Zarın sağ tarafı sessizce `baseChance`e kayarsa YASA-1..3 hâlâ yeşil
    // kalır (onlar oranı ölçüyor) — kayan yer BURADA görünür.
    let tutan = 0;
    for (let i = 0; i < 4000; i += 1) if (zarTutar(25)) tutan += 1;
    expect(tutan).toBeGreaterThan(700);
    expect(tutan).toBeLessThan(1300);
  });
});


/**
 * ═══ YASA-5 · ÇAĞRI YERİ — ZAR, ÖNİZLEMENİN GÖSTERDİĞİ SAYIYI ALIR ═══════
 *
 * 🔴 BU YASA KENDİ DÜZELTMEMDEKİ BOŞLUKTAN DOĞDU.
 * YASA-4 `zarTutar`ın DÜRÜST olduğunu kanıtlıyor. Kanıtlamadığı şey: çağrı
 * yerinin ona DOĞRU sayıyı verdiği. Zar `zarTutar(baseChance)` diye
 * çağrılsaydı YASA-1..4'ün hepsi YEŞİL kalırdı — oran doğru, zar dürüst,
 * ve oyuncu yine %25'e karşı atardı. Vitrin ile banka ayrışırdı.
 *
 * Bir kapının bir katmanda durması, komşu katmanda durduğu anlamına gelmez.
 *
 * ⚠ Bu yasa METİN okur ve bu deponun kayıtlı dersi metin nöbetlerini kör
 * sayar — o yüzden dar ve çapalı: yorumlar AYIKLANIR (yorum kodu taklit
 * eder) ve aranan şey "geçiyor mu" değil, ÇAĞRININ ARGÜMANIDIR.
 */
/**
 * ═══ YASA-6 · GARANTİ SÖZÜ HEM SAYIDA HEM KAPIDA DURUR ═══════════════════
 *
 * 🔴 BU YASA MUTASYONDAN DOĞDU (2026-09-14). Süit altı yasayla YEŞİLDİ ve
 * mutasyon koşumunda 10 denemenin 4'ü KAÇTI. Üçü gerçek boşluktu:
 *
 *   · `isGuaranteed` eşiği 99'a indirildi → hiçbir yasa yanmadı.
 *     Sebep: her tanık ZATEN %100 olan bir vakayı soruyordu. Pozitif
 *     tanıkların hepsi, NEGATİF tanık hiç yoktu. Bir söz ancak
 *     TUTULMADIĞI durumda da sınanırsa kanıtlanmış olur.
 *
 *   · İcra yolundaki `Math.min(..., 100)` söküldü → hiçbir yasa yanmadı.
 *     Sebep: ÖNİZLEME yolunun AYRI bir kırpması var ve bütün tanıklar onu
 *     okuyordu. İki katman aynı sanılıyordu.
 *
 *   · İcra çağrı yerindeki tavan kırpması söküldü → hiçbir yasa yanmadı.
 *     ⚠ EN TEHLİKELİSİ BU: `burnItem(tx, userBoost.id, boostCount)`.
 *       Kırpma yoksa 9 scroll isteyen oyuncunun 9'u da YAKILIR, şans yine
 *       100'de kalır ⇒ dört scroll SESSİZCE kaybolur ve kimse söylemez.
 */
describe('YASA-6 · garanti sözü hem SAYIDA hem KAPIDA durur', () => {
  const KAYNAK6 = path.join(
    __dirname, '..', '..', 'src', 'features', 'refinement', 'refinement.service.ts',
  );
  const yorumsuz6 = (kod: string): string =>
    kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  it('NEGATİF TANIK · %99 GARANTİ DEĞİLDİR (kurbansız, scroll’suz Paragon)', async () => {
    const paragon = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: STANDARD_MAX },
    });
    // VAKUM: fikstür yoksa aşağısı hiç koşmaz ve yasa sessizce geçerdi.
    expect(paragon).not.toBeNull();

    const res = await request(app)
      .get(`/refinement/preview/${paragon!.id}?boostCount=0&equalSacrifice=false`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    // Bu vaka BİLEREK sınıra bir adım uzak: 99 ≠ 100.
    expect(res.body.data.effectiveChance).toBe(99);
    // 🔴 SÖZÜN ÇEKİRDEĞİ: 99 garanti DEĞİLDİR.
    expect(res.body.data.isGuaranteed).toBe(false);
  });

  it('İCRA yolu da kendi sayısını 100’e KIRPAR (önizlemeye güvenmez)', () => {
    const kod = yorumsuz6(fs.readFileSync(KAYNAK6, 'utf-8'));
    // Çapa ARGÜMANDIR, "geçiyor mu" değil: kırpmanın ikinci argümanı 100.
    const kirpmalar = [...kod.matchAll(/Math\.min\(\s*baseChance \+ equalBonus \+ totalBoostChance\s*,\s*(\d+)\s*\)/g)]
      .map(m => m[1]);
    // VAKUM: hiç bulunamazsa bu yasa bir şey ÖLÇMÜYOR demektir.
    expect(kirpmalar.length).toBe(1);
    expect(kirpmalar[0]).toBe('100');
  });

  it('TAVAN İKİ KATMANDA DA TUTAR · icra ve önizleme AYRI AYRI kırpar', () => {
    const kod = yorumsuz6(fs.readFileSync(KAYNAK6, 'utf-8'));
    // İki ayrı katman, iki ayrı kırpma — biri sökülürse sayı 1'e düşer.
    const tavanlar = [...kod.matchAll(/Math\.min\([^)]*MAX_BOOST_SCROLLS\s*\)/g)];
    expect(tavanlar.length).toBe(2);
    // Ve ikisi de AYNI sabiti okur (ayrı bir sayı yazılmış olamaz).
    for (const t of tavanlar) expect(t[0]).toContain('MAX_BOOST_SCROLLS');
  });

  it('VAKUM · yorum ayıklama çalışıyor (yorum kodu taklit eder)', () => {
    const ham = fs.readFileSync(KAYNAK6, 'utf-8');
    expect(yorumsuz6(ham).length).toBeLessThan(ham.length);
  });
});


describe('YASA-5 · çağrı yeri zara ÖNİZLEMENİN sayısını verir', () => {
  const KAYNAK = path.join(
    __dirname, '..', '..', 'src', 'features', 'refinement', 'refinement.service.ts',
  );

  const yorumsuz = (kod: string): string =>
    kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  /**
   * ⚠ TANIM ÇAĞRIYI TAKLİT EDER — bu yasa ilk yazımında tam buna düştü.
   * Desen `zarTutar\s*\(\s*<ad>` idi ve `export function zarTutar(
   * effectiveChance: ...)` SATIRININ KENDİSİ de eşleşiyordu: iki "çağrı"
   * bulundu, biri tanımdı. Bu deponun kayıtlı dersi ("varlık sorgusu kördür")
   * tam olarak bu şekli anlatıyor. Tanım negatif geriye-bakışla elenir.
   */
  const cagrilar = (kod: string): string[] =>
    [...kod.matchAll(/(?<!function\s)\bzarTutar\s*\(\s*([A-Za-z_$][\w$]*)/g)]
      .map(m => m[1]);

  it('zar TEK yerden çağrılır ve argümanı `effectiveChance`tır', () => {
    const bulunan = cagrilar(yorumsuz(fs.readFileSync(KAYNAK, 'utf-8')));
    // VAKUM: hiç çağrı bulunamazsa bu yasa bir şey ÖLÇMÜYOR demektir.
    expect(bulunan.length).toBe(1);
    expect(bulunan[0]).toBe('effectiveChance');
  });

  it('VAKUM: tanım çağrı sayılmıyor (elenmesi ÖLÇÜLDÜ)', () => {
    const kod = yorumsuz(fs.readFileSync(KAYNAK, 'utf-8'));
    // Tanım gerçekten dosyada duruyor…
    expect(/export function zarTutar\s*\(/.test(kod)).toBe(true);
    // …ama çağrı sayımına GİRMİYOR. Eleme olmasaydı bu sayı 2 olurdu.
    expect(cagrilar(kod).length).toBe(1);
  });

  it('VAKUM: yorum ayıklama gerçekten çalışıyor', () => {
    const ham = fs.readFileSync(KAYNAK, 'utf-8');
    const temiz = yorumsuz(ham);
    expect(temiz.length).toBeLessThan(ham.length);
    // Kaynağın doktrin yorumundaki bir cümle ayıklanmış hâlde KALMAMALI.
    expect(ham).toContain('GARANTİSİNİN İCRA YARISI');
    expect(temiz).not.toContain('GARANTİSİNİN İCRA YARISI');
  });
});

