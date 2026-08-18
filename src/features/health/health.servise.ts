import prisma from '../../core/config/db';
import admin from '../../core/config/firebase';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { ACTIVE_MISSION_WORKER_HEARTBEAT_KEY } from '../../workers/activeMission.worker';
import { LIQUIDATION_WATCHER_HEARTBEAT_KEY } from '../leverage/activeMission/liquidation.watcher';
import transporter from '../../core/config/transporter';

const HEARTBEAT_STALE_MS = 15_000;

async function checkHeartbeat(key: string) {
  try {
    const raw = await redisClient.get(key);
    if (!raw) return { ok: false, status: 'missing' as const };
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return { ok: false, status: 'missing' as const };
    const age = Date.now() - ts;
    if (age > HEARTBEAT_STALE_MS) {
      return { ok: false, status: 'stale' as const, ageMs: age };
    }
    return { ok: true, status: 'alive' as const, ageMs: age };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error' as const };
  }
}

export const checkActiveMissionWorker = () =>
  checkHeartbeat(ACTIVE_MISSION_WORKER_HEARTBEAT_KEY);
export const checkLiquidationWatcher = () =>
  checkHeartbeat(LIQUIDATION_WATCHER_HEARTBEAT_KEY);

export async function checkDb() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, status: 'ok' };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error', error };
  }
}

export async function checkFirebaseAdmin() {
  try {
    await admin.auth().listUsers(1);
    return { ok: true, status: 'ok' };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error', error };
  }
}

/**
 * ═══ POSTA YOLU NÖBETİ (2026-08-19) — bugün SESSİZCE ÖLDÜĞÜ İÇİN VAR ═══
 *
 * OLAN: Gmail SMTP kimlik bilgisi geçersizleşti (`535-5.7.8 BadCredentials`,
 * `EAUTH`). Sonuç yalnız ön-kayıt değil — `auth.controller` AYNI transporter'ı
 * kullanıyor ve hata GİRİŞ seviyesinde (mesaj başına değil), yani **oyuna
 * kaydolmak isteyen hiç kimse doğrulama kodunu alamıyordu.** Hunideki en sıcak
 * adım ölmüştü ve HİÇBİR KAPI SORMUYORDU: `/health` db · firebase · redis ·
 * worker · vitrin denetliyordu, posta yolunu denetlemiyordu.
 *
 * Ders (bu depoda üçüncü kez): bir sistemin en sıcak adımını denetlemeyen
 * kapı, o adımın sessizce ölmesine izin verir.
 *
 * ── TASARIM KISITLARI ─────────────────────────────────────────────────────
 * · `verify()` SMTP'ye GERÇEK bir bağlantı + AUTH yapar. Her `/health`
 *   çağrısında koşarsa sağlayıcıyı döver ve hız-sınırı yer → **TTL'li önbellek**
 *   (5 dk). LB probe'ları dakikada onlarca kez vurabilir.
 * · İlk çağrıda sonuç henüz YOKSA `unknown` döner — **"ok" DEMEZ**.
 *   Bilinmeyeni temiz saymak bu depoda en pahalı hatadır (`/health` bir kez
 *   "hiç bakmadım"ı "clean" sanmıştı).
 * · Denetim ASENKRON tazelenir: istek yolu SMTP el sıkışmasını BEKLEMEZ,
 *   `/health` gecikmesi artmaz.
 */
type PostaDurum = { ok: boolean; status: 'ok' | 'error' | 'unknown'; code?: string; ranAt?: string };
let postaSon: PostaDurum | null = null;
let postaTazelemeZamani = 0;
let postaTazeleniyor = false;
const POSTA_TTL_MS = 5 * 60 * 1000;

async function postaTazele(): Promise<void> {
  if (postaTazeleniyor) return;
  postaTazeleniyor = true;
  try {
    await transporter.verify();
    postaSon = { ok: true, status: 'ok', ranAt: new Date().toISOString() };
  } catch (error: any) {
    // `code` KRİTİK: EAUTH (kimlik) ile ECONNECTION (ağ) apayrı arızalar ve
    // apayrı müdahale ister. "error" demek yetmez, HANGİ hata söylenir.
    postaSon = {
      ok: false,
      status: 'error',
      code: error?.code ?? 'UNKNOWN',
      ranAt: new Date().toISOString(),
    };
    logger.error('health.mail.failed', { code: error?.code, message: error?.message });
  } finally {
    postaTazelemeZamani = Date.now();
    postaTazeleniyor = false;
  }
}

export async function checkMailTransport(): Promise<PostaDurum> {
  if (Date.now() - postaTazelemeZamani > POSTA_TTL_MS) {
    // İSTEK YOLUNU BEKLETMEZ — sonuç bir sonraki çağrıda taze olur.
    void postaTazele();
  }
  return postaSon ?? { ok: true, status: 'unknown' };
}

/** Test kapısı — nöbetin üç hâlini kurmak için. */
export function __setMailStatusForTest(v: PostaDurum | null, zaman = Date.now()): void {
  postaSon = v;
  postaTazelemeZamani = zaman;
}

export async function checkRedis() {
  try {
    const ok = (await redisClient.ping()) === 'PONG';
    return { ok, status: ok };
  } catch (error) {
    logger.error(error);
    return { ok: false, status: 'error', error };
  }
}
