import {
  ensureMockUserByEmail,
  isFirebaseAuthMockEnabled,
  signInMockUser,
} from '../test-support/firebase-auth.mock';

const API_KEY = process.env.FIREBASE_API_KEY;

/**
 * Firebase Identity Toolkit ile test kullanıcısını e-posta/şifre ile giriş yaptırır.
 *
 * @param email Kullanıcı e-postası
 * @param password Kullanıcı şifresi
 * @returns Promise<{ idToken: string; localId: string }>
 * @throws Error HTTP hata durumlarında ayrıntılı mesaj ile hata fırlatır
 */
export async function signInTestUser(email: string, password: string) {
  if (isFirebaseAuthMockEnabled()) {
    return signInMockUser(email, password);
  }

  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email,
      password: password,
      returnSecureToken: true,
    }),
  });
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw new Error(`SignIn failed: ${JSON.stringify(data)}`);
  }
  return {
    idToken: data.idToken,
    localId: data.localId,
  };
}

/**
 * Firebase Identity Toolkit ile test kullanıcısı oluşturur.
 * Zaten mevcutsa sessizce döner.
 *
 * @param email E-posta
 * @param password Şifre
 * @returns Promise<void>
 * @throws Error HTTP hata durumlarında ayrıntılı mesaj ile hata fırlatır
 */
export async function createTestUser(email: string, password: string) {
  if (isFirebaseAuthMockEnabled()) {
    await ensureMockUserByEmail(email, { password });
    return;
  }

  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email,
      password: password,
      returnSecureToken: true,
    }),
  });
  const data = (await res.json()) as any;
  if (data.error && data.error.message === 'EMAIL_EXISTS') {
    // User already exists, nothing to do
    return;
  }
  if (!res.ok) {
    throw new Error(`SignUp failed: ${JSON.stringify(data)}`);
  }
}
