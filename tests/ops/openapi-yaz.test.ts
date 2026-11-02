/**
 * S-A1 (ANDROID-MIMARI-NOTU §4) — `npm run openapi` Swagger sözleşmesini dosyaya yazar.
 *
 * RN (A-1) tiplerini bu dosyadan üretir; dosya commit'lenmez, her seferinde
 * `src/core/config/swagger.ts` › `options`tan yeniden üretilir. Bu süit:
 *   O1 betik çıkış 0 ve geçerli OpenAPI 3.0 JSON yazar (çalışma anındaki başlık + bearerAuth)
 *   O2 kaynaktaki HER `@openapi` bloğu sayılır (grep ile bağımsız sayım) ve her operasyon spec'e girer
 *   O3 Android'in ilk gün tükettiği açık uçlar spec'te: /sk/time · /sk/bootstrap · /app-info/{platform}
 *   O4 üretilen dosya git'e girmez (tools/openapi/.gitignore)
 *   O5 M4 SK yolları belgede
 *   O6 spec'te null değer yok: tırnaksız virgüllü akış eşlemi (`{ description: a, b }`) YAML'da
 *      `b: null` anahtarı doğurur ve açıklamayı ilk virgülde keser (S-P08g denetim Z1, 2026-11-02 —
 *      7 cevapta 10 kırık anahtar); kaynakta da bu kalıp yasak (spec'e girmeyen blok da kaçmasın)
 *   O7 `/market/mark-klines` 200 açıklaması son mumun süren saat olduğunu söyler (Z2)
 * Tam ağaç derleme kapısı da budur (eski `tests/configuration/openapi-derleme.test.ts`,
 * M4 · S5-f, 2026-09-29, `sk-birikim`de buraya indirildi): betik `swagger.ts` › `options`
 * kalıbını `failOnErrors` ile derler; tek bir bozuk `@openapi` bloğu (ör. tırnaksız `{id}`
 * içeren akış eşlemi — 09-29 `sk-piyasa/piyasa.route.ts`) bütün belgeyi düşürür → O1–O5 kırmızı.
 * Bozuk YAML ve aynı yol+metodu yazan iki blok → çıkış 1 (elle mutasyon, DURUM 2026-09-28).
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const YAZ = path.join(KOK, 'tools/openapi/yaz.mjs');

function kaynaktakiBlokSayisi(): number {
  const dosyalar = (fs as unknown as { globSync(k: string, o: { cwd: string }): string[] }).globSync(
    'src/features/**/*.ts',
    { cwd: KOK },
  );
  return dosyalar.reduce(
    (toplam, d) => toplam + (fs.readFileSync(path.join(KOK, d), 'utf8').match(/@openapi\b/g) || []).length,
    0,
  );
}

describe('S-A1 · npm run openapi', () => {
  const geciciKlasor = fs.mkdtempSync(path.join(os.tmpdir(), 'openapi-yaz-'));
  const cikti = path.join(geciciKlasor, 'openapi.json');
  let spec: any;
  let stdout: string;

  beforeAll(() => {
    stdout = execFileSync(process.execPath, ['--no-deprecation', YAZ, '--cikti', cikti], {
      cwd: KOK,
      encoding: 'utf8',
      timeout: 60_000,
    });
    spec = JSON.parse(fs.readFileSync(cikti, 'utf8'));
  }, 60_000);

  afterAll(() => fs.rmSync(geciciKlasor, { recursive: true, force: true }));

  it('O1 geçerli OpenAPI 3.0 JSON, çalışma anındaki başlık ve bearerAuth ile', () => {
    expect(spec.openapi).toBe('3.0.0');
    expect(spec.info.title).toBe('P1xelcrafts Engine API');
    expect(spec.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(Object.keys(spec.paths).length).toBeGreaterThan(0);
  });

  it('O2 kaynaktaki her @openapi bloğu sayılır, her operasyon spec’e girer', () => {
    const METOTLAR = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
    const specOperasyon = Object.values<Record<string, unknown>>(spec.paths).reduce(
      (t, tanim) => t + Object.keys(tanim).filter((m) => METOTLAR.includes(m)).length,
      0,
    );
    const blok = kaynaktakiBlokSayisi();
    expect(blok).toBeGreaterThanOrEqual(252); // 2026-09-28: `sk` @ 13a91769 247 + market 4 + config/flags 1; blok eklenir, eksilmez
    expect(stdout).toContain(`${blok} @openapi blok`);
    expect(stdout).toContain(`${specOperasyon} operasyon`);
  });

  it('O3 Android’in ilk gün tükettiği uçlar spec’te (SK · app-info · flags · market)', () => {
    expect(spec.paths['/sk/time']?.get).toBeDefined();
    expect(spec.paths['/sk/bootstrap']?.get).toBeDefined();
    expect(spec.paths['/app-info/{platform}']?.get).toBeDefined();
    expect(spec.paths['/config/flags']?.get).toBeDefined();
    for (const yol of ['/market/prices', '/market/chart', '/market/tickers', '/market/coins/{symbol}']) {
      expect(spec.paths[yol]?.get).toBeDefined();
    }
  });

  it('O4 üretilen tools/openapi/openapi.json git’e girmez', () => {
    const yoksay = fs.readFileSync(path.join(KOK, 'tools/openapi/.gitignore'), 'utf8');
    expect(yoksay.split('\n')).toContain('openapi.json');
  });

  it('O6 spec’te null değer yok; kaynakta tırnaksız virgüllü akış eşlemi açıklaması yok', () => {
    const nullar: string[] = [];
    const gez = (o: unknown, yol: string) => {
      if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) v === null ? nullar.push(`${yol} › ${k}`) : gez(v, `${yol}/${k}`);
    };
    gez(spec, '');
    expect(nullar).toEqual([]);
    const dosyalar = (fs as unknown as { globSync(k: string, o: { cwd: string }): string[] }).globSync('src/features/**/*.ts', { cwd: KOK });
    const kirik = dosyalar.flatMap((d) =>
      fs
        .readFileSync(path.join(KOK, d), 'utf8')
        .split('\n')
        .map((satir, i) => [satir, i + 1] as const)
        .filter(([satir]) => /^\s*\*.*\{\s*description:\s*[^"'\s][^}]*,/.test(satir))
        .map(([, n]) => `${d}:${n}`),
    );
    expect(kirik).toEqual([]);
    expect(spec.paths['/market/mark-klines'].get.responses['400'].description).toBe('Geçersiz sorgu (perp kapsamı dışı sembol, bilinmeyen aralık, limit)');
    expect(spec.paths['/market/klines'].get.responses['400'].description).toBe('Geçersiz sorgu (kapsam dışı sembol, bilinmeyen aralık, limit, startTime)');
  });

  it('O7 mark-klines 200: son mum süren saat, close canlı fiyat değil', () => {
    const d: string = spec.paths['/market/mark-klines'].get.responses['200'].description;
    expect(d).toContain('Son mum süren saattir');
    expect(d).toContain('gorunurDurum.markFiyat');
  });

  it('O5 M4 SK yolları belgede', () => {
    for (const yol of ['/sk/lfk/focus/{id}', '/sk/merge-fall/{id}/finish', '/sk/arena/duel/{id}', '/sk/launch/{id}']) {
      expect(spec.paths[yol]).toBeDefined();
    }
  });
});
