/**
 * F25.13 — ŞABLON DEĞİŞKENİ CİHAZIN DİLİNDE ÇÖZÜLÜR (2026-09-04).
 *
 * `notification.service` teslimi cihaz başına üretirken `device.locale`
 * elindeydi ama doldurucu onu kullanmıyordu: `{{period}}` gönderici hangi
 * dilde doldurduysa o dilde basılıyordu. Artık değer bir yerel haritası
 * olabilir ve merdiven şablon varyantlarıyla AYNIDIR
 * (`template.service.ts resolveVariant`): birebir → aynı dil → en → ilk.
 *
 * NE ÇİVİLER:
 *  ① Dize değer OLDUĞU GİBİ (mevcut tüm çağıranlar bozulmaz).
 *  ② Harita: tr-TR birebir · tr-CY aynı dil · de-DE → en · hiçbiri → ilk.
 *  ③ Push yükü (`dataJson`) NESNE değil çözülmüş DİZE taşır.
 *  ④ Bilinmeyen anahtar boş kalır (eski davranış korunur).
 *  ⑤ Servis doldurucuyu YERELLE çağırır — yapısal çivi (mutasyon: locale'i
 *     düşürürsen kırmızı).
 */
import fs from 'fs';
import path from 'path';
import { renderString, veriyiDuzlestir, yereleGoreCoz } from '../../src/features/notification/render-string';

const PERIOD = { 'tr-TR': 'GÜNLÜK', 'en-US': 'DAILY' };

describe('F25.13 · yereleGoreCoz', () => {
  it('dize olduğu gibi', () => {
    expect(yereleGoreCoz('APS Master', 'tr-TR')).toBe('APS Master');
  });
  it('🔴 birebir — tr-TR Türkçe', () => {
    expect(yereleGoreCoz(PERIOD, 'tr-TR')).toBe('GÜNLÜK');
  });
  it('🔴 aynı dil farklı bölge — tr-CY ve tr Türkçe', () => {
    expect(yereleGoreCoz(PERIOD, 'tr-CY')).toBe('GÜNLÜK');
    expect(yereleGoreCoz(PERIOD, 'tr')).toBe('GÜNLÜK');
    expect(yereleGoreCoz(PERIOD, 'tr_TR')).toBe('GÜNLÜK');
  });
  it('🔴 bilinmeyen dil — İngilizceye düşer', () => {
    expect(yereleGoreCoz(PERIOD, 'de-DE')).toBe('DAILY');
    expect(yereleGoreCoz(PERIOD, 'en-GB')).toBe('DAILY');
  });
  it('İngilizce de yoksa ilk değer; boş harita/null boş dize', () => {
    expect(yereleGoreCoz({ 'fr-FR': 'QUOTIDIEN' }, 'de-DE')).toBe('QUOTIDIEN');
    expect(yereleGoreCoz({}, 'tr-TR')).toBe('');
    expect(yereleGoreCoz(null, 'tr-TR')).toBe('');
    expect(yereleGoreCoz(undefined, 'tr-TR')).toBe('');
  });
});

describe('F25.13 · renderString', () => {
  const TR = '🏆 {{period}} · {{rank}}. SIRA';
  const EN = '🏆 {{period}} · RANK {{rank}}';
  const data = { period: PERIOD, rank: '1' };

  it('🔴 TR şablon + TR cihaz → "🏆 GÜNLÜK · 1. SIRA"', () => {
    expect(renderString(TR, data, 'tr-TR')).toBe('🏆 GÜNLÜK · 1. SIRA');
  });
  it('🔴 EN şablon + EN cihaz → "🏆 DAILY · RANK 1"', () => {
    expect(renderString(EN, data, 'en-US')).toBe('🏆 DAILY · RANK 1');
  });
  it('🔴 KUSURUN KENDİSİ GERİ GELMEZ: TR cihazda İngilizce dönem yok', () => {
    expect(renderString(TR, data, 'tr-TR')).not.toContain('DAILY');
  });
  it('bilinmeyen anahtar boş kalır (eski davranış)', () => {
    expect(renderString('a {{yok}} b', {}, 'tr-TR')).toBe('a  b');
  });
});

describe('F25.13 · veriyiDuzlestir — push yükü düz kalır', () => {
  it('🔴 nesne değil dize', () => {
    const d = veriyiDuzlestir({ period: PERIOD, rank: '1' }, 'tr-TR');
    expect(d).toEqual({ period: 'GÜNLÜK', rank: '1' });
    for (const v of Object.values(d)) expect(typeof v).toBe('string');
  });
});

describe('F25.13 · servis doldurucuyu YERELLE çağırır (yapısal çivi)', () => {
  const SRC = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/notification/notification.service.ts'),
    'utf-8',
  );
  it('🔴 cihaz döngüsünde `renderString(…, device.locale)` ve `veriyiDuzlestir(data, device.locale)`', () => {
    expect(SRC).toMatch(/renderString\(titleRaw,\s*data,\s*device\.locale\)/);
    expect(SRC).toMatch(/renderString\(bodyRaw,\s*data,\s*device\.locale\)/);
    expect(SRC).toMatch(/veriyiDuzlestir\(data,\s*device\.locale\)/);
  });
  it('🔴 cihazsız dalda da yerelle', () => {
    expect(SRC).toMatch(/renderString\(titleRaw,\s*data,\s*defaultLocale\)/);
    expect(SRC).toMatch(/veriyiDuzlestir\(data,\s*defaultLocale\)/);
  });
  it('🔒 yerel-kör eski doldurucu geri gelmez', () => {
    expect(SRC).not.toMatch(/renderString\((titleRaw|bodyRaw),\s*data\)/);
    expect(SRC).not.toMatch(/\.\.\.data\s*\}/);
  });
});
