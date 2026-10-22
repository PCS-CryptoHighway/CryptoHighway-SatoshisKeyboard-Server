/**
 * SİTE EŞYA KODU · Server Blok 289 eki 3 (orkestra KARARI, KARAR 105 ruhu: oyuncu metninde eşya KODU 0;
 * (e) boşluklu ad). `/founders` "Three master items" kartının gövdesi `foundersBody` ile sayfaya çizilir —
 * kod (FIRE_MASTER · KEYBOARD · REFINE_MASTER) ziyaretçiye gidiyordu (bu test ölçer).
 *
 *   E1 `/founders` EN ve `?lang=tr` gövdesinde eşya kodu 0 (`\b[A-Z]+_[A-Z_]+\b` + çıplak KEYBOARD)
 *   E2 adlar katalogla bayt bayt: "Fire Master" · "Keyboard" · "Refine Master" (seed `start.ts` /
 *      `item.seed.json` / `migrate-items.ts`; Blok 290 `sk-server-ad-290` aynı adları yazıyor)
 *   E3 nöbet `sk_tr_islem_sozu_guard` T8 (site EN + TR kaynak dizeleri) temiz
 */
import { spawnSync } from 'child_process';
import path from 'path';
import request from 'supertest';
import app from '../../src/app';

const KOK = path.resolve(__dirname, '../..');
const govde = (html: string): string =>
  html.replace(/<nav class="site">[\s\S]*?<\/nav>/, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ');

describe('Blok 289 eki 3 · /founders eşya kodu 0 (KARAR 105)', () => {
  test.each([
    ['/founders', 'Fire Master, Keyboard and Refine Master — the gear the loop is built around.'],
    ['/founders?lang=tr', 'Fire Master, Keyboard ve Refine Master — döngünün etrafında kurulduğu teçhizat.'],
  ])('E1 + E2 %s: kod 0, katalog adı', async (yol, cumle) => {
    const res = await request(app).get(yol);
    expect(res.status).toBe(200);
    const g = govde(res.text);
    expect(g.match(/\b[A-Z]+_[A-Z_]+\b/g) ?? []).toEqual([]);
    expect(g).not.toMatch(/\bKEYBOARD\b/);
    expect(g).toContain(cumle);
  });

  test('E3 nöbet T8 temiz', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_tr_islem_sozu_guard.py')], { encoding: 'utf8' });
    expect(r.stdout + r.stderr).toMatch(/ihlal 0/);
    expect(r.status).toBe(0);
  });
});
