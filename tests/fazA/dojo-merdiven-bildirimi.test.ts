import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  getFightArenaHome,
  startFightArenaRun,
  finishFightArenaRun,
} from '../../src/features/fightarena/fightarena.service';
import { KATA_CATALOG } from '../../src/features/fightarena/kata.catalog';
import { TapeInput } from '../../src/features/fightarena/kata.sim';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * MERDİVEN BİLDİRİMİ (küme dojo-kata-clash · sahne-ilerletme)
 *
 * Kapatılan kusur: sunucuda merdiven GERÇEKTİ (kata N-1 temizlenmeden N
 * başlatılamaz) ama finish payload'ı açılan düğümü HİÇ söylemiyordu; tören
 * ekranının birincil tuşu "ONE MORE BOUT" olarak kalıyordu. Oyuncu zorluğu
 * ödüyor, kazandığı kapıyı görmüyordu.
 *
 * Çivilenen YASALAR (`unlockedKata`):
 *   Y1 İLK TEMİZLEME İLAN EDER — ve ilan GERÇEKTİR: ilan edilen kata
 *      hemen başlatılabilir (`startFightArenaRun` 400 atmaz).
 *   Y2 BİR KEZ — ikinci temizleyiş ve replay (alreadyScored) ilan etmez.
 *   Y3 YENİLGİ AÇMAZ — D bandı kapıyı ne ilan eder ne açar.
 *   Y4 TEPEDE KAPI YOK — son kata temizlenince null (hayalet düğüm yok).
 *   Y5 KAZANIM SATILMAZ — ödül 0'a düşmüş olsa bile kapı açılır; kapıyı
 *      açan bout'ta oyuncudan hiçbir şey EKSİLMEZ (deltaGold ≥ 0, deltaP1x 0).
 */

const USER_L = 'ladderUserL000000001';
const USER_M = 'ladderUserM000000001';
const USER_N = 'ladderUserN000000001';
const USER_O = 'ladderUserO000000001';
const USER_P = 'ladderUserP000000001';
const USERS = [USER_L, USER_M, USER_N, USER_O, USER_P];

const T0 = new Date('2026-07-22T10:00:00Z');

const KATA_1 = KATA_CATALOG[0];
const KATA_2 = KATA_CATALOG[1];
const LAST_KATA = KATA_CATALOG[KATA_CATALOG.length - 1];

const perfectTape = (kata = KATA_1): TapeInput[] =>
  kata.events.map(e => ({ tMs: e.atMs, verb: e.verb }));

async function setArenaFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'FIGHTARENA_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'FIGHTARENA_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

/**
 * upsert (create değil) — BİLEREK: `chw-test-tmp` kuşaktaki BÜTÜN ajanlarla
 * paylaşılıyor ve komşu bir süitin `resetDatabase()`i bu süitin ortasında
 * kullanıcıyı/bayrağı silebiliyor (ölçüldü: "Fight Arena not available",
 * 2026-09-10). Kurulum her testte yeniden çakılır; böylece komşu TRUNCATE'i
 * testler ARASINA denk gelirse süit hâlâ doğru şeyi ölçer.
 */
async function createUser(id: string) {
  const data = {
    username: id.toLowerCase(),
    email: `${id.toLowerCase()}@cryptohighway.com`,
    name: id,
    identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
    provider: 'password',
    platform: 'IOS' as const,
    isVerified: true,
    status: 'ACTIVE' as const,
  };
  await prisma.user.upsert({ where: { id }, update: {}, create: { id, ...data } });
}

async function goldItemiCak() {
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'ladder-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
}

async function kurulumuCak() {
  await setArenaFlag(true);
  for (const u of USERS) await createUser(u);
}

/**
 * Bayrak her bout'tan ÖNCE yeniden çakılır. Sebep ölçüldü (2026-09-10):
 * paylaşılan `chw-test-tmp`de komşu bir ajanın `resetDatabase()`i
 * `FeatureFlag` satırını test ORTASINDA siliyor ve `requireEnabled` 404
 * atıyor ("Fight Arena not available"). Bu süit uzun (merdiveni tırmanan
 * ve 9 bout yakan testler var), pencere geniş. Çakma penceresi tek bout'a
 * iner — MERDİVEN yasasının kendisine dokunmaz (bayrak zaten hep açık).
 */
async function playBout(userId: string, kataId: string, tape: TapeInput[], now = T0) {
  await setArenaFlag(true);
  const start = await startFightArenaRun(userId, kataId, now);
  return finishFightArenaRun(userId, start.runId, tape, now);
}

beforeAll(async () => {
  await resetDatabase();
  await goldItemiCak();
  await kurulumuCak();
}, 120_000);

beforeEach(async () => {
  await kurulumuCak();
});

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

describe('merdiven bildirimi — kazanilan kapi SOYLENIR', () => {
  it('Y1: ilk temizleme acilan dugumu ADIYLA ilan eder ve ilan GERCEKTIR', async () => {
    const result = await playBout(USER_L, KATA_1.id, perfectTape());
    expect(result.defeated).toBe(false);
    expect(result.firstClear).toBe(true);

    // İlan: id + sıra + ad (tören ekranının etiketi bu üçünden kurulur).
    expect(result.unlockedKata).toEqual({
      id: KATA_2.id,
      index: KATA_2.index,
      title: KATA_2.title,
    });

    // İlan GERÇEK Mİ: söylenen kata gerçekten başlatılabiliyor mu?
    // (Bir etiketin doğru olması, kapının açık olması demek değildir.)
    const start = await startFightArenaRun(USER_L, result.unlockedKata!.id, T0);
    expect(start.kata.id).toBe(KATA_2.id);

    // Ve merdiven ekranı da aynı şeyi söylüyor.
    const home = await getFightArenaHome(USER_L, T0);
    expect(home.katas![1].locked).toBe(false);
    expect(home.katas![1].title).toBe(result.unlockedKata!.title);
  });

  it('Y2: kapi BIR KEZ ilan edilir — ikinci temizleyis ve replay sessizdir', async () => {
    const first = await playBout(USER_M, KATA_1.id, perfectTape());
    expect(first.unlockedKata?.id).toBe(KATA_2.id);

    const second = await playBout(USER_M, KATA_1.id, perfectTape());
    expect(second.defeated).toBe(false);
    expect(second.unlockedKata).toBeNull();

    // Replay (aynı run iki kez finish) da tören yapmaz.
    const start = await startFightArenaRun(USER_M, KATA_1.id, T0);
    const scored = await finishFightArenaRun(USER_M, start.runId, perfectTape(), T0);
    expect(scored.scored).toBe(true);
    expect(scored.unlockedKata).toBeNull();
    const replay = await finishFightArenaRun(USER_M, start.runId, perfectTape(), T0);
    expect(replay.alreadyScored).toBe(true);
    expect(replay.unlockedKata).toBeNull();
  });

  it('Y3: yenilgi kapiyi ne ILAN eder ne ACAR', async () => {
    const defeat = await playBout(USER_N, KATA_1.id, []);
    expect(defeat.band).toBe('D');
    expect(defeat.defeated).toBe(true);
    expect(defeat.unlockedKata).toBeNull();

    const home = await getFightArenaHome(USER_N, T0);
    expect(home.katas![1].locked).toBe(true);
    await expect(startFightArenaRun(USER_N, KATA_2.id, T0)).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('Y4: merdivenin TEPESINDE kapi yok (hayalet dugum uretilmez)', async () => {
    // Tepeye kadar tırman: her kata ilk temizlemede bir SONRAKİNİ ilan eder.
    for (let i = 0; i < KATA_CATALOG.length; i += 1) {
      const kata = KATA_CATALOG[i];
      const r = await playBout(USER_O, kata.id, perfectTape(kata));
      expect(r.defeated).toBe(false);
      if (i < KATA_CATALOG.length - 1) {
        expect(r.unlockedKata).toEqual({
          id: KATA_CATALOG[i + 1].id,
          index: KATA_CATALOG[i + 1].index,
          title: KATA_CATALOG[i + 1].title,
        });
      } else {
        expect(kata.id).toBe(LAST_KATA.id);
        expect(r.unlockedKata).toBeNull();
      }
    }
  });

  it('Y5: KAZANIM SATILMAZ — odul 0 iken bile kapi acilir, oyuncudan hicbir sey eksilmez', async () => {
    // Günlük slotları tüket: 1-3 tam, 4-6 yarım, 7+ SIFIR (baskısız antrenman).
    for (let i = 0; i < 6; i += 1) await playBout(USER_P, KATA_1.id, perfectTape());
    const capped = await playBout(USER_P, KATA_1.id, perfectTape());
    expect(capped.rewardGold).toBe(0); // 7. slot: para bitti

    // Ödül tamamen sıfırken kata_02'nin İLK temizlemesi: kapı yine açılır.
    const gate = await playBout(USER_P, KATA_2.id, perfectTape(KATA_2));
    expect(gate.rewardGold).toBe(0); // slot kapağı: para YOK
    expect(gate.firstClear).toBe(true);
    expect(gate.unlockedKata?.id).toBe(KATA_CATALOG[2].id); // kapı VAR

    // Kapıyı açan bout oyuncudan hiçbir şey almaz (satış değil, kazanım).
    const mutations = await prisma.economyMutation.findMany({ where: { userId: USER_P } });
    expect(mutations.length).toBeGreaterThan(0);
    for (const m of mutations) {
      expect(m.deltaGold).toBeGreaterThanOrEqual(0);
      expect(m.deltaP1x.toString()).toBe('0');
      expect(m.kind).toBe('MINIGAME_REWARD');
    }
  });
});
