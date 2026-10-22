/**
 * OYUN EŞYA LİSTESİ `level` SÖZLEŞMESİ — KARAR 106 K2 · Blok 300 (DB'siz)
 *
 * Gerçek DB davranışı `tests/user/oyun-esya-seviye-300.test.ts`te. Burada
 * sözleşmenin üç yazılı yüzü çivilenir:
 *   T1 DTO tipi `UserGameItemView` `level: number` BEYAN eder (nullable değil)
 *   T2 `getUserGameItems` map'i satırın KENDİ seviyesini gönderir
 *      (`level: item.level`; sabit ya da `?? null` uydurma yok)
 *   T3 openapi: `GET /users/{id}/items/game/{gameSlug}` 200 şeması `data[]`
 *      satırında `level` integer + zorunlu; eski dokuz alan belgede
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (yol: string) => fs.readFileSync(path.join(KOK, yol), 'utf8');
const TIPLER = 'src/features/user/item/user.item.types.ts';
const SERVIS = 'src/features/user/item/user.item.service.ts';
const YOL = '/users/{id}/items/game/{gameSlug}';
const ESKI_ALANLAR = [
  'id',
  'name',
  'description',
  'imageUrl',
  'metadata',
  'itemCode',
  'categoryId',
  'availableQuantity',
  'equippedCount',
];

describe('Blok 300 · oyun eşya listesi level sözleşmesi', () => {
  it('T1 UserGameItemView level: number beyan eder', () => {
    const t = oku(TIPLER);
    const bas = t.indexOf('export interface UserGameItemView {');
    expect(bas).toBeGreaterThan(-1); // vakum
    const son = t.indexOf('\n}', bas);
    const blok = t.slice(bas, son);
    expect(blok.length).toBeGreaterThan(100); // vakum: blok gerçekten bulundu
    expect(blok).toMatch(/^\s*level: number;\s*$/m);
    for (const alan of ['id', 'itemCode', 'name', 'availableQuantity']) {
      expect(blok).toMatch(new RegExp(`^\\s*${alan}\\??:`, 'm'));
    }
  });

  it('T2 getUserGameItems satırın kendi seviyesini gönderir', () => {
    const s = oku(SERVIS);
    const bas = s.indexOf('export async function getUserGameItems(');
    expect(bas).toBeGreaterThan(-1); // vakum
    const son = s.indexOf('\nexport ', bas + 10);
    expect(son).toBeGreaterThan(bas);
    const govde = s.slice(bas, son);
    const map = govde.slice(govde.indexOf('return availableItems.map('));
    expect(map.length).toBeGreaterThan(50); // vakum
    expect(map).toMatch(/^\s*level: item\.level,\s*$/m);
    expect(map).not.toMatch(/level:\s*(null|0|item\.level\s*\?\?)/);
    // eski alanlar aynen
    expect(map).toContain('equippedCount: item.userItemEquipments.length,');
    expect(map).toContain('availableQuantity: item.availableQuantity,');
  });

  describe('T3 openapi', () => {
    const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'openapi-300-'));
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

    it('T3 data[] satırında level integer + zorunlu; eski alanlar belgede', () => {
      const sema = spec.paths[YOL]?.get?.responses?.['200']?.content?.['application/json']?.schema;
      expect(sema).toBeDefined();
      const satir = sema.properties?.data?.items;
      expect(satir).toBeDefined();
      expect(satir.properties.level).toMatchObject({ type: 'integer' });
      expect(satir.properties.level.nullable).not.toBe(true);
      expect(satir.required).toContain('level');
      for (const alan of ESKI_ALANLAR) expect(satir.properties[alan]).toBeDefined();
    });
  });
});
