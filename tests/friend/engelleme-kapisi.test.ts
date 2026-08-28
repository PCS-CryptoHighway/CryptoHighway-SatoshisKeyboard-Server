import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createFriendRequest, acceptFriendRequest } from '../../src/features/friend/friend.service';

/**
 * ARKADAŞLIK İSTEĞİ — ENGELLEMEYİ DELEN KANAL OLAMAZ (2026-08-28).
 *
 * ═══ NASIL BULUNDU ═══════════════════════════════════════════════════════
 * `isBlockedEitherWay` kullanımı tarandı: BEŞ sosyal yüzey soruyordu —
 * hediye · takas · sohbet · clash · oda. **`friend` özelliğinin ALTI
 * dosyasında engellemeye dair TEK satır yoktu.**
 *
 * Ve ilke zaten yazılıydı — `gift.service`in kendi yorumunda:
 *   *"2. ENGELLEME — hediye, engellemeyi delen bir kanal olamaz."*
 *
 * **Arkadaşlık isteği TAM DA öyle bir kanaldır**: kullanıcı adı taşır,
 * bildirim üretir ve karşı tarafın ekranında görünür. Engellenen kişi
 * engelleyene ulaşabiliyordu ([[feedback_muhur_kapsami_tiptir]]: kural bir
 * yüzeyde çivili, ikizinde değil — bu oturumda BEŞİNCİ kez).
 *
 * ⚠ App Store 1.2: kullanıcı içeriği taşıyan uygulama filtre + rapor +
 * **engelleme** taşımak zorunda. Engellemenin bir kanaldan delinmesi,
 * özelliğin var olmaması kadar ağırdır.
 *
 * ═══ İKİ KAPI, ÇÜNKÜ İKİ AN ══════════════════════════════════════════════
 * · İSTEK anında: engelli taraf istek gönderemez (iki yön de).
 * · KABUL anında: engelleme istekten SONRA konmuş olabilir; bekleyen satır
 *   engellemeyi delen bir arkadaşlığa dönüşmemeli. Ayrıca
 *   `createFriendRequest` karşılıklı istekte `acceptFriendRequest`i
 *   **otomatik** çağırıyor — o dal da bu kapıdan geçer.
 *
 * ⚠ HATA MESAJI İKİ YÖNDE DE AYNI — `chat.service`in kayıtlı kararı:
 * *"seni engelledi" demek, engelleyenin kararını engellenene İFŞA ederdi.*
 *
 * ═══ MUTASYON KANITI ═════════════════════════════════════════════════════
 *   MA istek kapısı sökülür  ⇒ "engelli istek gönderemez" kırılır
 *   MB kabul kapısı sökülür  ⇒ "sonradan engelleme kabulü keser" kırılır
 */

const A = 'frEngelA';
const B = 'frEngelB';
const C = 'frEngelC';

async function kullanici(id: string) {
  return prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

const engelle = (blockerId: string, blockedId: string) =>
  prisma.userBlock.create({ data: { blockerId, blockedId } });

beforeEach(async () => {
  await resetDatabase();
  for (const id of [A, B, C]) await kullanici(id);
});

describe('arkadaşlık isteği — engelleme kapısı', () => {
  it('🔴 VAKUM: engelleme YOKKEN istek GERÇEKTEN gidiyor', async () => {
    // Bu yeşil değilse aşağıdaki "403 yedi" iddiaları bir şey kanıtlamaz:
    // istek zaten başka sebeple düşüyor olabilirdi.
    const r = await createFriendRequest({ username: B.toLowerCase(), requesterId: A });
    expect(r).toBeTruthy();
    const satir = await prisma.friendRequest.findFirst({
      where: { requesterId: A, addresseeId: B },
    });
    expect(satir).not.toBeNull();
  }, 30000);

  it('🔴 MA — ENGELLEYEN yönünde istek gönderilemez', async () => {
    await engelle(A, B); // A, B'yi engelledi
    await expect(
      createFriendRequest({ username: B.toLowerCase(), requesterId: A }),
    ).rejects.toMatchObject({ statusCode: 403 });
    const satir = await prisma.friendRequest.findFirst({ where: { requesterId: A } });
    expect(satir).toBeNull();
  }, 30000);

  it('🔴 MA — ENGELLENEN yönünde de gönderilemez (iki yön)', async () => {
    await engelle(A, B); // A, B'yi engelledi — B de A'ya ULAŞAMAZ
    await expect(
      createFriendRequest({ username: A.toLowerCase(), requesterId: B }),
    ).rejects.toMatchObject({ statusCode: 403 });
    // Aksi hâlde engelleyen kişi, engellediği kişiden BİLDİRİM alırdı.
    const satir = await prisma.friendRequest.findFirst({ where: { requesterId: B } });
    expect(satir).toBeNull();
  }, 30000);

  it('🔴 MB — İSTEKTEN SONRA konan engelleme KABULÜ keser', async () => {
    await createFriendRequest({ username: B.toLowerCase(), requesterId: A });
    const istek = await prisma.friendRequest.findFirstOrThrow({
      where: { requesterId: A, addresseeId: B },
    });
    await engelle(B, A); // B sonradan A'yı engelledi

    await expect(acceptFriendRequest(istek.id, B)).rejects.toMatchObject({ statusCode: 403 });

    // Ve arkadaşlık DOĞMAZ — kapı yalnız hata döndürmekle kalmaz.
    const arkadas = await prisma.friend.findFirst({
      where: { OR: [{ ownerId: A, friendId: B }, { ownerId: B, friendId: A }] },
    });
    expect(arkadas).toBeNull();
  }, 30000);

  it('ENGELLENMEMİŞ üçüncü kişi ETKİLENMEZ (kapı fazla geniş değil)', async () => {
    await engelle(A, B);
    const r = await createFriendRequest({ username: C.toLowerCase(), requesterId: A });
    expect(r).toBeTruthy();
  }, 30000);
});
