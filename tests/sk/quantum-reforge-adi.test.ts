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
  it('kapsam: katalog tam (267 sayfa), TR iskeleti aynı', () => {
    // 191 (sk-forge-ad tabanı) → 203: sk'de ch.* el yazısı + M3/M4 sayfaları (sk-birikim 2026-09-30)
    // → 251: S5-ⓘ (2026-10-02) 36 overlay.* + 12 ch.* el yazısı sayfası.
    // → 252: S2-k `packs.openings` ek sayfası ("Your openings", packs.gift hediye paketine döndü).
    // → 267: Train TS-4 `train.*` el yazısı grubu, 15 sayfa (sk-train-bilgi 2026-10-02; Server-T dalgası).
    expect(SAYFALAR).toHaveLength(267);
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
  it('170 kaydın balonu (kisa · kaynak · oyunda · gercekte), EN + TR', () => {
    const ihlal: string[] = [];
    for (const k of KAYIT.kayitlar) {
      for (const [alan, dil] of Object.entries(k.balon)) {
        if (!dil) continue;
        for (const d of ['en', 'tr'] as const) if (FORGE.test(dil[d])) ihlal.push(`${k.kod}.${alan}.${d}`);
      }
    }
    expect(KAYIT.kayitlar).toHaveLength(170); // = tests/sk/kaynak-izi.test.ts (sk-birikim 2026-09-30; TS-3 2026-10-02 +6; TS-K +3; KARAR 48 +1; P08-perp +2)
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
 * site metni bu dilimin dışında (rapora yazıldı).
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
