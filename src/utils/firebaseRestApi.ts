const API_KEY = process.env.FIREBASE_API_KEY;

export async function signInTestUser(email: string, password: string) {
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

export async function createTestUser(email: string, password: string) {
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
