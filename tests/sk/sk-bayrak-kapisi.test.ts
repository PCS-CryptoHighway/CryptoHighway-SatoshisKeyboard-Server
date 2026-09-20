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
      expect(f.description.toLowerCase()).toMatch(/kapalı doğar|closed by default/);
    }
    // Bugün 0 tane var; sayı M1-B'den itibaren büyür. Kapı şimdiden duruyor
    // ki ilk SK_ bayrağı kuralsız doğmasın.
    expect(sk.length).toBeGreaterThanOrEqual(0);
  });
});
