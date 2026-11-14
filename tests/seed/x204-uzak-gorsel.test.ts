/**
 * X204 · seed kaynaklarında üçüncü taraf / yer tutucu görsel adresi yok (DB'siz).
 *
 *   U1 kaynak taraması: `src/seed/**` ve `src/scripts/**` içinde flaticon CDN / placehold.co / via.placeholder.com ADRESİ yok
 *      (yorumda ad geçebilir, adres geçemez). Önce: 67 adres (start.ts 6 · master-items 8 · grant-multiplier 1 · item.seed 20 ·
 *      storeitem.seed 26 · game.seed 5 · iki betik 2).
 *   U2 altı LFA eşyası (start.ts `masterItems`) ve JSON seed'lerin görsel alanı BOŞ dize (alan kalkmadı; şema `String`)
 *   U3 kural: desen üçüncü taraf ikon / yer tutucu servisleri yakalar, gerçek adrese (Firebase Storage, kendi CDN) dokunmaz;
 *      onarım planı yalnız kurala uyan satırları boşaltır
 */
import fs from 'fs';
import path from 'path';

import { UZAK_GORSEL_DESENI, temizlikPlani, uzakGorselMi } from '../../src/seed/uzak-gorsel';

const KOK = path.join(__dirname, '../..');
const gez = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? gez(path.join(d, e.name)) : [path.join(d, e.name)]));
const ADRES = new RegExp(UZAK_GORSEL_DESENI.source, 'gi');

describe('X204 · seed\'de uzak görsel adresi yok', () => {
  it('U1 src/seed + src/scripts: flaticon / placehold / via.placeholder adresi 0', () => {
    const isabet: string[] = [];
    for (const d of ['src/seed', 'src/scripts']) {
      for (const f of gez(path.join(KOK, d))) {
        if (!/\.(ts|json|js)$/.test(f)) continue;
        const satirlar = fs.readFileSync(f, 'utf8').split('\n');
        satirlar.forEach((s, i) => {
          if (ADRES.test(s)) isabet.push(`${path.relative(KOK, f)}:${i + 1}`);
          ADRES.lastIndex = 0;
        });
      }
    }
    expect(isabet).toEqual([]);
  });

  it('U2 altı LFA eşyasının imageUrl\'i ve JSON seed görsel alanları boş dize (alan duruyor)', () => {
    const start = fs.readFileSync(path.join(KOK, 'src/seed/start.ts'), 'utf8');
    const blok = start.slice(start.indexOf('const masterItems = ['), start.indexOf('for (const item of masterItems)'));
    const kodlar = [...blok.matchAll(/itemCode: '([A-Z_]+)'/g)].map((m) => m[1]);
    expect(kodlar).toEqual(['APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER', 'ULTIMATE_MASTER', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
    expect([...blok.matchAll(/imageUrl: '([^']*)'/g)].map((m) => m[1])).toEqual(Array(6).fill(''));
    for (const [dosya, alan, adet] of [
      ['item.seed.json', 'imageUrl', 20],
      ['storeitem.seed.json', 'imageUrl', 26],
      ['game.seed.json', 'icon', 5],
    ] as const) {
      const satirlar = JSON.parse(fs.readFileSync(path.join(KOK, 'src/seed', dosya), 'utf8')) as Array<Record<string, unknown>>;
      const bos = satirlar.filter((s) => s[alan] === '');
      expect([dosya, bos.length >= adet, satirlar.every((s) => alan in s && !uzakGorselMi(s[alan] as string))]).toEqual([dosya, true, true]);
    }
  });

  it('U3 kural: üçüncü taraf / yer tutucu yakalanır, gerçek adres korunur; plan yalnız onları boşaltır', () => {
    for (const u of [
      'https://cdn-icons-png.flaticon.com/512/10433/10433055.png',
      'https://placehold.co/200x200?text=Item+6',
      'http://via.placeholder.com/150',
      'https://www.flaticon.com/free-icon/x_1',
    ])
      expect([u, uzakGorselMi(u)]).toEqual([u, true]);
    for (const u of [
      'https://firebasestorage.googleapis.com/v0/b/x/o/items%2Faps.png?alt=media',
      'https://storage.googleapis.com/cryptohighway/items/fire.png',
      '',
      null,
      undefined,
      'placehold.co', // adres değil
    ])
      expect([u, uzakGorselMi(u)]).toEqual([u, false]);
    const plan = temizlikPlani([
      { tablo: 'Item', id: '1', ad: 'APS_MASTER', alan: 'imageUrl', deger: 'https://cdn-icons-png.flaticon.com/512/10433/10433055.png' },
      { tablo: 'Item', id: '2', ad: 'GOLD', alan: 'imageUrl', deger: 'https://firebasestorage.googleapis.com/v0/b/x/o/gold.png' },
      { tablo: 'StoreItem', id: '3', ad: 'Sword', alan: 'imageUrl', deger: 'https://placehold.co/200x200' },
      { tablo: 'Game', id: '4', ad: 'LFA', alan: 'icon', deger: '' },
    ]);
    expect(plan.map((x) => [x.tablo, x.id, x.yeni])).toEqual([
      ['Item', '1', ''],
      ['StoreItem', '3', ''],
    ]);
  });
});
