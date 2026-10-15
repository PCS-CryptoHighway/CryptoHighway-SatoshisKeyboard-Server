/**
 * ROZET PASİF EŞYA ADI SÖZLEŞMESİ — KARAR 105 · Blok 304 (DB'siz)
 *
 * Gerçek DB davranışı `tests/lfa/rozet-pasif-adi-304.test.ts`te. Burada
 * sözleşmenin üç yazılı yüzü çivilenir:
 *   T1 `ActiveBadgeView` `passiveName: string | null` BEYAN eder
 *   T2 `getBadgeStatus` adı katalogdan alır ve yoksa `null` verir
 *      (koddan geri düşüş `?? pasif` YOK — o yalnız eski `displayName`de)
 *   T3 openapi: `GET /lfa/badge` 200 şeması `data.activeBadge.passiveName`
 *      string + nullable + zorunlu; eski alanlar belgede
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (yol: string) => fs.readFileSync(path.join(KOK, yol), 'utf8');
const TIPLER = 'src/features/lfa/badge/badge.types.ts';
const SERVIS = 'src/features/lfa/badge/badge.service.ts';
const YOL = '/lfa/badge';
const ESKI_ALANLAR = [
  'setId',
  'itemCode',
  'displayName',
  'description',
  'passives',
  'passiveLevel',
  'passiveState',
];

describe('Blok 304 · rozet pasif adı sözleşmesi', () => {
  it('T1 ActiveBadgeView passiveName: string | null beyan eder', () => {
    const t = oku(TIPLER);
    const bas = t.indexOf('export interface ActiveBadgeView {');
    expect(bas).toBeGreaterThan(-1); // vakum
    const son = t.indexOf('\n}', bas);
    const blok = t.slice(bas, son);
    expect(blok.length).toBeGreaterThan(100); // vakum
    expect(blok).toMatch(/^\s*passiveName: string \| null;\s*$/m);
    for (const alan of ESKI_ALANLAR) expect(blok).toMatch(new RegExp(`^\\s*${alan}:`, 'm'));
  });

  it('T2 getBadgeStatus adı katalogdan alır, yoksa null (uydurma yok)', () => {
    const s = oku(SERVIS);
    const bas = s.indexOf('export async function getBadgeStatus(');
    expect(bas).toBeGreaterThan(-1); // vakum
    const son = s.indexOf('\nexport ', bas + 10);
    const govde = s.slice(bas, son);
    expect(govde).toMatch(/^\s*const katalogAdi = pasif \? \(await esyaAdlari\(\[pasif\]\)\)\.get\(pasif\) \?\? null : null;\s*$/m);
    expect(govde).toMatch(/^\s*passiveName: katalogAdi,\s*$/m);
    // eski displayName kuralı aynen (katalog adı, yoksa kod)
    expect(govde).toMatch(/^\s*const pasifAdi = pasif \? katalogAdi \?\? pasif : null;\s*$/m);
    expect(govde).toContain('displayName: `${pasifAdi} Badge`,');
  });

  describe('T3 openapi', () => {
    const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'openapi-304-'));
    const cikti = path.join(klasor, 'openapi.json');
    let spec: any;

    beforeAll(() => {
      execFileSync(process.execPath, ['--no-deprecation', path.join(KOK, 'tools/openapi/yaz.mjs'), '--cikti', cikti], {
        cwd: KOK,
        encoding: 'utf8',
        timeout: 60_000,
      });
      spec = JSON.parse(fs.readFileSync(cikti, 'utf8'));
    }, 60_000);

    afterAll(() => fs.rmSync(klasor, { recursive: true, force: true }));

    it('T3 activeBadge.passiveName string + nullable + zorunlu; eski alanlar belgede', () => {
      const sema = spec.paths[YOL]?.get?.responses?.['200']?.content?.['application/json']?.schema;
      expect(sema).toBeDefined();
      const rozet = sema.properties?.data?.properties?.activeBadge;
      expect(rozet).toBeDefined();
      expect(rozet.nullable).toBe(true); // set tamam değilse null (eski)
      expect(rozet.properties.passiveName).toMatchObject({ type: 'string', nullable: true });
      expect(rozet.required).toContain('passiveName');
      for (const alan of ESKI_ALANLAR) expect(rozet.properties[alan]).toBeDefined();
    });
  });
});
