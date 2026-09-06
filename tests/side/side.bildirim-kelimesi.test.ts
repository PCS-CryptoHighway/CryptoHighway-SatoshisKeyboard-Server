import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DeploymentSide } from '@prisma/client';
import {
  directionTitle,
  wireSide,
  DB_TO_DIRECTION,
} from '../../src/features/leverage/sanitize-side';

/**
 * 🔴 BİLDİRİM KELİMESİ — kart ile bildirim AYNI ŞEYİ SÖYLER (20.16, 2026-09-06).
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * İki kaldıraç bildirimi oyuncuya YÖNÜN TERSİNİ söylüyordu:
 *   · `trade_order_filled`   → `legacyWireSideTitle(ATTACK)` = "Long"
 *   · `trade_position_opened`→ `remapSideForClient(...).side` = "LONG" (ham tel)
 * Sahadaki uygulama ise kartı `direction`dan yazıyor (iOS `SideFormatter`,
 * `055ce1d2`, 2026-04-28) ve donuk `side`ı çözerken "LONG"u **SHORT** sayıyor.
 * ⇒ Bir ATTACK emrinde kart "Short", bildirim "Long" diyordu. Para doğru,
 * KELİME yanlıştı — ve yanlış olan, oyuncunun tek okuduğu şeydi.
 *
 * ⚠ TEL ALANI (`side`) DONUK KALIR. Bu dosya COPY'yi çiviler; `side`ın
 * donukluğunu `side.no-broken-window.test.ts` çiviler. İkisi ayrı yasadır.
 */

const OKU = (p: string) =>
  readFileSync(resolve(__dirname, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    .join('\n');

const WORKER = '../../src/workers/deployment.worker.ts';
const SERVICE = '../../src/features/leverage/deployment/deployment.service.ts';

describe('bildirim kelimesi doğru yönden gelir', () => {
  it('🔴 VAKUM: yön tablosu gerçekten dolu (boşsa aşağısı "0 = 0" olurdu)', () => {
    expect(DB_TO_DIRECTION).toEqual({ ATTACK: 'SHORT', REINFORCE: 'LONG' });
  });

  it('ATTACK → "Short" · REINFORCE → "Long"', () => {
    expect(directionTitle(DeploymentSide.ATTACK)).toBe('Short');
    expect(directionTitle(DeploymentSide.REINFORCE)).toBe('Long');
  });

  it('🔴 KELİME, TEL ALANIYLA ÇELİŞİR — ve bu DOĞRUDUR', () => {
    // Tel alanı donuk (ATTACK → "LONG"); kelime doğru (ATTACK → "Short").
    // İkisinin AYNI olması, kusurun geri gelmesi demektir.
    expect(wireSide(DeploymentSide.ATTACK)).toBe('LONG');
    expect(directionTitle(DeploymentSide.ATTACK)).toBe('Short');
    expect(String(wireSide(DeploymentSide.ATTACK)).toLowerCase()).not.toBe(
      String(directionTitle(DeploymentSide.ATTACK)).toLowerCase(),
    );
  });

  it('çözülemeyen değere UYDURMA kelime basılmaz', () => {
    expect(directionTitle('WHATEVER')).toBeUndefined();
    expect(directionTitle(null)).toBeUndefined();
  });

  it('ikinci bir eşleme tablosu YOK — kelime `DB_TO_DIRECTION`dan türer', () => {
    const src = OKU('../../src/features/leverage/sanitize-side.ts');
    const govdeBas = src.indexOf('export const directionTitle');
    expect(govdeBas).toBeGreaterThan(-1);
    const govde = src.slice(govdeBas, govdeBas + 400);
    // Kelimeler `directionOf` üzerinden gelir; ATTACK/REINFORCE literali
    // burada GEÇMEZ (geçseydi ikinci bir tablo doğmuş olurdu).
    expect(govde).toContain('directionOf');
    expect(/ATTACK|REINFORCE/.test(govde)).toBe(false);
  });
});

describe('🔴 İKİ BİLDİRİM YOLU DA LEGACY KELİME BASMAZ (yapısal)', () => {
  const YOLLAR: Array<[string, string]> = [
    ['trade_order_filled', WORKER],
    ['trade_position_opened', SERVICE],
  ];

  it.each(YOLLAR)('%s: `directionTitle` kullanır', (anahtar, yol) => {
    const src = OKU(yol);
    // VAKUM: dosya gerçekten bu bildirimi atıyor mu.
    expect(src).toContain(anahtar);
    expect(src).toContain('directionTitle(');
  });

  it.each(YOLLAR)('%s: legacy kelime üreticisi ÇAĞRILMAZ', (_anahtar, yol) => {
    const src = OKU(yol);
    expect(src).not.toContain('legacyWireSideTitle');
    // `remapSideForClient(...).side` bir TEL değeridir ("LONG"); bildirim
    // verisine girerse ham tel kelimesi oyuncuya gider — ikizin ta kendisi.
    expect(/side:\s*remapSideForClient\([^)]*\)\.side/.test(src)).toBe(false);
  });

  it('🔴 çözülemeyen yön SESSİZ DÜŞMEZ — iki yol da loglar', () => {
    for (const [, yol] of YOLLAR) {
      expect(OKU(yol)).toContain("'notification.unresolved_direction'");
    }
  });

  it('legacy copy üreticisi ARTIK YOK — yeniden doğarsa yakalanır', () => {
    const src = OKU('../../src/features/leverage/sanitize-side.ts');
    expect(src).not.toContain('export const legacyWireSideTitle');
  });
});
