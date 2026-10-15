/**
 * DENEME OYUNDA NÖBETİ · Blok 241 (2026-10-15; plan §0.3 Canlı dil · KARAR 52/58)
 *
 * 30 dakikalık deneme sunucuda var: `sk-ilerleme/deneme.service` › `trialBaslat`
 * bağlı bir hesap uyanışı bitirince (`onboardingTamamla`) ya da uyanıştan sonra
 * bağlanınca (`cuzdanBagla`) başlatır; bayrak `SK_TRIAL_ENABLED` (kapalı doğar,
 * oyuncu başına açılır) kapalıyken başlamaz. Deneme klavyeleri kuşanılı klavyeyi
 * okuyan her yolda (terminal · maç · LFK) bayrak `SK_TERMINAL_KLAVYE_ENABLED`
 * arkasında sayılır. Web 221 `POST /sk/onboarding/complete`i çağırıyor.
 *
 * Kural: ⓘ'nın oyuncuya giden alanlarında (baslik · nedir · nasil · prototip ·
 * dengeler) aynı CÜMLEDE deneme/trial ile "henüz oyunda değil / not in the game
 * yet" birlikte 0. Tasarım işaretli başka bir şey (su bloğu, sinematik, tablo
 * ödülü) kendi cümlesinde "Design, not in the game yet:" der; deneme sözü o
 * cümleye girmez. `urun` · `kararRef` inşaatçı notu (iOS okumaz), taranmaz.
 *
 * İkinci kilit: düzeltilen her sayfa denemenin bugünkü gerçeğini söyler — bayrak
 * kapalıyken ne olduğu dahil (D3).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const EN_DIR = path.join(KOK, 'src/content/sk/info');
const TR_DIR = path.join(KOK, 'src/content/sk/info-tr');

const OYUNCU_ALANI = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'] as const;

const DESEN = {
  en: { deneme: /\btrials?\b/i, yok: /not in the game yet|(?:isn't|aren't|is not|are not) in the game yet/i },
  tr: { deneme: /deneme/i, yok: /henüz oyunda değil/i },
} as const;

type Sayfa = Record<string, unknown>;

function sayfalar(dir: string): Array<[string, Sayfa]> {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f !== 'index.json')
    .flatMap((f) => Object.entries((JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).sayfalar ?? {}) as Record<string, Sayfa>));
}

/**
 * Cümleler: nokta/soru/ünlem + boşlukla ayrılır; rakamdan sonraki nokta (TR sıra
 * sayısı "10. dakikada") bölmez. Noktalı virgül bölmez: "Tasarım, henüz oyunda
 * değil: X; Y" işareti Y'yi de kapsar.
 */
function cumleler(s: string): string[] {
  return s.split(/(?<=[^\d][.!?])\s+/).filter(Boolean);
}

function ihlaller(dir: string, d: (typeof DESEN)['en' | 'tr']): string[] {
  const out: string[] = [];
  for (const [anahtar, sayfa] of sayfalar(dir)) {
    for (const alan of OYUNCU_ALANI) {
      const v = sayfa[alan];
      const dizi = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
      dizi.forEach((s, i) => {
        if (typeof s !== 'string') return;
        for (const c of cumleler(s)) if (d.deneme.test(c) && d.yok.test(c)) out.push(`${anahtar}.${alan}[${i}]: ${c}`);
      });
    }
  }
  return out;
}

function alan(dir: string, anahtar: string, a: string): string {
  const s = Object.fromEntries(sayfalar(dir))[anahtar];
  if (!s) throw new Error(`sayfa yok: ${anahtar}`);
  const v = s[a];
  return Array.isArray(v) ? v.join(' ') : String(v);
}

describe('Blok 241 · ⓘ deneme "henüz oyunda değil" demez', () => {
  test('D1 EN: aynı cümlede trial + not in the game yet = 0', () => {
    expect(ihlaller(EN_DIR, DESEN.en)).toEqual([]);
  });

  test('D2 TR: aynı cümlede deneme + henüz oyunda değil = 0', () => {
    expect(ihlaller(TR_DIR, DESEN.tr)).toEqual([]);
  });

  test('D3 düzeltilen sayfalar denemenin gerçeğini söyler (başlama anı + bayrak kapalı hâli)', () => {
    // bar.trial · strike.trial: başlama anı (uyanış biter / sonradan bağlanır) ve bayrak sözü
    for (const k of ['bar.trial', 'strike.trial']) {
      const en = alan(EN_DIR, k, 'prototip');
      const tr = alan(TR_DIR, k, 'prototip');
      expect(en).toMatch(/30-minute trial/);
      expect(en).toMatch(/finishes the awakening/);
      expect(en).toMatch(/switched the trial on for you/);
      expect(tr).toMatch(/30 dakikalık deneme/);
      expect(tr).toMatch(/uyanışı bitirince/);
      expect(tr).toMatch(/denemeyi senin için açtıysa|denemeyi senin için açmadıysa/);
    }
    // kuşanılı klavye bağı (SK_TERMINAL_KLAVYE_ENABLED): açıkken deneme sayılır, kapalıyken Standard +0 / 1x
    expect(alan(EN_DIR, 'terminal.equip', 'prototip')).toMatch(/switches keyboards on for you/);
    expect(alan(EN_DIR, 'terminal.equip', 'prototip')).toMatch(/Standard \+0/);
    expect(alan(TR_DIR, 'terminal.equip', 'prototip')).toMatch(/klavyeleri senin için açınca/);
    expect(alan(EN_DIR, 'arena.page', 'nasil')).toMatch(/switches keyboards on for you, every match trades at 1x/);
    expect(alan(TR_DIR, 'arena.page', 'nasil')).toMatch(/klavyeleri senin için açmadıysa her maç 1x oynanır/);
    // LFK tablosu bugün ödemez (kesim kulvarı takılı değil) — tasarım işareti kendi cümlesinde kalır
    expect(alan(EN_DIR, 'lfa.page', 'nasil')).toMatch(/Design, not in the game yet: the board paying H2O, gold and cosmetics\./);
    expect(alan(TR_DIR, 'lfa.page', 'nasil')).toMatch(/Tasarım, henüz oyunda değil: tablonun H2O, gold ve kozmetik ödemesi\./);
  });
});
