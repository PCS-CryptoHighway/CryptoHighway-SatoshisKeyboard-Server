/**
 * KAMPANYA — VAAT ↔ TESLİM HİZASI (2026-08-25)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `New User Daily Starter`: `durationDays = 7` · `totalPotentialRewardUsd = 70`
 * ama `RewardDailyTask` tablosunda YALNIZ 3 gün tanımlıydı. Gün 4·5·6·7'de
 * sunucu `no_task_defined` logluyor ve oyuncu hiçbir şey alamıyordu ⇒
 * **70 vaat, 30 teslim edilebilir**. Authenticity yasa-4.
 *
 * VE PARAMETRE ADLARI AYRIŞMIŞTI: seed `minOrders` yazıyordu, handler
 * `minOrderCount` okuyordu ⇒ eşik HEP 1'di. `params?.minOrderCount || 1`
 * fallback'i yanlış adı doğru bir varsayılana çeviriyordu: *"parametre
 * okunmadı"* ile *"parametre 1'di"* aynı şekle sahipti.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * 1. Kampanyanın HER günü için bir görev tanımı var (1…durationDays).
 * 2. İlan edilen toplam ödül = görev ödüllerinin TOPLAMI. İkisi ayrışırsa
 *    ya vaat şişik ya teslim eksik — ikisi de yalandır.
 * 3. 🔴 Her `taskParams` anahtarı, o görev tipinin handler'ı tarafından
 *    GERÇEKTEN OKUNAN bir addır. Bu, sessiz ayrışmanın kök nedeniydi.
 */
import fs from 'fs';
import path from 'path';

/** Handler'ların GERÇEKTEN okuduğu parametre adları — kaynaktan türetilir. */
function handlerdaOkunanAdlar(): Set<string> {
  const p = path.resolve(__dirname, '../../src/features/reward/reward.strategies.ts');
  const kod = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // `params?.minOrderCount` · `params.requiredPair`
  return new Set([...kod.matchAll(/params\s*\??\.\s*(\w+)/g)].map(m => m[1]));
}

/**
 * ⚠ TEST DB'YE DEĞİL SEED KAYNAĞINA BAKAR — ve bu bilinçli.
 * `tests/seed/seed.start` ödül kampanyasını KURMUYOR (ölçüldü); DB'ye bakan
 * bir test bu yüzden hiçbir şey kanıtlamazdı. Ve asıl soru zaten prod'un
 * bugünkü hâli değil: *kaynak, dağıtılınca doğru dünyayı kuruyor mu?*
 * Kusur da tam oradaydı — seed 7 gün ilan edip 3 gün tanımlıyordu.
 */
const SEED = fs.readFileSync(
  path.resolve(__dirname, '../../src/seed/start.ts'), 'utf8',
);

/** `seedRewardCampaigns` gövdesi — kampanya tanımı + görev listesi burada. */
const BLOK = SEED.slice(
  SEED.indexOf('async function seedRewardCampaigns'),
  SEED.indexOf('async function seedRewardCampaigns') + 6000,
);

const sayi = (ad: string): number => {
  const m = BLOK.match(new RegExp(ad + String.raw`:\s*(\d+)`));
  if (!m) throw new Error(`seed kaynağında bulunamadı: ${ad}`);
  return Number(m[1]);
};

describe('kampanya → vaat ↔ teslim hizası', () => {
  it('🔴 VAKUM: seed kaynağı okunabildi ve kampanya tanımı bulundu', () => {
    expect(BLOK.length).toBeGreaterThan(1000);
    expect(BLOK).toContain('NEW_USER_DAILY');
    expect(sayi('durationDays')).toBeGreaterThan(0);
  });

  it('🔴 HER GÜN İÇİN BİR GÖREV VAR — görevsiz gün, ödülsüz gündür', () => {
    const gun = sayi('durationDays');
    const tanimli = new Set(
      [...BLOK.matchAll(/dayIndex:\s*(\d+)/g)].map(m => Number(m[1])),
    );
    const eksik: number[] = [];
    for (let d = 1; d <= gun; d++) if (!tanimli.has(d)) eksik.push(d);
    expect(eksik).toEqual([]);
  });

  it('🔴 İLAN EDİLEN ÖDÜL = GÖREV ÖDÜLLERİNİN TOPLAMI', () => {
    const ilan = sayi('totalPotentialRewardUsd');
    const toplam = [...BLOK.matchAll(/rewardUsd:\s*(\d+)/g)]
      .reduce((a, m) => a + Number(m[1]), 0);
    // Ayrışırsa ya vaat şişik ya teslim eksik — ikisi de yalandır.
    expect(toplam).toBe(ilan);
  });

  it('🔴 taskParams ANAHTARLARI HANDLER TARAFINDAN OKUNUYOR', () => {
    const okunan = handlerdaOkunanAdlar();
    expect(okunan.size).toBeGreaterThan(0);

    // Seed'in yazdığı her `taskParams` anahtarı.
    const yazilan = new Set(
      [...BLOK.matchAll(/taskParams:\s*\{([^}]*)\}/g)]
        .flatMap(m => [...m[1].matchAll(/(\w+)\s*:/g)].map(x => x[1])),
    );
    const yetim = [...yazilan].filter(a => !okunan.has(a));
    // Yetim anahtar = seed'in yazdığı ama hiçbir handler'ın okumadığı ad.
    // SESSİZDİR: `|| 1` gibi bir fallback onu doğru bir varsayılana çevirir.
    expect(yetim).toEqual([]);
  });
});
