declare global {
  var testUsers: Record<string, TestUser>;

  interface TestUser {
    idToken: string;
    email: string;
    uid: string;
  }
}
export {};
