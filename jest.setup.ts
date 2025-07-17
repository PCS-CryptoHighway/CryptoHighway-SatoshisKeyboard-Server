/* eslint-disable */
import dotenv from 'dotenv';
dotenv.config();

const API_KEY = process.env.FIREBASE_API_KEY!;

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
  global.testUsers = {};
  const USERS = [
    { key: 'createUser1', email: 'createuser1@cryptohighway.com', password: 'Test1234!' },
    { key: 'createUser2', email: 'createuser2@cryptohighway.com', password: 'Test1234!' },
    { key: 'updateUser', email: 'updateuser@cryptohighway.com', password: 'Test1234!' },
    { key: 'getUser', email: 'getuser@cryptohighway.com', password: 'Test1234!' },
    { key: 'deleteUser', email: 'deleteuser@cryptohighway.com', password: 'Test1234!' },
    { key: 'websocketUser', email: 'websocketUser@cryptohighway.com', password: 'Test1234!' },
    { key: 'emailVerifyUser', email: 'emailverifyuser@cryptohighway.com', password: 'Test1234!' },
    { key: 'adminUser', email: 'adminuser@cryptohighway.com', password: 'Test1234!' },
  ];

  for (const user of USERS) {
    await createTestUser(user.email, user.password);
    const session = await signInTestUser(user.email, user.password);

    global.testUsers[user.key] = {
      idToken: session.idToken,
      email: user.email,
      uid: session.localId,
    };
  }
});

// Testlerden sonra user'ı sil
// afterAll(async () => {
//   await deleteTestUser(global.TEST_ID_TOKEN);
//   await deleteTestUser(global.TEST_ID_TOKEN_2);
// });
