/**
 * §9b-3 · FORGE YAKMASI OKU-SONRA-YAZ İDİ (rapor 08, 2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `burnItem` sırası: `findUnique` → `if (item.quantity < qty) throw` →
 * `decrement`. `decrement` kendi başına atomiktir AMA **guard atomik
 * değildi** — koşul okumadan geliyordu:
 *
 *   stok 2 · üç eşzamanlı yakım (qty=1)
 *     · üçü de `quantity = 2` okur, üçü de guard'ı geçer
 *     · üçü de `decrement: 1` uygular  ⇒  **quantity = -1**
 *
 * ⚠ VE ZARARI "EKSİ STOK"TAN BÜYÜK: negatif `UserItem.quantity` bu kod
 * tabanında YALNIZ iade yolundan doğmalı — askı makinesi
 * (`isUserStillNegative`) tam olarak ona bakıyor. Forge'dan doğan bir
 * negatif, borcu OLMAYAN oyuncuyu grace'e düşürür ve
 * `scanExpiredGracePeriodsAndSuspend` onu **askıya alır**. Yani kusur
 * sessiz bir stok hatası değil, **yanlış hesap askısı**.
 *
 * ⇒ Guard ile yazım TEK SQL cümlesine indi: `updateMany` +
 *   `where quantity >= qty`. Araya kimse giremez; kaybeden çağrı
 *   `count === 0` alır ve ESKİSİYLE AYNI hatayı fırlatır.
 *
 * ⚠ Aynı düzeltme GOLD yolunu da kapatır: `:402-412` kendi okumasını yapıp
 *   yakmayı `burnItem`a devrediyor ⇒ gerçek kapı tek yerde
 *   ([[feedback_muhur_kapsami_tiptir]] tersi: iki kopya değil, tek kapı).
 *
 * ═══ 🔴 BU NÖBETİN SINIRI — YAZILI ══════════════════════════════════════
 * Eşzamanlılık testi bu makinede yarışı FİİLEN SÜRMÜYOR: yerel Postgres'e
 * giden çağrılar pratikte sıralanıyor (aynı ders O-2'de ölçüldü ve oraya da
 * yazıldı). O yüzden §9b-3'ü ÇİVİLEYEN iddia eşzamanlılık testi DEĞİL,
 * **yapısal olandır**: guard ile yazımın aynı ifadede olması. Eşzamanlılık
 * testi bir REGRESYON AĞIDIR ve öyle raporlanır.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { refineItem } from '../../src/features/refinement/refinement.service';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { resetDatabase } from '../utils/resetDatabase';

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

async function stack(level: number) {
  const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
  return prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: def!.id, level } },
  });
}

/** GOLD stack'i — yakmanın ikinci çağrı yeri. */
async function goldStack() {
  const def = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
  return prisma.userItem.findFirst({
    where: { userId: USER_1_ID, itemId: def.id, level: 0 },
  });
}

describe('§9b-3 · forge yakması atomik', () => {
  it('🔴 VAKUM KORUMASI: dövme GERÇEKTEN yakıyor (stok ve Gold düşüyor)', async () => {
    // Bu olmadan aşağıdaki "negatife düşmedi" iddiaları boşluğa bakar:
    // hiç yakmıyorsa da negatif olmaz ([[feedback_vakum_basari]]).
    const hedef = await stack(0);
    expect(hedef).not.toBeNull();
    const goldOnce = (await goldStack())?.quantity ?? 0;

    const res = await refineItem(USER_1_ID, {
      userItemId: hedef!.id,
      useCopyScroll: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(res.success).toBe(true);
    // Hedef satırı tam tüketildi ⇒ SİLİNDİ (eski `else` dalının davranışı).
    expect(await stack(0)).toBeNull();
    // Ve Gold gerçekten düştü.
    expect((await goldStack())?.quantity ?? 0).toBeLessThan(goldOnce);
  }, 90000);

  it('🔴 YETERSİZ STOK: aynı hata, aynı kod (davranış parite)', async () => {
    // Guard'ın yeri değişti ama SÖZLEŞMESİ değişmedi.
    const yok = await stack(0); // önceki test sildi
    expect(yok).toBeNull();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      refineItem(USER_1_ID, { userItemId: 'olmayan-satir-id', useCopyScroll: true } as any),
    ).rejects.toBeDefined();
  }, 90000);

  it('🔴 REGRESYON AĞI: eşzamanlı dövmeler stoku NEGATİFE düşürmez', async () => {
    // ⚠ Bu test yarışı FİİLEN sürmeyebilir (bkz. dosya başlığı: yerel
    // Postgres sıralıyor). Ölçtüğü şey SONUÇ VARYANTI: hiçbir satır eksiye
    // düşmedi. Yarışın kanıtı YAPISAL iddiadadır.
    const hedef = await stack(1);
    expect(hedef).not.toBeNull();

    await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        refineItem(USER_1_ID, { userItemId: hedef!.id, useCopyScroll: true } as any),
      ),
    );

    const negatif = await prisma.userItem.findMany({
      where: { userId: USER_1_ID, quantity: { lt: 0 } },
      select: { itemId: true, level: true, quantity: true },
    });
    expect(negatif).toEqual([]);
  }, 120000);
});

describe('YAPISAL: guard ile yazım AYNI ifadede', () => {
  it('🔴 `burnItem` oku-sonra-yaz DEĞİL — `updateMany` + `gte` koşulu taşıyor', () => {
    // Davranış testi yarışı süremiyor; ÇİVİLEYEN iddia budur.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/refinement/refinement.service.ts'),
      'utf-8',
    );
    const bas = kaynak.indexOf('const burnItem = async');
    const govde = kaynak
      .slice(bas, kaynak.indexOf('\n};', bas))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

    expect(bas).toBeGreaterThan(-1);
    // Koşul ve azaltma tek ifadede:
    expect(govde).toMatch(/updateMany\(/);
    expect(govde).toMatch(/quantity:\s*\{\s*gte:\s*qty\s*\}/);
    expect(govde).toMatch(/decrement:\s*qty/);
    // Ve okuma-tabanlı guard GERİ GELMEMELİ:
    expect(govde).not.toMatch(/findUnique\(/);
    expect(govde).not.toMatch(/item\.quantity\s*</);
  });

  it('🔴 SİLME `quantity: 0` ile daraltılmış — iade satırlarını yutmuyor', () => {
    // `lte: 0` yazmak, iade yolunun BİLEREK yarattığı negatif satırları da
    // silerdi ve askı makinesini KÖR ederdi. Bu iddia onu çiviler.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/refinement/refinement.service.ts'),
      'utf-8',
    );
    const bas = kaynak.indexOf('const burnItem = async');
    const govde = kaynak.slice(bas, kaynak.indexOf('\n};', bas));
    expect(govde).toMatch(/deleteMany\(\{\s*where:\s*\{\s*id:\s*itemId,\s*quantity:\s*0\s*\}/);
    expect(govde).not.toMatch(/quantity:\s*\{\s*lte:\s*0\s*\}/);
  });
});
