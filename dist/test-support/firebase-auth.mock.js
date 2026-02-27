"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.firebaseAdminMock = exports.isFirebaseAuthMockEnabled = void 0;
exports.ensureMockUserByEmail = ensureMockUserByEmail;
exports.createMockIdToken = createMockIdToken;
exports.signInMockUser = signInMockUser;
exports.verifyMockIdToken = verifyMockIdToken;
exports.getMockUserByEmail = getMockUserByEmail;
exports.updateMockUser = updateMockUser;
const crypto_1 = __importDefault(require("crypto"));
const db_1 = __importDefault(require("../core/config/db"));
const MOCK_TOKEN_PREFIX = 'mock-token.';
const DEFAULT_TEST_PASSWORD = 'Test1234!';
class FirebaseMockError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
const usersByUid = new Map();
const uidByEmail = new Map();
const normalizeEmail = (email) => email.trim().toLowerCase();
const deterministicUidFromEmail = (email) => crypto_1.default.createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 28);
const cacheUser = (user) => {
    const normalizedEmail = normalizeEmail(user.email);
    const normalizedUser = {
        uid: user.uid,
        email: normalizedEmail,
        password: user.password,
        emailVerified: user.emailVerified,
    };
    usersByUid.set(normalizedUser.uid, normalizedUser);
    uidByEmail.set(normalizedEmail, normalizedUser.uid);
    return normalizedUser;
};
const findCachedUserByEmail = (email) => {
    const uid = uidByEmail.get(normalizeEmail(email));
    if (!uid)
        return null;
    return usersByUid.get(uid) ?? null;
};
const loadUserFromDatabaseByEmail = async (email) => {
    const normalizedEmail = normalizeEmail(email);
    const dbUser = await db_1.default.user.findUnique({
        where: { email: normalizedEmail },
        select: {
            id: true,
            email: true,
            isVerified: true,
        },
    });
    if (!dbUser)
        return null;
    return cacheUser({
        uid: dbUser.id,
        email: dbUser.email,
        password: DEFAULT_TEST_PASSWORD,
        emailVerified: dbUser.isVerified,
    });
};
const loadUserFromDatabaseByUid = async (uid) => {
    const dbUser = await db_1.default.user.findUnique({
        where: { id: uid },
        select: {
            id: true,
            email: true,
            isVerified: true,
        },
    });
    if (!dbUser)
        return null;
    return cacheUser({
        uid: dbUser.id,
        email: dbUser.email,
        password: DEFAULT_TEST_PASSWORD,
        emailVerified: dbUser.isVerified,
    });
};
const isFirebaseAuthMockEnabled = () => process.env.FIREBASE_AUTH_MOCK === 'true' ||
    (process.env.NODE_ENV === 'test' && process.env.FIREBASE_AUTH_MOCK !== 'false');
exports.isFirebaseAuthMockEnabled = isFirebaseAuthMockEnabled;
async function ensureMockUserByEmail(email, overrides) {
    const normalizedEmail = normalizeEmail(email);
    const cachedUser = findCachedUserByEmail(normalizedEmail);
    if (cachedUser) {
        const merged = {
            ...cachedUser,
            password: overrides?.password ?? cachedUser.password,
            emailVerified: overrides?.emailVerified ?? cachedUser.emailVerified,
        };
        return cacheUser(merged);
    }
    const dbUser = await loadUserFromDatabaseByEmail(normalizedEmail);
    if (dbUser) {
        const merged = {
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
async function getExistingMockUserByEmail(email) {
    const normalizedEmail = normalizeEmail(email);
    return findCachedUserByEmail(normalizedEmail) ?? (await loadUserFromDatabaseByEmail(normalizedEmail));
}
async function getExistingMockUserByUid(uid) {
    const cached = usersByUid.get(uid);
    if (cached)
        return cached;
    return loadUserFromDatabaseByUid(uid);
}
function createMockIdToken(uid, email) {
    const payload = Buffer.from(JSON.stringify({
        uid,
        email: normalizeEmail(email),
    })).toString('base64url');
    return `${MOCK_TOKEN_PREFIX}${payload}`;
}
async function signInMockUser(email, password) {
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
async function verifyMockIdToken(token) {
    if (!token || !token.startsWith(MOCK_TOKEN_PREFIX)) {
        throw new FirebaseMockError('auth/invalid-id-token', 'Invalid token');
    }
    const encodedPayload = token.slice(MOCK_TOKEN_PREFIX.length);
    let payload;
    try {
        payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8'));
    }
    catch {
        throw new FirebaseMockError('auth/invalid-id-token', 'Invalid token payload');
    }
    if (!payload?.uid || !payload?.email) {
        throw new FirebaseMockError('auth/invalid-id-token', 'Invalid token payload');
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    return {
        uid: payload.uid,
        email: normalizeEmail(payload.email),
        iat: nowSeconds,
        exp: nowSeconds + 3600,
        auth_time: nowSeconds,
        aud: 'firebase-auth-mock',
        iss: 'https://firebase-auth-mock.local',
        firebase: {
            sign_in_provider: 'password',
        },
    };
}
async function getMockUserByEmail(email) {
    const user = await getExistingMockUserByEmail(email);
    if (!user) {
        throw new FirebaseMockError('auth/user-not-found', 'User not found');
    }
    return user;
}
async function updateMockUser(uid, updates) {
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
exports.firebaseAdminMock = {
    apps: [{ name: 'firebase-auth-mock' }],
    credential: {
        cert: () => ({}),
    },
    initializeApp: () => ({ name: 'firebase-auth-mock' }),
    auth: () => ({
        verifyIdToken: async (token) => verifyMockIdToken(token),
        getUserByEmail: async (email) => {
            const user = await getMockUserByEmail(email);
            return {
                uid: user.uid,
                email: user.email,
                emailVerified: user.emailVerified,
            };
        },
        updateUser: async (uid, updates) => {
            const user = await updateMockUser(uid, updates);
            return {
                uid: user.uid,
                email: user.email,
                emailVerified: user.emailVerified,
            };
        },
        revokeRefreshTokens: async (_uid) => undefined,
    }),
};
//# sourceMappingURL=firebase-auth.mock.js.map