/**
 * SOHBETTE KULLANICI ADI — kim konuştuğu SÖYLENİR (2026-08-27)
 *
 * ═══ KAPATILAN KUSUR ════════════════════════════════════════════════════
 * `chat:message` ve `chat:history` yalnız `senderId` taşıyordu. iOS oyuncuya
 * kimliğin ilk 8 hanesini gösteriyordu (`@a1b2c3d4`) — uydurmadığı için
 * DÜRÜSTTÜ ama okunmuyordu. Kimin konuştuğunu söylemeyen bir sohbet,
 * sohbet değildir.
 *
 * ═══ 🔴 BU TESTİN ASIL KORUDUĞU ŞEY: SESSİZ DÜŞME ═══════════════════════
 * Alan bir JOIN'den geliyor. Biri `select`ten `sender`ı çıkarırsa alan
 * `null` olur ve HİÇBİR ŞEY KIRILMAZ: istemci yine kimlik gösterir, kimse
 * fark etmez. Kusur, kapatıldığı hâliyle aynı şekle sahiptir
 * ([[feedback_vakum_basari]]).
 *
 * ⚠ Ve test İKİ AYRI gönderen kullanıyor: tek göndericiyle yazsaydım alan
 * sabit dönse bile geçerdi — tek değerli dağılım hiçbir şey kanıtlamaz.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { sendMessage, listMessages } from '../../src/features/chat/chat.service';

let a = '';
let b = '';
let aAd = '';
let bAd = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true, username: true } });
  a = users[0].id;
  b = users[1].id;
  aAd = users[0].username ?? '';
  bAd = users[1].username ?? '';
}, 120000);

beforeEach(async () => {
  await prisma.chatMessage.deleteMany({});
  await prisma.userBlock.deleteMany({});
});

describe('sohbette kullanıcı adı', () => {
  it('🔴 VAKUM: iki kullanıcının AYRI kullanıcı adı var', () => {
    expect(aAd).toBeTruthy();
    expect(bAd).toBeTruthy();
    // İkisi aynı olsaydı aşağıdaki "ayrışıyor" iddiası boşlukta doğrulanırdı.
    expect(aAd).not.toBe(bAd);
  });

  it('🔴 GÖNDERİM CEVABI kullanıcı adını taşır', async () => {
    const m = await sendMessage({ senderId: a, channel: { kind: 'world' }, body: 'merhaba' });
    expect(m.senderUsername).toBe(aAd);
  });

  it('🔴 GEÇMİŞ kullanıcı adını taşır — VE İKİ GÖNDEREN AYRIŞIYOR', async () => {
    await sendMessage({ senderId: a, channel: { kind: 'world' }, body: 'birinci' });
    await sendMessage({ senderId: b, channel: { kind: 'world' }, body: 'ikinci' });

    const liste = await listMessages({ viewerId: a, channel: 'world', limit: 50 });
    expect(liste.length).toBe(2);

    const aSatir = liste.find(x => x.senderId === a);
    const bSatir = liste.find(x => x.senderId === b);
    expect(aSatir?.senderUsername).toBe(aAd);
    expect(bSatir?.senderUsername).toBe(bAd);
    // 🔴 DONMUŞ ALAN KORUMASI: ikisi aynı çıksaydı JOIN çalışmıyor demektir.
    expect(aSatir?.senderUsername).not.toBe(bSatir?.senderUsername);
    // Ve `null` DEĞİL — null, `select`ten `sender`ın düştüğünün imzası.
    expect(aSatir?.senderUsername).not.toBeNull();
  });

  it('🔴 ENGELLEME HÂLÂ ÖNCE GELİR — ad eklemek filtreyi delmedi', async () => {
    await sendMessage({ senderId: b, channel: { kind: 'world' }, body: 'gizlenecek' });
    const { blockUser } = await import('../../src/features/chat/chat.service');
    await blockUser(a, b);
    const liste = await listMessages({ viewerId: a, channel: 'world', limit: 50 });
    // Engellenenin mesajı GELMEZ — adıyla birlikte de gelmez.
    expect(liste.some(x => x.senderId === b)).toBe(false);
  });
});
