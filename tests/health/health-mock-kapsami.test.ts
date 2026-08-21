/**
 * MOCK FABRİKASI KAPSAMI — aynı tuzak ÜÇÜNCÜ kez ısırdı (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `health.controller.ts` probe'larını `health.servise`ten alır. `tests/health`
 * süitleri o modülü `jest.mock(...)` ile bir FABRİKA nesnesiyle değiştirir.
 * Fabrikaya yeni bir probe eklemek UNUTULURSA controller `undefined()` çağırır
 * ve uç **500** verir — testler "sağlık bozuldu" der, oysa bozuk olan MOCK'tur.
 *
 * Bu tuzak üç kez ısırdı:
 *   · `checkMailTransport`   (2026-08-19, altıncı probe)
 *   · `checkSeasonChain`     (2026-08-19, yedinci probe)
 *   · `checkAppleReadiness`  (2026-08-22, sekizinci probe — bu tur)
 *
 * Her seferinde çözüm "listeye bir satır daha eklemek" oldu ve her seferinde
 * liste yeniden eksik kaldı. ELLE TUTULAN LİSTE SESSİZCE KÜÇÜLÜR — bu deponun
 * kayıtlı dersi (`.storekit` scope · `FKLESS_USER_TABLES` · `LAST_UPDATED`).
 *
 * Bu nöbet listeyi KODDAN türetir: controller'ın `health.servise`ten
 * İTHAL ETTİĞİ her ad, o modülü mock'layan HER süitin fabrikasında BULUNMALI.
 * Dördüncü probe eklendiği gün, mock'u unutan süit BURADA kırılır — 500 ile
 * değil, adıyla.
 */
import fs from 'fs';
import path from 'path';

const CONTROLLER = path.join(process.cwd(), 'src/features/health/health.controller.ts');
const TEST_DIZINI = path.join(process.cwd(), 'tests/health');
const MOCK_HEDEFI = 'src/features/health/health.servise';

/** Controller'ın `health.servise`ten ithal ettiği adlar. */
function controllerIthalleri(): string[] {
  const kod = fs.readFileSync(CONTROLLER, 'utf-8');
  const adlar = new Set<string>();
  const d = /import\s*\{([^}]+)\}\s*from\s*['"]\.\/health\.servise['"]/g;
  for (const m of kod.matchAll(d)) {
    for (const parca of m[1].split(',')) {
      const ad = parca.trim().split(/\s+as\s+/)[0].trim();
      if (ad) adlar.add(ad);
    }
  }
  return [...adlar];
}

/** `health.servise`i mock'layan süitler ve fabrikalarında geçen adlar. */
function mocklayanSuitler(): { dosya: string; govde: string }[] {
  return fs
    .readdirSync(TEST_DIZINI)
    .filter(f => f.endsWith('.test.ts'))
    .map(f => ({ dosya: f, govde: fs.readFileSync(path.join(TEST_DIZINI, f), 'utf-8') }))
    .filter(x => x.govde.includes(`jest.mock('../../${MOCK_HEDEFI}'`));
}

describe('health mock fabrikaları — controller ne kullanıyorsa onu taşır', () => {
  it('🔴 VAKUM KORUMASI: controller ithalleri ve mock\'layan süitler GERÇEKTEN bulundu', () => {
    const ithal = controllerIthalleri();
    const suitler = mocklayanSuitler();
    // Controller en az beş probe alır (db/firebase/redis/worker/watcher…).
    expect(ithal.length).toBeGreaterThanOrEqual(5);
    expect(ithal).toContain('checkDb');
    // Ve en az bir süit gerçekten mock'luyor.
    expect(suitler.length).toBeGreaterThanOrEqual(1);
    // Dedektör kör olmasın: var olmayan bir ad kapsamda ÇIKMAMALI.
    expect(ithal).not.toContain('checkYokOlanProbe');
  });

  it('🔴 HER MOCK FABRİKASI, CONTROLLER\'IN KULLANDIĞI HER PROBE\'U TAŞIR', () => {
    const ithal = controllerIthalleri();
    const eksikler: string[] = [];

    for (const { dosya, govde } of mocklayanSuitler()) {
      // Fabrika gövdesi: `jest.mock('…health.servise'` çağrısından, onu
      // kapatan `});` satırına kadar. SABİT UZUNLUKLU PENCERE KULLANILMAZ.
      const bas = govde.indexOf(`jest.mock('../../${MOCK_HEDEFI}'`);
      const son = govde.indexOf('\n});', bas);
      const fabrika = govde.slice(bas, son > 0 ? son : undefined);
      for (const ad of ithal) {
        // `gercek.checkX` biçimi de geçerli bir taşımadır.
        if (!new RegExp(`\\b${ad}\\b`).test(fabrika)) {
          eksikler.push(`${dosya} → ${ad}`);
        }
      }
    }

    if (eksikler.length) {
      throw new Error(
        'Mock fabrikası, controller\'ın kullandığı bir probe\'u taşımıyor. ' +
          'Eksik kalırsa controller `undefined()` çağırır ve uç 500 verir — ' +
          'testler "sağlık bozuldu" der, oysa bozuk olan MOCK\'tur.\n  ' +
          eksikler.join('\n  '),
      );
    }
    expect(eksikler).toEqual([]);
  });
});
