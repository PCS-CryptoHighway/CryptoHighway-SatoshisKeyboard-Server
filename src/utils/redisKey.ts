export function getVerificationKey(email: string) {
  return `verification:${email}`;
}
