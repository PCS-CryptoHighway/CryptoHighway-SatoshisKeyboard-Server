/**
 * K-16 · DEFTERSİZ PARA HAREKETİ DERLENMEZ (rapor 08 §K-16, 2026-08-29)
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `memoryCore.service`in `logTransaction` çağrısı `if (meta)` dalının
 * içinde. Yani `meta` geçilmediğinde para HAREKET EDER ama
 * `MemoryCoreLedger`da satır DOĞMAZ — ve hiçbir test kırılmaz, hiçbir log
 * kırmızı yanmaz.
 *
 * ═══ KAPSAM RAPORDAN 4 KAT BÜYÜK ÇIKTI ═══════════════════════════════════
 * Rapor `activeMission` (4) + `mission.service` (1) = **5** diyordu.
 * Ölçüm (yorumlar düşürülerek, parantez eşleyerek): **18**.
 * Sonra derleyici **21** yaptı — tarayıcım `transferOneToOneFunds`'u
 * listesine almamıştı. Elle yazılan bir tarayıcı, derleyiciden dardır
 * ([[feedback_arac_kapsami]]).
 *
 * Etkilenen hatlar: leverage · marketplace · reward · photon · p2p ·
 * store · user · ops script.
 *
 * ═══ NEDEN AĞIR — ÖNLEYİCİ DEĞİL, TESPİT EDİCİ KONTROL AÇIĞI ════════════
 * Bugün bilinen bir çift-mint YOK. Kusur şu: bir gün olursa **defterde izi
 * kalmaz** — mutabakat yapılamaz, geri alınamaz, olay incelenemez. Ve
 * tespit edilemeyen kayıp, olmamış kayıp gibi görünür.
 *
 * ═══ KAPI BİR NÖBET DEĞİL, TİP SİSTEMİ ═══════════════════════════════════
 * `meta?` → `meta`. Defter satırı bırakmayan bir para çağrısı artık
 * DERLENMEZ. Bu nöbet o kapının hâlâ yerinde olduğunu çiviler; asıl
 * koruma `tsc`dir ve o bayatlamaz.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  createMemoryCore,
  depositFunds,
  withDrawFunds,
} from '../../src/features/memoryCore/memoryCore.service';
import { MemoryCoreTransactionType } from '@prisma/client';

const KAYNAK = path.join(process.cwd(), 'src/features/memoryCore/memoryCore.service.ts');
const EK = `led${Date.now()}`.slice(0, 10);
const UID = `${EK}user`;

async function kullaniciKur(id: string) {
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

/**
 * Defter satırları. ⚠ Tablo `MemoryCoreTransaction` — adı "ledger" DEĞİL;
 * ilk yazımda şemayı TAHMİN ettim ve test derlenmedi (`Tests: 0 total`).
 * Kaynak `logTransaction`ın kendisidir, hafıza değil.
 */
async function defterSatirlari(userId: string) {
  const mc = await prisma.memoryCore.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!mc) throw new Error('MemoryCore yok — fikstür kurulamadı');
  return prisma.memoryCoreTransaction.findMany({
    where: { memoryCoreId: mc.id },
    select: { type: true, referenceType: true, description: true, amount: true },
    orderBy: { createdAt: 'asc' },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await kullaniciKur(UID);
  await createMemoryCore(UID);
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-16 · her para hareketi deftere yazar', () => {
  it('🔴 VAKUM KORUMASI: defter başlangıçta BOŞ (yoksa "yazdı" iddiası bedava)', async () => {
    // Kurulumun kendisi satır bırakıyorsa aşağıdaki sayımlar anlamsız olurdu.
    expect(await defterSatirlari(UID)).toEqual([]);
  }, 60000);

  it('🔴 DEPOSIT bir defter satırı bırakır — tip, referans ve açıklamayla', async () => {
    await depositFunds(
      prisma,
      { userId: UID, amount: 500 },
      {
        type: MemoryCoreTransactionType.DEPOSIT,
        referenceType: 'TEST_DEPOSIT',
        description: 'nöbet — yatırma',
      },
    );
    const satirlar = await defterSatirlari(UID);
    expect({
      sayi: satirlar.length,
      ilk: satirlar[0] && {
        type: satirlar[0].type,
        referenceType: satirlar[0].referenceType,
      },
    }).toMatchObject({
      sayi: 1,
      ilk: { type: MemoryCoreTransactionType.DEPOSIT, referenceType: 'TEST_DEPOSIT' },
    });
  }, 60000);

  it('WITHDRAW da yazar — her hareket, tek yönlü değil', async () => {
    await withDrawFunds(
      prisma,
      { userId: UID, amount: 100 },
      {
        type: MemoryCoreTransactionType.WITHDRAW,
        referenceType: 'TEST_WITHDRAW',
        description: 'nöbet — çekme',
      },
    );
    const satirlar = await defterSatirlari(UID);
    expect({
      sayi: satirlar.length,
      tipler: satirlar.map(s => s.type),
    }).toMatchObject({
      sayi: 2,
      tipler: [MemoryCoreTransactionType.DEPOSIT, MemoryCoreTransactionType.WITHDRAW],
    });
  }, 60000);

  it('AÇIKLAMASIZ SATIR YOK — defter "ne olduğunu" söylemeli', async () => {
    const satirlar = await defterSatirlari(UID);
    const bos = satirlar.filter(s => !s.referenceType || !s.description);
    expect({
      aciklamasiz: bos.length,
      neden:
        'Tutar ve tip tek başına bir olayı anlatmaz; mutabakat `referenceType` ' +
        'ile yapılır. Boş bir defter satırı, olmayan bir satırdan yalnız biraz iyidir.',
    }).toMatchObject({ aciklamasiz: 0 });
  }, 60000);
});

describe('K-16 · KAPI TİP SİSTEMİNDE — `meta` zorunlu', () => {
  /** Yorumları düş: kural bu dosyada YORUMDA da yazılı. */
  function yalnizKod(): string {
    return fs
      .readFileSync(KAYNAK, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => (l.trimStart().startsWith('//') ? '' : l))
      .join('\n');
  }

  it('🔴 VAKUM: yorum sökücü çalıştı', () => {
    const kod = yalnizKod();
    expect(kod.length).toBeGreaterThan(1000);
    expect(kod).not.toContain('DEFTERSİZ PARA HAREKETİ DERLENMEZ');
  });

  it('🔴 dört para ucunun HİÇBİRİNDE `meta?` kalmadı', () => {
    const kod = yalnizKod();
    // 🔴 İKİ ŞEKİL DE ATLANABİLİR KILAR — mutasyon bunu öğretti:
    //   (a) `meta?: TransactionMeta`            → opsiyonel
    //   (b) `meta: TransactionMeta = { ... }`   → VARSAYILANLI
    // İlk yazımda yalnız (a) aranıyordu ve (b) mutasyonu YEŞİL geçti; iddia
    // yanlış şekli eşleştiriyordu ([[feedback_mutasyon_yesil_kalirsa]]).
    const opsiyonel = [...kod.matchAll(/meta\?\s*:\s*TransactionMeta/g)].length;
    const varsayilanli = [...kod.matchAll(/meta\s*:\s*TransactionMeta\s*=/g)].length;
    expect({
      opsiyonelMetaSayisi: opsiyonel,
      varsayilanliMetaSayisi: varsayilanli,
      neden:
        'Atlanabilir bırakılan tek bir uç, tip kapısını tamamen deler — ' +
        'çağıran onu geçmez ve para yine sessizce hareket eder.',
    }).toMatchObject({ opsiyonelMetaSayisi: 0, varsayilanliMetaSayisi: 0 });
  });

  it('`logTransaction` hâlâ `meta` ile çağrılıyor (kapı boşa dönmüyor)', () => {
    const kod = yalnizKod();
    // Kapı zorunlu ama gövde `logTransaction` çağırmıyorsa hiçbir şey yazılmaz;
    // "alan var" ile "alan işliyor" ayrı şeylerdir.
    expect((kod.match(/await logTransaction\(/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
