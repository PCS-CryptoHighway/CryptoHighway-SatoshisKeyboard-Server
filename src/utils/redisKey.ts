/**
 * E-posta kimliğinin TEK normalleştirme noktası.
 *
 * NEDEN VAR (2026-08-05, canlı kayıt kilidi): anahtarlar e-postadan BİREBİR
 * kuruluyordu. İstemci kodu GÖNDERİRKEN kullanıcının yazdığı hâli, ONAYLARKEN
 * küçük harfe çevrilmiş hâlini yolluyordu — yani "Ahmet@Gmail.com" ile istenen
 * kod `verification:ahmet@gmail.com` altında aranıyor ve ASLA bulunamıyordu.
 * E-postasında tek bir büyük harf olan hiç kimse kayıt olamıyordu; gördüğü
 * mesaj da yanlış şey söylüyordu ("kodun süresi doldu").
 *
 * İstemci tarafı da düzeltildi, ama esas savunma BURASI: anahtarı kim kurarsa
 * kursun aynı kimliği görmek zorunda. `sendVerificationCodeHandler` şema
 * parse'ı bile yapmadan `req.body.email` okuduğu için Zod'a güvenmek yetmez.
 *
 * E-posta domain'i tanım gereği büyük/küçük harf duyarsızdır; local-part'ta da
 * tüm büyük sağlayıcılar duyarsız davranır ve Firebase e-postaları zaten küçük
 * harfe indirir — yani normalleştirme mevcut hiçbir kaydı ıskalamaz.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * E-posta doğrulama kodu için Redis anahtarını üretir.
 *
 * @param email Kullanıcı e-postası
 * @returns string Redis key (örn: verification:example@x.com)
 */
export function getVerificationKey(email: string) {
  return `verification:${normalizeEmail(email)}`;
}

export function getResetTokenKey(email: string) {
  return `reset-password:${normalizeEmail(email)}`;
}

/**
 * "E-posta kayıt öncesi doğrulandı" işareti.
 *
 * İki farklı yerden okunuyor ve YAZANLA OKUYAN farklı kaynaklardan besleniyor:
 * yazan `auth.controller` istek gövdesindeki e-postayı, okuyan `user.controller`
 * Firebase jetonundaki e-postayı kullanıyor. Firebase her zaman küçük harf
 * döndüğü için yazım farkı burada sessizce `emailVerified` atlanmasına yol
 * açardı. Anahtar tek yerden üretilir ki iki taraf da aynı şeyi görsün.
 */
export function getPreVerifiedKey(email: string) {
  return `pre-verified:${normalizeEmail(email)}`;
}
