/**
 * AÇILIŞ SAYFASI: P1X OYUNCUYA 0 (Blok 474 · plan §0.4 h.34 · onay 117 Y-1, 2026-10-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçüldü: kural kartı görselinin alt metni EN «… P1X is never sold …», TR
 * «… P1X asla satılmaz …» diyordu; ekran okuyucu bunu oyuncuya okur.
 * `p1x-oyuncu-metni` nöbeti alan adıyla tarar, landing'in `howShots` dizisi
 * o ağın dışındaydı. Kural plan §0.4 h.34; canlı dil (plan §0.3 · KARAR 52): para adı «Virtual $ /
 * Sanal $».
 *
 *  A1 EN+TR açılış sayfasının görünen metninde ve `alt`/`content`
 *     özniteliklerinde P1X sözcüğü 0 (dosya yolu `p1x.jpg` bir yoldur, sayılmaz).
 *  A2 Kural kartı alt metni onay 119 DÜZELT baytı (EN 96395243f022 · TR aa99f0af5e99).
 */
import { renderLanding } from '../../src/features/app/landing.route';

const P1X = /(?<![A-Za-z0-9_/-])p1x(?![A-Za-z0-9_-])/i;

/** `src`/`href` değerleri çıkar (yol); geri kalan HTML oyuncuya görünür ya da okunur. */
const yollarsiz = (html: string) => html.replace(/\s(src|href)="[^"]*"/g, '');

describe('Açılış sayfası — P1X oyuncuya 0', () => {
  it.each(['en', 'tr'] as const)('A1 %s: görünen metin + alt/content P1X taşımaz', (dil) => {
    const html = yollarsiz(renderLanding(dil));
    const isabet = html.split('\n').filter((s) => P1X.test(s)).map((s) => s.trim().slice(0, 160));
    expect(isabet).toEqual([]);
  });

  it('A2 kural kartı alt metni (EN+TR)', () => {
    expect(renderLanding('en')).toContain(
      'alt="The rule sheet. Two currencies, one rule: Virtual $ is never sold, Gold is bought or won"',
    );
    expect(renderLanding('tr')).toContain(
      'alt="Kural kartı. İki para, tek kural: Sanal $ asla satılmaz, Gold alınır ya da kazanılır"',
    );
  });
});
