/* eslint-disable */
import dotenv from 'dotenv';
dotenv.config();

const API_KEY = process.env.FIREBASE_API_KEY!;
const TEST_EMAIL = 'testuser@criptohighway.com';
const TEST_PASSWORD = 'Test1234!';
const TEST_EMAIL_2 = 'testuser2@criptohighway.com';
const TEST_PASSWORD_2 = 'Test1234!';

// Kullanıcıyı oluşturur, varsa hata vermez
async function createTestUser(email: string, password: string) {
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

// Kullanıcı ile giriş yapar ve tokenları döner
async function signInTestUser(email: string, password: string) {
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

// Kullanıcıyı siler
async function deleteTestUser(idToken: string) {
  if (!idToken) return;
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: idToken,
    }),
  });
  // Response'u kontrol etmek istersen ekle, ama genelde yeterli
}

// Testlerden önce user oluştur ve idToken al
beforeAll(async () => {
  await createTestUser(TEST_EMAIL, TEST_PASSWORD);
  const user1 = await signInTestUser(TEST_EMAIL, TEST_PASSWORD);
  global.TEST_ID_TOKEN = user1.idToken!;
  global.TEST_USER_EMAIL = TEST_EMAIL;
  global.TEST_USER_UID = user1.localId!;

  await createTestUser(TEST_EMAIL_2, TEST_PASSWORD_2);
  const user2 = await signInTestUser(TEST_EMAIL_2, TEST_PASSWORD_2);
  global.TEST_ID_TOKEN_2 = user2.idToken!;
  global.TEST_USER_EMAIL_2 = TEST_EMAIL_2;
  global.TEST_USER_UID_2 = user2.localId!;
});

// Testlerden sonra user'ı sil
afterAll(async () => {
  await deleteTestUser(global.TEST_ID_TOKEN);
  await deleteTestUser(global.TEST_ID_TOKEN_2);
});
