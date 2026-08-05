import prisma from '../../src/core/config/db';
import {
  getBotUserIds,
  invalidateBotIdentityCache,
  isBotUser,
  withoutBots,
  BOT_ID_PREFIX,
} from '../../src/features/bots/bot.identity';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * BOT ÖDÜL AYRIMI — çivilenen invaryant:
 *
 *   Bot SIRALAMADA GÖRÜNÜR, ÖDÜL DAĞITIMINDA YOKTUR.
 *   Ve "ödül almaz" YETMEZ — SIRA DA İŞGAL EDEMEZ.
 *
 * Yani bir bot 1. sıradaysa, 2. sıradaki insan 1. sıranın ödülünü almalıdır.
 * Bu test tam olarak o kaydırmayı sınar; çünkü bugüne dek `User.isBot` alanı
 * şemada dururken hiçbir ödül yolu onu OKUMUYORDU (LFA top-100 item ödülleri
 * dahil — rank 1 = Primal, oyunun en değerli nesnesi).
 */

const HUMAN_A = 'test-human-a';
const HUMAN_B = 'test-human-b';
const BOT_A = `${BOT_ID_PREFIX}alpha`;
const BOT_B = `${BOT_ID_PREFIX}beta`;

async function makeUser(id: string, isBot: boolean) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: isBot ? 'SYSTEM' : 'password',
      platform: isBot ? 'SERVER' : 'IOS',
      identities: {},
      status: 'ACTIVE',
      isBot,
    },
  });
}

describe('bot ödül ayrımı', () => {
  beforeAll(async () => {
    await resetDatabase();
    await makeUser(HUMAN_A, false);
    await makeUser(HUMAN_B, false);
    await makeUser(BOT_A, true);
    await makeUser(BOT_B, true);
    invalidateBotIdentityCache();
  }, 60000);

  afterAll(async () => {
    invalidateBotIdentityCache();
  });

  it('bot kimlikleri yalnız isBot=true olanları toplar', async () => {
    const ids = await getBotUserIds();
    expect(ids).not.toBeNull();
    expect(ids!.has(BOT_A)).toBe(true);
    expect(ids!.has(BOT_B)).toBe(true);
    expect(ids!.has(HUMAN_A)).toBe(false);
    expect(ids!.has(HUMAN_B)).toBe(false);
  });

  it('isBotUser insanı bot saymaz, botu bot sayar', async () => {
    await expect(isBotUser(HUMAN_A)).resolves.toBe(false);
    await expect(isBotUser(BOT_A)).resolves.toBe(true);
  });

  it('SIRA KAYDIRMA: bot 1. sıradaysa 2. sıradaki insan 1. olur', async () => {
    // Ham sıralama: bot birinci, insanlar arkada.
    const ham = [
      { userId: BOT_A, rank: 1 },
      { userId: HUMAN_A, rank: 2 },
      { userId: BOT_B, rank: 3 },
      { userId: HUMAN_B, rank: 4 },
    ];

    const botIds = await getBotUserIds();
    // Ödül yollarındaki desenin birebir aynısı: düş + yeniden sırala.
    const sonuc = withoutBots(ham, botIds, r => r.userId).map((r, i) => ({
      ...r,
      rank: i + 1,
    }));

    expect(sonuc).toHaveLength(2);
    // İnsan A, botun arkasındayken 1. sıranın ödülünü almalı.
    expect(sonuc[0]).toEqual({ userId: HUMAN_A, rank: 1 });
    expect(sonuc[1]).toEqual({ userId: HUMAN_B, rank: 2 });
    // Hiçbir bot listede kalmamalı.
    expect(sonuc.some(r => r.userId.startsWith(BOT_ID_PREFIX))).toBe(false);
  });

  it('bot kimlikleri okunamazsa liste OLDUĞU GİBİ döner (sessiz yanlış dağıtım yok)', () => {
    const ham = [{ userId: BOT_A, rank: 1 }, { userId: HUMAN_A, rank: 2 }];
    // null = "bilinmiyor". Boş küme ile karıştırılmamalı: boş küme "bot yok"
    // demektir ve sessizce botlara ödül dağıttırır.
    const sonuc = withoutBots(ham, null, r => r.userId);
    expect(sonuc).toHaveLength(2);
  });

  it('tüm liste bot ise ödül alacak kimse kalmaz', async () => {
    const botIds = await getBotUserIds();
    const sonuc = withoutBots(
      [{ userId: BOT_A, rank: 1 }, { userId: BOT_B, rank: 2 }],
      botIds,
      r => r.userId,
    );
    expect(sonuc).toHaveLength(0);
  });
});
