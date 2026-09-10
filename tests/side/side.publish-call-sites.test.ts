/**
 * `side` — ÇAĞRI YERİ NÖBETİ: her order/position yayını sanitizer'dan geçer (anayasa 'WS payload ham side' kuralı, 2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * 08-25 denetimi: DÖNÜŞTÜRÜCÜ çivili (`remapSideForClient` / `withSideFields`
 * testleri var) ama ÇAĞRI YERİ çivili değil — "sarmalayıcı silinse süit
 * yeşil kalır". Yani `publisher.publish('orders:change', {payload: order})`
 * bir gün ham `order`ı yollasa hiçbir test kırılmazdı; ham iç `side`
 * (ATTACK/DEFEND) WS'ten sızardı.
 *
 * ═══ YASALAR (statik, kaynak metin) ════════════════════════════════════
 *  S1 Order/position yayınlayan HER `.publish(` çağrısında (kanal literali
 *     `orders:change` ya da `activeMissions:change`) çağrının 12 satırlık
 *     penceresi `remapSideForClient(` ya da `withSideFields(` taşır.
 *  S2 VAKUM: taranan bu tür çağrı sayısı ≥ 6 (bugün 11) — dedektör kör olamaz.
 *  S3 Sanitizer'lar kaynakta tanımlı ve `wireSide` üzerinden geçer.
 * Yorumlar sökülür (yorum kodu taklit eder).
 */
import fs from 'fs';
import path from 'path';

const KOK = process.cwd();
const DOSYALAR = [
  'src/features/leverage/deployment/deployment.service.ts',
  'src/features/leverage/activeMission/activeMission.service.ts',
  'src/workers/deployment.worker.ts',
  'src/workers/activeMission.worker.ts',
];
const KANAL = /['"`](orders:change|activeMissions:change)['"`]/;
const SANITIZER = /remapSideForClient\(|withSideFields\(/;

function yorumsuz(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

type Cagri = { dosya: string; satir: number; pencere: string };

function cagrilar(): Cagri[] {
  const out: Cagri[] = [];
  for (const rel of DOSYALAR) {
    const satirlar = yorumsuz(fs.readFileSync(path.join(KOK, rel), 'utf8')).split('\n');
    satirlar.forEach((s, i) => {
      if (!/\.publish\(/.test(s)) return;
      // Kanal, çağrının KENDİSİNDE ya da hemen altındaki argümanlarda; payload
      // ise çağrıdan ÖNCE kurulmuş olabilir (`const wireOrder = withSideFields(…)`,
      // `redisPayload = … remapSideForClient(…)`). Pencere iki yöne bakar.
      const ileri = satirlar.slice(i, i + 12).join('\n');
      if (!KANAL.test(ileri)) return;
      const pencere = satirlar.slice(Math.max(0, i - 14), i + 12).join('\n');
      out.push({ dosya: rel, satir: i + 1, pencere });
    });
  }
  return out;
}

describe('side — order/position yayınları sanitizer üzerinden gider', () => {
  const c = cagrilar();

  it('S2 VAKUM: order/position yayını en az 6', () => {
    expect(c.length).toBeGreaterThanOrEqual(6);
  });

  it('S1 her yayın penceresi remapSideForClient/withSideFields taşır', () => {
    const ciplak = c.filter(x => !SANITIZER.test(x.pencere)).map(x => `${x.dosya}:${x.satir}`);
    expect(ciplak).toEqual([]);
  });

  it('S3 sanitizer kaynakta ve wireSide üzerinden', () => {
    const src = yorumsuz(fs.readFileSync(path.join(KOK, 'src/features/leverage/sanitize-side.ts'), 'utf8'));
    expect(src).toMatch(/export const withSideFields\b/);
    expect(src).toMatch(/export const remapSideForClient\b/);
    expect(src).toMatch(/wireSide\(/);
  });
});
