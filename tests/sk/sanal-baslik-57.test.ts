/**
 * SANAL $ BAŞLIĞI · Server onay 57 D-4 (orkestra KARARI; DERSLER KARAR 52 g + KARAR 58 emsali, 2026-10-16)
 *
 *   `DENETIM-TR-ONAY-57-2026-10-16.md` §D-4: web üst çubuk çipi `game.usd` «SANAL $» / "VIRTUAL $"; yanındaki
 *   ⓘ `bar.usd` başlığı «Sanal dolar» / "Virtual dollars" — ⓘ etiketi ekranda göründüğü sözle anar (KARAR 58 b
 *   emsali), para biriminin TR adı SANAL $ / sanal $ (KARAR 52 g + 10-08 notu). Rozet/başlık rolünde «Sanal $»;
 *   EN aynı role "Virtual $" (landing `landing.prototype` "Live Data · Virtual $" ile aynı söz).
 *
 *   D1 ⓘ `bar.usd.baslik` EN "Virtual $" · TR «Sanal $» bayt bayt (EN `dogruluk.mjs` → `cikar`; TR elle)
 *   D2 rol: para birimini anan her ⓘ başlığı (EN + TR, bütün kataloglar) "$" ile söyler; başlıkta
 *      "dollar(s)" / «dolar» 0 (Python eşi değil, aynı JSON okuması)
 *   D3 nesir dokunulmaz (karar yok, KARAR 52 g tutarlı cümleyi düzenler): `bar.usd` nedir · nasil · prototip ·
 *      dengeler ve `wallet.*` «sanal dolar» / "virtual dollars" cümleleri aynen
 *   D4 yazan onaylamaz (KARAR 81): yeni TR alan `bar:bar.usd.baslik` onaysız deftere girdi; onay 58 (başka göz)
 *      1/1 ONAY → ters kural: listede YOK, defter boş, mühür = onaylı bayt «Sanal $» (onaydan sonra değişen 🔴)
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
type Sayfa = Record<string, unknown>;
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const sayfalar = (dizin: 'info' | 'info-tr', g: string) =>
  json(`${dizin}/${g}.icerik${dizin === 'info-tr' ? '.tr' : ''}.json`).sayfalar as Record<string, Sayfa>;
const muhur = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

describe('onay 57 D-4 · ⓘ bar.usd başlığı = çip sözü «Sanal $» (KARAR 52 g + 58)', () => {
  test('D1 bar.usd.baslik EN "Virtual $" · TR «Sanal $»', () => {
    expect(sayfalar('info', 'bar')['bar.usd'].baslik).toBe('Virtual $');
    expect(sayfalar('info-tr', 'bar')['bar.usd'].baslik).toBe('Sanal $');
  });

  test('D2 para birimini anan ⓘ başlığı "$" der; başlıkta dollar/dolar 0', () => {
    const ihlal: string[] = [];
    const dolarli: string[] = [];
    for (const dizin of ['info', 'info-tr'] as const) {
      const klasor = path.join(SK, dizin);
      for (const f of fs.readdirSync(klasor).filter((x) => x.endsWith('.json') && x !== 'index.json').sort()) {
        const s = JSON.parse(fs.readFileSync(path.join(klasor, f), 'utf8')).sayfalar as Record<string, Sayfa> | undefined;
        for (const [k, v] of Object.entries(s ?? {})) {
          const b = v.baslik;
          if (typeof b !== 'string') continue;
          if (/dollars?\b|dolar/i.test(b)) ihlal.push(`${dizin}/${f} ${k}: ${b}`);
          if (/(virtual|sanal) \$/i.test(b)) dolarli.push(`${dizin}/${f} ${k}`);
        }
      }
    }
    expect(ihlal).toEqual([]);
    // bar.usd + landing.prototype + wallet.rent, iki dilde
    expect(dolarli.sort()).toEqual([
      'info-tr/bar.icerik.tr.json bar.usd',
      'info-tr/landing.icerik.tr.json landing.prototype',
      'info-tr/wallet.icerik.tr.json wallet.rent',
      'info/bar.icerik.json bar.usd',
      'info/landing.icerik.json landing.prototype',
      'info/wallet.icerik.json wallet.rent',
    ]);
  });

  test('D3 nesir aynen: «sanal dolar» / "virtual dollars" cümleleri değişmez', () => {
    const en = sayfalar('info', 'bar')['bar.usd'];
    const tr = sayfalar('info-tr', 'bar')['bar.usd'];
    expect((en.nasil as string[])[2]).toBe('Idle virtual dollars earn no interest.');
    expect((tr.nasil as string[])[2]).toBe('Boş duran sanal dolar faiz getirmez.');
    expect(String(tr.nedir)).toMatch(/^Sanal bakiyen; işlem yapan her modun ortak bakiyesi/);
    const wTr = sayfalar('info-tr', 'wallet');
    const wEn = sayfalar('info', 'wallet');
    const tumu = (s: Record<string, Sayfa>) => JSON.stringify(s);
    expect(tumu(wTr)).toContain('Sanal dolar asla satılmaz, mağazada bile.');
    expect(tumu(wEn)).toContain('Virtual dollars are never sold, not even in the Store.');
  });

  test('D4 onay 58: bar:bar.usd.baslik ONAY → listede yok, defter boş, mühür = onaylı «Sanal $»', () => {
    const d = json('info-tr-onay.json') as { onaysiz: { tr: string[] }; muhur: { tr: Record<string, string> } };
    expect(d.onaysiz.tr).not.toContain('bar:bar.usd.baslik');
    // Blok 361 (KARAR 115 S1) ⓘ `wallet.activity` nedir + nasil[0] TR yazdı; onay 61 2 DÜZELT, onay 62 (`DENETIM-TR-ONAY-62-SERVER-2026-10-16.md`,
    // başka göz) 2/2 ONAY → defter yine boş (onaylı bayt `cuzdan-gecmisi-361` G3)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nedir');
    // Blok 366 (KARAR 59 g) ⓘ `overlay.throne` nedir + nasil[0] TR «Keeper» → «koruyucu» yazdı; onay 66 (başka göz) `nedir` ONAY,
    // `nasil[0]` §B-1 DÜZELT (virgül); onay 68 (`DENETIM-TR-ONAY-68-SERVER-2026-10-16.md`, başka göz) §B-1 baytı ONAY → defter yine boş
    // (onaylı bayt `rol-366` P1 + mühür P4; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('overlay:overlay.throne.nasil[0]');
    // Blok 372 (KARAR 58 b + 57) ⓘ `wallet.activity` nasil[0] «reforge bedelleri» → «Quantum Reforge vuruşları» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 72 (`DENETIM-TR-ONAY-72-SERVER-2026-10-16.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt + mühür `soz-372` W1 · W3; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    // Blok 372 (KARAR 116 f) ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri» → «Doktrin hattından relic» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 73 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt `soz-372` R5; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('ch:ch.activity.lfa.nasil[4]');
    // Blok 374 (KARAR 118 a · d + onay 73 §D-1) 20 ⓘ alanı yazdı; onay 76 (başka göz) 21/21 ONAY → defterde değil
    // (ters kural `soz-374` L1 + mutasyon M16). Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY +
    // 1 DÜZELT; KARAR 59 e 12 ⓘ + 2 i18n yazdı; onay 79 13 ONAY + 2 DÜZELT (bayt == belge) → ortak liste `soz-374.defter.ts` boş
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    expect(d.muhur.tr['bar:bar.usd.baslik']).toBe(muhur('Sanal $'));
  });
});
