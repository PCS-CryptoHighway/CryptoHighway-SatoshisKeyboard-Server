/**
 * PHOTON BAYRAK KAPISI (2026-08-27)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ ÜÇ İDDİA ═════════════════════════════════════
 *
 * 1. 🔴 **KAPALIYKEN 404 — HER ALT YOLDA.** Üç alt yol var (`minerift` ·
 *    `fightarena` · `mergefall`) + `/key`. Kapı hepsinin GEÇTİĞİ yerde; her
 *    biri kendi kapısını yazsaydı dört kopya doğar, biri bir gün ayrışırdı.
 * 2. 🔴 **404, 403 DEĞİL.** 403 *"var ama yetkin yok"* der ve olmayan bir
 *    sistemin varlığını İFŞA eder.
 * 3. 🔴 **P2P KAPISI DOKUNULMADI.** `/photon`u `LFA_ONLY_LAUNCH`tan ayırmak
 *    bir AYRIŞTIRMADIR; `/offers` · `/trades` · `/v3/exchange` hâlâ o env
 *    değişkenine bağlı olmalı — aksi hâlde gevşetme olurdu.
 */
import * as fs from 'fs';
import * as path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { PHOTON_FLAG, photonBayragi } from '../../src/features/photon/photon.route';
import { PHASE_FLAG_SEED } from '../../src/features/configuration/feature-flag.service';

let a: string;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow({ select: { id: true } });
  a = u.id;
}, 120000);

/** Express middleware'ini doğrudan koştur — rota ağacı kurmadan. */
async function kapidanGec(userId?: string): Promise<{ ok: boolean; status?: number; code?: string }> {
  return new Promise(resolve => {
    const req = { user: userId ? { uid: userId } : undefined } as never;
    const res = {} as never;
    void photonBayragi(req, res, (e?: unknown) => {
      if (!e) return resolve({ ok: true });
      const err = e as { statusCode?: number; code?: string };
      resolve({ ok: false, status: err.statusCode, code: err.code });
    });
  });
}

describe('photon bayrak kapısı', () => {
  it('🔴 VAKUM: bayrak AÇIKKEN kapı geçiyor (boş küme hüküm veremez)', async () => {
    await prisma.featureFlag.upsert({
      where: { key: PHOTON_FLAG },
      update: { enabled: true, rolloutPercent: 100 },
      create: { key: PHOTON_FLAG, enabled: true, rolloutPercent: 100, description: 'test' },
    });
    expect(await kapidanGec(a)).toEqual({ ok: true });
  });

  it('🔴 KAPALIYKEN 404 — 403 DEĞİL', async () => {
    await prisma.featureFlag.upsert({
      where: { key: PHOTON_FLAG },
      update: { enabled: false },
      create: { key: PHOTON_FLAG, enabled: false, rolloutPercent: 100, description: 'test' },
    });
    const r = await kapidanGec(a);
    expect(r.ok).toBe(false);
    expect(r.status).toBe(404);
    expect(r.status).not.toBe(403);
    expect(r.code).toBe('PHOTON_DISABLED');
  });

  it('🔴 SATIR YOKSA DA KAPALI — varsayılan REDDETMEK', async () => {
    await prisma.featureFlag.deleteMany({ where: { key: PHOTON_FLAG } });
    const r = await kapidanGec(a);
    expect(r.status).toBe(404);
  });

  it('🔴 KİMLİKSİZ İSTEK 401 — bayrak sorulmadan önce kim olduğu sorulur', async () => {
    const r = await kapidanGec(undefined);
    expect(r.status).toBe(401);
  });

  it('🔴 BAYRAK SEED LİSTESİNDE — satırı doğmayan bayrak evrensel karanlıktır', () => {
    // FIGHTARENA_ENABLED tam bu sebeple bu oturumda bulundu: tam ve test
    // edilmiş bir dikey dilim, satırı hiç doğmadığı için karanlıkta kalmıştı.
    expect(PHASE_FLAG_SEED.map(f => f.key)).toContain(PHOTON_FLAG);
  });

  it('🔴 KAPI HER ALT YOLDAN ÖNCE — dört kopya değil bir kapı', () => {
    // 🔴 BU TEST BİR MUTASYONLA DÜZELTİLDİ. İlk yazımı ham `indexOf` idi ve
    // kapıyı YORUMA çeviren mutasyon (`// router.use(photonBayragi);`) YEŞİL
    // geçti — çünkü dize yorumun İÇİNDE de bulunuyordu. Yani kapı tamamen
    // sökülse test hiçbir şey söylemezdi ve `/photon` KAPISIZ açılırdı.
    // Yorum kodu taklit etti ([[feedback_yokluk_iddiasi]]).
    //
    // ⇒ Yorum satırları ÖNCE ayıklanır; kapsam desenden türetilir, elle değil.
    const ham = fs.readFileSync(
      path.join(__dirname, '../../src/features/photon/photon.route.ts'),
      'utf8',
    );
    const govde = ham
      .split('\n')
      .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join('\n');

    // Kapı `/key` dahil HER `router.use` alt yolundan ÖNCE gelmeli.
    const kapi = govde.indexOf('router.use(photonBayragi)');
    expect(kapi).toBeGreaterThan(-1);
    for (const yol of ["'/key'", "'/minerift'", "'/fightarena'", "'/mergefall'"]) {
      const i = govde.indexOf(yol);
      expect(i).toBeGreaterThan(-1);
      expect(i).toBeGreaterThan(kapi);
    }
  });

  it('🔴 P2P KAPISI DOKUNULMADI — ayrıştırma, gevşetme DEĞİL', () => {
    const app = fs.readFileSync(path.join(__dirname, '../../src/app.ts'), 'utf8');
    // `/photon` artık koşulsuz mount.
    expect(app).toMatch(/^app\.use\('\/photon', photonRouter\);$/m);
    // Ama gerçek-kripto yolları HÂLÂ env kapısında.
    const gateli = app.match(/if \(!LFA_ONLY_LAUNCH\) \{[\s\S]*?\}/g) ?? [];
    const govde = gateli.join('\n');
    expect(govde).toContain("app.use('/offers', offerRouter)");
    expect(govde).toContain("app.use('/trades', tradeRouter)");
    expect(govde).toContain("app.use('/v3/exchange', v3ExchangeRouter)");
    // Ve `/photon` o blokların İÇİNDE olmamalı.
    expect(govde).not.toContain("app.use('/photon'");
  });
});
