/**
 * ⓘ kataloğunda prototip dili yok (DENETIM-M1B #26 · M1-E, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * iOS ⓘ sayfası `baslik` · `nedir` · `nasil` · `prototip` · `dengeler`
 * alanlarını çizer (`SKBilgiSayfasi.govdeYigini`); `prototip` alanı ekranda
 * "IN THIS GAME" başlığıyla çıkar. Katalog prototipten çıkarıldığı için bu
 * alanlar tarayıcıyı, sunum panelini, üretilmiş kalabalığı/adresleri, dünya
 * tohumunu ve "not built" notlarını anlatıyordu. 2.0'da tarayıcı yok, sunum
 * paneli yok, uydurma oyuncu yok (KARAR Reader 2026-09-21: manipülasyon ve
 * launchpad gerçek oyuncular arasında); para SANAL $, fiyat canlı ya da OFFLINE.
 *
 * Ölçüm (2026-09-28, düzeltmeden önce): EN çizilen alanlarda 53 sayfa / 54 dize
 * (T1 listesi) + 20 `prototip` satırında uydurma kalabalık/tohumlu veri (T2).
 * Sonra: yalnız `terminal` grubu — 10 EN + 10 TR dize (ayrı oturumun işi).
 *
 *  T1 — çizilen her alanda (EN+TR) yasak sözcük yok.
 *  T2 — "IN THIS GAME" (`prototip`) satırında uydurma kalabalık / tohumlu veri yok.
 *  T3 — "Design, not in the game yet:" ↔ "Tasarım, henüz oyunda değil:" dize dize aynı sayıda.
 *  İSTİSNA — yalnız `terminal.*`, aşağıdaki listeyle ve sayıyla; sayı yalnız DÜŞER.
 *
 * Kural (KARAR 16 · AI Automation S9, `icerik/ders-kararlari/ai-automation.md`):
 * L084 "kurulmamış şey kurulmuş gibi gösterilmez" · L244 "henüz çalışmıyor" işareti.
 *
 * Saf test: veritabanı ve Redis yok; yalnız katalog dosyaları.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };
type Dosya = { grup: string; sayfalar: Record<string, Sayfa> };

const KOK = join(__dirname, '../../src/content/sk');
const oku = (klasor: string): Dosya[] =>
  readdirSync(join(KOK, klasor))
    .filter((f) => f.endsWith('.icerik.json') || f.endsWith('.icerik.tr.json'))
    .map((f) => JSON.parse(readFileSync(join(KOK, klasor, f), 'utf8')) as Dosya);

const ALANLAR = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'] as const;

/** (kimlik `sayfa.alan[i]`, dize) — çizilen alanlar. */
function dizeler(dosyalar: Dosya[], yalniz?: (typeof ALANLAR)[number]): [string, string][] {
  const out: [string, string][] = [];
  for (const d of dosyalar)
    for (const [k, s] of Object.entries(d.sayfalar))
      for (const a of ALANLAR) {
        if (yalniz && a !== yalniz) continue;
        const v = s[a];
        if (v == null) continue;
        if (Array.isArray(v)) v.forEach((x, i) => out.push([`${k}.${a}[${i}]`, x]));
        else out.push([`${k}.${a}`, v]);
      }
  return out;
}

const EN = oku('info');
const TR = oku('info-tr');

// ── Yasak sözcükler ─────────────────────────────────────────────────────────
const EN_GENEL =
  /\bbrowser\b|\bprototype\b|\bpresenter\b|\bgenerated\b|\bworld seed\b|\b(?:not|isn[’']t|aren[’']t) built\b|\bin-game crowd\b/i;
const TR_GENEL = /tarayıcı|prototip|sunum|üretil|üretir|dünya tohum|yapılmadı|oyun içi kalabalık/i;
/** Yalnız "IN THIS GAME" satırında: uydurma oyuncu / tohumlu veri / istemcide hesap. */
const EN_OYUNDA = /\bin-game (?:players|teams)\b|\bseeded\b|\bWeb Worker\b|\bbots?\b/i;
const TR_OYUNDA = /oyun içi (?:oyuncu|takım)|tohumlu|Web Worker|\bbot(?:lar)?\b/i;

// ── İSTİSNA: terminal grubu (ayrı oturum; TR'si `pending`) ──────────────────
// Ölçüldü 2026-09-28. Sayı yalnız DÜŞER; listede olmayan bir terminal dizesi de kırmızıdır.
const TERMINAL_TABAN = 10;
const TERMINAL_ISTISNA = new Set([
  'terminal.leverage.prototip',
  'terminal.equip.prototip',
  'terminal.side.prototip',
  'terminal.battery.prototip',
  'terminal.margin.prototip',
  'terminal.liquidation.prototip',
  'terminal.orders.prototip',
  'terminal.position.prototip',
  'terminal.close.prototip',
  'terminal.leaderboard.prototip',
]);

function isabetler(dosyalar: Dosya[], genel: RegExp, oyunda: RegExp): string[] {
  const s = new Set<string>();
  for (const [id, x] of dizeler(dosyalar)) if (genel.test(x)) s.add(id);
  for (const [id, x] of dizeler(dosyalar, 'prototip')) if (oyunda.test(x)) s.add(id);
  return [...s].sort();
}

describe.each([
  ['EN', EN, EN_GENEL, EN_OYUNDA],
  ['TR', TR, TR_GENEL, TR_OYUNDA],
] as const)('prototip dili · %s', (_dil, dosyalar, genel, oyunda) => {
  const hepsi = isabetler(dosyalar, genel, oyunda);
  const terminal = hepsi.filter((id) => id.startsWith('terminal.'));

  it('katalog okundu (191+ sayfa)', () => {
    expect(dosyalar.reduce((n, d) => n + Object.keys(d.sayfalar).length, 0)).toBeGreaterThanOrEqual(191);
  });

  it('T1+T2 — terminal dışında hiçbir çizilen alanda yasak sözcük yok', () => {
    expect(hepsi.filter((id) => !id.startsWith('terminal.'))).toEqual([]);
  });

  it(`İSTİSNA — terminal ≤ ${TERMINAL_TABAN} ve yalnız listedekiler`, () => {
    expect(terminal.filter((id) => !TERMINAL_ISTISNA.has(id))).toEqual([]);
    expect(terminal.length).toBeLessThanOrEqual(TERMINAL_TABAN);
  });
});

describe('T3 — tasarım işareti EN ↔ TR dize dize', () => {
  const EN_TASARIM = /Design, not in the game yet:/g;
  const TR_TASARIM = /Tasarım, henüz oyunda değil:/g;
  const trMap = new Map(dizeler(TR));
  it('her TR dizesi EN eşiyle aynı sayıda işaret taşır', () => {
    const fark = dizeler(EN)
      .filter(([id]) => trMap.has(id))
      .filter(([id, en]) => (en.match(EN_TASARIM) ?? []).length !== (trMap.get(id)!.match(TR_TASARIM) ?? []).length)
      .map(([id]) => id);
    expect(fark).toEqual([]);
  });
});
