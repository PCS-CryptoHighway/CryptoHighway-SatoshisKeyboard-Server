import fs from 'fs';
import path from 'path';

/**
 * TOHUMDA GELİŞTİRİCİ CÜMLESİ YOK — "her şey gerçek" (plan §0.3 · 2026-10-08).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * iOS 5. dalga kare turu (SK Signal, TR) oyuncuya "Development signal
 * snapshot for integration tests." cümlesini gösterdi. Kaynak tam tohumun
 * (`start.ts` argümansız) `seedSignals` adımıydı: `Mission` tablosuna
 * uydurma bir sinyal (BULLISH / UPTREND · 0,72 / 0,68 / 0,55) yazıyordu.
 * `GET /intel/current` en yeni `Mission` satırını döndürür; dev DB'de tek
 * satır oydu (10-08 salt okundu), yani cümle de değerler de oyuncuya gitti.
 * Açıklamayı güzelleştirmek yetmezdi — değerlerin kendisi uydurmaydı. Gerçek
 * sinyal operatörün intel panelinden (`POST /intel`) gelir; sinyal yoksa uç
 * 404 döner (dürüst boş hâl). Statik tohum (`start.ts static`) bu adımı
 * zaten dışarıda tutuyordu; tam tohum da artık tutar.
 *
 * ═══ YASA ════════════════════════════════════════════════════════════════
 * G1 · Tohum dosyalarının oyuncuya giden alanlarında (description, title,
 *      body, name, reasoning, message, subtitle, label) geliştirici/deneme
 *      cümlesi yok (integration tests, for testing, dummy, lorem ipsum…).
 * G2 · Hiçbir tohum `Mission` (sinyal) satırı yazmaz: sinyal oyun verisi
 *      değil, canlı içeriktir.
 * G3 · VAKUM — en az `EN_AZ` metin taranmadan yeşil denmez (10-08: 291).
 * G4 · ÖZ-SINAV — desen bulunan cümleyi yakalar, gerçek cümleleri geçer.
 *
 * Kapsam: `src/seed/**`, `src/**` altındaki `*.seed.ts` / `*.tohum.ts`,
 * `scripts/` altındaki seed/tohum betikleri.
 */

const KOK = path.resolve(__dirname, '../..');

export const GELISTIRICI_CUMLESI =
  /\b(?:integration tests?|unit tests?|for test(?:ing)?|test(?:ing)? purposes?|development (?:signal|snapshot|only|data|fixture)|dummy|lorem ipsum|placeholder text|mock data|sample data)\b/i;

const OYUNCU_ALANI =
  /\b(description|title|body|name|reasoning|message|subtitle|label)\s*:\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)/g;

const EN_AZ = 250;

function dosyalar(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? dosyalar(path.join(d, e.name)) : [path.join(d, e.name)],
  );
}

function tohumDosyalari(): string[] {
  const src = path.join(KOK, 'src');
  const seed = path.join(src, 'seed');
  return [
    ...dosyalar(seed),
    ...dosyalar(src).filter(f => !f.startsWith(seed) && /\.(?:seed|tohum)\.ts$/.test(f)),
    ...dosyalar(path.join(KOK, 'scripts')).filter(f => /seed|tohum/i.test(path.basename(f))),
  ].filter(f => f.endsWith('.ts'));
}

describe('Tohumda geliştirici cümlesi yok', () => {
  it('G1 + G3 · oyuncu alanlarında deneme/geliştirici cümlesi yok', () => {
    let taranan = 0;
    const ihlal: string[] = [];
    for (const f of tohumDosyalari()) {
      for (const m of fs.readFileSync(f, 'utf-8').matchAll(OYUNCU_ALANI)) {
        taranan += 1;
        if (GELISTIRICI_CUMLESI.test(m[2])) ihlal.push(`${path.relative(KOK, f)} · ${m[1]}: ${m[2]}`);
      }
    }
    expect(taranan).toBeGreaterThanOrEqual(EN_AZ);
    expect(ihlal).toEqual([]);
  });

  it('G2 · hiçbir tohum sinyal (Mission) satırı yazmaz', () => {
    const yazan = tohumDosyalari().filter(f => /\bmission\.(?:create|createMany|upsert)\b/.test(fs.readFileSync(f, 'utf-8')));
    expect(yazan.map(f => path.relative(KOK, f))).toEqual([]);
  });

  it('G4 · öz-sınav', () => {
    expect(GELISTIRICI_CUMLESI.test('Development signal snapshot for integration tests.')).toBe(true);
    expect(GELISTIRICI_CUMLESI.test('Dummy item for testing')).toBe(true);
    for (const iyi of ['Your BTC position closed at your TP level.', 'Daily reward ready', 'Testnet SOL', 'Development of the trend is weak']) {
      expect(`${iyi}:${GELISTIRICI_CUMLESI.test(iyi)}`).toBe(`${iyi}:false`);
    }
  });
});
