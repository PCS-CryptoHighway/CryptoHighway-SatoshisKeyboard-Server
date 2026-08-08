/**
 * MİSAFİR S3 — KOD ADI ÜRETECİ (MISAFIR_GIRIS_TASARIM §2.6).
 *
 * Benzersizliğin tek gerçek garantisi username @unique + P2002 → yeniden
 * dene zinciridir (K4: SUNUCU üretir — istemci üretseydi çakışma kullanıcıya
 * hata olarak dönerdi ve "sıfır sürtünme" kararı çökerdi).
 *
 * ÜÇ KURALIN KESİŞİMİ (en dar kazanır — tasarım tablosu):
 *   harfle başlar, yalnız [a-zA-Z0-9_.]  (user.schema kuralı)
 *   min 3 sunucu / faz makinesi <3 → .incomplete
 *   istemci UI eşiği 6, kesim 20
 * → HEDEF: 6-20 karakter, harfle başlar, ASCII. Bu üreteç 11-16 üretir.
 *
 * Ton: kimlik sözlüğü (BUSHIDO/TEMPEST/TETSU; STILL HAND/STORMBORN/UNBROKEN)
 * — rastgele hece salatası değil, oyunun kendi kelimeleri.
 */

const PREFIXES = [
  'still', 'storm', 'iron', 'ember', 'silent', 'north', 'razor', 'quiet',
  'ashen', 'night', 'lone', 'steel', 'drift', 'sharp', 'deep', 'calm',
  'bold', 'true', 'grim', 'swift',
] as const;

const NOUNS = [
  'blade', 'hand', 'reader', 'ronin', 'warden', 'tempest', 'current',
  'breaker', 'keeper', 'walker', 'signalx', 'cipher', 'vector', 'forge',
  'chain', 'focus', 'arrow', 'glyph', 'spark', 'tetsu',
] as const;

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Örn: "still_blade_47". Uzunluk aralığı: 5+1+5+1+2=14 sınıfı; en uzun
 * kombinasyon "silent_breaker_99" = 17 < 20. Daima harfle başlar, ASCII.
 */
export function generateGuestCodename(): string {
  const n = 10 + Math.floor(Math.random() * 90); // 10-99
  return `${pick(PREFIXES)}_${pick(NOUNS)}_${n}`;
}
