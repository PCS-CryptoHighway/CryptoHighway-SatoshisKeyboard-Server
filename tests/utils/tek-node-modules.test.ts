/**
 * TEK node_modules NÖBETİ (X72, 2026-11-08)
 *
 * N1 · iç içe `node_modules/node_modules` yok → geçer.
 * N2 · iç içe bağlantı kendi `node_modules`ına dönüyor (ana Server'daki hâl) → geçer, zararsız.
 * N3 · iç içe bağlantı BAŞKA bir ağacın `node_modules`ına gidiyor → fırlatır.
 *      jest bu yolu Node'dan farklı olarak dener; üretilmiş Prisma istemcisi
 *      runtime'ı oradan yükler, `instanceof PrismaClientKnownRequestError`
 *      tutmaz ve P2002 409/200 yerine 500 olur (sk-cuzdan-paket P4).
 * N4 · bu ağacın kendi kurulumu geçer (koşunun kendisi temiz).
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { tekNodeModules } from './tek-node-modules';

const gecici = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'x72-nm-'));

describe('tek node_modules nöbeti (X72)', () => {
  it('N1 · iç içe node_modules yok → geçer', () => {
    const kok = gecici();
    fs.mkdirSync(path.join(kok, 'node_modules'));
    expect(() => tekNodeModules(kok)).not.toThrow();
  });

  it('N2 · iç içe bağlantı kendine dönüyor → geçer', () => {
    const kok = gecici();
    const nm = path.join(kok, 'node_modules');
    fs.mkdirSync(nm);
    fs.symlinkSync(nm, path.join(nm, 'node_modules'));
    expect(() => tekNodeModules(kok)).not.toThrow();
  });

  it('N3 · iç içe bağlantı başka ağaca gidiyor → fırlatır', () => {
    const kok = gecici();
    const baska = gecici();
    fs.mkdirSync(path.join(kok, 'node_modules'));
    fs.mkdirSync(path.join(baska, 'node_modules'));
    fs.symlinkSync(path.join(baska, 'node_modules'), path.join(kok, 'node_modules', 'node_modules'));
    expect(() => tekNodeModules(kok)).toThrow(/TEK node_modules/);
  });

  it('N4 · bu ağacın kurulumu geçer', () => {
    expect(() => tekNodeModules(path.resolve(__dirname, '../..'))).not.toThrow();
  });
});
