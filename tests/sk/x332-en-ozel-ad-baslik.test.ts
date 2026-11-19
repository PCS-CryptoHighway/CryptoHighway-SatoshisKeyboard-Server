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

describe('#332 EN ⓘ başlıklarında mod adı özel ad', () => {
  it('VAKUM: katalog okunuyor', () => {
    expect(basliklar().length).toBeGreaterThan(200);
  });

  it('arena.royale başlığı «Battle Royale»', () => {
    const d = JSON.parse(fs.readFileSync(path.join(INFO, 'arena.icerik.json'), 'utf8')) as { sayfalar: Record<string, Sayfa> };
    expect(d.sayfalar['arena.royale']!.baslik).toBe('Battle Royale');
  });

  it('hiçbir EN başlıkta mod adı küçük harfle geçmez', () => {
    const ihlal: string[] = [];
    for (const { anahtar, baslik } of basliklar()) {
      for (const ad of MOD_ADLARI) {
        const kucuk = new RegExp(`\\b${ad.toLowerCase().replace(/ /g, '\\s+')}\\b`);
        if (kucuk.test(baslik)) ihlal.push(`${anahtar}: «${baslik}» (${ad})`);
      }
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
