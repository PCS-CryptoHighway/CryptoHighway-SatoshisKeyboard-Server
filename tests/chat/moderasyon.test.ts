/**
 * SOHBET MODERASYONU — M2'nin ÖN KOŞULU (2026-08-27)
 *
 * ═══ NEDEN BU TEST, VE NEDEN CHAT'TEN ÖNCE ═══════════════════════════════
 * App Store 1.2 (UGC): kullanıcı içeriği taşıyan uygulama **filtre + rapor +
 * engelleme** üçünü BİRDEN taşımak zorundadır. Biri eksikse özellik reddedilir.
 * Planın kendi kısıtı bu yüzden *"chat inerse moderasyon AYNI dalgada iner"*
 * diyor — ve bu test o cümlenin kapısıdır.
 *
 * ⚠ EN KRİTİK İDDİA: **engellenen kullanıcının mesajı GÖRÜNMEZ.** Filtreleme
 * SORGUDA yapılır, istemcide değil — istemcide yapılsaydı mesaj cihaza
 * ULAŞIRDI ve engelleme yalnız bir çizim kararı olurdu.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  sendMessage,
  listMessages,
  blockUser,
  unblockUser,
  reportMessage,
  dmKey,
  isBlockedEitherWay,
} from '../../src/features/chat/chat.service';

let a = '';
let b = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  // 🔴 VAKUM: iki kullanıcı yoksa aşağıdaki her iddia boşluğa bakar.
  if (users.length < 2) {
    const ek = await prisma.user.create({
      data: {
        id: 'chat-test-b',
        email: 'chat-b@test.invalid',
        username: 'chatb',
        name: 'Chat B',
      } as never,
    });
    users.push({ id: ek.id });
  }
  a = users[0].id;
  b = users[1].id;
}, 120000);

beforeEach(async () => {
  await prisma.chatReport.deleteMany({});
  await prisma.chatMessage.deleteMany({});
  await prisma.userBlock.deleteMany({});
});

describe('sohbet moderasyonu — filtre · engelleme · rapor', () => {
  it('🔴 VAKUM: iki ayrı kullanıcı var', () => {
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    expect(a).not.toBe(b);
  });

  it('🔴 FİLTRE REDDEDER — maskelemez', async () => {
    // Maskeleme (`s*k`) mesajı gönderilmiş ama okunmaz kılar: gönderen
    // söylediğini sanır, alıcı yıldız görür. Reddetmek DÜRÜSTTÜR.
    await expect(
      sendMessage({ senderId: a, channel: { kind: 'world' }, body: 'seni orospu' }),
    ).rejects.toThrow(/blocked language/i);

    // Ve temiz mesaj GEÇER — filtre bir duvar değil, bir eşik.
    const ok = await sendMessage({ senderId: a, channel: { kind: 'world' }, body: 'kolay gelsin' });
    expect(ok.id).toBeTruthy();
  });

  it('🔴 ENGELLENEN KULLANICININ MESAJI GÖRÜNMEZ — sorguda, istemcide DEĞİL', async () => {
    await sendMessage({ senderId: b, channel: { kind: 'world' }, body: 'merhaba dunya' });

    const oncesi = await listMessages({ viewerId: a, channel: 'world' });
    expect(oncesi.some(m => m.senderId === b)).toBe(true);

    await blockUser(a, b);

    const sonrasi = await listMessages({ viewerId: a, channel: 'world' });
    // Mesaj DB'de duruyor ama A'nın sorgusuna GİRMİYOR.
    expect(sonrasi.some(m => m.senderId === b)).toBe(false);
    expect(await prisma.chatMessage.count()).toBe(1);
  });

  it('🔴 ENGELLEME ÇİFT YÖNLÜ — engellenen de DM ATAMAZ', async () => {
    await blockUser(a, b);
    // Satır tek yönlü (a → b) ama koruma iki yönlü olmalı; aksi hâlde
    // engelleme bir tercih olur, bir KORUMA değil.
    expect(await isBlockedEitherWay(b, a)).toBe(true);
    await expect(
      sendMessage({ senderId: b, channel: { kind: 'dm', peerId: a }, body: 'aciyorum' }),
    ).rejects.toThrow(/Cannot send to this user/i);
    // Ve engelleyen de gönderemez — simetrik.
    await expect(
      sendMessage({ senderId: a, channel: { kind: 'dm', peerId: b }, body: 'test' }),
    ).rejects.toThrow(/Cannot send to this user/i);
  });

  it('🔴 ENGELLEME KALDIRILABİLİR — kalıcı bir ceza değil', async () => {
    await blockUser(a, b);
    await unblockUser(a, b);
    expect(await isBlockedEitherWay(a, b)).toBe(false);
    const m = await sendMessage({ senderId: b, channel: { kind: 'dm', peerId: a }, body: 'tekrar' });
    expect(m.id).toBeTruthy();
  });

  it('🔴 DM ANAHTARI YÖN BAĞIMSIZ — iki taraf AYNI kanalı görür', async () => {
    // Sıralanmazsa `dm:a|b` ve `dm:b|a` iki AYRI kanal olur ve her biri
    // kendi yarısını görür — kimse fark etmez.
    expect(dmKey(a, b)).toBe(dmKey(b, a));
    await sendMessage({ senderId: a, channel: { kind: 'dm', peerId: b }, body: 'selam' });
    const bGoruyor = await listMessages({ viewerId: b, channel: dmKey(b, a) });
    expect(bGoruyor).toHaveLength(1);
  });

  it('🔴 AYNI MESAJ İKİ KEZ RAPORLANAMAZ — tek kişi kuyruğu dolduramaz', async () => {
    const m = await sendMessage({ senderId: b, channel: { kind: 'world' }, body: 'bir mesaj' });
    await reportMessage({ reporterId: a, messageId: m.id, reason: 'spam' });
    await reportMessage({ reporterId: a, messageId: m.id, reason: 'spam' });
    expect(await prisma.chatReport.count({ where: { messageId: m.id } })).toBe(1);
  });

  it('🔴 RAPOR MESAJI GİZLEMEZ — moderasyon SAYIYA değil KARARA bağlı', async () => {
    const m = await sendMessage({ senderId: b, channel: { kind: 'world' }, body: 'ikinci mesaj' });
    await reportMessage({ reporterId: a, messageId: m.id, reason: 'spam' });
    // Otomatik gizleme, tek kişinin bir mesajı susturabilmesi demektir.
    const satir = await prisma.chatMessage.findUnique({ where: { id: m.id }, select: { hiddenAt: true } });
    expect(satir?.hiddenAt).toBeNull();
  });

  it('🔴 GİZLENEN MESAJ HİÇ KİMSEYE görünmez — ama SİLİNMEZ', async () => {
    const m = await sendMessage({ senderId: b, channel: { kind: 'world' }, body: 'gizlenecek' });
    await prisma.chatMessage.update({ where: { id: m.id }, data: { hiddenAt: new Date() } });
    const gorunen = await listMessages({ viewerId: a, channel: 'world' });
    expect(gorunen.some(x => x.id === m.id)).toBe(false);
    // Satır DURUYOR: silinseydi raporun kanıtı da giderdi.
    expect(await prisma.chatMessage.findUnique({ where: { id: m.id } })).not.toBeNull();
  });

  it('🔴 KENDİ MESAJINI RAPORLAYAMAZ · KENDİNİ ENGELLEYEMEZ · KENDİNE DM ATAMAZ', async () => {
    const m = await sendMessage({ senderId: a, channel: { kind: 'world' }, body: 'kendi mesajim' });
    await expect(reportMessage({ reporterId: a, messageId: m.id, reason: 'x' })).rejects.toThrow(/own message/i);
    await expect(blockUser(a, a)).rejects.toThrow(/yourself/i);
    await expect(
      sendMessage({ senderId: a, channel: { kind: 'dm', peerId: a }, body: 'x' }),
    ).rejects.toThrow(/yourself/i);
  });
});
