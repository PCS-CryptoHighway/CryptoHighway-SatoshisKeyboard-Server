/**
 * #332 · EN ⓘ başlıklarında mod adları özel addır (büyük harf).
 *
 * Karar kaynağı (yeni karar yok): DERSLER KARAR 121 (a) mod/ekran/dünya adları
 * büyük harfle yazılan özel ad (Royale, Quantum Reforge, Daily Streak …) ·
 * 121 (c) «Royale / royale · Reforge / reforge · Streak / streak» büyük harfle
 * ayrılır, mod kastediliyorsa büyük harf · 123 (c) Royale özel ad · KARAR 57
 * İngilizce terim EN = TR · KARAR 60 Daily Streak tam özel ad.
 *
 * EN ⓘ `cikar.mjs` çıktısıdır; düzeltme `tools/sk-icerik/dogruluk.mjs`
 * `baslik` kurallarında (elle değil). Mutasyon: `arena.icerik.json:60`
 * «Battle royale» yapılınca bu test kırmızı (DURUM #332).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const INFO = path.join(KOK, 'src/content/sk/info');

type Sayfa = { baslik?: string };
const basliklar = (): Array<{ dosya: string; anahtar: string; baslik: string }> => {
  const out: Array<{ dosya: string; anahtar: string; baslik: string }> = [];
  for (const dosya of fs.readdirSync(INFO).filter((f) => f.endsWith('.icerik.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(INFO, dosya), 'utf8')) as { sayfalar: Record<string, Sayfa> };
    for (const [anahtar, s] of Object.entries(d.sayfalar)) if (typeof s.baslik === 'string') out.push({ dosya, anahtar, baslik: s.baslik });
  }
  return out;
};

// KARAR 121 (a) listesi: mod adı olarak geçtiğinde küçük harf yasak.
const MOD_ADLARI = ['Royale', 'Reforge', 'Daily Streak', 'First Strike', 'Merge Fall', 'Highway Pass', 'Laser Focus Again', 'Arcade', 'Ranked'];

/**
 * Bir başlıkta mod adının HER geçişi (harf duyarsız) ya tam özel ad («Daily Streak»)
 * ya da tümü büyük («DAILY STREAK») olmalı; başka her yazım ihlal. Denetçi-2 ŞARTLI
 * (c0638ad0): eski kural adı tümüyle küçültüp arıyordu → «Daily streak gold» gibi
 * ilk sözcüğü büyük, ikincisi küçük yazım kaçıyordu.
 */
export function modAdiIhlalleri(baslik: string, adlar: readonly string[] = MOD_ADLARI): string[] {
  const out: string[] = [];
  for (const ad of adlar) {
    const desen = new RegExp(`\\b${ad.replace(/ /g, '\\s+')}\\b`, 'gi');
    for (const m of baslik.matchAll(desen)) {
      const yazim = m[0].replace(/\s+/g, ' ');
      if (yazim !== ad && yazim !== ad.toUpperCase()) out.push(`«${m[0]}» (${ad})`);
    }
  }
  return out;
}

describe('#332 EN ⓘ başlıklarında mod adı özel ad', () => {
  it('denetleyici kendi mutantlarını yakalar (çok sözcüklü adın kısmi küçük yazımı dahil)', () => {
    expect(modAdiIhlalleri('Daily streak gold')).toEqual(['«Daily streak» (Daily Streak)']);
    expect(modAdiIhlalleri('daily streak gold')).toHaveLength(1);
    expect(modAdiIhlalleri('First strike reward')).toHaveLength(1);
    expect(modAdiIhlalleri('merge Fall board')).toHaveLength(1);
    expect(modAdiIhlalleri('Highway pass')).toHaveLength(1);
    expect(modAdiIhlalleri('Laser focus again')).toHaveLength(1);
    expect(modAdiIhlalleri('Battle royale')).toHaveLength(1);
    expect(modAdiIhlalleri('Daily Streak gold')).toEqual([]);
    expect(modAdiIhlalleri('DAILY STREAK')).toEqual([]);
    expect(modAdiIhlalleri('Battle Royale')).toEqual([]);
    expect(modAdiIhlalleri('Quantum Reforge')).toEqual([]);
  });


  it('VAKUM: katalog okunuyor', () => {
    expect(basliklar().length).toBeGreaterThan(200);
  });

  it('arena.royale başlığı «Battle Royale»', () => {
    const d = JSON.parse(fs.readFileSync(path.join(INFO, 'arena.icerik.json'), 'utf8')) as { sayfalar: Record<string, Sayfa> };
    expect(d.sayfalar['arena.royale']!.baslik).toBe('Battle Royale');
  });

  it('hiçbir EN başlıkta mod adı özel ad yazımı dışında geçmez (harf duyarsız arama)', () => {
    const ihlal: string[] = [];
    for (const { anahtar, baslik } of basliklar()) {
      for (const i of modAdiIhlalleri(baslik)) ihlal.push(`${anahtar}: «${baslik}» ${i}`);
    }
    expect(ihlal).toEqual([]);
  });

  it('aynı rolün oyuncuya görünen EN metinleri de büyük harf', () => {
    const ajan = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/i18n/en/ajan.json'), 'utf8')) as Record<string, string>;
    const boards = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/i18n/en/boards.json'), 'utf8')) as Record<string, string>;
    expect(ajan['rota.arena.royale']).toBe('the Battle Royale lobby');
    expect(boards['katil.arena']).toBe('Finish a duel or a Battle Royale match to appear here.');
    expect(fs.readFileSync(path.join(KOK, 'src/features/sk-ilerleme/trial.rules.ts'), 'utf8')).toContain("title: 'Battle Royale lobby'");
  });
});
