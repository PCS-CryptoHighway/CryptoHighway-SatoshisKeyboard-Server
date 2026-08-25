/**
 * SEZON TAVANI — CANLI ÖLÇÜM, SABİT DEĞİL (2026-08-25)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `season-chain.service` tavanı bir SABİTLE denetliyordu:
 *     const ULASILABILIR_TAVAN = 25_000; // S1 ölçümü 17.820 × ~1,4
 * Bu sayı S1'in kapanışında DONDU ve bir daha ölçülmedi.
 *
 * S2 ölçümü (prod) onu çürüttü: sezonun **6. gününde** en iyi oyuncu
 * **8.840 HXP** — günlük ~1.473 ⇒ 30 günde ~44.200. Yani nöbet, S1'in
 * hızıyla S2 hakkında hüküm veriyordu.
 *
 * Ve yanlış alarm BEDAVA DEĞİLDİR: sürekli kırmızı bir bulgu, bir sonraki
 * GERÇEK bulguyu kendi gürültüsünde saklar — aynı ders bugün `storefront`
 * tarafında da yaşandı (tek satırlık seed sapması `/health`i degraded
 * tutuyordu).
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * 1. Oyuncular HIZLIYSA tavan bulgusu ÇIKMAZ (yanlış alarm yok).
 * 2. Oyuncular YAVAŞSA tavan bulgusu ÇIKAR (gerçek alarm korunur).
 * 3. 🔴 VERİ YOKSA HÜKÜM VERİLMEZ — *ölçemediğini "ihlal" diye basmak,
 *    ölçmemekten kötüdür.* Bu, sabitin en sinsi yanıydı: veri olmasa bile
 *    bir sayı vardı ve o sayı konuşuyordu.
 */
import { seasonChainFindings } from '../../src/features/season/season-chain.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';

const GUN = 86_400_000;

/** Aktif bir sezon + tek ilerleme kaydı kurar. */
async function kurSezon(opts: {
  code: string;
  xpPerTier: number;
  maxTier: number;
  gecenGun: number;
  toplamGun: number;
  xp?: number;
}) {
  const now = Date.now();
  const s = await prisma.seasonDefinition.create({
    data: {
      code: opts.code,
      title: opts.code,
      status: 'ACTIVE',
      active: true,
      startsAt: new Date(now - opts.gecenGun * GUN),
      endsAt: new Date(now + (opts.toplamGun - opts.gecenGun) * GUN),
      xpPerTier: opts.xpPerTier,
      maxTier: opts.maxTier,
    } as any,
  });
  if (opts.xp !== undefined) {
    const u = await prisma.user.findFirst();
    if (u) {
      await prisma.userSeasonProgress.create({
        data: { seasonId: s.id, userId: u.id, xp: opts.xp } as any,
      });
    }
  }
  return s;
}

const tavanBulgusu = (b: any[]) =>
  b.filter(x => String(x.baslik).includes('TAVAN ULAŞILAMAZ'));

// ⚠ Kullanıcı ELLE yaratılmıyor: `User` modelinin zorunlu alanları zamanla
// büyüyor (identities · provider · platform …) ve elle liste TUTMAZ — seed
// tek kaynaktır. Sezon tabloları her testte temizlenir, kullanıcı kalır.
describe('sezon tavanı → canlı ölçüm', () => {
  beforeAll(async () => {
    await resetDatabase();
    await seed();
  }, 120000);

  beforeEach(async () => {
    await prisma.userSeasonProgress.deleteMany({});
    await prisma.seasonRewardTier.deleteMany({});
    await prisma.seasonDefinition.deleteMany({});
  });

  it('🔴 VERİ YOKSA HÜKÜM YOK — sabit devreye girmez', async () => {
    // Sezon var ama HİÇ ilerleme kaydı yok ⇒ hız ölçülemez.
    await kurSezon({ code: 'sz_veri_yok', xpPerTier: 5000, maxTier: 50, gecenGun: 5, toplamGun: 30 });
    const b = await seasonChainFindings();
    // Eski sabitle 5000×50 = 250.000 > 25.000 ⇒ MUTLAKA bulgu verirdi.
    expect(tavanBulgusu(b)).toHaveLength(0);
  });

  it('🔴 OYUNCULAR HIZLIYSA bulgu ÇIKMAZ (yanlış alarm yok)', async () => {
    // 6 günde 9.000 ⇒ günlük 1.500 × 1.4 emniyet = 2.100/gün ⇒ 30 günde 63.000.
    // Tavan 50 × 1000 = 50.000 < 63.000 ⇒ ULAŞILABİLİR.
    await kurSezon({
      code: 'sz_hizli', xpPerTier: 1000, maxTier: 50,
      gecenGun: 6, toplamGun: 30, xp: 9000,
    });
    const b = await seasonChainFindings();
    expect(tavanBulgusu(b)).toHaveLength(0);
  });

  it('🔴 OYUNCULAR YAVAŞSA bulgu ÇIKAR (gerçek alarm korunur)', async () => {
    // 6 günde 600 ⇒ günlük 100 × 1.4 = 140/gün ⇒ 30 günde 4.200 « 50.000.
    await kurSezon({
      code: 'sz_yavas', xpPerTier: 1000, maxTier: 50,
      gecenGun: 6, toplamGun: 30, xp: 600,
    });
    const b = await seasonChainFindings();
    const t = tavanBulgusu(b);
    expect(t).toHaveLength(1);
    // Kanıt CANLI ölçümden gelmeli — bayat S1 cümlesi DEĞİL.
    expect(String(t[0].kanit)).toContain('CANLI ÖLÇÜM');
    expect(String(t[0].kanit)).not.toContain('17.820');
  });
});
