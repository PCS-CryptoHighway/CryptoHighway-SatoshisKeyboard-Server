/**
 * TAP ÖLÇÜM ALANLARI — 20.39 (2026-09-06, HAT ㉑) — kaynak-metin nöbeti.
 *
 * "Per-user seri kuyruk gerekir mi" kararı iki sayıya bağlı: sunucunun vuruş
 * başına işlem süresi (W) ve eşzamanlı yük altında WATCH yeniden-deneme sayısı.
 * İkisi de bugüne dek YALNIZ lokal probe ile biliniyordu (prod W dolaylı 5–12 ms).
 * Bu alanlar operatör loguna yazılır (oyuncu telemetrisi değil, istemciye gitmez):
 *   lfa.tap.out → procMs (işleme), lagMs (cihaz→varış; >1000 = replay vuruşu)
 *   lfa.tap.tx  → attempts (yeniden-deneme), txMs
 *
 * MUTASYON: `procMs` alanı silinir ⇒ T1 🔴 · `lfa.tap.tx` logu silinir ⇒ T2 🔴.
 */
import fs from 'fs';
import path from 'path';

const oku = (p: string) =>
  fs.readFileSync(path.join(__dirname, '../../src/features/lfa', p), 'utf8').replace(/\/\/.*$/gm, '');

describe('20.39 — tap ölçüm alanları operatör logunda', () => {
  it('🔴 T1 lfa.tap.out procMs + lagMs taşır', () => {
    const s = oku('lfa.socket.ts');
    const i = s.indexOf("logger.info('lfa.tap.out'");
    expect(i).toBeGreaterThan(0);
    const blok = s.slice(i, s.indexOf('});', i));
    expect(blok).toContain('procMs: Date.now() - serverNow');
    expect(blok).toContain('lagMs');
    expect(s).toContain('const lagMs = serverNow - clientTs;');
  });

  it('🔴 T2 lfa.tap.tx attempts + txMs taşır (başarılı EXEC sonrası)', () => {
    const s = oku('lfa.redis.ts');
    const i = s.indexOf('logger.info("lfa.tap.tx"');
    expect(i).toBeGreaterThan(0);
    const satir = s.slice(i, s.indexOf(';', i));
    expect(satir).toContain('attempts: attempt + 1');
    expect(satir).toContain('txMs: Date.now() - nowMs');
    // EXEC'ten SONRA, return'den ÖNCE (başarısız denemeleri saymasın)
    const exec = s.indexOf('const results = await multi.exec();');
    const ret = s.indexOf('return {', i);
    expect(exec).toBeGreaterThan(0);
    expect(i).toBeGreaterThan(exec);
    expect(ret).toBeGreaterThan(i);
  });
});
