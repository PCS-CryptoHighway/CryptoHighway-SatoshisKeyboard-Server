import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  isDailyStreakRewardEligible,
  getProgress,
} from '../../src/features/mission/mission.progress.service';

/**
 * HER GÜN TEKRARLANAN BİR VAAT, HER GÜN TEKRARLANAN BİR KIRILMA.
 *
 * StreakHub `tomorrowRewardPreview` her açılışta "Yarınki zincir: +NK P1X"
 * yazıyordu — MİSAFİRE ve BAĞLI-AMA-DOĞRULANMAMIŞ hesaba da. Oysa ödeme
 * hattı o iki hâlde `dailyP1xReward = '0'` bırakıyor: seri ilerler, para
 * ödenmez. Yani ekran, sunucunun ödemeyeceği bir parayı her gün vaat
 * ediyordu (denetim: güven eşiği 2 vs 9).
 *
 * İstemci bu kararı KENDİ TÜRETEMEZDİ (`linkedAt` istemci modelinde yok) ve
 * türetseydi kural iki yerde yazılmış olurdu. Karar artık tek fonksiyonda ve
 * `getProgress` yanıtında `dailyRewardEligible` olarak istemciye gidiyor.
 *
 * Çivilenen invaryant: **ödeme hattının uyguladığı kural ile ekranın okuduğu
 * alan aynı fonksiyondan doğar.** Biri değişip diğeri kalırsa ekran yalan
 * söyler — ve bu testler kırılır.
 */

async function makeUser(
  id: string,
  opts: { isGuest?: boolean; linkedAt?: Date | null; isVerified?: boolean },
) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      isGuest: opts.isGuest ?? false,
      linkedAt: opts.linkedAt ?? null,
      isVerified: opts.isVerified ?? true,
    },
  });
}

const GUEST = 'dre-guest';
const LINKED_UNVERIFIED = 'dre-linked-unverified';
const LINKED_VERIFIED = 'dre-linked-verified';
const PLAIN = 'dre-plain';
const UNVERIFIED_NEVER_LINKED = 'dre-unverified-plain';

beforeAll(async () => {
  await resetDatabase();
  await makeUser(GUEST, { isGuest: true });
  await makeUser(LINKED_UNVERIFIED, { linkedAt: new Date(), isVerified: false });
  await makeUser(LINKED_VERIFIED, { linkedAt: new Date(), isVerified: true });
  await makeUser(PLAIN, {});
  await makeUser(UNVERIFIED_NEVER_LINKED, { linkedAt: null, isVerified: false });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('günlük streak P1X uygunluğu — tek kaynak', () => {
  it('MİSAFİR uygun DEĞİL — serisi sayılır, P1X ödenmez', () => {
    expect(
      isDailyStreakRewardEligible({ isGuest: true, linkedAt: null, isVerified: true }),
    ).toBe(false);
  });

  it('BAĞLI ama DOĞRULANMAMIŞ uygun DEĞİL — ekranın göremediği ikinci hâl', () => {
    expect(
      isDailyStreakRewardEligible({ isGuest: false, linkedAt: new Date(), isVerified: false }),
    ).toBe(false);
  });

  it('BAĞLI ve DOĞRULANMIŞ uygundur', () => {
    expect(
      isDailyStreakRewardEligible({ isGuest: false, linkedAt: new Date(), isVerified: true }),
    ).toBe(true);
  });

  it('SIRADAN kayıtlı hesap uygundur (regresyon: aşırı-bastırma yok)', () => {
    expect(
      isDailyStreakRewardEligible({ isGuest: false, linkedAt: null, isVerified: true }),
    ).toBe(true);
  });

  it('HİÇ BAĞLANMAMIŞ doğrulanmamış hesap uygundur — `linkedAt` şartı yalnız bağlı hesaba bakar', () => {
    // Bu satır aşırı-bastırmayı yakalar: istemci kuralı `isVerified == false`
    // diye basitleştirseydi bu oyuncunun GERÇEK ödülü ekrandan silinirdi.
    expect(
      isDailyStreakRewardEligible({ isGuest: false, linkedAt: null, isVerified: false }),
    ).toBe(true);
  });
});

describe('getProgress yanıtı ekranın okuduğu alanı taşır', () => {
  it('misafir için dailyRewardEligible = false', async () => {
    const p = await getProgress(GUEST);
    expect(p.dailyRewardEligible).toBe(false);
  }, 30000);

  it('bağlı-doğrulanmamış için dailyRewardEligible = false', async () => {
    const p = await getProgress(LINKED_UNVERIFIED);
    expect(p.dailyRewardEligible).toBe(false);
  }, 30000);

  it('sıradan hesap için dailyRewardEligible = true', async () => {
    const p = await getProgress(PLAIN);
    expect(p.dailyRewardEligible).toBe(true);
  }, 30000);

  it('hiç bağlanmamış doğrulanmamış hesap için true (regresyon)', async () => {
    const p = await getProgress(UNVERIFIED_NEVER_LINKED);
    expect(p.dailyRewardEligible).toBe(true);
  }, 30000);
});
