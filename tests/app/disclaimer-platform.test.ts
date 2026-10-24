/**
 * FERAGAT PLATFORMA GÖRE (Blok 448 · onay 103 D-2 + orkestra SOR-1 kararı, 2026-10-24)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * D-2 abonelik maddesine Android eşini (Google Play hesabı · Play Store yolu)
 * ekledi. Ölçüldü: `GET /app-disclaimer` metni YALNIZ dile göre seçiyordu;
 * aynı Android cümlesi iOS'a da gidiyordu. Apple Guideline 2.3.10 emsali
 * (`TermsOfUseSheet.swift:19-21`, 2026-08 kaldırma kaydı): iOS'ta gösterilen
 * hiçbir metinde Google Play / Android geçmez.
 *
 * Sözleşme:
 *  P1 Platform bilgisi yok, `ios` ya da tanınmayan değer → Apple-only madde
 *     (eski istemci ve iOS güvenli taraf). Statik varsayılan da (iOS · RN ·
 *     web aynalarının kaynağı) Android/Google Play taşımaz.
 *  P2 `?platform=android` → onaylı D-2 maddesi bayt bayt (EN 25fe9116c48d ·
 *     TR a81a1915e312), başka satır değişmez.
 *  P3 Aynı seçim `X-Client-Platform: android` başlığıyla da yapılır.
 *  P4 İdempotent (onay 117 Y-3): gövde Android maddesini zaten taşıyorsa
 *     (ör. override D-2 baytıyla yazılmış) Google Play cümlesi ikinci kez eklenmez.
 */
import { createHash } from 'crypto';
import {
  ANDROID_ABONELIK_MADDESI,
  DEFAULT_DISCLAIMERS,
  DEFAULT_DISCLAIMERS_TR,
  platformaGore,
} from '../../src/features/app/disclaimer.config';
import { getDisclaimerHandler } from '../../src/features/app/disclaimer.controller';
import prisma from '../../src/core/config/db';

type Govde = { data: { firstLaunch: { body: string } } };

const sha12 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);
const ANDROID = /Google Play|Android/;

async function cagir(locale: 'en' | 'tr', query: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const kutu: { govde?: Govde } = {};
  const res = {
    status() {
      return res;
    },
    json(g: Govde) {
      kutu.govde = g;
      return res;
    },
  };
  await getDisclaimerHandler({ locale, query, headers } as never, res as never, (e: unknown) => {
    throw e;
  });
  return kutu.govde!.data.firstLaunch.body;
}

const abonelikSatiri = (govde: string) =>
  govde.split('\n').find((s) => s.startsWith('• Subscriptions') || s.startsWith('• Abonelikler')) ?? '';

beforeAll(async () => {
  await prisma.configuration.deleteMany({ where: { key: 'app_disclaimer' } });
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('Feragat abonelik maddesi platforma göre', () => {
  it('P1 statik varsayılan (aynaların kaynağı) Android/Google Play taşımaz', () => {
    expect(DEFAULT_DISCLAIMERS.firstLaunch.body).not.toMatch(ANDROID);
    expect(DEFAULT_DISCLAIMERS_TR.firstLaunch.body).not.toMatch(ANDROID);
  });

  it.each([
    ['yok', {}],
    ['ios', { platform: 'ios' }],
    ['tanınmayan', { platform: 'beos' }],
    ['dizi', { platform: ['android', 'ios'] }],
  ])('P1 platform %s → Apple-only madde, iki dilde', async (_ad, query) => {
    for (const dil of ['en', 'tr'] as const) {
      const govde = await cagir(dil, query);
      expect(govde).not.toMatch(ANDROID);
      expect(abonelikSatiri(govde)).toMatch(/Apple/);
    }
  });

  it('P2 ?platform=android → onaylı D-2 baytı, öbür satırlar aynı', async () => {
    const en = await cagir('en', { platform: 'android' });
    const tr = await cagir('tr', { platform: 'android' });
    expect(sha12(abonelikSatiri(en))).toBe('25fe9116c48d');
    expect(sha12(abonelikSatiri(tr))).toBe('a81a1915e312');
    const enIos = await cagir('en');
    const fark = en.split('\n').filter((s, i) => s !== enIos.split('\n')[i]);
    expect(fark).toHaveLength(1);
  });

  it('P3 X-Client-Platform: android başlığı da seçer', async () => {
    const tr = await cagir('tr', {}, { 'x-client-platform': 'android' });
    expect(sha12(abonelikSatiri(tr))).toBe('a81a1915e312');
  });

  it('P4 gövde Android maddesini zaten taşıyorsa ikinci kez eklenmez (onay 117 Y-3)', () => {
    for (const [dil, p] of [['en', DEFAULT_DISCLAIMERS], ['tr', DEFAULT_DISCLAIMERS_TR]] as const) {
      const m = ANDROID_ABONELIK_MADDESI[dil];
      const androidGovde = { ...p, firstLaunch: { ...p.firstLaunch, body: p.firstLaunch.body.split(m.apple).join(m.android) } };
      const sonuc = platformaGore(androidGovde, dil, 'android').firstLaunch.body;
      // Android eki (Apple cümlesinden sonrası) tek kez; «Google Play» maddede zaten 2 kez geçer.
      const ek = m.android.slice(m.apple.length);
      expect(sonuc.split(ek).length - 1).toBe(1);
      expect(sonuc).toBe(androidGovde.firstLaunch.body);
    }
  });
});
