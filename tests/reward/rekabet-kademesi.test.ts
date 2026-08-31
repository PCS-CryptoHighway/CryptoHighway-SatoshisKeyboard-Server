/**
 * 🥇 REKABET KADEMESİ — "sıralama bir seyir yeri değildir" (2026-08-31).
 *
 * ═══ NEDEN VAR — CANLI ŞİKÂYET ════════════════════════════════════════════
 * The Reader: *"leaderboards çalışmıyor, insanlar gerçek rekabet haline
 * giremiyor."*
 *
 * 🔬 PROD ÖLÇÜMÜ SEBEBİ BULDU: 15 konfigürasyonun **15'i de**
 * `minRank:1, maxRank:1` idi ve ödül her yerde AYNI (1× `APS_MASTER`).
 * İki sonuç:
 *   ① **2.'den sonrası için sıralama bir SEYİR YERİYDİ.** Prod kaydı bunu
 *      birebir gösteriyor: `market WEEKLY … dağıtılan=1/3` — üç yarışmacıdan
 *      biri. Yarışan çoğunluk için karşılık YOKTU.
 *   ② günlük · haftalık · aylık **AYNI** ödülü veriyordu ⇒ aylık zirvenin
 *      hiçbir anlamı yoktu; uzun soluklu çaba ödülsüzdü.
 *
 * ⚠ EMSAL İCAT EDİLMEDİ, TAŞINDI: LFA'nın kendi tablosu (`lfa-leaderboard-
 * reward.worker.ts` → `REWARD_TABLE`) zaten beş kademeliydi ve doğruydu
 * (1 · 2-3 · 4-10 · 11-25 · 26-100). Diğer dört tahta o disiplini
 * paylaşmıyordu — kural bir yerde vardı, geçtiği yerde yoktu
 * ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⚠ VE 1. SIRANIN ÖDÜLÜ DEĞİŞTİRİLMEDİ: genişletme kimsenin elinden bir şey
 * ALMAZ ([[feedback_transform_dont_delete]]).
 *
 * ⚠ YETKİ: bu bir ekonomi/LiveOps kararıdır ⇒ **ÖLÇÜM karar verir**, Reader'a
 * sorulmaz; veto hakkı vardır (§4.10.A soru 2).
 */
import KONFIG from '../../src/seed/leaderboard-rewards.seed.json';

type Kademe = { minRank: number; maxRank: number; rewards: Array<Record<string, unknown>> };
type Config = { leaderboardId: string; periodType: string; tiers: Kademe[] };

const CFG = KONFIG as unknown as Config[];

describe('REKABET KADEMESİ · sıralama bir seyir yeri değildir', () => {
  it('🔴 VAKUM: tohum gerçekten okundu', () => {
    expect(CFG.length).toBeGreaterThanOrEqual(15);
    expect(CFG.every(c => Array.isArray(c.tiers))).toBe(true);
  });

  /**
   * 🔴 BU TESTİN TEK BAŞINA ÖLÇTÜĞÜ ŞEY REKABETİN VARLIĞIDIR. Tek kademeli
   * bir tahta yarış değildir: kazanan zaten bellidir, geri kalan seyircidir.
   */
  it('🔴 HER TAHTADA EN AZ İKİ KADEME — tek kazanan bir yarış değildir', () => {
    const tekli = CFG.filter(c => c.tiers.length < 2).map(c => `${c.leaderboardId}/${c.periodType}`);
    expect(tekli).toEqual([]);
  });

  it('🔴 ÖDÜL İLK 10 SIRAYA ULAŞIR', () => {
    const dar = CFG.filter(c => Math.max(...c.tiers.map(t => t.maxRank)) < 10).map(
      c => `${c.leaderboardId}/${c.periodType}`,
    );
    expect(dar).toEqual([]);
  });

  /**
   * 🔴 PERİYOT AYRIMI — bugün üçü de aynıydı ve bu, aylık zirveyi anlamsız
   * kılıyordu. Bir ay boyunca zirvede kalmak, bir gün zirvede olmakla aynı
   * karşılığı veremez.
   */
  it('🔴 AYLIK > HAFTALIK > GÜNLÜK — uzun çaba daha çok karşılık görür', () => {
    const gold = (board: string, period: string): number => {
      const c = CFG.find(x => x.leaderboardId === board && x.periodType === period);
      expect(c).toBeDefined(); // vakum: konfigürasyon gerçekten var
      const t = c!.tiers.find(x => x.minRank === 2);
      expect(t).toBeDefined();
      return Number(t!.rewards[0].amount);
    };
    const tahtalar = [...new Set(CFG.map(c => c.leaderboardId))];
    expect(tahtalar.length).toBeGreaterThanOrEqual(4); // vakum
    for (const b of tahtalar) {
      expect(gold(b, 'WEEKLY')).toBeGreaterThan(gold(b, 'DAILY'));
      expect(gold(b, 'MONTHLY')).toBeGreaterThan(gold(b, 'WEEKLY'));
    }
  });

  it('🔒 1. SIRANIN ÖDÜLÜ KORUNDU — genişletme kimseden bir şey ALMAZ', () => {
    for (const c of CFG) {
      const birinci = c.tiers.find(t => t.minRank === 1 && t.maxRank === 1);
      expect(`${c.leaderboardId}/${c.periodType}: ${birinci ? 'var' : 'YOK'}`).toContain('var');
      expect(birinci!.rewards[0]).toMatchObject({ type: 'ITEM', itemCode: 'APS_MASTER' });
    }
  });

  it('🔒 KADEMELER ÇAKIŞMAZ — bir sıra iki ödül alamaz', () => {
    for (const c of CFG) {
      const sirali = [...c.tiers].sort((a, b) => a.minRank - b.minRank);
      for (let i = 1; i < sirali.length; i++) {
        expect(`${c.leaderboardId}: ${sirali[i].minRank} > ${sirali[i - 1].maxRank}`).toBe(
          `${c.leaderboardId}: ${sirali[i].minRank} > ${sirali[i - 1].maxRank}`,
        );
        expect(sirali[i].minRank).toBeGreaterThan(sirali[i - 1].maxRank);
      }
    }
  });

  /**
   * 🔒 `grantReward` yalnız ITEM · GOLD · P1X tanır. Tanınmayan bir tip
   * sessizce HİÇBİR ŞEY vermez — dağıtım "başarılı" loglanır, oyuncunun
   * envanterine bir şey düşmez. Vakumun tam tanımı.
   */
  it('🔒 ÖDÜL TİPİ `grantReward`IN TANIDIĞI ÜÇTEN BİRİ', () => {
    const TANINAN = new Set(['ITEM', 'GOLD', 'P1X']);
    const bilinmeyen: string[] = [];
    for (const c of CFG) {
      for (const t of c.tiers) {
        for (const r of t.rewards) {
          if (!TANINAN.has(String(r.type))) bilinmeyen.push(`${c.leaderboardId}:${String(r.type)}`);
        }
      }
    }
    expect(bilinmeyen).toEqual([]);
  });

  it('🔒 ITEM ÖDÜLÜ `itemCode` TAŞIR — kodsuz item hiçbir şey vermez', () => {
    for (const c of CFG) {
      for (const t of c.tiers) {
        for (const r of t.rewards) {
          if (r.type === 'ITEM') expect(typeof r.itemCode).toBe('string');
        }
      }
    }
  });
});

/**
 * 🔴 VE TOHUM TEK BAŞINA YETMEZ — SEEDER'IN DAVRANIŞI DA ÇİVİLENİR.
 *
 * Seeder `create-only`ydi: mevcut bir konfigürasyon varsa `continue` ediyordu.
 * Yani tohumu genişletmek canlıya **hiçbir zaman inmezdi** ve kimse fark
 * etmezdi — seed "başarılı" koşar, sayı değişmez. Sessiz kaybın tam tanımı
 * ([[feedback_vakum_basari]]).
 *
 * ⚠ AMA KÖR ÜZERİNE-YAZMA DA YANLIŞ: elle yapılmış bir LiveOps ayarı
 * (etkinlik için yükseltilmiş ödül) sessizce ezilirdi.
 * ⇒ KURAL: **yalnız GENİŞLETİR, asla DARALTMAZ.**
 */
describe('SEEDER · genişletir, daraltmaz', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const KAYNAK = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/seed/start.ts'),
    'utf-8',
  );

  it('🔴 VAKUM: seeder kaynağı okundu', () => {
    expect(KAYNAK).toContain('async function seedLeaderboardRewards');
  });

  it('🔴 MEVCUT KONFİGÜRASYON ARTIK ATLANMIYOR — genişletme iner', () => {
    const bas = KAYNAK.indexOf('async function seedLeaderboardRewards');
    const govde = KAYNAK.slice(bas, KAYNAK.indexOf('\nasync function', bas + 10));
    expect(govde.length).toBeGreaterThan(500); // vakum: gövde bulundu
    // Kademe sayısı okunuyor ve karşılaştırılıyor.
    expect(govde).toContain('leaderboardRewardTier.count');
    expect(govde).toMatch(/mevcutKademe >= cfg\.tiers\.length/);
  });

  it('🔒 DARALTMA YAPMAZ — operatörün eklediği kademe seed ile KAYBOLMAZ', () => {
    const bas = KAYNAK.indexOf('async function seedLeaderboardRewards');
    const govde = KAYNAK.slice(bas, KAYNAK.indexOf('\nasync function', bas + 10));
    // `>=` ile erken çıkış: eşit ya da FAZLA kademe varsa dokunulmaz.
    expect(govde).toMatch(/if \(mevcutKademe >= cfg\.tiers\.length\) continue;/);
  });

  it('🔒 GÜNCELLEME ATOMİK — sil+yaz tek transaction', () => {
    const bas = KAYNAK.indexOf('async function seedLeaderboardRewards');
    const govde = KAYNAK.slice(bas, KAYNAK.indexOf('\nasync function', bas + 10));
    const tx = govde.indexOf('prisma.$transaction');
    expect(tx).toBeGreaterThan(-1);
    const blok = govde.slice(tx, tx + 600);
    expect(blok).toContain('deleteMany');
    expect(blok).toContain('createMany');
  });
});

/**
 * 🔴 DEFTER YALAN SÖYLEMEZ — sahiplenme her yolda KAPANIR (2026-08-31).
 *
 * Canlı ölçümde prod'da **altı** `IN_PROGRESS` satırı birikmişti ve ben onları
 * *"dağıtım asılı, o günün ödülleri kayboldu"* diye okudum. Sebep:
 * sahiplenme `IN_PROGRESS` yazılıyor, tahta boş çıkınca `return` ediliyor ve
 * satır **sonsuza dek** o hâlde kalıyordu.
 *
 * ⚠ Gerçek ödül kaybı YOKTU (tahta zaten boştu) — ama iki zarar vardı:
 *   (a) operasyon olmayan bir arızayı kovalar (bana oldu),
 *   (b) dönem "bitmiş" işaretlenmediği için her koşum bayat-sahiplenme
 *       devralma yoluna girer.
 *
 * ⇒ Boş tahta bir BAŞARISIZLIK değil bir SONUÇTUR ve deftere öyle yazılır.
 */
describe('DEFTER · sahiplenme her yolda kapanır', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const SRC = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/leaderboard/reward/leaderboard.reward.service.ts'),
    'utf-8',
  );

  it('🔴 VAKUM: servis kaynağı okundu', () => {
    expect(SRC).toContain('SKIPPED_NO_DATA');
  });

  it('🔴 BOŞ TAHTA DEFTERE YAZILIR — `IN_PROGRESS` bırakılmaz', () => {
    const bas = SRC.indexOf('if (results.length === 0)');
    expect(bas).toBeGreaterThan(-1); // vakum: dal bulundu
    const dal = SRC.slice(bas, SRC.indexOf("return { status: 'SKIPPED_NO_DATA' };", bas));
    expect(dal).toContain('leaderboardRewardDistribution.upsert');
    expect(dal).toContain("status: 'SKIPPED_NO_DATA'");
  });

  it('🔒 `upsert` — sahiplenmeyi kim açtıysa kapanır', () => {
    const bas = SRC.indexOf('if (results.length === 0)');
    const dal = SRC.slice(bas, SRC.indexOf("return { status: 'SKIPPED_NO_DATA' };", bas));
    // `update` VE `create` ikisi de olmalı: satır bizim de olabilir başkasının da.
    expect(dal).toMatch(/update:\s*\{/);
    expect(dal).toMatch(/create:\s*\{/);
  });
});
