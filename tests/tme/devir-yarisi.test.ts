/**
 * GÜN DEVRİ EŞZAMANLI ÇAĞRILDIĞINDA NE OLUYOR? (2026-08-29)
 *
 * ═══ BULGU — kilit VAR, ama KORUDUĞU ŞEY BAŞKA ═══════════════════════════
 * `rollUserIfDue` `$transaction` içinde `SELECT … FOR UPDATE` alıyor ve kilit
 * sırası da doğru (TmeState → TmeDay, deadlock imkânsız). Ama devir mantığı
 * kilidin ALDIĞI satırı değil, **kilitten ÖNCE okunan snapshot'ı** kullanıyor:
 *
 *     const state = await prisma.tmeState.findUnique(…)   ← kilitsiz
 *     …
 *     await prisma.$transaction(async tx => {
 *       await tx.$queryRaw`… FOR UPDATE`                   ← kilit BURADA
 *       const s: StateRow = { ...state }                   ← ama veri ESKİ
 *
 * `day.closedAt` idempotency'si **TmeDay'i** koruyor: ikinci tur pencereyi
 * yeniden kapatmaz (`continue`). Ama tur oradan çıkıp yine de
 * `tx.tmeState.update({ where: { userId } })` ile **koşulsuz yazıyor** — ve
 * yazdığı değerler bayat snapshot'tan geliyor.
 *
 * SENARYO (bu dosyanın ölçtüğü):
 *   A ve B eşzamanlı, ikisi de `missed = 1` görüyor, ikisi de streakDays=5 okuyor
 *   A: kilidi alır → pencereyi kapatır → streakDays 6 yazar → commit
 *   B: kilidi alır → day.closedAt dolu → `continue` → **ama yine de yazar**
 *      ve elindeki `s.streakDays` hâlâ 5 ⇒ **A'nın kazanımı SİLİNİR**
 *
 * Kayıp sessizdir: hata yok, log yok, TmeDay tutarlı. Yalnız oyuncunun bir
 * günü buharlaşır. Ağırlık-1 (sessiz kayıp).
 *
 * ⚠ NEDEN MEVCUT YARIŞ TESTLERİ BUNU GÖRMEDİ: `tme.service.test.ts` T7 ve
 * borç testleri `tickTme`in HAREKET yolunu sürüyor — o yol tek ifadelik SQL
 * ile korunuyor ve gerçekten sağlam. DEVİR yolu hiç eşzamanlı sürülmemişti.
 *
 * ⚠ `Promise.all` tek başına bir yarış KURMAZ — kilit turları sıraya sokar
 * ([[feedback_koruma_zamanlamaya_birakilmaz]]). Burada iddia yine de geçerli,
 * çünkü kusur kilidin YOKLUĞU değil: iki tur kilitten ÖNCE okuyor, kilit
 * onları sıraya soksa bile ikincisinin elindeki veri bayat kalıyor. Yani
 * sıralama kusuru gizlemez, TAM TERSİNE görünür kılar.
 *
 * ═══ 🧪 MUTASYON KAYDI — İKİSİ TEK TEK YEŞİL KALDI, GEREKÇESİYLE ════════
 * Düzeltme İKİ kapı getirdi ve **her biri tek başına** bu testleri geçiriyor:
 *   (K1) kilit sonrası TAZE OKUMA — `s = { ...taze }`
 *   (K2) PENCERE GUARD'ı — `currentDayKeyUtc` kaymışsa tur no-op olur
 * M1 (yalnız K1 sökülür) → YEŞİL · M2 (yalnız K2 sökülür) → YEŞİL
 * M3 (İKİSİ BİRDEN sökülür) → **2/3 KIRILDI** ✅
 *
 * Teşhis `feedback_mutasyon_yesil_kalirsa`ın 1. sebebi: **kural iki yerde.**
 * Ama burada bu bir FAZLALIK DEĞİL, üst üste savunmadır — ve depoda emsali
 * yazılı (`tools/test-baseline.json`: *"BUY tarafı yarışı… İKİ kilit birden
 * sökülünce 3/3 kırılıyor; tek kilit sökmek yetmiyor"*). İkisi FARKLI
 * senaryoyu kapatıyor:
 *   · K2'nin tek başına yetmediği yer: pencere AYNI kalırken state değişirse.
 *     `tickTme` `crestRun`/`crestLifetime` yazar ve `currentDayKeyUtc`e
 *     DOKUNMAZ ⇒ guard geçer, ama `s` bayatsa devir o kazanımı ezer.
 *   · K1'in tek başına yetmediği yer: pencere KAYMIŞSA `missed` ve
 *     `newDayKey` kilitten önce eski pencereden türetilmiştir — taze `s` ile
 *     bile hesabın tamamı bayattır; tur no-op OLMALI.
 * İkisi de kalır; kanıt M3'tür.
 */
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { TmeMetric, rollUserIfDue, tickTme } from '../../src/features/tme/tme.service';
import { DAY_MS } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const FIRST_MOVE = new Date('2026-08-03T09:00:00Z');
const D0 = new Date('2026-08-02T21:00:00Z'); // Pazar 21:00 → sessionsToday 2
const D1 = new Date(D0.getTime() + DAY_MS);
const M: TmeMetric = 'OMEGATSU_COMPLETE';

let seq = 0;
async function mkUser(tag: string): Promise<string> {
  seq += 1;
  const id = `dvr${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  return id;
}

async function seedState(userId: string, dayKey: Date, patch: Record<string, unknown> = {}) {
  await prisma.tmeState.create({
    data: {
      userId,
      dayAnchorHourUtc: dayKey.getUTCHours(),
      currentDayKeyUtc: dayKey,
      nextRollAt: new Date(dayKey.getTime() + DAY_MS),
      ...patch,
    },
  });
}

async function seedDay(userId: string, dayKey: Date, sessionTarget: number) {
  await prisma.tmeDay.create({
    data: {
      userId,
      dayKeyUtc: dayKey,
      planVolume: 2 * sessionTarget,
      sessionsToday: 2,
      sessionTargetSnap: sessionTarget,
      extraTargetSnap: 1,
    },
  });
}

const state = (userId: string) => prisma.tmeState.findUniqueOrThrow({ where: { userId } });

beforeAll(async () => {
  await resetDatabase();
  await prisma.featureFlag.upsert({
    where: { key: 'TME_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'TME_ENABLED', enabled: true, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}, 120000);

afterAll(async () => {
  // 🔴 `redisClient.quit()` ÇAĞRILMAZ — ölçüldü (2026-08-29): `--runInBand`'de
  // tüm süitler TEK süreçte koşar ve Redis istemcisi PAYLAŞIKTIR. Bu dosya
  // onu kapatınca ARDINDAN gelen süitler `featureFlag.cache.read_failed:
  // The client is closed` ile düştü — tek turda 11 → 59 kırmızı. Kapatan
  // dosya kendi yeşilliğini korur, bedeli komşusu öder.
  //
  // ⚠ Depoda `quit()` çağıran 8+ dosya var ve bugün zarar vermiyorlar;
  // koruyan şey yalnız KOŞUM SIRASI — yani yazılı olmayan bir varsayım.
  // Burada o varsayıma yaslanılmaz.
  await prisma.$disconnect();
});

describe('gün devri — eşzamanlı çağrı KAZANIMI SİLEMEZ', () => {
  it('🔴 VAKUM KORUMASI: tek çağrıda devir GERÇEKTEN oluyor', async () => {
    // "İki çağrı da bir şey yapmadı" ile "iki çağrı doğru davrandı" aynı
    // şekle sahiptir. Önce devrin TEK başına çalıştığı kanıtlanır; yoksa
    // aşağıdaki iddia boş bir kümeyi ölçerdi.
    const u = await mkUser('tek');
    await seedState(u, D0, { streakDays: 5, sessionTarget: 2 });
    await seedDay(u, D0, 2);
    await tickTme(u, M, { volume: 4, crestSteps: 1 }, FIRST_MOVE); // plan 4 → PLAN MET

    const out = await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    expect(out.rolled).toBe(1);
    expect(out.deferred).toBe(false);

    const s = await state(u);
    expect(s.currentDayKeyUtc?.toISOString()).toBe(D1.toISOString());
    expect(s.streakDays).toBe(6); // 5 + 1 (plan tutmuş gün)
  });

  it('İKİ PARALEL devir → streak artışı KORUNUR (tek kez, silinmeden)', async () => {
    const u = await mkUser('par');
    await seedState(u, D0, { streakDays: 5, sessionTarget: 2 });
    await seedDay(u, D0, 2);
    await tickTme(u, M, { volume: 4, crestSteps: 1 }, FIRST_MOVE);

    const dueAt = new Date(D0.getTime() + DAY_MS + 60_000);
    await Promise.all([rollUserIfDue(u, dueAt), rollUserIfDue(u, dueAt)]);

    const s = await state(u);
    expect({
      streakDays: s.streakDays,
      dayKey: s.currentDayKeyUtc?.toISOString(),
      neden:
        'İkinci tur pencereyi yeniden kapatmaz (day.closedAt idempotency) ama ' +
        'state\'i BAYAT snapshot\'tan koşulsuz yazarsa birincinin kazanımını siler. ' +
        'Beklenen: 6 (bir kez artmış); kusurlu davranış: 5 (artış buharlaşmış).',
    }).toMatchObject({ streakDays: 6, dayKey: D1.toISOString() });
  });

  it('İKİ PARALEL devir → borç da ÇİFT YAZILMAZ', async () => {
    // Ters yön: idempotency'nin fazla-yazma tarafı. Plan TUTMAYAN bir gün
    // borç yazar; iki tur da yazarsa oyuncu iki kat borçlanır.
    const u = await mkUser('borc');
    await seedState(u, D0, { streakDays: 9, sessionTarget: 3, debt: 0 });
    await seedDay(u, D0, 3); // planVolume 6, hiç hareket yok → BROKEN

    const dueAt = new Date(D0.getTime() + DAY_MS + 60_000);
    await Promise.all([rollUserIfDue(u, dueAt), rollUserIfDue(u, dueAt)]);

    const s = await state(u);
    expect({
      debt: s.debt,
      streakDays: s.streakDays,
      neden: 'planVolume 6, movements 0 ⇒ borç TAM 6 olmalı; 12 çift yazımdır.',
    }).toMatchObject({ debt: 6, streakDays: 1 });
  });
});
