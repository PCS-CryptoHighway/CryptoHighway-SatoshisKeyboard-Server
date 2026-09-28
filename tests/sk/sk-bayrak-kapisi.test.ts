/**
 * SK BAYRAK KAPISI — 2.0'ın her bayrağı KAPALI doğar.
 * (2026-09-20, M1-A5 turunda doğdu)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Koruma kuralı 4: 2.0 üretime ancak M9'da, "kapalı doğan `SK_*` bayrakları"
 * ile iner. O cümle bugün bir NİYET; niyeti bir KAPIYA çevirmezsek, aylar
 * sonra `enabled: true` ile eklenen tek bir satır 1.3 oynayan herkese açılır
 * ve kimse fark etmez — "kapalı doğdu" ile "açık doğdu" aynı şekle sahip
 * olurdu.
 *
 * Bu süit iki şeyi ölçer:
 *   Y1 — seed listesinin biçimi (tekil anahtar, boş olmayan açıklama).
 *   Y2 — seed eden YOLUN kendisi: `seedPhaseFlags` satırı `enabled: false`
 *        yazıyor mu. Kaynak metne bakar, çünkü davranışı DB olmadan
 *        ölçmenin başka dürüst yolu yok; `enabled: true`ya dönen gün bu
 *        test kırılır.
 *   Y3 — `SK_` öneki 2.0'a ayrıldı: bu önekle gelen her bayrak seed'de
 *        açıklamasında kapalı doğduğunu söylemek zorunda.
 *
 * DB İSTEMEZ: bilerek. M1-A5'te yerel veritabanı henüz Reader kararında.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { PHASE_FLAG_SEED } from '../../src/features/configuration/feature-flag.service';

const SERVIS = join(__dirname, '../../src/features/configuration/feature-flag.service.ts');

describe('SK bayrak kapısı', () => {
  it('Y1 · seed listesi tekil anahtar ve dolu açıklama taşır', () => {
    const anahtarlar = PHASE_FLAG_SEED.map((f) => f.key);
    expect(new Set(anahtarlar).size).toBe(anahtarlar.length);
    for (const f of PHASE_FLAG_SEED) {
      expect(f.key).toMatch(/^[A-Z0-9_]+$/);
      expect(f.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('Y2 · seedPhaseFlags bayrağı KAPALI yaratır', () => {
    const kaynak = readFileSync(SERVIS, 'utf8');
    const govde = kaynak.slice(kaynak.indexOf('export async function seedPhaseFlags'));
    const create = govde.slice(govde.indexOf('prisma.featureFlag.create'), govde.indexOf('created++'));
    expect(create).toContain('enabled: false');
    expect(create).not.toContain('enabled: true');
  });

  it('Y3 · SK_ önekli her bayrak kapalı doğduğunu açıklamasında söyler', () => {
    const sk = PHASE_FLAG_SEED.filter((f) => f.key.startsWith('SK_'));
    for (const f of sk) {
      // ⚠ `toLowerCase()` DEĞİL: 'KAPALI' → 'kapali' (noktalı i) verir ve
      //   desendeki 'kapalı' (noktasız ı) ile eşleşmez. Bu, ilk SK_ bayrağı
      //   eklendiğinde ÖLÇÜLDÜ (2026-09-21): kural gereğini yerine getiren
      //   bir açıklama SIRF BÜYÜK HARFLE yazıldığı için reddedildi.
      //   Aynı tuzak Swift tarafında da kayıtlı (RDLYazi, hüküm 21.179).
      expect(f.description.toLocaleLowerCase('tr')).toMatch(/kapalı doğar|closed by default/);
    }
    // 2026-09-21: ilk SK_ bayrağı doğdu (`SK_BOOTSTRAP_ENABLED`, M1-B1).
    // Sayı M1-B/C modülleriyle büyür; kapı adlardan ÖNCE kurulmuştu.
    expect(sk.length).toBeGreaterThanOrEqual(1);
  });

  // M2 (2026-09-28, `M2-MIMARI-NOTU.md` §3.6): yedi modül bayrağı TEK commit'te
  // doğar — uçları sonra gelse de adlar kayıtta, kapalı ve tekil.
  it('Y4 · M2 bayrakları (7) seed listesinde, kapalı doğar', () => {
    const M2 = [
      'SK_FORGE_ENABLED',
      'SK_PACKS_ENABLED',
      'SK_TRIAL_ENABLED',
      'SK_STREAK_ENABLED',
      'SK_IAP_H2O_ENABLED',
      'SK_ADS_ENABLED',
      'SK_GUIDE_ENABLED',
    ];
    const seed = new Map(PHASE_FLAG_SEED.map((f) => [f.key, f.description]));
    for (const k of M2) {
      expect(seed.has(k)).toBe(true);
      expect(seed.get(k)!.toLocaleLowerCase('tr')).toMatch(/kapalı doğar/);
    }
  });
});
