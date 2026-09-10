/**
 * MISSION TR GİYDİRME (2026-09-11) — "yazılır ama sunulmaz" boşluğu kapandı.
 *
 * Sinyal korpusu üreteci (`scripts/uret-mission-korpusu.ts`) TR satırlarını
 * `ContentTranslation(MISSION, tr, description|reasoning)` olarak yazıyordu;
 * `content-hydrate` yalnız ITEM|GAME giydiriyordu ve `getCurrentSignal`
 * dili hiç okumuyordu. Bu test üç şeyi çiviler:
 *  H1 locale 'tr' → description/reasoning TR çevirisiyle döner.
 *  H2 locale 'en' (ya da yok) → EN kaynak metin aynen (çeviri UYGULANMAZ).
 *  H3 çevirisi olmayan alan EN'de kalır (fallback; boşluk basılmaz).
 *  VAKUM: tablo boşken test kırmızı (Mission satırı yaratılamadıysa iddia yok).
 */
import prisma from '../../src/core/config/db';
import { setSecureContext } from '../../src/core/config/context';
import { resetDatabase } from '../utils/resetDatabase';
import { getCurrentSignal } from '../../src/features/mission/mission.service';

/** `ensurePermission('signal/READ')` bağlam ister — USER rolüyle koşulur (account-delete-cleanup emsali). */
const kullaniciOlarak = <T>(fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId: 'tr_giydirme_user', roles: ['USER'], permissions: [] } as never, fn) as Promise<T>;

const EN_DESC = 'Confirmation lens — medium and long horizon agree.';
const EN_REASON = 'Two horizons point the same way; the gate opens only then.';
const TR_DESC = 'Teyit merceği — orta ve uzun ufuk aynı yönde.';

let missionId = '';

beforeAll(async () => {
  await resetDatabase();
  const m = await prisma.mission.create({
    data: {
      description: EN_DESC,
      reasoning: EN_REASON,
      currentMarket: 'RANGE',
      marketTrend: 'FLAT',
      trendValue: 0,
      mediumTermProbability: 'LOW',
      longTermProbability: 'LOW',
      mtpiValue: 0,
      ltpiValue: 0,
      executeAllowed: false,
      executeRules: [],
    },
    select: { id: true },
  });
  missionId = m.id;
  await prisma.contentTranslation.create({
    data: { entityType: 'MISSION', entityId: missionId, locale: 'tr', field: 'description', value: TR_DESC },
  });
}, 60000);

describe('getCurrentSignal — TR giydirme', () => {
  it('VAKUM: sinyal satırı var', async () => {
    expect(missionId).not.toBe('');
  });

  it('H1 tr → description TR', async () => {
    const s = await kullaniciOlarak(() => getCurrentSignal('tr'));
    expect(s.id).toBe(missionId);
    expect(s.description).toBe(TR_DESC);
  });

  it('H3 çevirisi olmayan alan EN kalır (reasoning)', async () => {
    const s = await kullaniciOlarak(() => getCurrentSignal('tr'));
    expect(s.reasoning).toBe(EN_REASON);
  });

  it('H2 en / dilsiz → EN kaynak aynen', async () => {
    const en = await kullaniciOlarak(() => getCurrentSignal('en'));
    expect(en.description).toBe(EN_DESC);
    const yok = await kullaniciOlarak(() => getCurrentSignal());
    expect(yok.description).toBe(EN_DESC);
  });
});
