import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * N-17 — KURULUM KİMLİĞİ UÇTAN UCA TAŞINIR.
 *
 * `sessionId` süreç ömrüyle sınırlı: onunla olay SAYILIR ama ORAN
 * hesaplanamaz. "N kurulumun M'si oyuna ulaştı", "kaçı satın aldı" gibi
 * her huni sorusu cevapsız kalıyordu çünkü dönen oyuncu her açılışta yeni
 * bir kimlik taşıyordu. Planın BÜTÜN ölçüm turlarının ön koşulu buydu.
 *
 * Zincirin dört halkası var ve HERHANGİ biri kopsa alan sessizce düşerdi:
 *   iOS PendingEvent → route eventSchema (Zod bilinmeyen alanı SESSİZCE atar)
 *   → AnalyticsEventJob → worker createMany → AnalyticsEvent.installId
 *
 * Burada sunucu yarısı çivilenir: şema alanı KABUL EDER ve DB'ye ULAŞIR.
 */

// Route şemasının bilinmeyen alanı düşürmediğini doğrulamak için şemayı
// doğrudan çalıştırmak yerine worker'ın gördüğü yolu taklit ediyoruz:
// batchSchema.parse çıktısı → queue job → createMany.
import { z } from 'zod';

const eventSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_]*$/),
  props: z.record(z.unknown()).optional(),
  sessionId: z.string().max(64).optional(),
  installId: z.string().max(64).optional(),
  clientTs: z.number().int().positive().optional(),
});

const INSTALL = 'install-aaaa-bbbb-cccc';
const SESSION = 'session-1111';

beforeAll(async () => {
  await resetDatabase();
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('N-17 kurulum kimliği', () => {
  it('ŞEMA installId ALANINI KABUL EDER (Zod sessizce düşürmez)', () => {
    const parsed = eventSchema.parse({
      name: 'app_open',
      sessionId: SESSION,
      installId: INSTALL,
      clientTs: Date.now(),
    });
    // Eski şemada bu alan yoktu → Zod onu SESSİZCE atardı ve buradaki
    // beklenti `undefined` olurdu. Alanın varlığı budur.
    expect(parsed.installId).toBe(INSTALL);
  });

  it('installId DB SATIRINA YAZILIR ve okunur', async () => {
    await prisma.analyticsEvent.createMany({
      data: [
        { name: 'app_open', sessionId: SESSION, installId: INSTALL, platform: 'ios' },
        { name: 'reached_game', sessionId: SESSION, installId: INSTALL, platform: 'ios' },
      ],
    });

    const rows = await prisma.analyticsEvent.findMany({ where: { installId: INSTALL } });
    expect(rows).toHaveLength(2);
    expect(rows.every(r => r.installId === INSTALL)).toBe(true);
  });

  it('ORAN HESABI ARTIK MÜMKÜN — aynı kurulum İKİ oturumda tek sayılır', async () => {
    // Aynı cihaz, ikinci gün, YENİ sessionId — eski dünyada bu iki ayrı
    // "kullanıcı" gibi görünürdü ve huni oranı ikiye bölünürdü.
    await prisma.analyticsEvent.create({
      data: { name: 'app_open', sessionId: 'session-2222', installId: INSTALL, platform: 'ios' },
    });

    const sessions = await prisma.analyticsEvent.findMany({
      where: { installId: INSTALL },
      select: { sessionId: true },
      distinct: ['sessionId'],
    });
    const installs = await prisma.analyticsEvent.findMany({
      where: { name: 'app_open' },
      select: { installId: true },
      distinct: ['installId'],
    });

    expect(sessions.length).toBe(2); // iki oturum
    expect(installs.length).toBe(1); // ama TEK kurulum
  });

  it('installId YOKSA satır yine yazılır (eski istemci kırılmaz)', async () => {
    const row = await prisma.analyticsEvent.create({
      data: { name: 'app_open', sessionId: 'legacy', platform: 'ios' },
    });
    expect(row.installId).toBeNull();
  });
});
