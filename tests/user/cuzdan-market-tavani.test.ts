/**
 * CRYPTOMARKET TAVANI: İSTEMCİ TAHMİN ETMEZ, SUNUCU SÖYLER (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * İstemci aynı parayı İKİ AYRI biçimde türetiyordu ve ikisi AYRIŞIYORDU:
 *   · `marketPoolAllocation` (GÖSTERİLEN)  = totalBalance × dağıtım% / 100
 *        barbell KAPALIYKEN koşulsuz **0**
 *   · `marketAvailableBalance` (TAVAN)     = MARKET havuz satırı
 *        barbell KAPALIYKEN **TÜM BAKİYE**
 *
 * 🔴 ÖLÇÜM İKİSİNİN DE YANLIŞ KAYNAĞA BAKTIĞINI GÖSTERDİ. Sunucunun FİİLEN
 * uyguladığı kural (`memoryCore.strategy.ts#getAvailableMarketMargin`,
 * `deployment.service.ts`te transaction İÇİNDE zorlanıyor):
 *       floor(Σ TÜM havuzlar × %10) − açık market marjı
 * ve barbell KAPALIYKEN manuel emir TAMAMEN reddediliyor (403 BARBELL_OFF).
 *
 * Yani istemci, barbell kapalıyken sunucunun ONURLANDIRMAYACAĞI bir tavan
 * vaat ediyordu. Ve tavanı hesaplayamıyordu: açık pozisyon marjları cüzdan
 * payload'ında YOK. Doğru çözüm formülü düzeltmek değil, TAHMİNİ ORTADAN
 * KALDIRMAK — sunucu kendi uygulayacağı sayıyı gönderiyor.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Payload `marketAvailableP1x` taşır.
 * 2. 🔴 BARBELL'de değer = `getAvailableMarketMargin` ile BİREBİR aynı.
 * 3. 🔴 MISSION_FOLLOW'da "0" — sunucu zaten hiçbir emri kabul etmiyor.
 * 4. 🔴 Hesap düşerse `null` ("bilinmiyor"), cüzdan yine açılır — `0` DEĞİL.
 */
import prisma from '../../src/core/config/db';
import { getMemoryCoreByUserId } from '../../src/features/memoryCore/memoryCore.service';
import { getAvailableMarketMargin } from '../../src/features/memoryCore/memoryCore.strategy';

let USER = '';

beforeAll(async () => {
  const t = Date.now();
  USER = `mw${t}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id: USER, username: USER.toLowerCase(), email: `${USER.toLowerCase()}@cryptohighway.com`,
      name: USER, identities: {}, provider: 'password', platform: 'IOS',
      isVerified: true, status: 'ACTIVE',
    },
  });
  const core = await prisma.memoryCore.create({ data: { userId: USER, p1xBalance: 0 } });
  await prisma.memoryCorePoolBalance.createMany({
    data: [
      { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 9000, p1xReserved: 0 },
      { memoryCoreId: core.id, pool: 'MARKET', p1xBalance: 1000, p1xReserved: 0 },
    ],
  });
}, 60000);

afterAll(async () => { await prisma.$disconnect(); });

const mod = (m: 'BARBELL' | 'MISSION_FOLLOW') =>
  prisma.memoryCore.update({ where: { userId: USER }, data: { strategyMode: m } });

describe('Cüzdan CryptoMarket tavanı', () => {
  it('🔴 VAKUM KORUMASI: fixture kuruldu ve toplam gerçekten 10.000', async () => {
    await mod('BARBELL');
    const w = await getMemoryCoreByUserId(USER);
    expect(w.p1xBalance.toString()).toBe('10000');
    expect(w).toHaveProperty('marketAvailableP1x');
  });

  it('🔴 BARBELL: payload değeri = sunucunun UYGULADIĞI tavanla BİREBİR', async () => {
    await mod('BARBELL');
    const w = await getMemoryCoreByUserId(USER);
    const otorite = await getAvailableMarketMargin(USER);
    expect(w.marketAvailableP1x).toBe(otorite.toString());
    // Ve o sayı gerçekten toplam sermayenin %10'u (açık marj yok):
    expect(w.marketAvailableP1x).toBe('1000');
  });

  it('🔴 MISSION_FOLLOW: "0" — sunucu hiçbir manuel emri kabul etmiyor', async () => {
    await mod('MISSION_FOLLOW');
    const w = await getMemoryCoreByUserId(USER);
    expect(w.marketAvailableP1x).toBe('0');
    // ⚠ Eski istemci bu hâlde TÜM bakiyeyi tavan diye sunuyordu (10.000).
    expect(w.marketAvailableP1x).not.toBe(w.p1xBalance.toString());
  });

  it('🔴 BİLİNMEYEN `null`DIR, `0` DEĞİL — hata dalı çivilendi', () => {
    // ⚠ BU KURAL İLK YAZIMDA YOKTU ve mutasyon onu ifşa etti: hesap düşerse
    // varsayılanı `'0'` yapan mutasyon HİÇBİR testi kırmadı. `0` "harcayacak
    // paran yok" demektir; `null` "bilmiyorum" demektir. İkisini karıştırmak,
    // geçici bir hatayı oyuncuya "paran bitti" diye göstermek olurdu —
    // bu deponun kayıtlı `?? 0` yasağının ta kendisi.
    //
    // Çalışma zamanında hata üretmek kırılgan olurdu (Prisma'yı bozmak
    // gerekir); kural KAYNAKTA çivileniyor.
    const fsMod = require('fs') as typeof import('fs');
    const pathMod = require('path') as typeof import('path');
    const kaynak = fsMod.readFileSync(
      pathMod.join(process.cwd(), 'src/features/memoryCore/memoryCore.service.ts'),
      'utf-8',
    );
    const i = kaynak.indexOf('let marketAvailableP1x');
    expect(i).toBeGreaterThan(-1);
    const bildirim = kaynak.slice(i, kaynak.indexOf('\n', i));
    expect(bildirim).toMatch(/=\s*null\s*;/);
    expect(bildirim).not.toMatch(/=\s*['"]0['"]/);
    // Ve catch dalı DEĞER ATAMAZ — yalnız loglar.
    //
    // ⚠ İLK YAZIMDA ±200 KARAKTERLİK SABİT PENCERE KULLANDIM ve pencere
    // `try` dalındaki atamayı da kapsayınca kural TABANDA KIRMIZI verdi —
    // bu deponun kayıtlı "sabit uzunluklu pencere kayar" dersinin aynısı.
    // Sınır artık `catch` bloğunun KENDİSİ.
    const cIdx = kaynak.indexOf('} catch (error) {', i);
    expect(cIdx).toBeGreaterThan(i);
    const catchDali = kaynak.slice(cIdx, kaynak.indexOf('\n    }', cIdx));
    expect(catchDali).toMatch(/logger\.warn/);
    expect(catchDali).not.toMatch(/marketAvailableP1x\s*=/);
  });

  it('🔴 DAĞITIM YÜZDESİNDEN BAĞIMSIZ — eski türetme MARKET %0 için 0 derdi', async () => {
    await mod('BARBELL');
    const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: USER } });
    await prisma.memoryCoreDistribution.deleteMany({ where: { memoryCoreId: core.id } });
    await prisma.memoryCoreDistribution.createMany({
      data: [
        { memoryCoreId: core.id, pool: 'MAIN', percentage: 100 },
        { memoryCoreId: core.id, pool: 'MARKET', percentage: 0 },
      ],
    });
    const w = await getMemoryCoreByUserId(USER);
    // Eski GÖSTERİM hesabı: 10.000 × 0 / 100 = 0. Sunucu gerçeği: 1.000.
    expect(w.marketAvailableP1x).toBe('1000');
  });
});
