import { execSync } from 'child_process';

export async function resetDatabase() {
  execSync('npm run test:prepare', { stdio: 'inherit' });
}
