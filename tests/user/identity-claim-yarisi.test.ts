/**
 * K-13 · KİMLİK TÖRENİ YARIŞI (rapor 08 §K-13, 2026-08-29)
 *
 * ═══ ÜÇ KUSUR, TEK KÖK: DURUM KİLİTSİZ OKUNUYORDU ════════════════════════
 *  1. İlk isim ÇOĞALIYORDU — `identityNamedAt === null` okunup `update`
 *     KOŞULSUZ yazılıyordu ⇒ eşzamanlı N istek N bedava isim; Gold
 *     merdiveni (100→250→500→1000) tamamen atlanırdı.
 *  2. Merdiven ATLANIYORDU — `cost` transaction DIŞINDA okunan
 *     `renameCount`tan hesaplanıyordu ⇒ iki istek 100+100 öderdi.
 *     `increment: 1` atomikti ama bedel bayat sayıdan türüyordu.
 *  3. 🔴 DEFTER İZİ KAYBOLUYORDU — iki istekte `idempotencyKey` aynı
 *     (`identity-rename:<uid>:1`) ⇒ ikincisi "replayed" sayılıp audit satırı
 *     ATLANIYOR, ama Gold zaten düşmüş oluyordu. Para gitti, izi yok.
 *
 * 🪞 Ve fonksiyonun KENDİ yorumu *"yarışta çifte-ucuz basamak olmaz"*
 * diyordu — kod bunu sağlamıyordu. Yorum bir koruma değil bir iddiaydı.
 *
 * ═══ NÖBET İKİ PARÇALI — ÇÜNKÜ `Promise.all` TEK BAŞINA KANIT DEĞİL ══════
 * Bu depoda bir yarış testi bir kez mutasyonu KAÇIRDI (kilit sıraladı, test
 * yeşil kaldı — [[feedback_koruma_zamanlamaya_birakilmaz]]). Emsal
 * `tests/reward/kontenjan-yarisi.test.ts` çözümü yazmış ve burada birebir
 * uygulanıyor:
 *   (a) DAVRANIŞ — iddia zamanlamaya değil SONUÇ VARYANTINA kurulur
 *       (toplam ödenen Gold · defter satır sayısı · isim tekliği).
 *   (b) YAPI — kilidin okumalardan ÖNCE alındığı ayrıca çivilenir; sonra
 *       almak kusuru kapatmaz ve davranış testi o farkı göremeyebilir.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { claimIdentity } from '../../src/features/user/identity-claim.service';
import { seedGames, seedCategories, seedItems } from '../../src/seed/start';

const KAYNAK = path.join(process.cwd(), 'src/features/user/identity-claim.service.ts');
const EK = `idr${Date.now()}`.slice(0, 12);

async function kullaniciKur(id: string, opts: { adlandirilmis?: boolean } = {}) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      ...(opts.adlandirilmis ? { identityNamedAt: new Date(), renameCount: 0 } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

/** Tanık: ALL_TIME LFA satırı — ilk ismin KAZANILMIŞ olma şartı. */
async function tanikYaz(userId: string) {
  // Fikstür UYDURULMADI — `tests/user/identity-claim.test.ts:155` emsali.
  await prisma.lfaLeaderboard.create({
    data: {
      userId,
      periodType: 'ALL_TIME',
      periodStart: new Date('2020-01-01T00:00:00Z'),
      bestScore: 1,
      playCount: 1,
    },
  });
}

// Gold yardımcıları UYDURULMADI — `tests/user/identity-claim.test.ts:76`
// emsali (bileşik anahtar `user_item_unique_user_item`, `level: 0`).
async function goldVer(userId: string, quantity: number) {
  const gold = await prisma.item.findUnique({
    where: { itemCode: 'GOLD' },
    select: { id: true },
  });
  if (!gold) throw new Error('GOLD item seed yok — fikstür kurulamaz');
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId, itemId: gold.id, level: 0 } },
    update: { quantity },
    create: { userId, itemId: gold.id, level: 0, quantity },
  });
}

async function goldBakiye(userId: string): Promise<number> {
  const gold = await prisma.item.findUnique({
    where: { itemCode: 'GOLD' },
    select: { id: true },
  });
  const row = await prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId, itemId: gold!.id, level: 0 } },
  });
  return row?.quantity ?? 0;
}

beforeAll(async () => {
  await resetDatabase();
  // GOLD item'ı `seedItems()`ten doğar; `resetDatabase` kataloğu da siler.
  await seedGames();
  await seedCategories();
  await seedItems();
  await prisma.featureFlag.upsert({
    where: { key: 'IDENTITY_CLAIM_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'IDENTITY_CLAIM_ENABLED', enabled: true, rolloutPercent: 100 },
  });
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-13 · ilk isim TEKTİR — yarışta çoğalmaz', () => {
  it('🔴 VAKUM KORUMASI: tek istekte ilk isim GERÇEKTEN bedava yazılıyor', async () => {
    const U = `${EK}vak`;
    await kullaniciKur(U);
    await tanikYaz(U);

    const r = await claimIdentity(U, `${EK}vakad`);
    // Bu satır olmadan aşağıdaki "ikincisi ÖDEDİ" iddiası hiçbir şey
    // kanıtlamaz — bedava yol hiç çalışmıyor da olabilirdi.
    expect(r).toMatchObject({ hasNamed: true, charged: 0 });
  }, 60000);

  it('🔴 BRIEF KRİTERİ: iki eşzamanlı istek — BİRİ bedava, ÖTEKİ öder', async () => {
    const U = `${EK}yar`;
    await kullaniciKur(U);
    await tanikYaz(U);
    await goldVer(U, 10_000);

    // Kusurlu (kilitsiz) hâlde: ikisi de `identityNamedAt = null` okur,
    // ikisi de bedava yazar ⇒ iki bedava isim, sıfır Gold.
    const sonuclar = await Promise.allSettled([
      claimIdentity(U, `${EK}ada`),
      claimIdentity(U, `${EK}adb`),
    ]);

    const basarili = sonuclar.filter(s => s.status === 'fulfilled') as PromiseFulfilledResult<
      { charged: number }
    >[];
    const odenen = basarili.map(s => s.value.charged).sort((a, b) => a - b);

    expect({
      basariliSayisi: basarili.length,
      odenen,
      neden:
        'İlk isim BİR kez bedavadır. İkisi de 0 öderse merdiven (100→250→…) ' +
        'tamamen atlanır ve isim hakkı yarışta çoğalır.',
    }).toMatchObject({ basariliSayisi: 2, odenen: [0, 100] });
  }, 90000);
});

describe('K-13 · merdiven atlanmaz — bedel TAZE basamaktan', () => {
  it('🔴 iki eşzamanlı bedelli değişim: toplam 350 düşer (100+250), 200 DEĞİL', async () => {
    const U = `${EK}mrd`;
    await kullaniciKur(U, { adlandirilmis: true }); // ilk isim zaten alınmış
    await goldVer(U, 10_000);
    const once = await goldBakiye(U);

    await Promise.allSettled([
      claimIdentity(U, `${EK}mra`),
      claimIdentity(U, `${EK}mrb`),
    ]);

    const sonra = await goldBakiye(U);
    expect({
      dusen: once - sonra,
      neden:
        'Bedel bayat `renameCount`tan türerse iki istek de 1. basamağı öder ' +
        '(100+100) ve oyuncu ikinci ismi 150 Gold ucuza alır.',
    }).toMatchObject({ dusen: 350 });
  }, 90000);

  it('🔴 DEFTER İZİ: her ödenen basamak için BİR audit satırı', async () => {
    // Kusurlu hâlde iki istek AYNI `idempotencyKey`i üretiyordu ⇒ ikincisi
    // "replayed" sayılıp satır atlanıyor, ama Gold ZATEN düşmüş oluyordu.
    const satirlar = await prisma.economyMutation.findMany({
      where: { userId: `${EK}mrd`, kind: 'IDENTITY_RENAME' },
      select: { idempotencyKey: true },
    });
    const anahtarlar = satirlar.map(s => s.idempotencyKey).sort();
    expect({
      satirSayisi: satirlar.length,
      benzersiz: new Set(anahtarlar).size,
      neden: 'Gold düşen her istek defterde iz bırakmalı — para gidip iz kalmamaz.',
    }).toMatchObject({ satirSayisi: 2, benzersiz: 2 });
  }, 60000);
});

describe('K-13 · YAPI — kilit okumalardan ÖNCE alınıyor', () => {
  /** Yorumları düşür: kural bu dosyada YORUMDA da yazılı. */
  function yalnizKod(): string {
    return fs
      .readFileSync(KAYNAK, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => (l.trimStart().startsWith('//') ? '' : l))
      .join('\n');
  }

  it('🔴 VAKUM: yorum sökücü çalıştı (kural yorumda da geçiyor)', () => {
    const kod = yalnizKod();
    expect(kod.length).toBeGreaterThan(500);
    // Yorumdaki başlık kodda KALMAMALI — kalırsa aşağıdaki sıra ölçümü
    // yorum metnini kod sanardı.
    expect(kod).not.toContain('KULLANICI-BAŞINA SERİ KİLİT');
  });

  it('kilit `claimIdentity` içinde ve `findUnique`tan ÖNCE', () => {
    const kod = yalnizKod();
    const govde = kod.slice(kod.indexOf('export async function claimIdentity'));

    const kilit = govde.indexOf('pg_advisory_xact_lock');
    const okuma = govde.indexOf('tx.user.findUnique');

    expect({
      kilitVar: kilit >= 0,
      okumaTxUzerinde: okuma >= 0,
      kilitOnce: kilit >= 0 && okuma >= 0 && kilit < okuma,
      // Kilitten SONRA okumak şart: kilidi alıp bayat bir değeri kullanmak
      // hiçbir şey düzeltmez.
      neden: 'Kusurun tamamı "kilitsiz okunan değere göre karar" idi.',
    }).toMatchObject({ kilitVar: true, okumaTxUzerinde: true, kilitOnce: true });
  });

  it('kova AYRI: `identity:` — kozmetik sink\'iyle serileşmez', () => {
    const kod = yalnizKod();
    expect(kod).toMatch(/identity:\$\{userId\}/);
    // Kozmetik kovasını kullanmak iki bağımsız Gold sink'ini birbirine
    // kilitlerdi; ölçülebilir bir yavaşlama, görünmez bir sebep.
    expect(kod).not.toMatch(/cosmetic:\$\{userId\}/);
  });
});
