import { signInTestUser } from '../../src/utils/firebaseRestApi';

export type TestAuthSession = {
  idToken: string;
  localId: string;
};

export const signInAs = (email: string, password = 'Test1234!') =>
  signInTestUser(email, password) as Promise<TestAuthSession>;

export const bearerToken = (idToken: string) => `Bearer ${idToken}`;
