import leoProfanity from 'leo-profanity';

// İngilizce taban sözlük.
leoProfanity.loadDictionary('en');

// MİSAFİR S4 — Türkçe liste (tasarım §2.3 madde 5): leo-profanity Türkçe
// sözlük TAŞIMIYOR; global leaderboard username döndürdüğü için (App Store
// UGC kuralı) yaygın Türkçe küfür/hakaret kökleri elle eklenir. Liste
// bilinçli olarak KISA ve çekirdek tutuldu: substring benzeri agresif
// eşleme masum isimleri de keserdi (Scunthorpe problemi) — burada yalnız
// token eşleşmesi çalışır, ayraç normalizasyonunu isProfane yapar.
leoProfanity.add([
  'amk',
  'aq',
  'amcik',
  'amcık',
  'yarrak',
  'yarak',
  'sik',
  'sikik',
  'sikerim',
  'siktir',
  'orospu',
  'oruspu',
  'pic',
  'piç',
  'ibne',
  'ibine',
  'pezevenk',
  'kahpe',
  'gavat',
  'yavsak',
  'yavşak',
  'serefsiz',
  'şerefsiz',
  'amina',
  'amına',
  'sokayim',
  'sokayım',
]);

/**
 * Kullanıcı adı küfür denetimi. leo-profanity yalnız boşluk-ayrılmış
 * token'lara bakar; kullanıcı adları tek token'dır ("xx_amk_xx") — bu
 * yüzden ad, ayraçlar (_ ve .) boşluğa çevrilmiş İKİNCİ bir formda da
 * denetlenir. Böylece "still_blade" temiz kalırken "xx_amk_xx" yakalanır.
 */
export function isProfane(username: string) {
  const normalized = username.replace(/[_.]/g, ' ');
  return leoProfanity.check(username) || leoProfanity.check(normalized);
}
