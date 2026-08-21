/**
 * BOŞ PACK — satın alma "başarılı" görünür, oyuncu hiçbir şey almaz (2026-08-21)
 *
 * ═══ KAPATILAN KÖR NOKTA ═════════════════════════════════════════════════
 * Kalkanın C1.2 kuralı üç şey soruyordu: satılabilir ürün var mı · tip doğru
 * mu · içerikteki itemCode'lar üretimde var mı. Sormadığı bir soru vardı:
 * **bu paketin bir İÇERİĞİ var mı?**
 *
 * Pack teslimi iki yoldan gider (`purchase.service` PACK dalı):
 *   1. `applyMutationTx` → `gold` + `itemsJson` (paketin KENDİ verisi)
 *   2. `grantSeasonPremiumByPackKey` → sezon premium şeridi
 *      ⚠ eşleşme yoksa SESSİZ no-op: hata atmaz, log da basmaz.
 *
 * Yani `gold: 0` + boş `itemsJson` + hiçbir sezonun `premiumPackKey`i DEĞİL
 * bir paket aktifse: para alınır, hiçbir şey verilmez, hiçbir yerde iz kalmaz.
 * "Ödeme sonrası patlar" sınıfından daha sinsi — burada patlama bile olmaz,
 * işlem BAŞARILI görünür.
 *
 * ═══ NEDEN BUGÜN DEĞİL YARIN İÇİN ═══════════════════════════════════════
 * ÖLÇÜLDÜ (prod): 5 paketin 0'ı boş — canlı ihlal YOK. Ama iki paketin
 * (`season_2__premium_pass`, `season_launch_1__premium_pass`) değeri YALNIZ
 * sezon eşleşmesinden geliyor: `gold=0, item=0`. Bir sezonun `premiumPackKey`i
 * değişir ya da silinirse o paket bir anda boşalır ve SATILMAYA DEVAM EDER.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Aktif + gold 0 + item 0 + sezon eşleşmesi yok → İHLAL, satış bloklanır.
 * 2. Sezon premium anahtarı olan paket İHLAL DEĞİL (değeri şeritten gelir).
 * 3. `gold > 0` ya da item taşıyan paket İHLAL DEĞİL.
 * 4. PASİF paket denetlenmez — satılamaz, boş olması sorun değil.
 */
import prisma from '../../src/core/config/db';
import { runStorefrontAudit } from '../../src/features/purchase/storefront-guard';
import { resetDatabase } from '../utils/resetDatabase';

const EK = `bp${Date.now()}`;

async function urun(ad: string) {
  return prisma.storeProduct.create({
    data: {
      appleProductId: `apple.${EK}.${ad}`,
      googleProductId: `google.${EK}.${ad}`,
      productType: 'NON_CONSUMABLE',
      priceTier: 'test',
      defaultPrice: 4.99,
      status: 'ACTIVE',
    } as any,
  });
}

async function pack(
  ad: string,
  opts: { gold?: number; items?: unknown; active?: boolean },
) {
  const sp = await urun(ad);
  return prisma.packDefinition.create({
    data: {
      key: `${EK}-${ad}`,
      appleProductId: sp.appleProductId,
      googleProductId: sp.googleProductId,
      name: `Pack ${ad}`,
      gold: opts.gold ?? 0,
      itemsJson: (opts.items ?? []) as any,
      priceUsd: 4.99,
      active: opts.active ?? true,
    } as any,
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

const ihlalleri = async () => {
  const r = await runStorefrontAudit();
  return r.violations.filter(v => v.surface === 'packDefinition');
};

describe('Boş pack — kalkan satışı bloklar', () => {
  it('🔴 VAKUM KORUMASI: kalkan GERÇEKTEN koşuyor ve temiz zeminde susuyor', async () => {
    await pack('dolu', { gold: 500 });
    const v = await ihlalleri();
    // Pozitif yol çalışmıyorsa aşağıdaki "ihlal var" iddiaları boş kalır.
    expect(v.map(x => x.id)).not.toContain(`${EK}-dolu`);
    // Ve denetim gerçekten satır okudu:
    expect(await prisma.packDefinition.count()).toBeGreaterThan(0);
  }, 120000);

  it('🔴 AKTİF + gold 0 + item 0 + sezon YOK → İHLAL', async () => {
    await pack('bos', { gold: 0, items: [] });
    const v = await ihlalleri();
    const bulunan = v.find(x => x.id === `${EK}-bos`);
    expect(bulunan).toBeDefined();
    expect(bulunan!.kind).toBe('TESLİM_EDİLEMEZ');
    expect(bulunan!.detail).toMatch(/İÇERİĞİ YOK/);
  }, 120000);

  it('🔴 SATIŞ BLOKLANIR — ihlal yalnız raporlanmaz, kapı da kapanır', async () => {
    const r = await runStorefrontAudit();
    expect([...r.blockedPackKeys]).toContain(`${EK}-bos`);
    expect([...r.blockedProductIds]).toContain(`apple.${EK}.bos`);
  }, 120000);

  it('SEZON PREMIUM anahtarı olan boş paket İHLAL DEĞİL — değeri şeritten gelir', async () => {
    const k = await pack('sezon', { gold: 0, items: [] });
    await prisma.seasonDefinition.create({
      data: {
        code: `${EK}-season`,
        title: 'Test Season',
        status: 'SCHEDULED',
        active: true,
        startsAt: new Date('2026-09-01T00:00:00Z'),
        endsAt: new Date('2026-10-01T00:00:00Z'),
        xpPerTier: 100,
        maxTier: 50,
        premiumPackKey: k.key,
      } as any,
    });
    const v = await ihlalleri();
    expect(v.map(x => x.id)).not.toContain(k.key);
  }, 120000);

  it('PASİF boş paket denetlenmez — satılamaz, boş olması sorun değil', async () => {
    await pack('pasifBos', { gold: 0, items: [], active: false });
    const v = await ihlalleri();
    expect(v.map(x => x.id)).not.toContain(`${EK}-pasifBos`);
  }, 120000);

  it('🔴 PASİF FİLTRESİ SORGUDA — kural KODUN GERÇEK YERİNDE çivili', () => {
    // ⚠ BU TEST BİR MUTASYON BOŞLUĞUNDAN DOĞDU: C1.11'e bir
    // `if (!k.active) continue;` koymuştum; sökmek HİÇBİR testi kırmadı,
    // çünkü `packs` sorgusu zaten `where: { active: true }` ile çekiliyor —
    // yani o satır ÖLÜ KODDU. Yukarıdaki davranış testi doğru ama YETMEZ:
    // filtre sorgudan kalkarsa pasif paketler de denetlenir ve kalkan
    // satılamayan ürünler için yanlış alarm üretmeye başlar.
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const kod = fs
      .readFileSync(path.join(process.cwd(), 'src/features/purchase/storefront-guard.ts'), 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');
    expect(kod).toMatch(/const packs = await prisma\.packDefinition\.findMany\(\{\s*where:\s*\{\s*active:\s*true\s*\}/);
    // Ve ölü kapı geri gelmemeli:
    expect(kod).not.toMatch(/if \(!k\.active\) continue/);
  });

  it('ITEM taşıyan paket İHLAL DEĞİL (gold 0 olsa bile)', async () => {
    await prisma.item.upsert({
      where: { itemCode: 'GOLD' },
      update: {},
      create: {
        itemCode: 'GOLD',
        name: 'Gold',
        status: 'ACTIVE',
        // şemada zorunlu (String, opsiyonel değil) — tahmin edilmedi, okundu.
        imageUrl: 'https://placehold.co/1x1',
        description: 'Test gold item',
      } as any,
    });
    await pack('itemli', { gold: 0, items: [{ itemCode: 'GOLD', quantity: 1 }] });
    const v = await ihlalleri();
    expect(v.map(x => x.id)).not.toContain(`${EK}-itemli`);
  }, 120000);
});
