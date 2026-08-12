import { isAllowedAvatarUrl, getDefaultAvatar } from '../../src/features/avatar/avatar.service';

/**
 * AVATAR URL ALLOWLIST — "avatar seçici" aslında denetimsiz bir UGC kapısıydı.
 *
 * `avatarUrl` şeması `z.string().url()` idi: internetteki HERHANGİ bir URL
 * kabul edilip `User.avatarUrl`e yazılıyordu. O alan BAŞKA OYUNCULARA render
 * ediliyor (`user.store.service.ts:387,451,505` → `bidderAvatarUrl`).
 *
 * Üç zarar: (1) denetimsiz kullanıcı görseli başkalarına gösteriliyor —
 * App Store 1.2 UGC moderasyon şartı, submission riski; (2) dış URL, avatarı
 * gören her oyuncunun IP'sini üçüncü tarafa sızdırır; (3) dış kaynak ölünce
 * avatar kalıcı boş kalır.
 *
 * Çivilenen invaryant: **yalnız oyunun kendi Firebase Storage
 * `avatars/<kind>/` ön ekindeki dosyalar kabul edilir.**
 */

const BUCKET = 'cyriptohighway.firebasestorage.app';
const ok = (objectPath: string, suffix = '?alt=media') =>
  `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(objectPath)}${suffix}`;

describe('avatar URL allowlist', () => {
  it('OYUNUN KENDİ avatarı kabul edilir (üç kind)', () => {
    expect(isAllowedAvatarUrl(ok('avatars/human/human_2.png'))).toBe(true);
    expect(isAllowedAvatarUrl(ok('avatars/ai/ai_1.png'))).toBe(true);
    expect(isAllowedAvatarUrl(ok('avatars/animal/wolf.png'))).toBe(true);
  });

  it('VARSAYILAN avatar kendi kuralından geçer (regresyon kilidi)', () => {
    // Bu dize kayıt akışında herkese yazılıyor — kural onu reddederse
    // her yeni kullanıcı kaydı kırılırdı.
    expect(isAllowedAvatarUrl(getDefaultAvatar)).toBe(true);
  });

  it('Firebase indirme token\'ı taşıyan bağlantı da kabul edilir', () => {
    expect(isAllowedAvatarUrl(ok('avatars/human/human_2.png', '?alt=media&token=abc-123'))).toBe(true);
  });

  it('DIŞ HOST reddedilir — asıl saldırı yüzeyi', () => {
    expect(isAllowedAvatarUrl('https://evil.example.com/tracker.png')).toBe(false);
    // Alan adı sonuna yapıştırma denemesi.
    expect(isAllowedAvatarUrl('https://firebasestorage.googleapis.com.evil.com/v0/b/x/o/avatars%2Fai%2Fa.png')).toBe(false);
  });

  it('AYNI HOST ama avatar DIŞI yol reddedilir', () => {
    expect(isAllowedAvatarUrl(ok('receipts/secret.png'))).toBe(false);
    expect(isAllowedAvatarUrl(ok('items/gold.png'))).toBe(false);
  });

  it('ÖN EK KAÇIŞI reddedilir', () => {
    expect(isAllowedAvatarUrl(ok('avatars/human/../../secrets/key.png'))).toBe(false);
    // "avatars/" ile BAŞLAYAN ama geçerli bir kind olmayan yol.
    expect(isAllowedAvatarUrl(ok('avatars/../private/x.png'))).toBe(false);
    expect(isAllowedAvatarUrl(ok('avatarsX/human/x.png'))).toBe(false);
  });

  it('http (şifresiz) reddedilir', () => {
    expect(isAllowedAvatarUrl(ok('avatars/ai/a.png').replace('https:', 'http:'))).toBe(false);
  });

  it('BOZUK girdi çökmez, false döner', () => {
    expect(isAllowedAvatarUrl('')).toBe(false);
    expect(isAllowedAvatarUrl('not a url')).toBe(false);
    expect(isAllowedAvatarUrl('javascript:alert(1)')).toBe(false);
    // Bozuk yüzde-kodlaması `decodeURIComponent`i fırlatır — yutulmalı.
    expect(isAllowedAvatarUrl(`https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/%E0%A4%A`)).toBe(false);
  });
});
