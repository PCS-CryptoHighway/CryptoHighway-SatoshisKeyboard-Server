/**
 * ZİNCİR / SWAP METİNLERİ · Blok 251 (2026-10-15; DERSLER KARAR 56 (c) · 22 · 95 ek)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Server'da zincir kodu yok (Solana / SPL / Metaplex kütüphanesi 0): oyunun
 * hiçbir işlemi bugün zincire gitmez. KARAR 56 (c): "oyunda zincir işlemi yok";
 * ⓘ gövdesi tasarımı "Design, not in the game yet:" ile anlatır. `urun` satırı
 * bir oyun işlemini "on-chain" diye anlatıyorsa o cümle aynı önekle başlar;
 * "on-chain" önek olmadan yalnız GERÇEK zincir varlığı anlamında kalır (SPL
 * token'ın doğası, zincir üstü dış borsa / havuz / oracle) ya da olumsuzdur.
 * Değişim: `tools/sk-icerik/urun-canli-dil.mjs` (`once`/`sonra`, bayat → fark).
 *
 * KARAR 95 ek: TR "takas" yalnız barter'dır; zincir üstü token↔token swap TR'de
 * "swap" kalır.
 *
 *   Z1 `urun`da "on-chain" cümlesi: tasarım öneki · olumsuz · ya da gerçek zincir varlığı satırı
 *   Z2 Ranked bataryası gerçek davranış (craft.mode · terminal.battery bayt bayt)
 *   Z3 TR oyuncu yüzeyinde (ⓘ TR · i18n TR · kaynak izi balonu TR) "takas" yalnız barter satırlarında
 *   Z4 `ajan:oyunMuGercekMi` TR "Gerçek swap…", EN değişmez
 *   Z5 (ek, TR onay 11 §C) ⓘ `invite.page` TR `nedir` bildirme kipi; "ikiniz" cümlesi emir değil
 *      geniş zaman 2. çoğul (`prototip` "alırsınız" ile aynı kip), ⓘ TR + i18n TR her yerde
 *      (onaylı öneri «…kazanırsınız» TR/EN 1,43 → P3 sığma mandalı 1,30'u aşar; sığan aynı kip
 *      «Bir arkadaş getir; ikiniz de gold alırsınız.» 1,26 — onay okumasına)
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../../src/content/sk');
const ONEK = 'Design, not in the game yet:';
const OLUMSUZ = /\b(no on-chain step|nothing is locked on-chain|can't be written on-chain)\b/;

/** "on-chain"ı gerçek zincir varlığı anlamında taşıyan satırlar (oyun işlemi anlatmaz). */
const GERCEK_ZINCIR: Record<string, string> = {
  'arcade.round': 'KEYS/H2O fiyat kaynağı (SOR-J alanı)',
  'arcade.thin': 'zincir üstü havuz, planlı kaynak',
  'bar.h2o': 'H2O SPL token tasarımı',
  'landing.price': 'zincir üstü fiyat oracle, planlı kaynak',
  'packs.currency': 'H2O/KEYS SPL token tasarımı',
  'perps.flow': 'zincir üstü perps borsası hesapları (SOR-J alanı)',
  'strike.costs': 'zincir üstü perps borsası',
  'terminal.costs': 'zincir üstü perps borsası',
  'terminal.side': 'zincir üstü perps borsası',
  'token.card': 'swap yönlendiricisinin token verisi, planlı',
  'vote.markets': 'zincir üstü havuz, planlı',
  'wallet.keys': 'KEYS SPL token tasarımı',
};

/** TR "takas" = barter (KARAR 95): yalnız bu satırlar. */
const BARTER = new Set([
  'info-tr/ch.icerik.tr.json › ch.item.offers.nedir',
  'info-tr/ch.icerik.tr.json › ch.item.offers.nasil[3]',
  'info-tr/inventory.icerik.tr.json › inventory.nft.nasil[0]',
  'info-tr/trial.icerik.tr.json › trial.unlock.nasil[1]',
]);

const urunler = (): Record<string, string> => {
  const m: Record<string, string> = {};
  for (const f of fs.readdirSync(path.join(KOK, 'info')).filter((x) => x.endsWith('.icerik.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(KOK, 'info', f), 'utf8'));
    for (const [k, s] of Object.entries(d.sayfalar ?? {})) {
      const u = (s as { urun?: unknown }).urun;
      if (typeof u === 'string') m[k] = u;
    }
  }
  return m;
};

const yapraklar = (o: unknown, yol: string, cikti: Array<[string, string]>): void => {
  if (typeof o === 'string') cikti.push([yol, o]);
  else if (Array.isArray(o)) o.forEach((v, i) => yapraklar(v, `${yol}[${i}]`, cikti));
  else if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) yapraklar(v, yol ? `${yol}.${k}` : k, cikti);
};

describe('Blok 251 · zincir / swap metinleri', () => {
  it('Z1 urun "on-chain" cümlesi: tasarım öneki · olumsuz · gerçek zincir varlığı', () => {
    const m = urunler();
    expect(Object.keys(m).length).toBeGreaterThan(150);
    const ihlal: string[] = [];
    for (const [k, u] of Object.entries(m)) {
      if (GERCEK_ZINCIR[k]) continue;
      for (const c of u.split(/(?<=\.)\s+/)) {
        if (!/on-chain/i.test(c)) continue;
        if (c.startsWith(ONEK) || OLUMSUZ.test(c)) continue;
        ihlal.push(`${k}: ${c}`);
      }
    }
    expect(ihlal).toEqual([]);
    // İstisna listesi bayatlamaz: her satır hâlâ var ve hâlâ "on-chain" taşıyor.
    expect(Object.keys(GERCEK_ZINCIR).filter((k) => !/on-chain/i.test(m[k] ?? ''))).toEqual([]);
  });

  it('Z2 Ranked bataryası gerçek davranış', () => {
    const m = urunler();
    expect(m['craft.mode']).toBe(
      "Game server: when Ranked opens, its battery's H2O comes off the H2O balance the game server keeps; there is no on-chain step.",
    );
    expect(m['terminal.battery']).toBe(
      "Fun batteries are gold and stay off-chain. When Ranked opens, a Ranked battery's H2O comes off the H2O balance the game server keeps, in the same step as its gold; there is no on-chain step.",
    );
  });

  it('Z3 TR "takas" yalnız barter satırlarında', () => {
    const isabet: string[] = [];
    for (const f of fs.readdirSync(path.join(KOK, 'info-tr')).filter((x) => x.endsWith('.json'))) {
      const d = JSON.parse(fs.readFileSync(path.join(KOK, 'info-tr', f), 'utf8'));
      const c: Array<[string, string]> = [];
      for (const [k, s] of Object.entries(d.sayfalar ?? d)) yapraklar(s, k, c);
      for (const [y, t] of c) if (/takas/i.test(t)) isabet.push(`info-tr/${f} › ${y}`);
    }
    for (const f of fs.readdirSync(path.join(KOK, 'i18n/tr')).filter((x) => x.endsWith('.json'))) {
      const c: Array<[string, string]> = [];
      yapraklar(JSON.parse(fs.readFileSync(path.join(KOK, 'i18n/tr', f), 'utf8')), '', c);
      for (const [y, t] of c) if (/takas/i.test(t)) isabet.push(`i18n/tr/${f} › ${y}`);
    }
    const iz = JSON.parse(fs.readFileSync(path.join(KOK, 'kaynak-izi/kayit.json'), 'utf8'));
    (iz.kayitlar as Array<{ anahtar: string; balon?: Record<string, { tr?: string }> }>).forEach((r) => {
      for (const [alan, v] of Object.entries(r.balon ?? {}))
        if (/takas/i.test(v?.tr ?? '')) isabet.push(`kaynak-izi › ${r.anahtar}.balon.${alan}.tr`);
    });
    expect(isabet.filter((y) => !BARTER.has(y))).toEqual([]);
    // Barter satırları hâlâ var (liste bayatlamaz).
    expect([...BARTER].filter((y) => !isabet.includes(y))).toEqual([]);
  });

  it('Z4 ajan:oyunMuGercekMi TR "Gerçek swap…", EN değişmez', () => {
    const tr = JSON.parse(fs.readFileSync(path.join(KOK, 'i18n/tr/ajan.json'), 'utf8'));
    const en = JSON.parse(fs.readFileSync(path.join(KOK, 'i18n/en/ajan.json'), 'utf8'));
    expect(tr.oyunMuGercekMi).toBe(
      'Oyun mu gerçek mi? Oyunda gold bataryayı doldurur ve paket açar. Gerçek swap bu uygulamanın parçası değil.',
    );
    expect(en.oyunMuGercekMi).toMatch(/Real swaps are not part of this app\.$/);
  });

  it('Z5 ⓘ invite.page TR nedir bildirme kipi; "ikiniz" cümlesi geniş zaman', () => {
    const inv = JSON.parse(fs.readFileSync(path.join(KOK, 'info-tr/invite.icerik.tr.json'), 'utf8'));
    expect((inv.sayfalar ?? inv)['invite.page'].nedir).toBe('Bir arkadaş getir; ikiniz de gold alırsınız.');
    const ihlal: string[] = [];
    const tara = (yer: string, o: unknown): void => {
      const c: Array<[string, string]> = [];
      yapraklar(o, '', c);
      for (const [y, t] of c)
        for (const cumle of t.split(/(?<=[.;!?])\s+/))
          if (/ikiniz/i.test(cumle) && !/r(sınız|siniz|sunuz|sünüz)\b/.test(cumle)) ihlal.push(`${yer} › ${y}: ${cumle}`);
    };
    for (const f of fs.readdirSync(path.join(KOK, 'info-tr')).filter((x) => x.endsWith('.json')))
      tara(`info-tr/${f}`, JSON.parse(fs.readFileSync(path.join(KOK, 'info-tr', f), 'utf8')));
    for (const f of fs.readdirSync(path.join(KOK, 'i18n/tr')).filter((x) => x.endsWith('.json')))
      tara(`i18n/tr/${f}`, JSON.parse(fs.readFileSync(path.join(KOK, 'i18n/tr', f), 'utf8')));
    expect(ihlal).toEqual([]);
  });
});
