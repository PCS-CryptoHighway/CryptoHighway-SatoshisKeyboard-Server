/**
 * SEZON — arşivde ölü CTA + belirlenimsiz aktif-sezon seçimi (2026-08-22).
 *
 * ═══ KUSUR 1 — ARŞİV SEZONDA SATIN ALMA CTA'SI ÖLÜ ══════════════════════
 * `getSeasonHome` içinde `premiumPurchasable` `isArchived`e BAKMIYORDU; tek
 * koruması `isPackBlocked`ti. Ama kalkan YALNIZ `active: true` paketleri
 * tarar, bitmiş sezonun paketi ise devirde `active: false` yapılır → kalkanın
 * kümesine HİÇ girmez → `isPackBlocked` false döner → arşiv ekranında CTA
 * çizilir ve basıldığında satılamaz bir ürüne gider.
 *
 * Sezon 1 arşivi bugün tam bu durumda: `season_launch_1__premium_pass`
 * `active:false` (devir bunu doğru yaptı), ama arşiv ekranı hâlâ satılabilir
 * diyordu. **Bir şeyin engellenmemiş olması satılabilir olduğunu göstermez —
 * engellenmemiş olabilir çünkü hiç bakılmamıştır.**
 *
 * ═══ KUSUR 2 — BELİRLENİMSİZ AKTİF SEZON ════════════════════════════════
 * `processSeasonRollover` iki LİMİTSİZ `updateMany` koşturuyor: penceresi
 * `now`u kapsayan TÜM SCHEDULED sezonlar aynı anda ACTIVE olur. `getActiveSeason`
 * ise `findFirst` çağırıp `orderBy` VERMİYORDU → iki ACTIVE sezonda hangisinin
 * döneceği garanti değil. Aynı istek iki farklı sezon dönebilir: oyuncunun
 * ilerlemesi, ödülü ve premium şeridi el değiştirir.
 *
 * ⚠ İkisi de bugün ÖLÇÜLEBİLİR biçimde canlı değil (tek ACTIVE sezon var,
 * arşiv ekranına giren oyuncu ölçülmedi) — ama ikisi de SESSİZ: hiçbir test
 * düşmüyordu, hiçbir kırmızı yoktu. Ve Sezon 3 devri ikisini de tetikleyecek
 * pencereyi açıyor.
 */
import fs from 'fs';
import path from 'path';

const SRV = path.join(__dirname, '../../src/features/season/season.service.ts');

function kodu(): string {
  const src = fs.readFileSync(SRV, 'utf-8');
  // Yorumları düş — bir kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın.
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      return i < 0 ? l : l.slice(0, i);
    })
    .join('\n');
}

describe('sezon — arşiv CTA + deterministik seçim', () => {
  it('🔴 VAKUM KORUMASI: dosya okunuyor ve iki sembolü de içeriyor', () => {
    const k = kodu();
    expect(k).toContain('getActiveSeason');
    expect(k).toContain('premiumPurchasable');
    // Yorum ayıklayıcı gövdeyi de yutuyorsa aşağıdaki iddialar yalancı olurdu.
    expect(k.length).toBeGreaterThan(2000);
  });

  it('🔴 premiumPurchasable ARŞİVDE kapalı', () => {
    const k = kodu();
    // Sembolle çapalanır ([[feedback-satir-referansi-curur]]).
    const m = k.match(/premiumPurchasable:[\s\S]{0,200}?,\n/);
    expect(m).not.toBeNull();
    expect(m![0]).toContain('!isArchived');
  });

  it('🔴 getActiveSeason DETERMİNİSTİK sıra taşıyor', () => {
    const k = kodu();
    const i = k.indexOf('function getActiveSeason');
    expect(i).toBeGreaterThan(-1);
    const govde = k.slice(i, i + 700);
    expect(govde).toContain('orderBy');
    // Eşitlikte de kararlı olmalı — yalnız startsAt yetmez.
    expect(govde).toMatch(/startsAt:\s*'desc'/);
    expect(govde).toMatch(/id:\s*'asc'/);
  });
});
