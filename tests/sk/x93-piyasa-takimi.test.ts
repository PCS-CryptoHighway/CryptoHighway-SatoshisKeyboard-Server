/**
 * X93 · «piyasa takımı» tek söz (2026-11-09, orkestra) — Onay 264b (`DENETIM-TR-ONAY-264b.md` Sıradaki 1–2, başka göz)
 *
 *   T1 iki satır onaylı baytta, mühür eşit, defterde yok
 *   T2 TR ⓘ kataloğunda «piyasa kümesi» 0; `vote` sayfası başlığı ile aynı söz
 */
import fs from 'fs';
import path from 'path';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));
const defter = oku('info-tr-onay.json');

describe('X93 · piyasa takımı', () => {
  it('T1 Onay 264b baytları + mühür, defterde yok', () => {
    const council = oku('info-tr/council.icerik.tr.json').sayfalar['council.power'];
    const vote = oku('info-tr/vote.icerik.tr.json').sayfalar['vote.markets'];
    expect(council.nasil[2]).toBe("Kapsamı dışında: ekonomi, yeni eşyalar ve kademeler, Ranked piyasa takımı, yeni oyuncu deneyimi.");
    expect(vote.nedir).toBe("Ranked'in haftalık piyasa takımına hangi piyasalar girebilir.");
    expect(defter.muhur.tr['council:council.power.nasil[2]']).toBe('46ce47745c2c');
    expect(defter.muhur.tr['vote:vote.markets.nedir']).toBe('3a85720b341e');
    expect(defter.onaysiz.tr).toEqual([]);
    // P3 sığma mandalı (taban 6): TR ×1,39 olurdu; EN aynı söze çekildi, oran 1,20.
    expect(oku('info/vote.icerik.json').sayfalar['vote.markets'].nedir).toBe("Which markets can enter Ranked's weekly market set.");
  });

  it('T2 TR ⓘ kataloğunda «piyasa kümesi» 0', () => {
    const dizin = path.join(SK, 'info-tr');
    const kalan = fs.readdirSync(dizin).filter((f) => /piyasa kümesi/i.test(fs.readFileSync(path.join(dizin, f), 'utf8')));
    expect(kalan).toEqual([]);
    expect(oku('info-tr/vote.icerik.tr.json').sayfalar['vote.markets'].baslik).toBe('Piyasa takımı adayları');
  });
});
