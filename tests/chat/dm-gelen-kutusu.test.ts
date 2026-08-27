/**
 * DM GELEN KUTUSU — "kim bana yazdı" (2026-08-27)
 *
 * ═══ 🔴 KAPATILAN AÇIK ═════════════════════════════════════════════════
 * DM bir tur önce indi (build 265). Ama bir mesaj geldiğinde oyuncunun bunu
 * ÖĞRENME YOLU YOKTU: bildirim yok, okunmamış sayacı yok, gelen kutusu yok.
 * Tek yol Profil → Arkadaşlar → o kişiyi bulup açmaktı.
 *
 * ⇒ Özellik VARDI ve YARISI EKSİKTİ: yazabiliyordun, sana yazıldığını
 * göremiyordun. Kusur sessizdi — hiçbir hata çıkmıyor, mesaj kayboluyordu.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  sendMessage,
  listDmThreads,
  markChannelRead,
  dmKey,
} from '../../src/features/chat/chat.service';

let ben = '';
let esA = '';
let esB = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const us = await prisma.user.findMany({ take: 3, select: { id: true } });
  [ben, esA, esB] = us.map(u => u.id);
}, 120000);

beforeEach(async () => {
  await prisma.chatRead.deleteMany({});
  await prisma.chatMessage.deleteMany({});
  await prisma.userBlock.deleteMany({});
});

describe('DM gelen kutusu', () => {
  it('🔴 VAKUM: hiç mesaj yokken liste BOŞ', async () => {
    expect(await listDmThreads(ben)).toEqual([]);
  });

  it('🔴 BANA YAZILAN SOHBET LİSTEDE — ve OKUNMAMIŞ sayılır', async () => {
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'selam' });
    const liste = await listDmThreads(ben);
    expect(liste).toHaveLength(1);
    expect(liste[0].peerId).toBe(esA);
    expect(liste[0].okunmamis).toBe(1);
    expect(liste[0].sonMesaj).toBe('selam');
    expect(liste[0].peerUsername).toBeTruthy();
  });

  it('🔴 KENDİ MESAJIN OKUNMAMIŞ SAYILMAZ', async () => {
    // Kendi yazdığını "okumadın" demek anlamsız ve sayacı sürekli kırmızı
    // tutardı.
    await sendMessage({ senderId: ben, channel: { kind: 'dm', peerId: esA }, body: 'ben yazdım' });
    const liste = await listDmThreads(ben);
    expect(liste).toHaveLength(1);
    expect(liste[0].okunmamis).toBe(0);
  });

  it('🔴 OKUNDU İMİ SAYACI SIFIRLAR', async () => {
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'a' });
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'b' });
    expect((await listDmThreads(ben))[0].okunmamis).toBe(2);
    await markChannelRead(ben, dmKey(ben, esA));
    expect((await listDmThreads(ben))[0].okunmamis).toBe(0);
  });

  it('🔴 İM GERİ GİTMEZ — geç ulaşan eski istek okunmuşu diriltemez', async () => {
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'a' });
    const anahtar = dmKey(ben, esA);
    const ilk = await markChannelRead(ben, anahtar);
    // İmi elle GERİYE al (geç ulaşan bir isteğin yapacağı şey).
    await prisma.chatRead.update({
      where: { userId_channel: { userId: ben, channel: anahtar } },
      data: { lastReadAt: new Date(ilk.getTime() + 60_000) },
    });
    const sonra = await markChannelRead(ben, anahtar);
    expect(sonra.getTime()).toBeGreaterThan(ilk.getTime());
  });

  it('🔴 ENGELLENEN EŞ LİSTEDE GÖRÜNMEZ — kural MİRAS, tekrar değil', async () => {
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'x' });
    expect(await listDmThreads(ben)).toHaveLength(1);
    await prisma.userBlock.create({ data: { blockerId: ben, blockedId: esA } as never });
    expect(await listDmThreads(ben)).toEqual([]);
  });

  it('🔴 BAŞKASININ SOHBETİ BENİM KUTUMDA GÖRÜNMEZ', async () => {
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: esB }, body: 'gizli' });
    expect(await listDmThreads(ben)).toEqual([]);
    expect(await listDmThreads(esB)).toHaveLength(1);
  });

  it('🔴 EN SON KONUŞULAN ÜSTTE', async () => {
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'eski' });
    await new Promise(r => setTimeout(r, 15));
    await sendMessage({ senderId: esB, channel: { kind: 'dm', peerId: ben }, body: 'yeni' });
    const liste = await listDmThreads(ben);
    expect(liste[0].peerId).toBe(esB);
    expect(liste[1].peerId).toBe(esA);
  });

  it('🔴 GİZLENEN MESAJ SON MESAJ OLARAK GÖSTERİLMEZ', async () => {
    const m = await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'kotu' });
    await sendMessage({ senderId: esA, channel: { kind: 'dm', peerId: ben }, body: 'iyi' });
    await prisma.chatMessage.update({ where: { id: m.id }, data: { hiddenAt: new Date() } });
    const liste = await listDmThreads(ben);
    expect(liste[0].sonMesaj).toBe('iyi');
    expect(liste[0].okunmamis).toBe(1);
  });
});
