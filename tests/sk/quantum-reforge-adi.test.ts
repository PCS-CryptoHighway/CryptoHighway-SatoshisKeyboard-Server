/**
 * QUANTUM REFORGE ADI — ⓘ kataloğunun tamamında ve KAYNAK İZİ balonlarında
 * oyuncuya "Forge" denmez (2026-09-28, dal `sk-forge-ad`).
 *
 * S2-f (`m2-bilgi-dogrulugu` M2) adı yalnız M2'nin 9 grubunda denetledi;
 * kapsam dışında 18 sayfada 27 dize ve `kayit.json` UC7DCPHD balonu
 * "Forge" diyordu. Bu süit kataloğun HEPSİNE bakar.
 *
 *  Q1 — 267 sayfanın çizilen alanları (EN + TR): "Forge" 0, hariç tutulanlar dışında.
 *  Q2 — hariç tutulanlar dar: yalnız `landing.*`'da `landing.keyboard` dışı (E-S'nin);
 *       kalan eşleşme bu önek dışında 0. `terminal.*` hariçliği (sk-terminal dalının
 *       dosyası) Blok 166'da kalktı: `terminal.equip` + `terminal.battery` EN+TR 4 satır
 *       "forge" → Quantum Reforge (KARAR 57 f).
 *  Q3 — `kayit.json` balonları (kisa · kaynak · oyunda · gercekte, EN + TR): "Forge" 0.
 *  Q4 — UC7DCPHD (oran/bedel) ve EO7R71Z3 (%85) READER_KARARI; karar satırı arşiv:193 /
 *       M2 notu D4; balondaki sayılar KODDAN ölçülür.
 *  Q5 — vakum: dedektör ve hariç süzgeci gerçekten ayırt ediyor.
 *
 * Kural (KARAR 16): T18 (Reader 2026-09-07 "Onun ismi Quantum Reforge") ·
 * M2-MIMARI-NOTU.md §9 D1 (tek ad QUANTUM REFORGE; oyuncuya hiçbir yerde "Forge" denmez).
 * Anahtar adları (`forge.*`, `forge-oran-ve-maliyet`) iç kimliktir, denetlenmez.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { BUYBACK_RATE } from '../../src/features/sk-klavye/packs.rules';
import { ROTALAR } from '../../src/features/season/kavsak.katalog';
import { KANIT_RAFLARI } from '../../src/features/user/item/kanit-raflari.katalog';

const KOK = join(__dirname, '../..');
const ICERIK = join(KOK, 'src/content/sk');

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };
type Dil = { en: string; tr: string };
type Kayit = {
  kod: string;
  durum: string;
  kaynak: { karar_satiri: string | null };
  balon: { kisa: Dil; kaynak: Dil; oyunda: Dil | null; gercekte: Dil | null };
};

function oku(dil: 'info' | 'info-tr'): Record<string, Sayfa> {
  const s: Record<string, Sayfa> = {};
  const d = join(ICERIK, dil);
  for (const f of readdirSync(d).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
    Object.assign(s, (JSON.parse(readFileSync(join(d, f), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar);
  }
  return s;
}
const EN = oku('info');
const TR = oku('info-tr');
const SAYFALAR = Object.keys(EN).sort();
// iOS `SKBilgiSayfasi`nın çizdiği alanlar (`urun` çizilmez).
const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];

// `reforge` serbest: "re"den sonra "forge" kelime sınırında başlamaz.
const FORGE = /\bforg(e|es|ed|ing)\b/i;
const haricMi = (k: string) => k.startsWith('landing.') && k !== 'landing.keyboard';
const forgeDiyen = (sayfalar: Record<string, Sayfa>, anahtarlar: string[]) =>
  anahtarlar.flatMap((k) => cizilen(sayfalar[k]).filter((s) => FORGE.test(s)).map((s) => `${k}: ${s}`));

const KAYIT = JSON.parse(readFileSync(join(ICERIK, 'kaynak-izi/kayit.json'), 'utf8')) as { kayitlar: Kayit[] };
const kayit = (kod: string) => KAYIT.kayitlar.find((k) => k.kod === kod)!;

describe('Q1 — katalogda oyuncuya "Forge" denmez (T18 · D1)', () => {
  it('kapsam: katalog tam (277 sayfa), TR iskeleti aynı', () => {
    // 191 (sk-forge-ad tabanı) → 203: sk'de ch.* el yazısı + M3/M4 sayfaları (sk-birikim 2026-09-30)
    // → 251: S5-ⓘ (2026-10-02) 36 overlay.* + 12 ch.* el yazısı sayfası.
    // → 252: S2-k `packs.openings` ek sayfası ("Your openings", packs.gift hediye paketine döndü).
    // → 267: Train TS-4 `train.*` el yazısı grubu, 15 sayfa (sk-train-bilgi 2026-10-02; Server-T dalgası).
    // → 274: X32 (2026-11-07) `train.ders.p09…p15` yedi ders ⓘ sayfası (pilotların ⓘ sheet'i).
    // → 277: X77 (2026-11-09) `train.ders.p16…p18` üç ders ⓘ sayfası (pilotların ⓘ sheet'i).
    expect(SAYFALAR).toHaveLength(277);
    expect(Object.keys(TR).sort()).toEqual(SAYFALAR);
  });
  const kapsam = SAYFALAR.filter((k) => !haricMi(k));
  it.each(kapsam)('%s · EN+TR', (k) => {
    expect(forgeDiyen(EN, [k])).toEqual([]);
    expect(forgeDiyen(TR, [k])).toEqual([]);
  });
  it('S2-a/S2-f sonrası ULAŞILAN sayfalar kapsamda (bar.* · landing.keyboard · strike.trial)', () => {
    for (const k of ['bar.gold', 'bar.trial', 'bar.standard', 'landing.keyboard', 'strike.trial']) {
      expect(kapsam).toContain(k);
    }
  });
});

describe('Q2 — hariç tutulanlar dar', () => {
  it('kalan "Forge" yalnız landing.keyboard dışı landing.* sayfalarında (EN+TR)', () => {
    const disarida = (s: Record<string, Sayfa>) => SAYFALAR.filter((k) => forgeDiyen(s, [k]).length > 0 && !haricMi(k));
    expect(disarida(EN)).toEqual([]);
    expect(disarida(TR)).toEqual([]);
  });
});

describe('Q3 — KAYNAK İZİ balonlarında "Forge" yok', () => {
  it('183 kaydın balonu (kisa · kaynak · oyunda · gercekte), EN + TR', () => {
    const ihlal: string[] = [];
    for (const k of KAYIT.kayitlar) {
      for (const [alan, dil] of Object.entries(k.balon)) {
        if (!dil) continue;
        for (const d of ['en', 'tr'] as const) if (FORGE.test(dil[d])) ihlal.push(`${k.kod}.${alan}.${d}`);
      }
    }
    expect(KAYIT.kayitlar).toHaveLength(183); // = tests/sk/kaynak-izi.test.ts (sk-birikim 2026-09-30; TS-3 2026-10-02 +6; TS-K +3; KARAR 48 +1; P08-perp +2; C-P09 +1; S-P09-4 +1; 4c +1; C-P10 +2; C-P11 +1; C-P12 +1; C-P14 +1; C-P15 +2; C-P16 +1; C-P17 +1; C-P18 +1)
    expect(ihlal).toEqual([]);
  });
});

describe('Q4 — iki kayıt kararla kapandı, balon sayıları koddan', () => {
  const yuzde = (bps: number) => bps / 100;
  it('UC7DCPHD: READER_KARARI · arşiv:193 + M2 notu · balon "Quantum Reforge" ve sk.config sayıları', () => {
    const k = kayit('UC7DCPHD');
    expect(k.durum).toBe('READER_KARARI');
    expect(k.kaynak.karar_satiri).toMatch(/arsiv\.md:193/);
    expect(k.kaynak.karar_satiri).toMatch(/M2-MIMARI-NOTU\.md/);
    const f = DEMO.forge;
    const artis = Math.round((f.growth - 1) * 10000) / 100; // 1.0025 → 0.25
    expect(k.balon.kisa.en).toBe(
      `Quantum Reforge odds: Standard ${yuzde(f.chanceBps.standard)}% down to Primal ${yuzde(f.chanceBps.primal)}%, ` +
        `transformation ${yuzde(f.transformChanceBps)}%; first step ${f.goldBase} gold + VIRTUAL $${f.usdBase}, then +${artis}% each step.`,
    );
    const tr = (n: number) => String(n).replace('.', ',');
    expect(k.balon.kisa.tr).toBe(
      `Quantum Reforge şansı: Standard %${yuzde(f.chanceBps.standard)}'dan Primal %${yuzde(f.chanceBps.primal)}'a, ` +
        `dönüşüm %${yuzde(f.transformChanceBps)}; ilk adım ${f.goldBase} gold + sanal $${f.usdBase}, sonra her adımda +%${tr(artis)}.`,
    );
  });
  it('EO7R71Z3: READER_KARARI · M2 notu §9 D4 · balon %85 = BUYBACK_RATE', () => {
    const k = kayit('EO7R71Z3');
    expect(k.durum).toBe('READER_KARARI');
    expect(k.kaynak.karar_satiri).toMatch(/§9 D4/);
    const oran = Math.round(BUYBACK_RATE * 100);
    expect(k.balon.kisa.en).toContain(`${oran}% of the price paid`);
    expect(k.balon.kisa.tr).toContain(`%${oran}'ine`);
  });
});

describe('Q5 — vakum', () => {
  it('dedektör "Forge"u görür, "reforge"u görmez', () => {
    expect(FORGE.test('Forge odds')).toBe(true);
    expect(FORGE.test('traded or forged')).toBe(true);
    expect(FORGE.test("forge'a geri akarlar")).toBe(true);
    expect(FORGE.test('Quantum Reforge · reforge · reforged · reforging')).toBe(false);
  });
  it('hariç süzgeci yalnız landing.keyboard dışı landing.*i bırakır', () => {
    expect(haricMi('terminal.equip')).toBe(false);
    expect(haricMi('terminal.battery')).toBe(false);
    expect(haricMi('landing.price')).toBe(true);
    expect(haricMi('landing.keyboard')).toBe(false);
    expect(haricMi('bar.trial')).toBe(false);
  });
  it('bozulmuş sayfa yakalanır (sentetik)', () => {
    const bozuk = { ...EN, 'bar.trial': { ...EN['bar.trial'], nasil: ['Want them back? Forge them.'] } };
    expect(forgeDiyen(bozuk, ['bar.trial'])).toHaveLength(1);
  });
});

/**
 * Q6 — Blok 493 (KARAR 57 f): SK uçlarının oyuncuya dönen hata mesajları da "forge" demez.
 * 493 ölçümü (e4628115): `sk-klavye/kusanma.service.ts` TRIAL_ENDED "gone back to the forge" ve
 * `sk-efsane/efsane.service.ts` NO_WEIGHT "a keyboard's forge KEYS" — web `terminalScreen:server.code.TRIAL_ENDED`
 * ve `community:vote.refused.NO_WEIGHT` aynı sözü taşıyordu. Kapsam `src/features/sk-*`; rota yolu (`/sk/forge/…`)
 * iç kimliktir, süzülür. CH 1.3 `refinement` ("Quantum Forge"), sezon `kavsak` FORGE ROUTE, `kanit` FORGE MARK ve
 * site metni bu dilimin dışında kaldı; Blok 494 Q7 onları kapsar.
 */
const MESAJ = /new HttpError\(\s*\d+\s*,\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1|ret\(\s*\d+\s*,\s*'[A-Z_]+'\s*,\s*(['"`])((?:(?!\3)[^\\]|\\.)*)\3/g;
function skMesajlari(): Array<{ yer: string; mesaj: string }> {
  const out: Array<{ yer: string; mesaj: string }> = [];
  const kok = join(KOK, 'src/features');
  for (const d of readdirSync(kok).filter((d) => d.startsWith('sk-'))) {
    for (const f of readdirSync(join(kok, d), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))) {
      const metin = readFileSync(join(kok, d, f), 'utf8');
      for (const m of metin.matchAll(MESAJ)) out.push({ yer: `${d}/${f}`, mesaj: m[2] ?? m[4] ?? '' });
    }
  }
  return out;
}
const forgeMesaj = (mesajlar: Array<{ yer: string; mesaj: string }>) =>
  mesajlar.filter((m) => FORGE.test(m.mesaj.replace(/\/sk\/forge[\w/:-]*/g, ''))).map((m) => `${m.yer}: ${m.mesaj}`);

describe('Q6 — SK hata mesajları (Blok 493)', () => {
  const hepsi = skMesajlari();
  it('mesaj tarayıcısı boş değil (vakum tabanı)', () => {
    expect(hepsi.length).toBeGreaterThan(100);
  });
  it('"forge" diyen mesaj 0', () => {
    expect(forgeMesaj(hepsi)).toEqual([]);
  });
  it('493 baytları', () => {
    const mesaj = (yer: string, parca: string) => hepsi.find((m) => m.yer === yer && m.mesaj.includes(parca))?.mesaj;
    expect(mesaj('sk-klavye/kusanma.service.ts', 'trial keyboard')).toBe('This trial keyboard has gone back to the Quantum Reforge');
    expect(mesaj('sk-efsane/efsane.service.ts', 'Vote weight')).toBe("Vote weight is KEYS: a keyboard's reforge KEYS or KEYS locked here. You have none yet.");
  });
  it('dedektör sentetik mesajı yakalar, rota yolunu bırakır', () => {
    expect(forgeMesaj([{ yer: 'x', mesaj: 'gone back to the forge' }])).toHaveLength(1);
    expect(forgeMesaj([{ yer: 'x', mesaj: 'GET /sk/forge/items failed' }])).toEqual([]);
  });
});

/**
 * Q7 — Blok 494 (KARAR 57 f): 493'ün kapsam dışında bıraktığı CH yüzeyleri de "forge" demez.
 * 494 ölçümü (20313148): `refinement.service.ts` defter açıklaması + başarı mesajı "Quantum Forge" ·
 * `app/site.route.ts` "gear gets forged, forged gear" · `packdefinition.seed.json` "First forge provisions."
 * (iOS/RN `purchase.starter.blurb` zaten "First reforge provisions.") · `item.seed.json` REFINE_MASTER
 * "cannot be forged". Kapsam: `refinement/` + site + sezon kavşağı + kanıt rafları kataloğu (boşluklu
 * literaller, yorum satırı hariç) ve `src/seed/*.json` tüm dize değerleri. Rota yolu ve noktalı anahtar
 * (`kanit.a11y.gate.{lfa,board,forge}`) iç kimliktir, süzülür. Kalanlar ADLI istisnadır; istisna ölürse kırmızı.
 * Blok 498 (KARAR 136): kapsama `scripts/reviewer-setup.ts` girdi (defter açıklaması oyuncu cüzdanında görünür).
 */
const LITERAL = /(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
const icKimlikSuz = (s: string) => s.replace(/\/sk\/forge[\w/:-]*/g, '').replace(/\b[\w-]+(?:\.[\w{},-]+)+/g, '');
const CH_TS = [
  'src/features/app/site.route.ts',
  'src/features/season/kavsak.katalog.ts',
  'src/features/user/item/kanit-raflari.katalog.ts',
  'src/scripts/reviewer-setup.ts',
  ...readdirSync(join(KOK, 'src/features/refinement'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `src/features/refinement/${f}`),
];
function chDizeleri(): Array<{ yer: string; dize: string }> {
  const out: Array<{ yer: string; dize: string }> = [];
  for (const f of CH_TS) {
    readFileSync(join(KOK, f), 'utf8')
      .split('\n')
      .forEach((satir, i) => {
        if (/^\s*(\/\/|\/?\*)/.test(satir)) return;
        for (const m of satir.matchAll(LITERAL)) if (/\s/.test(m[2])) out.push({ yer: `${f}:${i + 1}`, dize: m[2] });
      });
  }
  const yuru = (v: unknown, yol: string) => {
    if (typeof v === 'string') out.push({ yer: yol, dize: v });
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yuru(x, `${yol}.${k}`);
  };
  for (const f of readdirSync(join(KOK, 'src/seed')).filter((f) => f.endsWith('.json'))) {
    yuru(JSON.parse(readFileSync(join(KOK, 'src/seed', f), 'utf8')), `src/seed/${f}`);
  }
  return out;
}
const forgeDize = (dizeler: Array<{ yer: string; dize: string }>) => dizeler.filter((d) => FORGE.test(icKimlikSuz(d.dize)));
// Adlı istisnalar: dize → gerekçe. Sessiz istisna yok; her biri bugün gerçekten eşleşmeli.
const ISTISNA: Record<string, string> = {
  'Pieces fall. You forge them into one.': 'Merge Fall açıklaması: "forge" = birleştirme fiili, Reforge rolü değil',
  'Street-forged. Simple. Effective.': 'Skewer Knife (ITM_003) eşya lore\'u: sokak demircisi yapımı, Reforge rolü değil',
};

describe('Q7 — CH yüzeyleri ve seed (Blok 494)', () => {
  const hepsi = chDizeleri();
  it('tarayıcı boş değil (vakum tabanı)', () => {
    expect(hepsi.length).toBeGreaterThan(300);
    // dize taşıyan her kaynak gerçekten okunuyor (refinement.types gibi dizesiz dosyalar hariç)
    for (const f of [...CH_TS.slice(0, 4), 'src/features/refinement/refinement.service.ts', 'src/seed/item.seed.json', 'src/seed/packdefinition.seed.json', 'src/seed/game.seed.json']) {
      expect(hepsi.some((d) => d.yer.startsWith(f))).toBe(true);
    }
  });
  it('"forge" diyen dize yalnız adlı istisnalar', () => {
    expect(forgeDize(hepsi).filter((d) => !(d.dize in ISTISNA)).map((d) => `${d.yer}: ${d.dize}`)).toEqual([]);
  });
  it('her istisna canlı (ölü istisna kırmızı)', () => {
    const kalan = new Set(forgeDize(hepsi).map((d) => d.dize));
    expect(Object.keys(ISTISNA).filter((k) => !kalan.has(k))).toEqual([]);
  });
  it('494 baytları', () => {
    const var_ = (yerOneki: string, dize: string) => hepsi.some((d) => d.yer.startsWith(yerOneki) && d.dize === dize);
    expect(var_('src/features/refinement/refinement.service.ts:', 'Quantum Reforge (${tierLabel(curInfo.tier)} +${curInfo.displayLevel} → +${curInfo.displayLevel + 1}): ${targetItem.item.name}')).toBe(true);
    expect(var_('src/features/refinement/refinement.service.ts:', 'Quantum Reforge: ${tierLabel(nextTierInfo.tier)} +${nextTierInfo.displayLevel} achieved!')).toBe(true);
    expect(hepsi.some((d) => d.yer.startsWith('src/features/app/site.route.ts:') && d.dize.includes('Drops become gear, gear gets reforged, reforged gear goes back into the dōjō with you.'))).toBe(true);
    expect(var_('src/seed/packdefinition.seed.json', 'First reforge provisions. One-time.')).toBe(true);
    expect(var_('src/seed/item.seed.json', 'Unlocks the refinement level gate. Without it the target level cannot be reforged. Exempt from the gate itself.')).toBe(true);
  });
  it('dedektör sentetik dizeyi yakalar, iç kimliği bırakır', () => {
    expect(forgeDize([{ yer: 'x', dize: 'Quantum Forge: Paragon +3 achieved!' }])).toHaveLength(1);
    expect(forgeDize([{ yer: 'x', dize: 'First forge provisions. One-time.' }])).toHaveLength(1);
    expect(forgeDize([{ yer: 'x', dize: 'Quantum Reforge: Paragon +3 achieved!' }])).toEqual([]);
    expect(forgeDize([{ yer: 'x', dize: 'kanit.a11y.gate.{lfa,board,forge} — kapı' }])).toEqual([]);
    expect(forgeDize([{ yer: 'x', dize: 'GET /sk/forge/items failed' }])).toEqual([]);
  });
});

/**
 * Q8 — Blok 498 (KARAR 136, not 496 §0 a–c): FORGE MARK ve FORGE ROUTE Reforge ailesine girdi.
 * Kanıt rafı = REFORGE MARK / REFORGE İZİ (iOS `Kanit.strings` + RN `dil/*.json` aynası, Blok 155 onay S22);
 * kavşak rotası = REFORGE ROUTE / REFORGE ROTASI (kardeşler VAULT ROUTE · ECHO ROUTE biçimi) + lore ilk cümlesi;
 * reviewer defter satırı «for Quantum Reforge testing». Kod adları (`forge_mark`, `route_forge`) iç kimliktir, KALIR.
 * KALANLAR (rolü ekran adı değil; adıyla çivili, silinirse kırmızı): Merge Fall fiili · ITM_003 EN+TR zanaat sıfatı ·
 * misafir kod adı havuzu `'forge'`. (FounderPeak Tetsu yemini iOS'ta; bu repoda değil.)
 */
describe('Q8 — Reforge ailesi: kanıt rafı + kavşak rotası (Blok 498)', () => {
  const raf = KANIT_RAFLARI.find((r) => r.kod === 'forge_mark');
  const rota = ROTALAR.find((r) => r.kod === 'route_forge');
  const oku = (f: string) => readFileSync(join(KOK, f), 'utf8');
  it('kod adları iç kimlik olarak kalır', () => {
    expect(raf).toBeDefined();
    expect(rota).toBeDefined();
  });
  it('kanıt rafı adı = istemci aynası (REFORGE MARK / REFORGE İZİ)', () => {
    expect([raf?.adEN, raf?.adTR]).toEqual(['REFORGE MARK', 'REFORGE İZİ']);
  });
  it('kavşak rotası adı Reforge ailesinde, kardeş biçimiyle', () => {
    expect([rota?.adEN, rota?.adTR]).toEqual(['REFORGE ROUTE', 'REFORGE ROTASI']);
    for (const r of ROTALAR) {
      expect(r.adEN).toMatch(/^[A-Z]+ ROUTE$/);
      expect(r.adTR).toMatch(/^[A-ZÇĞİÖŞÜ]+ ROTASI$/);
    }
  });
  it('rota lore ilk cümlesi Reforge der; mantra ve ısı metaforu kalır', () => {
    expect(rota?.loreEN.startsWith('The Reforge route pays in heat. ')).toBe(true);
    expect(rota?.loreTR.startsWith('Reforge rotası ısıyla öder. ')).toBe(true);
    expect(rota?.mantraEN).toBe('HEAT IS SPENT THE DAY IT ARRIVES.');
  });
  it('eski adlar iki katalogda da 0 (DÖVME İZİ · OCAK ROTASI · Ocak rotası)', () => {
    const eski = /DÖVME İZİ|OCAK ROTASI|Ocak rotası|(?<!RE)FORGE MARK|(?<!RE)FORGE ROUTE|\bforge route/;
    const ihlal = [...KANIT_RAFLARI.flatMap((r) => [r.adEN, r.adTR, r.aciklamaEN, r.aciklamaTR, r.mantraEN]),
      ...ROTALAR.flatMap((r) => [r.adEN, r.adTR, r.loreEN, r.loreTR, r.mantraEN])]
      .filter((s) => eski.test(s));
    expect(ihlal).toEqual([]);
  });
  it('reviewer defter satırı yer adı Quantum Reforge', () => {
    expect(oku('src/scripts/reviewer-setup.ts')).toContain("description: 'Reviewer demo setup — P1X grant for Quantum Reforge testing (script)',");
  });
  it('KALANLAR adıyla yerinde (silinirse kırmızı)', () => {
    expect(oku('src/seed/game.seed.json')).toContain('Pieces fall. You forge them into one.');
    expect(oku('src/seed/item.seed.json')).toContain('Street-forged. Simple. Effective.');
    expect(oku('src/seed/content-translation.seed.ts')).toContain("ITM_003: 'Sokakta dövülmüş. Sade. Etkili.',");
    expect(oku('src/features/user/guest-codename.ts')).toMatch(/'vector', 'forge',/);
  });
});
