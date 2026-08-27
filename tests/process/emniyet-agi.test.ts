/**
 * SÜREÇ EMNİYET AĞI (2026-08-27)
 *
 * ═══ 🔴 ÖLÇÜLEN AÇIK ════════════════════════════════════════════════════
 * `src/`de `unhandledRejection` yakalayıcısı YOKTU (0 isabet) ve prod
 * **Node 20** koşuyor — orada varsayılan `--unhandled-rejections=throw`,
 * yani yakalanmayan tek bir reddi SÜRECİ SONLANDIRIR.
 *
 * Depoda **61 ateşle-unut çağrı** var. Dördü tek tek ölçüldü ve kendi
 * `try/catch`leri VAR — ama 61'in hepsi için garanti yok ve yenisi her gün
 * eklenebilir. Bir ARKA PLAN telemetri yazımının hatası, canlı sürecin
 * BÜTÜN WebSocket bağlantılarını koparırdı: fiyat akışı · LFA oturumları ·
 * sohbet. Ve kimse *"telemetri yüzünden düştük"* demezdi — yalnız pm2'nin
 * `restart_time`ı bir artardı. SESSİZ KAYIP.
 *
 * ⚠ BU BİR MASKELEME DEĞİL: yakalanan her şey tam gerekçesi ve YIĞIN İZİYLE
 * loglanır. Susturulan tek şey ÖLÜM ([[feedback_vakum_basari]]).
 */
import {
  emniyetAginiKur,
  hataOzeti,
  type EmniyetKapilari,
} from '../../src/features/../core/process/safety-net';

function sahteKapilar() {
  const dinleyiciler = new Map<string, (...a: unknown[]) => void>();
  const loglar: Array<{ mesaj: string; meta: Record<string, unknown> }> = [];
  const cikislar: number[] = [];
  const kapilar: EmniyetKapilari = {
    on: (olay, d) => { dinleyiciler.set(olay, d); },
    cik: kod => { cikislar.push(kod); },
    hata: (mesaj, meta) => { loglar.push({ mesaj, meta }); },
  };
  return { kapilar, dinleyiciler, loglar, cikislar };
}

describe('süreç emniyet ağı', () => {
  it('🔴 VAKUM: iki olay da dinleniyor', () => {
    const { kapilar, dinleyiciler } = sahteKapilar();
    emniyetAginiKur(kapilar);
    expect(dinleyiciler.has('unhandledRejection')).toBe(true);
    expect(dinleyiciler.has('uncaughtException')).toBe(true);
  });

  it('🔴 YAKALANMAYAN REDDİ SÜRECİ ÖLDÜRMEZ — ama SESSİZ de kalmaz', () => {
    const { kapilar, dinleyiciler, loglar, cikislar } = sahteKapilar();
    emniyetAginiKur(kapilar);
    dinleyiciler.get('unhandledRejection')!(new Error('telemetri düştü'));
    // Süreç AYAKTA.
    expect(cikislar).toEqual([]);
    // Ve olay GÖRÜNÜR.
    expect(loglar).toHaveLength(1);
    expect(loglar[0].mesaj).toBe('process.unhandledRejection');
    expect(loglar[0].meta.mesaj).toBe('telemetri düştü');
  });

  it('🔴 YIĞIN İZİ KAYBOLMAZ — `String(err)` onu yutardı', () => {
    const { kapilar, dinleyiciler, loglar } = sahteKapilar();
    emniyetAginiKur(kapilar);
    dinleyiciler.get('unhandledRejection')!(new Error('x'));
    expect(typeof loglar[0].meta.yigin).toBe('string');
    expect(String(loglar[0].meta.yigin)).toContain('Error');
  });

  it('🔴 SENKRON İSTİSNA FARKLI — loglanır VE ÇIKILIR', () => {
    // Bir söz reddi yerel bir işin başarısızlığıdır; süreç sağlıklıdır.
    // Yakalanmamış senkron istisna ise durumu BELİRSİZ bırakır — bozuk bir
    // süreci ayakta tutmak, düşmesinden kötüdür.
    const { kapilar, dinleyiciler, loglar, cikislar } = sahteKapilar();
    emniyetAginiKur(kapilar);
    dinleyiciler.get('uncaughtException')!(new Error('bozuk durum'));
    expect(cikislar).toEqual([1]);
    expect(loglar[0].mesaj).toBe('process.uncaughtException');
  });

  it('🔴 ERROR OLMAYAN REDDİ DE ANLAŞILIR — `undefined` bile', () => {
    expect(hataOzeti('düz metin').mesaj).toBe('düz metin');
    expect(hataOzeti(undefined).mesaj).toBe('undefined');
    expect(hataOzeti({ a: 1 }).mesaj).toBe('[object Object]');
  });

  it('🔴 server.ts AĞI EN ÖNCE KURAR — bootstrap`tan sonra kurmak geç kalırdı', () => {
    const kaynak = require('fs').readFileSync(
      require('path').resolve(__dirname, '../../src/server.ts'),
      'utf8',
    ) as string;
    const agIndex = kaynak.indexOf('emniyetAginiKur()');
    const bootIndex = kaynak.indexOf('bootstrap()');
    expect(agIndex).toBeGreaterThan(-1);
    expect(agIndex).toBeLessThan(bootIndex);
  });
});
