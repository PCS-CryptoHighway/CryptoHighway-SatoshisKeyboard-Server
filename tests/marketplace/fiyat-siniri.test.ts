/**
 * FİYAT SINIRI — `price > 0` kapısı sıfır fiyatı ENGELLEDİĞİNİ SANIYORDU
 * (2026-08-21)
 *
 * ═══ KAPATILAN İKİ KUSUR — ikisi de POSTGRES'E SORULARAK ölçüldü ═══════════
 * Marketplace'in yedi fiyat kapısı aynı satırı taşıyordu:
 *     `!isNaN(Number(val)) && Number(val) > 0`
 * `Number()` bir FLOAT dönüşümüdür; sütun ise `@db.Decimal(36, 6)`.
 * Ölçüm (`SELECT CAST(… AS numeric(36,6))`, yerel PG):
 *
 *   "0.0000001" → kapı GEÇER → DB'de **0.000000**  ← SESSİZCE SIFIRLANDI
 *   "1e30"      → kapı GEÇER → PG **numeric overflow** → yakalanmamış 500
 *   "Infinity"  → kapı GEÇER → PG **numeric overflow** → yakalanmamış 500
 *
 * 🔴 BİRİNCİSİ EKONOMİ DELİĞİ: SELL tarafında fiyat hiçbir bakiye kapısından
 *    geçmez (rezerve edilen ITEM'dır) → fiyatı 0'a yuvarlanan bir satış ilanı
 *    doğar ve alıcı item'ı BEDAVA alır. "Çiftlik hesap → item → ana hesap"
 *    hattının P1X maliyeti sıfıra iner.
 *    ⚠ BUY tarafı bu deliği taşımaz — `reserveFunds` önce bakiye sorar ve
 *    yetmezse 409 döner. Doğru sonuç, ama doğru sebeple değil: fiyat yine
 *    doğrulanmamıştı, yalnız BAŞKA bir kapı kazara tutuyordu.
 *
 * ═══ KALEMİN GEREKÇESİ ÖLÇÜMLE DEĞİŞTİ ════════════════════════════════════
 * Envanter [456] "sunucu-taraflı fiyat-bound doğrulaması yok → **ekonomi
 * manipülasyonu**" diyordu. Manipülasyon yolu ÖLÇÜLDÜ ve KAPALI çıktı:
 *   · fiyat zaten pozitif zorunluydu (alt sınır vardı)
 *   · self-trade engelli — `matching.engine.ts` karşı emir seçiminde
 *     `userId: { notIn: [order.userId] }` → wash trading yok
 *   · `lastPrice` YALNIZ gerçekleşen işlemde yazılıyor → saçma fiyatlı bir
 *     ilan göstergeyi zehirlemiyor (her emir defterinde saçma ilan olur)
 * Yani "manipülasyon" gerekçesi dayanaksız; ama aynı kapıda BAŞKA ve daha
 * somut iki kusur vardı. Kalem gerekçesiyle değil, ÖLÇÜMÜYLE kapanıyor.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ═══════════════════════════════════════════════════
 * 1. 🔴 6 ondalıkta sıfıra yuvarlanan fiyat REDDEDİLİR (bedava ilan yok).
 * 2. 🔴 Sonsuz/taşan fiyat REDDEDİLİR (500 yerine 400).
 * 3. Sessiz yuvarlama YOK — yazılan fiyat ile deftere giren fiyat aynıdır.
 * 4. Sınırlar SÜTUN TANIMINDAN türetilir, elle yazılmaz.
 * 5. Meşru fiyatlar geçmeye devam eder (regresyon kapısı).
 */
import { Prisma } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import {
  fiyatDizesiGecerli,
  createMarketOrderRequestSchema,
  marketBuyCommandSchema,
} from '../../src/features/marketplace/deployment/market.deployment.schema';

const SEMA_KAYNAK = path.join(
  process.cwd(),
  'src/features/marketplace/deployment/market.deployment.schema.ts',
);
const PRISMA_KAYNAK = path.join(process.cwd(), 'prisma/schema.prisma');

describe('Fiyat sınırı — kapı sütunun gerçeğini bilir', () => {
  it('🔴 VAKUM KORUMASI: doğrulayıcı gerçekten çağrılabiliyor', () => {
    // Pozitif yol çalışmıyorsa aşağıdaki her "reddeder" iddiası boş kalır.
    expect(fiyatDizesiGecerli('1')).toBe(true);
    expect(fiyatDizesiGecerli('0.000001')).toBe(true);
  });

  it('🔴 6 ONDALIKTA SIFIRA YUVARLANAN FİYAT REDDEDİLİR — bedava ilan yok', () => {
    // Eski kapı bunların HEPSİNİ geçiriyordu ve DB'de 0.000000 oluyordu.
    for (const kotu of ['0.0000001', '0.0000004', '0.00000001', '1e-7', '1e-30']) {
      expect(fiyatDizesiGecerli(kotu)).toBe(false);
    }
  });

  it('🔴 SONSUZ / TAŞAN FİYAT REDDEDİLİR — 500 yerine 400', () => {
    for (const kotu of ['Infinity', '-Infinity', '1e30', '1e400', '1e31']) {
      expect(fiyatDizesiGecerli(kotu)).toBe(false);
    }
  });

  it('SIFIR, NEGATİF ve ÇÖP dize reddedilir (eski kapının tuttukları)', () => {
    for (const kotu of ['0', '0.0', '-1', '-0.5', 'NaN', 'abc', '', '  1  ', '1,5']) {
      expect(fiyatDizesiGecerli(kotu)).toBe(false);
    }
  });

  it('SESSİZ YUVARLAMA YOK — 6 basamaktan fazlası reddedilir', () => {
    // "0.0000005" PG'de 0.000001'e YUKARI yuvarlanırdı: oyuncu yazdığından
    // farklı bir fiyata satar. Sıfırlanma kadar gürültülü değil ama yine yalan.
    expect(fiyatDizesiGecerli('0.0000005')).toBe(false);
    expect(fiyatDizesiGecerli('1.1234567')).toBe(false);
    expect(fiyatDizesiGecerli('1.123456')).toBe(true);
  });

  it('MEŞRU FİYATLAR GEÇER — kapı sıkılırken oyun kapanmadı', () => {
    for (const iyi of ['0.000001', '0.01', '1', '99.5', '1000', '123456.789012', '1e29']) {
      expect(fiyatDizesiGecerli(iyi)).toBe(true);
    }
  });

  it('🔴 SINIRLAR SÜTUN TANIMINDAN TÜRETİLİR — iki gerçek ayrışamaz', () => {
    // Şema `Decimal(36, 6)` derken kapı 8 ondalık kabul ederse, kapı "temiz"
    // der ve PG yuvarlar. Bu test o ayrışmayı yakalar.
    const prisma = fs.readFileSync(PRISMA_KAYNAK, 'utf-8');
    const model = prisma.slice(prisma.indexOf('model MarketDeployment'));
    const govde = model.slice(0, model.indexOf('\n}'));
    expect(govde.length).toBeGreaterThan(200); // vakum: model gerçekten bulundu
    const eslesme = govde.match(/price\s+Decimal\?\s+@db\.Decimal\((\d+),\s*(\d+)\)/);
    expect(eslesme).not.toBeNull();
    const [, hassasiyet, olcek] = eslesme!;

    const sema = fs.readFileSync(SEMA_KAYNAK, 'utf-8');
    expect(sema).toContain(`const FIYAT_TOPLAM_BASAMAK = ${hassasiyet}`);
    expect(sema).toContain(`const FIYAT_ONDALIK = ${olcek}`);

    // Ve sınırlar gerçekten O sayılardan hesaplanıyor (elle yazılmış sabit değil):
    const kod = sema.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(kod).toMatch(/EN_KUCUK_FIYAT = new Prisma\.Decimal\(10\)\.pow\(-FIYAT_ONDALIK\)/);
    expect(kod).toMatch(/FIYAT_TAVANI = new Prisma\.Decimal\(10\)\.pow\(FIYAT_TOPLAM_BASAMAK - FIYAT_ONDALIK\)/);
  });

  it('🔴 İKİ KAPI DA KODDA — gölgelenen kapı "ölü" sanılıp silinmesin', () => {
    // MUTASYON TURUNUN BULGUSU: `EN_KUCUK_FIYAT` kapısını `d.lte(0)`a indirmek
    // süiti YEŞİL bıraktı — çünkü `0 < d < 0.000001` olan her sayının ondalık
    // basamağı zaten 6'yı aşıyor ve diğer kapı yakalıyor. İki kapı davranışsal
    // olarak eşdeğer, ve bu BİLEREK böyle: biri diğerinin yedeği. Gölgelenen
    // kapı "ölü kod" gibi görünür; davranış testi onu koruyamaz, o yüzden
    // varlığı KAYNAKTAN denetlenir.
    const sema = fs.readFileSync(SEMA_KAYNAK, 'utf-8');
    const kod = sema.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(kod).toContain('fiyatDizesiGecerli'); // vakum: sökücü her şeyi yemedi
    expect(kod).toMatch(/if \(d\.lt\(EN_KUCUK_FIYAT\)\) return false;/);
    expect(kod).toMatch(/if \(d\.decimalPlaces\(\) > FIYAT_ONDALIK\) return false;/);
    expect(kod).toMatch(/if \(!d\.isFinite\(\)\) return false;/);
    expect(kod).toMatch(/if \(d\.gte\(FIYAT_TAVANI\)\) return false;/);
  });

  it('🔴 ESKİ `Number()` KAPISI KODA BİR DAHA GİRMEZ (yapısal)', () => {
    const sema = fs.readFileSync(SEMA_KAYNAK, 'utf-8');
    const kod = sema
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');
    expect(kod).toContain('fiyatDizesi'); // vakum: yorum sökücü her şeyi yemedi
    expect(kod).not.toMatch(/!isNaN\(Number\(val\)\)/);
  });
});

describe('Kapı ZOD ŞEMALARINA gerçekten bağlı — tek yerde tanımlı, yedi yerde geçerli', () => {
  const gecerliGovde = {
    techNetworkId: 'tn-1',
    side: 'SELL' as const,
    type: 'LIMIT' as const,
    quantity: 1,
  };

  it('🔴 VAKUM: geçerli istek şemadan GEÇİYOR', () => {
    const r = createMarketOrderRequestSchema.safeParse({
      body: { ...gecerliGovde, price: '10' },
    });
    expect(r.success).toBe(true);
  });

  it('🔴 HTTP şeması sıfıra-yuvarlanan fiyatı REDDEDER', () => {
    const r = createMarketOrderRequestSchema.safeParse({
      body: { ...gecerliGovde, price: '0.0000001' },
    });
    expect(r.success).toBe(false);
  });

  it('🔴 HTTP şeması Infinity REDDEDER', () => {
    const r = createMarketOrderRequestSchema.safeParse({
      body: { ...gecerliGovde, price: 'Infinity' },
    });
    expect(r.success).toBe(false);
  });

  it('MARKET emrinin kayma sınırı (maxPrice) AYNI kapıdan geçer', () => {
    // İkiz kusur denetimi: kapı yalnız `price`e uygulanıp maxPrice/minPrice
    // eski hâlinde bırakılsaydı, aynı taşma slippage sınırından sızardı.
    expect(marketBuyCommandSchema.safeParse({
      userId: 'u1', techNetworkId: 'tn-1', quantity: 1, maxPrice: 'Infinity',
    }).success).toBe(false);
    expect(marketBuyCommandSchema.safeParse({
      userId: 'u1', techNetworkId: 'tn-1', quantity: 1, maxPrice: '0.0000001',
    }).success).toBe(false);
    const iyi = marketBuyCommandSchema.safeParse({
      userId: 'u1', techNetworkId: 'tn-1', quantity: 1, maxPrice: '12.5',
    });
    expect(iyi.success).toBe(true);
    // transform hâlâ Decimal üretiyor (davranış korundu):
    expect(iyi.success && iyi.data.maxPrice instanceof Prisma.Decimal).toBe(true);
  });
});
