/**
 * DM BİLDİRİMİ — ama YALNIZ BAKMIYORSA (2026-08-27)
 *
 * ═══ 🔴 KAPATILAN AÇIK ═════════════════════════════════════════════════
 * DM build 265'te indi, gelen kutusu 266'da. Ama uygulama KAPALIYKEN hâlâ
 * hiçbir şey söylenmiyordu: mesaj geliyor, kimse duymuyordu. Gelen kutusu
 * ancak oyuncu uygulamayı AÇARSA işe yarar.
 *
 * ═══ ÇİVİLENEN KURAL ═══════════════════════════════════════════════════
 * **O SOHBETE BAKANA BİLDİRİM GİTMEZ.** Kanalın aboneleri = ekranı açık
 * olanlar; onlara push atmak, okuduğu şeyi ikinci kez haber vermek olurdu.
 * Bilgi zaten elimizde — ayrı bir "çevrimiçi mi" sorgusu ikinci bir gerçek
 * kaynağı olurdu ([[feedback_muhur_kapsami_tiptir]]).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { handleChatSend } from '../../src/features/chat/chat.socket';
import * as kuyruk from '../../src/features/notification/notification.queue';

let gonderen = '';
let alici = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const us = await prisma.user.findMany({ take: 2, select: { id: true } });
  [gonderen, alici] = us.map(u => u.id);
}, 120000);

beforeEach(async () => {
  await prisma.chatMessage.deleteMany({});
  await prisma.userBlock.deleteMany({});
  jest.restoreAllMocks();
});

/** `sendNotificationEvent`i gözetle — gerçek kuyruk kullanılmaz. */
function bildirimGozcusu() {
  return jest
    .spyOn(kuyruk, 'sendNotificationEvent')
    .mockResolvedValue(undefined as never);
}

/** WS yardımcıları: kimler abone, kime yollandı. */
function ws(aboneListesi: string[]) {
  const yollananlar: string[] = [];
  return {
    aboneler: () => aboneListesi,
    yolla: (u: string) => { yollananlar.push(u); return true; },
    yollananlar,
  };
}

describe('DM bildirimi', () => {
  it('🔴 VAKUM: mesaj gerçekten kaydediliyor', async () => {
    const g = bildirimGozcusu();
    const w = ws([]);
    const sonuc = await handleChatSend(
      gonderen, { channel: 'dm', peerId: alici, body: 'selam' }, w.aboneler, w.yolla,
    );
    expect(sonuc.ok).toBe(true);
    expect(await prisma.chatMessage.count()).toBe(1);
    g.mockRestore();
  });

  it('🔴 BAKMIYORSA BİLDİRİM GİDER', async () => {
    const g = bildirimGozcusu();
    const w = ws([]); // alıcı o kanala ABONE DEĞİL = ekranı kapalı
    await handleChatSend(
      gonderen, { channel: 'dm', peerId: alici, body: 'selam' }, w.aboneler, w.yolla,
    );
    await new Promise(r => setImmediate(r));
    expect(g).toHaveBeenCalledTimes(1);
    const cagri = g.mock.calls[0][0] as { userId: string; templateKey: string; data?: Record<string, unknown> };
    expect(cagri.userId).toBe(alici);
    expect(cagri.templateKey).toBe('dm_received');
    expect(cagri.data?.path).toBe('dm-inbox');
    g.mockRestore();
  });

  it('🔴 O SOHBETE BAKANA BİLDİRİM GİTMEZ', async () => {
    const g = bildirimGozcusu();
    // Alıcı kanalın abonesi = sohbet ekranı AÇIK.
    const w = ws([alici]);
    await handleChatSend(
      gonderen, { channel: 'dm', peerId: alici, body: 'selam' }, w.aboneler, w.yolla,
    );
    await new Promise(r => setImmediate(r));
    // Mesaj WS'ten ULAŞTI, push GİTMEDİ.
    expect(w.yollananlar).toContain(alici);
    expect(g).not.toHaveBeenCalled();
    g.mockRestore();
  });

  it('🔴 GÖNDERENE KENDİ MESAJI BİLDİRİLMEZ', async () => {
    const g = bildirimGozcusu();
    const w = ws([]);
    await handleChatSend(
      gonderen, { channel: 'dm', peerId: alici, body: 'selam' }, w.aboneler, w.yolla,
    );
    await new Promise(r => setImmediate(r));
    const hedefler = g.mock.calls.map(c => (c[0] as { userId: string }).userId);
    expect(hedefler).not.toContain(gonderen);
    g.mockRestore();
  });

  it('🔴 DÜNYA SOHBETİ BİLDİRİM ÜRETMEZ — herkese push olurdu', async () => {
    const g = bildirimGozcusu();
    const w = ws([alici]);
    await handleChatSend(gonderen, { channel: 'world', body: 'herkese' }, w.aboneler, w.yolla);
    await new Promise(r => setImmediate(r));
    expect(g).not.toHaveBeenCalled();
    g.mockRestore();
  });

  it('🔴 ENGELLİYSE NE MESAJ NE BİLDİRİM', async () => {
    await prisma.userBlock.create({ data: { blockerId: alici, blockedId: gonderen } as never });
    const g = bildirimGozcusu();
    const w = ws([]);
    const sonuc = await handleChatSend(
      gonderen, { channel: 'dm', peerId: alici, body: 'selam' }, w.aboneler, w.yolla,
    );
    await new Promise(r => setImmediate(r));
    expect(sonuc.ok).toBe(false);
    expect(g).not.toHaveBeenCalled();
    g.mockRestore();
  });
});
