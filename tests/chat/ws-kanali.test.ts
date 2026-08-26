/**
 * SOHBET WS KANALI — M2b (2026-08-27)
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * `chat.service` mesajın DOĞDUĞU yeri koruyor (filtre · engelleme · rapor).
 * Bu dosya mesajın DAĞITILDIĞI yeri koruyor — ve orada üç ayrı şey yanlış
 * gidebilir, üçü de sessizce:
 *
 *  1. Engellenen kişinin mesajı CANLI YAYINDA ekrana düşer. Geçmiş filtreli
 *     olduğu için kimse fark etmez; oyuncu "engelledim ama hâlâ görüyorum" der
 *     ve sebebini kimse bulamaz.
 *  2. Party kanalına ÜYE OLMAYAN yazar. Kanal adı bir isimdir, yetki değil.
 *  3. Spam. Chat'in kendi kovası yoksa ya LFA bütçesini yer ya sınırsız akar.
 */
import {
  chatJetonHarca,
  chatKovaTemizle,
  handleChatSend,
  CHAT_KOVA_KAPASITE,
  CHAT_KOVA_DOLUM_SN,
} from '../../src/features/chat/chat.socket';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { blockUser } from '../../src/features/chat/chat.service';

let a = '';
let b = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  if (users.length < 2) {
    const ek = await prisma.user.create({
      data: { id: 'ws-chat-b', email: 'wsb@test.invalid', username: 'wsb', name: 'WS B' } as never,
    });
    users.push({ id: ek.id });
  }
  a = users[0].id;
  b = users[1].id;
}, 120000);

beforeEach(async () => {
  await prisma.chatMessage.deleteMany({});
  await prisma.userBlock.deleteMany({});
  chatKovaTemizle(a);
  chatKovaTemizle(b);
});

describe('sohbet WS kanalı — yayın · yetki · kova', () => {
  it('🔴 VAKUM: iki kullanıcı ve kova sabitleri makul', () => {
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    // Sayı uydurulmadıysa insan menzilinde olmalı: saniyede 100 mesaj yazan
    // bir insan yok; 0.1 mesaj/sn de sohbeti imkânsız kılar.
    expect(CHAT_KOVA_DOLUM_SN).toBeGreaterThanOrEqual(1);
    expect(CHAT_KOVA_DOLUM_SN).toBeLessThanOrEqual(5);
    expect(CHAT_KOVA_KAPASITE).toBeGreaterThanOrEqual(3);
  });

  it('🔴 KOVA SPAM\'İ KESER — ve zamanla KENDİNİ DOLDURUR', () => {
    const t0 = 1_000_000;
    // Patlama payı kadar geçer…
    for (let i = 0; i < CHAT_KOVA_KAPASITE; i++) {
      expect(chatJetonHarca(a, t0)).toBe(true);
    }
    // …sonrası kesilir (aynı milisaniyede).
    expect(chatJetonHarca(a, t0)).toBe(false);
    // Ve ceza KALICI DEĞİL: bir saniye sonra yeniden yazabilir.
    expect(chatJetonHarca(a, t0 + 1000)).toBe(true);
  });

  it('🔴 KOVALAR KULLANICI BAŞINA AYRI — biri diğerini susturamaz', () => {
    const t0 = 2_000_000;
    for (let i = 0; i < CHAT_KOVA_KAPASITE + 2; i++) chatJetonHarca(a, t0);
    // A tükendi; B etkilenmemeli.
    expect(chatJetonHarca(b, t0)).toBe(true);
  });

  it('🔴 ENGELLENEN KİŞİYE CANLI YAYIN GİTMEZ — geçmiş gibi ANLIK da filtreli', async () => {
    await blockUser(b, a); // B, A'yı engelledi
    const gidenler: string[] = [];
    const sonuc = await handleChatSend(
      a,
      { channel: 'world', body: 'merhaba' },
      () => [a, b],                        // ikisi de kanalı dinliyor
      uid => { gidenler.push(uid); return true; },
    );
    expect(sonuc.ok).toBe(true);
    // B engellediği için ALMAZ; A da kendi mesajını geri almaz.
    expect(gidenler).toEqual([]);
  });

  it('🔴 GÖNDEREN KENDİ MESAJINI GERİ ALMAZ — yankı değil, kayıt', async () => {
    const gidenler: string[] = [];
    await handleChatSend(
      a,
      { channel: 'world', body: 'tek kisi' },
      () => [a],
      uid => { gidenler.push(uid); return true; },
    );
    // İstemci kendi mesajını zaten ekranda gösterir; sunucudan geri yollamak
    // çift satır üretir.
    expect(gidenler).toEqual([]);
  });

  it('🔴 PARTY KANALINA ÜYE OLMAYAN YAZAMAZ — kanal adı yetki DEĞİL', async () => {
    const sonuc = await handleChatSend(
      a,
      { channel: 'party', roomId: 'olmayan-oda', body: 'selam' },
      () => [],
      () => true,
    );
    expect(sonuc.ok).toBe(false);
    if (!sonuc.ok) expect(sonuc.kod).toBe('CHAT_NOT_MEMBER');
  });

  it('🔴 BİLİNMEYEN KANAL REDDEDİLİR — sessizce dünyaya DÜŞMEZ', async () => {
    // Varsayılana düşmek, oyuncunun özel sandığı mesajı dünyaya basardı.
    const sonuc = await handleChatSend(
      a,
      { channel: 'gizli-kanal', body: 'sir' },
      () => [],
      () => true,
    );
    expect(sonuc.ok).toBe(false);
    if (!sonuc.ok) expect(sonuc.kod).toBe('CHAT_BAD_CHANNEL');
  });

  it('🔴 FİLTRE WS YOLUNDA DA GEÇERLİ — servis atlanamaz', async () => {
    const sonuc = await handleChatSend(
      a,
      { channel: 'world', body: 'seni orospu' },
      () => [b],
      () => true,
    );
    expect(sonuc.ok).toBe(false);
    if (!sonuc.ok) expect(sonuc.kod).toBe('CHAT_PROFANE');
    // Ve reddedilen mesaj KAYDA GİRMEZ.
    expect(await prisma.chatMessage.count()).toBe(0);
  });
});
