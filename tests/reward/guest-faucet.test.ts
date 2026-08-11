import prisma from '../../src/core/config/db';
import { recordActivity } from '../../src/features/mission/mission.progress.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * MİSAFİR MUSLUĞU — seri İLERLER, para ÖDENMEZ.
 *
 * `assertLinkedAccount`in doktrini: *"kalıcı kimliğe bağlanmamış hesap
 * parayla/ödülle temas edemez."* Bu kapı quest / daily-return / season / pazar
 * claim'lerinde uygulanıyor ama günlük **streak P1X bonusunda** hiç yoktu:
 * bağlanmamış bir hesap her gün `streakDays × 1000` P1X alıyordu.
 *
 * Kapıyı burada `assertLinkedAccount` ile ÇAĞIRMAK yanlış olurdu — o 403
 * fırlatır ve misafirin OYNAMASINI engellerdi. Misafirin serisi gerçek bir
 * ilerlemedir ve hesabını bağladığında onunla gelir. Ödenmeyen tek şey P1X'tir.
 */

const GUEST = 'guestfaucet-guest';
const LINKED = 'guestfaucet-linked';
const HALFLINKED = 'guestfaucet-half'; // linkedAt yazılı ama doğrulanmamış

async function makeUser(
  id: string,
  opts: { isGuest?: boolean; linkedAt?: Date | null; isVerified?: boolean } = {},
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
  await createMemoryCore(id);
}

beforeAll(async () => {
  await resetDatabase();
  await makeUser(GUEST, { isGuest: true });
  await makeUser(LINKED);
  await makeUser(HALFLINKED, { linkedAt: new Date(), isVerified: false });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('misafir musluğu', () => {
  it('MİSAFİR: seri ilerler ama günlük P1X ÖDENMEZ', async () => {
    // Yeni hesap zaten 3.000 P1X açılış bakiyesiyle doğar (memoryCore seed) —
    // iddia "bakiye sıfır" DEĞİL, "bakiye DEĞİŞMEDİ".
    const before = (
      await prisma.memoryCore.findUniqueOrThrow({ where: { userId: GUEST } })
    ).p1xBalance.toString();

    const res = await recordActivity(GUEST, 'EXECUTE', 0);

    expect(res.progress.currentStreak).toBe(1); // ilerleme GERÇEK
    expect(res.isFirstChainOfDay).toBe(true);
    expect(res.dailyP1xReward).toBe('0'); // ama para YOK

    const after = (
      await prisma.memoryCore.findUniqueOrThrow({ where: { userId: GUEST } })
    ).p1xBalance.toString();
    expect(after).toBe(before);
  }, 30000);

  it('YARIM BAĞLI (linkedAt var, doğrulanmamış) da misafir hükmündedir', async () => {
    const res = await recordActivity(HALFLINKED, 'EXECUTE', 0);

    expect(res.progress.currentStreak).toBe(1);
    expect(res.dailyP1xReward).toBe('0');
  }, 30000);

  it('BAĞLI HESAP: günlük P1X gerçekten ödenir (regresyon yok)', async () => {
    const res = await recordActivity(LINKED, 'EXECUTE', 0);

    expect(res.progress.currentStreak).toBe(1);
    expect(res.dailyP1xReward).toBe('1000'); // streak 1 × 1000

    const mc = await prisma.memoryCore.findUnique({ where: { userId: LINKED } });
    expect(mc?.p1xBalance.toString()).not.toBe('0');
  }, 30000);
});
