import crypto from 'crypto';
import prisma from '../core/config/db';

const MOCK_TOKEN_PREFIX = 'mock-token.';
const DEFAULT_TEST_PASSWORD = 'Test1234!';

type MockAuthUser = {
  uid: string;
  email: string;
  password: string;
  emailVerified: boolean;
};

class FirebaseMockError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const usersByUid = new Map<string, MockAuthUser>();
const uidByEmail = new Map<string, string>();

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const deterministicUidFromEmail = (email: string) =>
  crypto.createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 28);

const cacheUser = (user: MockAuthUser): MockAuthUser => {
  const normalizedEmail = normalizeEmail(user.email);
  const normalizedUser: MockAuthUser = {
    uid: user.uid,
    email: normalizedEmail,
    password: user.password,
    emailVerified: user.emailVerified,
  };

  usersByUid.set(normalizedUser.uid, normalizedUser);
  uidByEmail.set(normalizedEmail, normalizedUser.uid);
  return normalizedUser;
};

const findCachedUserByEmail = (email: string): MockAuthUser | null => {
  const uid = uidByEmail.get(normalizeEmail(email));
  if (!uid) return null;
  return usersByUid.get(uid) ?? null;
};

const loadUserFromDatabaseByEmail = async (email: string): Promise<MockAuthUser | null> => {
  const normalizedEmail = normalizeEmail(email);
  const dbUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      isVerified: true,
    },
  });

  // MİSAFİR S1 — email artık nullable: e-postasız satır (misafir) parola
  // kimliği TAŞIMAZ; mock da onu e-posta dünyasına yüklemez.
  if (!dbUser?.email) return null;

  return cacheUser({
    uid: dbUser.id,
    email: dbUser.email,
    password: DEFAULT_TEST_PASSWORD,
    emailVerified: dbUser.isVerified,
  });
};

const loadUserFromDatabaseByUid = async (uid: string): Promise<MockAuthUser | null> => {
  const dbUser = await prisma.user.findUnique({
    where: { id: uid },
    select: {
      id: true,
      email: true,
      isVerified: true,
    },
  });

  if (!dbUser?.email) return null;

  return cacheUser({
    uid: dbUser.id,
    email: dbUser.email,
    password: DEFAULT_TEST_PASSWORD,
    emailVerified: dbUser.isVerified,
  });
};

export const isFirebaseAuthMockEnabled = () =>
  process.env.FIREBASE_AUTH_MOCK === 'true' ||
  (process.env.NODE_ENV === 'test' && process.env.FIREBASE_AUTH_MOCK !== 'false');

export async function ensureMockUserByEmail(
  email: string,
  overrides?: Partial<Pick<MockAuthUser, 'uid' | 'password' | 'emailVerified'>>,
): Promise<MockAuthUser> {
  const normalizedEmail = normalizeEmail(email);
  const cachedUser = findCachedUserByEmail(normalizedEmail);
  if (cachedUser) {
    const merged: MockAuthUser = {
      ...cachedUser,
      password: overrides?.password ?? cachedUser.password,
      emailVerified: overrides?.emailVerified ?? cachedUser.emailVerified,
    };
    return cacheUser(merged);
  }

  const dbUser = await loadUserFromDatabaseByEmail(normalizedEmail);
  if (dbUser) {
    const merged: MockAuthUser = {
      ...dbUser,
      password: overrides?.password ?? dbUser.password,
      emailVerified: overrides?.emailVerified ?? dbUser.emailVerified,
    };
    return cacheUser(merged);
  }

  return cacheUser({
    uid: overrides?.uid ?? deterministicUidFromEmail(normalizedEmail),
    email: normalizedEmail,
    password: overrides?.password ?? DEFAULT_TEST_PASSWORD,
    emailVerified: overrides?.emailVerified ?? true,
  });
}

async function getExistingMockUserByEmail(email: string): Promise<MockAuthUser | null> {
  const normalizedEmail = normalizeEmail(email);
  return findCachedUserByEmail(normalizedEmail) ?? (await loadUserFromDatabaseByEmail(normalizedEmail));
}

async function getExistingMockUserByUid(uid: string): Promise<MockAuthUser | null> {
  const cached = usersByUid.get(uid);
  if (cached) return cached;
  return loadUserFromDatabaseByUid(uid);
}

/**
 * MİSAFİR S3 — anonim oturum token'ı (e-postasız). Gerçek Firebase anonim
 * girişinin mock karşılığı; verify sign_in_provider:'anonymous' döner.
 */
export function createMockAnonToken(uid: string): string {
  const payload = Buffer.from(JSON.stringify({ uid, anon: true })).toString('base64url');
  return `${MOCK_TOKEN_PREFIX}${payload}`;
}

export function createMockIdToken(
  uid: string,
  email: string,
  emailVerified = false,
  provider?: 'apple.com' | 'google.com',
): string {
  // emailVerified default FALSE: bugüne kadar alan hiç taşınmıyordu ve
  // okuyanlar `email_verified ?? false` diyordu — davranış birebir korunur.
  // B2 testleri (link kanıtı) true'yu AÇIKÇA geçirir.
  // `provider` (SK M1-C, 2026-09-24): anonim hesabın Apple/Google'a
  // `linkWithCredential` ile bağlandıktan SONRAKİ token'ı — gerçek Firebase
  // o kimliği `firebase.identities[provider]` altında taşır. Verilmezse
  // token eskisiyle BİREBİR aynıdır.
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      email: normalizeEmail(email),
      ev: emailVerified === true ? true : undefined,
      prov: provider,
    }),
  ).toString('base64url');
  return `${MOCK_TOKEN_PREFIX}${payload}`;
}

export async function signInMockUser(email: string, password: string) {
  const user = await getExistingMockUserByEmail(email);
  if (!user) {
    throw new FirebaseMockError('auth/user-not-found', 'SignIn failed: user not found');
  }

  if (user.password !== password) {
    throw new FirebaseMockError('auth/invalid-credential', 'SignIn failed: invalid credentials');
  }

  return {
    idToken: createMockIdToken(user.uid, user.email),
    localId: user.uid,
  };
}

export async function verifyMockIdToken(token: string) {
  if (!token || !token.startsWith(MOCK_TOKEN_PREFIX)) {
    throw new FirebaseMockError('auth/invalid-id-token', 'Invalid token');
  }

  const encodedPayload = token.slice(MOCK_TOKEN_PREFIX.length);
  let payload: { uid: string; email?: string; anon?: boolean; ev?: boolean; prov?: string };
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as {
      uid: string;
      email?: string;
      anon?: boolean;
      ev?: boolean;
      prov?: string;
    };
  } catch {
    throw new FirebaseMockError('auth/invalid-id-token', 'Invalid token payload');
  }

  // MİSAFİR S3 — anonim token: uid var, email YOK (gerçek Firebase anonim
  // oturumunun birebir şekli). E-postalı yol için email hâlâ zorunlu.
  if (!payload?.uid || (!payload?.email && payload?.anon !== true)) {
    throw new FirebaseMockError('auth/invalid-id-token', 'Invalid token payload');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  return {
    uid: payload.uid,
    email: payload.email ? normalizeEmail(payload.email) : undefined,
    email_verified: payload.email ? payload.ev === true : undefined,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    auth_time: nowSeconds,
    aud: 'firebase-auth-mock',
    iss: 'https://firebase-auth-mock.local',
    firebase: payload.prov
      ? {
          sign_in_provider: payload.prov,
          identities: {
            [payload.prov]: [`${payload.prov}:${payload.uid}`],
            ...(payload.email ? { email: [normalizeEmail(payload.email)] } : {}),
          },
        }
      : {
          sign_in_provider: payload.anon === true ? 'anonymous' : 'password',
        },
  };
}

export async function getMockUserByEmail(email: string): Promise<MockAuthUser> {
  const user = await getExistingMockUserByEmail(email);
  if (!user) {
    throw new FirebaseMockError('auth/user-not-found', 'User not found');
  }
  return user;
}

export async function updateMockUser(
  uid: string,
  updates: Partial<{ email: string; password: string; emailVerified: boolean }>,
) {
  const existingUser = await getExistingMockUserByUid(uid);
  if (!existingUser) {
    throw new FirebaseMockError('auth/user-not-found', 'User not found');
  }

  const nextEmail = updates.email ? normalizeEmail(updates.email) : existingUser.email;
  const updatedUser = cacheUser({
    uid: existingUser.uid,
    email: nextEmail,
    password: updates.password ?? existingUser.password,
    emailVerified: updates.emailVerified ?? existingUser.emailVerified,
  });

  if (nextEmail !== existingUser.email) {
    uidByEmail.delete(existingUser.email);
  }

  return updatedUser;
}

/**
 * Silme çağrılarının KAYDI. Mock'un DB-fallback'i yüzünden "kullanıcı hâlâ
 * var mı" sorusu korkuluğu sınamaya yetmez (DB'li kullanıcı silinse bile
 * bir sonraki arama onu DB'den diriltir). Testin sınadığı şey ÇAĞRININ
 * kendisidir: yetimde deleteUser ÇAĞRILDI mı, DB'li hesapta ÇAĞRILMADI mı.
 */
export const deletedMockUids: string[] = [];

export async function deleteMockUser(uid: string) {
  // KAYIT ÇAĞRI ANINDA (S10): bu defterin sözleşmesi "deleteUser ÇAĞRILDI
  // mı"dır (üstteki yorum) — e-postasız misafir mock dünyasında hiç
  // yaşamadığı için başarı-sonrası kayıt, gerçek çağrıyı görünmez kılıyordu.
  // Bilinmeyen uid için Firebase paritesi (user-not-found fırlatma) KORUNUR;
  // çağrılmayan uid deftere asla girmez — NOT-called assert'leri etkilenmez.
  deletedMockUids.push(uid);
  const existingUser = await getExistingMockUserByUid(uid);
  if (!existingUser) {
    throw new FirebaseMockError('auth/user-not-found', 'User not found');
  }
  usersByUid.delete(existingUser.uid);
  uidByEmail.delete(existingUser.email);
}

export const firebaseAdminMock = {
  apps: [{ name: 'firebase-auth-mock' }],
  credential: {
    cert: () => ({}),
  },
  initializeApp: () => ({ name: 'firebase-auth-mock' }),
  auth: () => ({
    verifyIdToken: async (token: string) => verifyMockIdToken(token),
    getUserByEmail: async (email: string) => {
      const user = await getMockUserByEmail(email);
      return {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
      };
    },
    updateUser: async (
      uid: string,
      updates: Partial<{ email: string; password: string; emailVerified: boolean }>,
    ) => {
      const user = await updateMockUser(uid, updates);
      return {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
      };
    },
    revokeRefreshTokens: async (_uid: string) => undefined,
    // T0-8d yetim onarımı bu çağrıya dayanır. DİKKAT: mock'un DB-fallback'i
    // (loadUserFromDatabaseByUid) yüzünden DB satırı olan bir kullanıcıyı
    // "silmek" yalnız bellek kaydını düşürür; bir sonraki arama DB'den yeniden
    // yükler. Bu, üretimdeki korkuluğun (DB'li hesap asla silinmez) mock'taki
    // doğal karşılığıdır — test bunu ayrıca sınar.
    deleteUser: async (uid: string) => deleteMockUser(uid),
  }),
};

