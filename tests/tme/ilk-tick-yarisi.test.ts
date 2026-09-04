import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { tickTme } from '../../src/features/tme/tme.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * TME — İLK TİCK YARIŞI (2026-09-04, deploy kapısında yakalandı).
 *
 * Tam süit yükünde `tme.service.test.ts` T7 ("10 PARALEL tick → 10") 7 saydı;
 * tek başına 10. Sebep `ensureTmeState`in `upsert`i: Prisma'nın upsert'i
 * eşzamanlı İLK oluşturmada tekillik hatası (P2002) fırlatabilir ve `tickTme`
 * her hatayı `tme.tick_failed` ile YUTAR — oyuncunun günün ilk hareketleri
 * SESSİZCE kaybolur (iki cihaz / çift dokunuş / yeniden deneme). Düzeltme:
 * `createMany skipDuplicates` (ON CONFLICT DO NOTHING) + oku — `ensureTmeDay`
 * ile aynı desen.
 *
 * Bu süit yarışı DAHA GENİŞ açar (40 paralel ilk tick, taze kullanıcı) ve
 * kaybı SAYIYLA ölçer. ⚠ DÜRÜST SINIR: yarış zamanlamaya bağlıdır — eski kod
 * tek başına koşarken de bazen 40/40 verebilir; kapının asıl kanıtı T7'nin
 * tam süitte kızarmasıydı. Mutasyon (upsert'e dönüş) burada KIRMIZI GARANTİ
 * ETMEZ; kanıt dosyasında öyle yazılıdır ([[feedback-koruma-zamanlamaya-birakilmaz]]).
 */

const FIRST_MOVE = new Date('2026-08-03T09:00:00Z');
const PARALEL = 40;

async function mkUser(tag: string): Promise<string> {
  const id = `tmeyaris${Date.now().toString(36)}${tag}`.slice(0, 40);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    } as never,
  });
  return id;
}

beforeAll(async () => {
  await resetDatabase();
  // Bayrak `tme.service.test.ts` `setTmeFlag` ile AYNI: rolloutPercent 100 ve
  // Redis bayrak önbelleği temizlenir — ikisi de olmadan `tmeEnabled` false
  // döner ve tick hiç BAŞLAMAZ (ilk yazımda tam bu yüzden TmeState 0 çıktı:
  // yarış değil, kapalı bayrak — vakum).
  await prisma.featureFlag.upsert({
    where: { key: 'TME_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'TME_ENABLED', enabled: true, rolloutPercent: 100 },
  } as never);
  await redisClient.del('feature-flags:all').catch(() => undefined);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('TME — taze kullanıcının paralel ilk tick\'leri kaybolmaz', () => {
  it(`🔴 ${PARALEL} paralel ilk tick → movements ${PARALEL}, TmeState TEK satır`, async () => {
    const u = await mkUser('p');
    await Promise.all(
      Array.from({ length: PARALEL }, (_, i) =>
        tickTme(u, 'OMEGATSU_COMPLETE', {}, new Date(FIRST_MOVE.getTime() + i * 1000)),
      ),
    );
    const state = await prisma.tmeState.count({ where: { userId: u } });
    expect({ state }).toEqual({ state: 1 });
    const day = await prisma.tmeDay.findFirst({ where: { userId: u }, select: { movements: true } });
    // VAKUM: satır gerçekten doğdu (yoksa "0 hareket" ile "hiç yazmadı" aynı görünürdü).
    expect({ dayVar: !!day }).toEqual({ dayVar: true });
    expect({ movements: day?.movements }).toEqual({ movements: PARALEL });
  }, 60000);
});
