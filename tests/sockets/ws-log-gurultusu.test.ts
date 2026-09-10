/**
 * WS LOG GÜRÜLTÜSÜ — fiyat tiki başına INFO satırı YASAK (2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * Prod ölçümü (salt-okur, pm2 out log): 18 dakikada 11.654 satırın 11.292'si
 * (%97) üç `pcs:update` satırıydı ("WS Redis pcs:update received",
 * "no client for <uid>", "ws not open for <uid>") — saniyede ~10. Aynı
 * pencerede 6 HTTP satırı vardı ama görünmez oldu; bir tur boyunca "prod
 * logları istek yolu taşımıyor" diye YANLIŞ okundu (motor kalemi). Aracın
 * BAŞARISIZLIĞI başarısıyla aynı şekle sahipti: log VAR, okunamıyordu.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  G1 `wssOnline.ts` içinde `pcs:update` metni taşıyan hiçbir log çağrısı
 *     `logger.info`/`warn` DEĞİLDİR (debug serbest: prod LOG_LEVEL=info; `error`
 *     yalnız parse hatası içindir — nadir ve gerçek, tik başına değil).
 *  G2 VAKUM: `pcs:update` log çağrısı en az 5 (satırlar silinmemiş, seviye düşmüş).
 *  G3 HTTP istek logu (`loggerMiddleware`) app.ts'te MOUNT edilmiş kalır —
 *     gürültüyü kısarken sinyali de kısmak aynı yanlışın tersidir.
 */
import fs from 'fs';
import path from 'path';

const WSS = path.resolve(process.cwd(), 'src/sockets/wssOnline.ts');
const APP = path.resolve(process.cwd(), 'src/app.ts');

function yorumsuz(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('WS log gürültüsü — pcs:update satırları info değil', () => {
  const kod = yorumsuz(fs.readFileSync(WSS, 'utf8'));
  const cagrilar = [...kod.matchAll(/logger\.(info|warn|error|debug)\(([^\n]*pcs:update[^\n]*)\)/g)];

  it('G2 VAKUM: pcs:update log çağrısı en az 5', () => {
    expect(cagrilar.length).toBeGreaterThanOrEqual(5);
  });

  it('G1 hiçbiri info/warn değil (tik başına satır yok)', () => {
    const yuksek = cagrilar.filter(m => m[1] === 'info' || m[1] === 'warn').map(m => m[0].slice(0, 80));
    expect(yuksek).toEqual([]);
  });

  it('G3 HTTP istek logu mount edilmiş kalır', () => {
    const app = yorumsuz(fs.readFileSync(APP, 'utf8'));
    expect(app).toMatch(/app\.use\(loggerMiddleware\)/);
  });
});
