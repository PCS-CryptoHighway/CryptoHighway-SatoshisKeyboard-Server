/**
 * ROL SÖZÜ · Server Blok 241 eki 2 (L3) — KARAR 98 · 99 · 101 (Denetim 270 `DENETIM-ROL-SOZU-2026-10-15.md`)
 *
 * ⓘ TR'de aynı rol tek söz:
 *   R1 KARAR 99 — EN "button" → TR "düğme" (`agent.realtx.nasil[3]` "İmza düğmesini"); TR ⓘ'de "buton" 0
 *   R2 UYGULANMADI — KARAR 99 alt kararı (`craft.mode` pill → "pili") KARAR 59 (a) ile çelişiyor ("UI pill TR
 *      düğme; 'pil' yalnız cihaz pili", nöbeti `tr-batarya` B1). Karar orkestrada; bugünkü söz KARAR 59'un "düğme"si
 *      kilitli kalır.
 *   R3 KARAR 98 — EN "tap" → TR "dokun" (`train.ders.p02.nasil[4]` "Aç'a dokun")
 *   R4 KARAR 101 — EN "settled" tur/kâr → TR "sonuçlanmış" (arcade 4 + boards.play 1); "kapanmış"/"uzlaşan" o rolde 0
 *   R5 yeni TR satırları ⓘ TR onay defterine girdi (Blok 241 eki (2)); onay 20 7/7 ONAY → listeden çıktı, mühür yerinde
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const TR_DIR = path.join(KOK, 'src/content/sk/info-tr');

const sayfa = (g: string, k: string) =>
  JSON.parse(fs.readFileSync(path.join(TR_DIR, `${g}.icerik.tr.json`), 'utf8')).sayfalar[k] as Record<string, string | string[]>;
const alan = (g: string, k: string, a: string, i?: number) => {
  const v = sayfa(g, k)[a];
  return i === undefined ? String(v) : String((v as string[])[i]);
};

const SONUCLANMIS: Array<[string, string, string, number?]> = [
  ['arcade', 'arcade.history', 'nasil', 2],
  ['arcade', 'arcade.history', 'prototip'],
  ['arcade', 'arcade.streak', 'prototip'],
  ['arcade', 'arcade.board', 'prototip'],
  ['boards', 'boards.play', 'prototip'],
];

describe('Blok 241 eki 2 · ⓘ TR rol sözü (KARAR 98 · 99 · 101)', () => {
  test('R1 button → düğme; TR ⓘ\'de "buton" 0', () => {
    expect(alan('agent', 'agent.realtx', 'nasil', 3)).toBe('İmza düğmesini 1,2 saniye basılı tut; sonra cüzdanın işlemi gösterir, imzayı orada atarsın.');
    const butonlu = fs.readdirSync(TR_DIR).filter((f) => /\bbuton/i.test(fs.readFileSync(path.join(TR_DIR, f), 'utf8')));
    expect(butonlu).toEqual([]);
  });

  test('R2 pill → düğme (KARAR 59 a; KARAR 99 alt kararı çelişik → orkestra)', () => {
    expect(alan('craft', 'craft.mode', 'prototip')).toMatch(/^Bugün FUN \| RANKED düğmesi rayı değiştirir;/);
  });

  test('R3 tap → dokun', () => {
    expect(alan('train', 'train.ders.p02', 'nasil', 4)).toContain("Aç'a dokun:");
    expect(alan('train', 'train.ders.p02', 'nasil', 4)).not.toContain("Aç'a bas");
  });

  test('R4 settled → sonuçlanmış (arcade 4 + boards 1)', () => {
    for (const [g, k, a, i] of SONUCLANMIS) {
      const v = alan(g, k, a, i);
      expect(v).toMatch(/sonuçlanmış/);
      expect(v).not.toMatch(/kapanmış tur|kapanmış kâr|uzlaşan/);
    }
    // EN closed ≠ settled ayrımı korunur: boards.play "kapanan Fun pozisyonları" kalır
    expect(alan('boards', 'boards.play', 'prototip')).toContain('kapanan Fun pozisyonları');
  });

  test('R5 yeni TR satırları okundu: onay 20 ONAY → listede yok, mühür yerinde', () => {
    const d = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/info-tr-onay.json'), 'utf8'));
    const liste: string[] = d.onaysiz.tr;
    for (const y of [
      'agent:agent.realtx.nasil[3]', 'train:train.ders.p02.nasil[4]',
      'arcade:arcade.history.nasil[2]', 'arcade:arcade.history.prototip', 'arcade:arcade.streak.prototip',
      'arcade:arcade.board.prototip', 'boards:boards.play.prototip',
    ]) {
      expect(liste).not.toContain(y);
      expect(d.muhur.tr[y]).toMatch(/^[0-9a-f]{12}$/);
    }
  });
});
