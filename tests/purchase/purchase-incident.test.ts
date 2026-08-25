/**
 * SATIN ALMA OLAY KAYDI — "para alındı, ürün yok" anının tek izi (2026-08-21)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Teslim zinciri şöyle işliyor:
 *   1. `storeProviderService.validate()` → Apple doğrular, PARA ALINMIŞTIR
 *   2. `_processPurchaseTransaction` → `$transaction` içinde `purchase.create`
 *      + grant (`applyMutationTx` / `addItemToUser` / sezon şeridi)
 *   3. grant patlarsa transaction GERİ ALINIR → `Purchase` satırı da yazılmaz
 *
 * Sonuç: Apple parayı aldı ve bizde HİÇBİR kalıcı kayıt yoktu. Oyuncu 500
 * alır; destek talebi geldiğinde eşleştirecek satır bulunmaz; iade kararı
 * verilemez; kaç kişinin başına geldiği SAYILAMAZ.
 *
 * ═══ NEDEN TRANSACTION DIŞINDA ══════════════════════════════════════════
 * İçinde olsaydı aynı geri alma onu da silerdi. Bu yüzden yapısal kural:
 * `purchaseIncident.create` BU DOSYADA (`purchase.service.ts` grant_failed dalı)
 * ASLA `tx.` üzerinden çağrılmaz.
 *
 * ⚠ KAPSAM 2026-08-25'te DARALDI — kural BAĞLAMA BAĞLI ve genelleme YANLIŞTI:
 * `season.service.ts` AYNI tabloya `tx.` ile yazar ve **o doğrudur**. Orada dal
 * throw ETMİYOR, işlem COMMIT ediyor ve `Purchase` satırı yazılıyor; `prisma.`
 * olsaydı dış işlem başka sebeple geri alındığında *"olay var, satın alma yok"*
 * HAYALET satırı doğardı. İki dal, iki doğru cevap — ve ikisinin de gerekçesi
 * kendi dosyasında yazılı. Bu süit yalnız GRANT_FAILED dalını çiviler.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Kayıt `$transaction` DIŞINDA yazılır (yapısal — `prisma.` ile, `tx.` değil).
 * 2. 🔴 Kayıt yazımının KENDİ hatası asıl hatayı GÖLGELEMEZ (yutulur + loglanır).
 * 3. Olay kaydı Apple işlem kimliğini taşır — iade eşleştirmesi bununla yapılır.
 * 4. `resolvedAt` NULL doğar: her satır AÇIK BİR BORÇTUR.
 * 5. `payloadJson` ne verilecekti bilgisini taşır — telafi oradan okunur.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(process.cwd(), 'src/features/purchase/purchase.service.ts');

function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const ham = fs.readFileSync(KAYNAK, 'utf-8');
const kod = koduAyikla(ham);

beforeAll(async () => {
  await resetDatabase();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('PurchaseIncident — tablo sözleşmesi', () => {
  it('🔴 VAKUM KORUMASI: tablo GERÇEKTEN var ve yazılabiliyor', async () => {
    const r = await prisma.purchaseIncident.create({
      data: {
        userId: 'u-test',
        provider: 'APPLE',
        transactionId: 'tx-test-1',
        stage: 'grant_failed',
        errorMessage: 'boom',
        payloadJson: { gold: 500 } as any,
      } as any,
    });
    expect(r.id).toBeTruthy();
    expect(await prisma.purchaseIncident.count()).toBe(1);
  }, 60000);

  it('🔴 `resolvedAt` NULL DOĞAR — her satır AÇIK BİR BORÇTUR', async () => {
    const r = await prisma.purchaseIncident.findFirstOrThrow({
      where: { transactionId: 'tx-test-1' },
    });
    expect(r.resolvedAt).toBeNull();
    expect(r.resolutionNote).toBeNull();
    // Ve telafi için gereken iki şey duruyor:
    expect(r.payloadJson).toEqual({ gold: 500 });
    expect(r.stage).toBe('grant_failed');
  }, 60000);

  it('AÇIK BORÇLAR SORGULANABİLİR — "kaç kişinin parası kayıp" cevaplanabilir', async () => {
    await prisma.purchaseIncident.create({
      data: {
        userId: 'u-test-2',
        provider: 'APPLE',
        transactionId: 'tx-test-2',
        stage: 'grant_failed',
        resolvedAt: new Date(),
        resolutionNote: 'elle telafi edildi',
      } as any,
    });
    const acik = await prisma.purchaseIncident.count({ where: { resolvedAt: null } });
    const kapali = await prisma.purchaseIncident.count({ where: { resolvedAt: { not: null } } });
    expect(acik).toBe(1);
    expect(kapali).toBe(1);
  }, 60000);
});

describe('🔴 YAPISAL: kayıt TRANSACTION DIŞINDA yazılır', () => {
  it('VAKUM KORUMASI: kaynak okundu ve yorum sökücü kör değil', () => {
    expect(ham.length).toBeGreaterThan(5000);
    expect(kod).toMatch(/_processPurchaseTransaction/);
    expect(koduAyikla("// await tx.purchaseIncident.create({})")).not.toMatch(/purchaseIncident/);
  });

  it('🔴 `purchaseIncident.create` ASLA `tx.` üzerinden çağrılmaz', () => {
    // Davranış testi bunu göremez: transaction içinde yazılsa da test DB'de
    // satır görünür (yalnız gerçek geri alma senaryosunda kaybolur).
    // Kural bu yüzden KAYNAKTA çivilenir.
    expect(kod).toMatch(/prisma\.purchaseIncident\s*\n?\s*\.create/);
    expect(kod).not.toMatch(/tx\.purchaseIncident/);
  });

  it('🔴 KAYIT YAZIMI ASIL HATAYI GÖLGELEMEZ', () => {
    const bas = kod.indexOf('prisma.purchaseIncident');
    expect(bas).toBeGreaterThan(-1);
    const govde = kod.slice(bas, bas + 1600);
    // Kendi hatası yutulmalı...
    expect(govde).toMatch(/\.catch\(/);
    expect(govde).toMatch(/purchase\.incident\.write_failed/);
    // ...ve asıl hata YİNE fırlatılmalı.
    expect(govde).toMatch(/throw createError;/);
  });

  it('OLAY KAYDI APPLE İŞLEM KİMLİĞİNİ TAŞIR — iade eşleşmesi bununla yapılır', () => {
    const bas = kod.indexOf('prisma.purchaseIncident');
    const govde = kod.slice(bas, bas + 1600);
    expect(govde).toMatch(/transactionId:\s*validationResult\.transactionId/);
    expect(govde).toMatch(/originalTransactionId:\s*validationResult\.originalTransactionId/);
    // Ve ne verilecekti — telafinin girdisi.
    expect(govde).toMatch(/payloadJson:\s*transactionPayload/);
  });
});
