/**
 * E-posta doğrulama kodu için Redis anahtarını üretir.
 *
 * @param email Kullanıcı e-postası
 * @returns string Redis key (örn: verification:example@x.com)
 */
export function getVerificationKey(email: string) {
  return `verification:${email}`;
}

export function getResetTokenKey(email: string) {
  return `reset-password:${email}`;
}
