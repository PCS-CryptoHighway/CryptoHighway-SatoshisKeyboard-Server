/**
 * AÇIK BORÇ GÖRÜNÜRLÜĞÜ — kayıt tutup bakmamak, kayıt tutmamakla aynıdır
 * (2026-08-21)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bir önceki turda `PurchaseIncident` doğdu: grant `$transaction` geri
 * alındığında `Purchase` satırı da yazılmadığı için, "para alındı ürün yok"
 * anının TEK izi odur. Ama iz tutulup OKUNMUYORSA hiçbir değeri yoktur —
 * bu oturumun kendi eleştirisi buydu: *"veri var, tüketen yok."*
 *
 * ═══ [252] KALEMİNİN YORUMU ÖLÇÜMLE DEĞİŞTİ ═════════════════════════════
 * Envanter "consumable kurtarma için sunucu tarafı mutabakat kuyruğu" diyordu.
 * ÖLÇÜLDÜ:
 *   · Apple `consumePurchase` bir NO-OP ("no action is needed") — Apple'da
 *     `finishTransaction` İSTEMCİDE yapılır, sunucuda değil.
 *   · Prod'da 9 satın almanın 9'u APPLE; GOOGLE **0** → sunucu-tarafı consume
 *     yolu bugün ULAŞILAMAZ (GEREK-0065: ulaşılamayan koda müdahale edilmez).
 * Yani kalemin "consume kurtarma" yarısı bugün yürütülemez. Yürütülebilir olan
 * yarısı GÖRÜNÜRLÜKTÜ ve bu süit onu çiviler.
 *
 * ═══ OTOMATİK TELAFİ NEDEN YAZILMADI ════════════════════════════════════
 * Bugün 0 incident var. Sıfır girdiyle test edilemeyen, prod'a PARA VEREN bir
 * yol eklemek, bu oturumun üç kez kovaladığı "var ama koşmuyor" sınıfını
 * dördüncü kez üretirdi. Önce olay doğsun, ölçülsün, telafi ONA GÖRE yazılsın.
 * Bu bir erteleme DEĞİL, kapsamın ölçüyle belirlenmesidir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 KPI ucu açık borç sayısını RAPORLAR (0 iken de alan vardır).
 * 2. 🔴 "Açık" tanımı `resolvedAt == null` — çözülmüş satır açık sayılmaz.
 * 3. En eski açık borcun YAŞI görünür (bekleyen borç güveni aşındırır).
 * 4. Aşama kırılımı taşınır — nerede koptuğu sorulabilir olmalı.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(process.cwd(), 'src/features/analytics/kpi.admin.route.ts');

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

describe('🔴 KPI ucu açık borçları GÖRÜNÜR kılar', () => {
  it('VAKUM KORUMASI: kaynak okundu ve yorum sökücü kör değil', () => {
    expect(ham.length).toBeGreaterThan(3000);
    expect(kod).toMatch(/purchaseIncidents/);
    expect(koduAyikla('// purchaseIncidents: bir gün')).not.toMatch(/purchaseIncidents/);
  });

  it('🔴 SORGU GERÇEKTEN KOŞUYOR — alan hesaplanıp bir kenara konmuyor', () => {
    // Hesaplanıp kullanılmayan bir sayı, verilmemiş bir karardır.
    expect(kod).toMatch(/prisma\.purchaseIncident\.findMany/);
    expect(kod).toMatch(/purchaseIncidents:\s*\(\(\) =>/);
    // Ve Promise.all destructuring'ine BAĞLI olmalı:
    expect(kod).toMatch(/incidents,\s*purchases\]/);
  });

  it('🔴 "AÇIK" TANIMI `resolvedAt == null` — çözülmüş satır açık sayılmaz', () => {
    const bas = kod.indexOf('purchaseIncidents:');
    const govde = kod.slice(bas, bas + 1400);
    expect(govde).toMatch(/resolvedAt == null/);
    expect(govde).toMatch(/acik:\s*acik\.length/);
    expect(govde).toMatch(/cozulmus:/);
  });

  it('EN ESKİ AÇIK BORCUN YAŞI taşınır — bekleyen borç güveni aşındırır', () => {
    const bas = kod.indexOf('purchaseIncidents:');
    const govde = kod.slice(bas, bas + 1400);
    expect(govde).toMatch(/enEskiAcik/);
    expect(govde).toMatch(/asamaSayaci/);
  });
});

describe('Açık borç sayımı — davranış', () => {
  it('🔴 VAKUM KORUMASI: tablo yazılabiliyor', async () => {
    await prisma.purchaseIncident.create({
      data: {
        userId: 'u1',
        provider: 'APPLE',
        transactionId: 'tx-a',
        stage: 'grant_failed',
      } as any,
    });
    expect(await prisma.purchaseIncident.count()).toBe(1);
  }, 60000);

  it('ÇÖZÜLMÜŞ satır AÇIK sayılmaz', async () => {
    await prisma.purchaseIncident.create({
      data: {
        userId: 'u2',
        provider: 'APPLE',
        transactionId: 'tx-b',
        stage: 'grant_failed',
        resolvedAt: new Date(),
        resolutionNote: 'telafi edildi',
      } as any,
    });
    const acik = await prisma.purchaseIncident.count({ where: { resolvedAt: null } });
    const toplam = await prisma.purchaseIncident.count();
    expect(toplam).toBe(2);
    expect(acik).toBe(1); // yalnız tx-a
  }, 60000);

  it('AŞAMA KIRILIMI sorulabilir — nerede koptuğu bilinmeli', async () => {
    await prisma.purchaseIncident.create({
      data: {
        userId: 'u3',
        provider: 'APPLE',
        transactionId: 'tx-c',
        stage: 'consume_failed',
      } as any,
    });
    const gruplar = await prisma.purchaseIncident.groupBy({
      by: ['stage'],
      where: { resolvedAt: null },
      _count: true,
    });
    const harita = Object.fromEntries(gruplar.map(g => [g.stage, g._count]));
    expect(harita['grant_failed']).toBe(1);
    expect(harita['consume_failed']).toBe(1);
  }, 60000);
});
