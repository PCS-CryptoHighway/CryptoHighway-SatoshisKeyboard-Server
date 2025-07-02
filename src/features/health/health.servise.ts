import prisma from '../../core/config/db';
import admin from '../../core/config/firebase';

export async function checkDb() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, status: 'ok' };
  } catch (error) {
    return { ok: false, status: 'error', error };
  }
}

export async function checkFirebaseAdmin() {
  try {
    // Çok hafif ve hızlı bir istek: kullanıcıları listele (1 tane)
    await admin.auth().listUsers(1);
    return { ok: true, status: 'ok' };
  } catch (error) {
    return { ok: false, status: 'error', error };
  }
}
