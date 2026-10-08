/**
 * GÜNLÜK OPERASYON DEĞİŞTİRİCİSİ İKİ DİLDE (2026-10-08 · iOS sk-k6-tr bulgusu)
 *
 * iOS `DailyChallengeView` / `DailyChallengeActivityCard` değiştiricinin
 * `title` + `description`ını sunucudan OLDUĞU GİBİ basar; ikisi yalnız EN
 * idi → TR oyuncu "A short target — and the lightest purse on the board."
 * okuyordu. Sözleşme:
 *  1. Her değiştirici `tr: { title, description }` taşır (EN alanlar aynen
 *     kalır, eski istemci kırılmaz; yeni istemci dile göre seçer).
 *  2. Ad kanonik oyun adıdır (iOS `ContentPacks/anteroom-content-pack.md`
 *     FIRE_ONLY… tablosu) → iki dilde aynı, oyun adları gibi.
 *  3. TR gövde Türkçedir (EN sözcük yok) ve EN'in iddiasını veriyle taşır:
 *     "en hafif kese" / "en zengin kese" / "en uzun hedef" yalnız uç değerde
 *     (modifier-durustlugu 2 · 3'ün TR ikizi). Sözler iOS TR ile aynı:
 *     kese (`daily.ch.reachTarget`); EN "board" = haftanın hedef + kese
 *     listesi → pano (KARAR 59 n görev panosu; `tests/sk/tr-pano.test.ts`).
 */
import { DAILY_CHALLENGE_MODIFIERS } from '../../src/features/daily-challenge/daily-challenge.config';

type Tr = { title: string; description: string };
const tr = (m: unknown): Tr | undefined => (m as { tr?: Tr }).tr;

describe('Günlük Operasyon değiştiricisi iki dilde', () => {
  it.each(DAILY_CHALLENGE_MODIFIERS.map(m => [m.id, m]))('%s TR taşır', (_id, m) => {
    const t = tr(m);
    expect(t).toBeDefined();
    expect(t!.title).toBe(m.title);
    expect(t!.description.trim().length).toBeGreaterThan(10);
    expect(t!.description).not.toBe(m.description);
    expect(t!.description).not.toMatch(/\b(purse|target|board|short|long|pay|the)\b/i);
  });

  const enCok = (alan: 'bonusMultiplier' | 'targetScore', yon: 1 | -1) =>
    DAILY_CHALLENGE_MODIFIERS.filter(m => m[alan] === (yon > 0 ? Math.max : Math.min)(...DAILY_CHALLENGE_MODIFIERS.map(x => x[alan]))).map(m => m.id);

  it.each([
    ['en zengin kese', 'bonusMultiplier', 1],
    ['en hafif kese', 'bonusMultiplier', -1],
    ['en uzun hedef', 'targetScore', 1],
  ] as const)('"%s" yalnız uç değerde', (soz, alan, yon) => {
    const diyen = DAILY_CHALLENGE_MODIFIERS.filter(m => tr(m)?.description.includes(soz)).map(m => m.id);
    expect(diyen.length).toBeGreaterThan(0);
    for (const id of diyen) expect(enCok(alan, yon)).toContain(id);
  });
});
