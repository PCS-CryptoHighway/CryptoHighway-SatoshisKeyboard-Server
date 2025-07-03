/* eslint-disable */
import dotenv from 'dotenv';
dotenv.config();

const API_KEY = process.env.FIREBASE_API_KEY!;
const TEST_EMAIL = 'testuser@criptohighway.com';
const TEST_PASSWORD = 'Test1234!';

let testIdToken: string | undefined;
let testRefreshToken: string | undefined;
let testLocalId: string | undefined;

// Kullanıcıyı oluşturur, varsa hata vermez
async function createTestUser() {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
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
async function signInTestUser() {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      returnSecureToken: true,
    }),
  });
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw new Error(`SignIn failed: ${JSON.stringify(data)}`);
  }
  testIdToken = data.idToken;
  testRefreshToken = data.refreshToken;
  testLocalId = data.localId;
}

// Kullanıcıyı siler
async function deleteTestUser() {
  if (!testIdToken) return;
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: testIdToken,
    }),
  });
  // Response'u kontrol etmek istersen ekle, ama genelde yeterli
}

// Testlerden önce user oluştur ve idToken al
beforeAll(async () => {
  await createTestUser();
  await signInTestUser();
  global.TEST_ID_TOKEN = testIdToken!;
  global.TEST_USER_EMAIL = TEST_EMAIL;
  global.TEST_USER_UID = testLocalId!;
});

// Testlerden sonra user'ı sil
afterAll(async () => {
  await deleteTestUser();
});
