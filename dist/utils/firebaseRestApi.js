"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.signInTestUser = signInTestUser;
exports.createTestUser = createTestUser;
const firebase_auth_mock_1 = require("../test-support/firebase-auth.mock");
const API_KEY = process.env.FIREBASE_API_KEY;
/**
 * Firebase Identity Toolkit ile test kullanıcısını e-posta/şifre ile giriş yaptırır.
 *
 * @param email Kullanıcı e-postası
 * @param password Kullanıcı şifresi
 * @returns Promise<{ idToken: string; localId: string }>
 * @throws Error HTTP hata durumlarında ayrıntılı mesaj ile hata fırlatır
 */
async function signInTestUser(email, password) {
    if ((0, firebase_auth_mock_1.isFirebaseAuthMockEnabled)()) {
        return (0, firebase_auth_mock_1.signInMockUser)(email, password);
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
    const data = (await res.json());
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
async function createTestUser(email, password) {
    if ((0, firebase_auth_mock_1.isFirebaseAuthMockEnabled)()) {
        await (0, firebase_auth_mock_1.ensureMockUserByEmail)(email, { password });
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
    const data = (await res.json());
    if (data.error && data.error.message === 'EMAIL_EXISTS') {
        // User already exists, nothing to do
        return;
    }
    if (!res.ok) {
        throw new Error(`SignUp failed: ${JSON.stringify(data)}`);
    }
}
//# sourceMappingURL=firebaseRestApi.js.map