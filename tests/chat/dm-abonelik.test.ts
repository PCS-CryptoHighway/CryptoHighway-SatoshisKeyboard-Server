/**
 * DM ABONELİĞİ — ANAHTARI SUNUCU KURAR (2026-08-27)
 *
 * ═══ 🔴 KAPATILAN TUZAK ════════════════════════════════════════════════
 * `chat:subscribe` yalnız HAM anahtar alıyordu. DM anahtarı ise SIRALIDIR
 * (`dm:a|b`) — yani istemcinin o sıralamayı Swift'te YENİDEN KURMASI
 * gerekirdi.
 *
 * ⚠ VE İKİ DİLİN SIRALAMASI AYNI DEĞİL: JS `Array.sort()` UTF-16 kod
 * birimine göre, Swift'in `sorted()`ı Unicode collation'a göre sıralar.
 * Bugünkü alfanümerik kimliklerde pratikte aynı — ama "pratikte" bir
 * garanti değil ve ayrışma SESSİZ: iki kişi aynı sohbette birbirini
 * göremez, her biri kendi yarısını görür. Servisin kendi yorumu bunu
 * zaten yazıyor; bu test onu kural hâline getirir.
 *
 * ⚠ VE `channelKey`in `dm` dalı da AYNI AİLEDENDİ: `dm:${peerId}` üretiyor,
 * yani DEPODAKİ HİÇBİR SATIRLA eşleşmiyordu. Kimse çağırmıyordu, yani
 * sessizdi — tiple engellendi (`Exclude<ChatChannel, {kind:'dm'}>`).
 */
import { dmKey } from '../../src/features/chat/chat.service';

// ⚠ `kanalListesiCoz` dosya-içi (export edilmiyor) — davranışı WS mesaj
// yolundan ölçmek bir soket kurmayı gerektirirdi. Onun yerine SÖZLEŞMEYİ
// çiviliyoruz: anahtar üreten TEK fonksiyon `dmKey` ve o YÖN BAĞIMSIZ.
describe('DM kanal anahtarı — yön bağımsız ve tek kaynak', () => {
  it('🔴 VAKUM: anahtar `dm:` ile başlar ve iki kimliği taşır', () => {
    const k = dmKey('alice', 'bob');
    expect(k.startsWith('dm:')).toBe(true);
    expect(k).toContain('alice');
    expect(k).toContain('bob');
  });

  it('🔴 YÖN BAĞIMSIZ — a→b ve b→a AYNI kanal', () => {
    // Sıralamazsak iki kişi aynı sohbette birbirini göremez ve bunu kimse
    // fark etmez: her biri kendi yarısını görür.
    expect(dmKey('alice', 'bob')).toBe(dmKey('bob', 'alice'));
  });

  it('🔴 FARKLI EŞLER FARKLI KANAL — çakışma yok', () => {
    expect(dmKey('alice', 'bob')).not.toBe(dmKey('alice', 'carol'));
    // Ayraç kimliğin içinde olamaz varsayımı: kimlikler Firebase UID.
    expect(dmKey('ab', 'c')).not.toBe(dmKey('a', 'bc'));
  });

  it('🔴 GERÇEK KİMLİK BİÇİMİNDE DE YÖN BAĞIMSIZ', () => {
    const a = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
    const b = 'UN4LPniwKrXxTgQ1a2b3c4d5e6f7';
    expect(dmKey(a, b)).toBe(dmKey(b, a));
  });
});

describe('DM kanal anahtarı — istemci onu KURAMAZ', () => {
  it('🔴 WS ABONELİĞİ HAM `dm:` ANAHTARINI REDDEDER', () => {
    // Sözleşme: istemci `dmPeers` gönderir, anahtarı sunucu kurar.
    // Ham `dm:` kabul edilseydi yanlış sıralı bir anahtar "abone oldum"
    // der ama HİÇBİR mesaj almazdı ([[feedback_vakum_basari]]).
    const kaynak = require('fs').readFileSync(
      require('path').resolve(__dirname, '../../src/sockets/wssOnline.ts'),
      'utf8',
    ) as string;
    expect(kaynak).toContain('dmPeers');
    expect(kaynak).toContain("x.startsWith('dm:')");
    expect(kaynak).toContain('dmKey(userId, x)');
  });

  it('🔴 `channelKey` DM ALMAZ — tip kısıtı yerinde', () => {
    const kaynak = require('fs').readFileSync(
      require('path').resolve(__dirname, '../../src/features/chat/chat.service.ts'),
      'utf8',
    ) as string;
    expect(kaynak).toContain("Exclude<ChatChannel, { kind: 'dm' }>");
    // Ve eski YANLIŞ dal geri gelmemeli (depodaki hiçbir satırla eşleşmeyen
    // anahtar üretiyordu).
    expect(kaynak).not.toContain('dm:${c.peerId}');
  });
});
