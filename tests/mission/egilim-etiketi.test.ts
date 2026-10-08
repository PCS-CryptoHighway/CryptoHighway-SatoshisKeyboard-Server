/**
 * Signal bildirimi eğilim sözü oyuncunun dilinde (2026-10-08). Kaynak notu
 * `src/features/mission/egilim-etiketi.ts`. Saf test: DB ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { egilimEtiketi } from '../../src/features/mission/egilim-etiketi';
import { renderString } from '../../src/features/notification/render-string';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';

const SIGNAL = ['signal_created', 'signal_updated', 'signal_executed'];

describe('Signal eğilim sözü', () => {
  it('bilinen değerler iki dilde, veri değeri EN tarafta aynen', () => {
    expect(egilimEtiketi('UPTREND')).toEqual({ 'tr-TR': 'YÜKSELİŞ', 'en-US': 'UPTREND' });
    expect(egilimEtiketi('BULLISH')).toEqual({ 'tr-TR': 'BOĞA', 'en-US': 'BULLISH' });
    expect(egilimEtiketi(null)).toEqual({ 'tr-TR': 'YOK', 'en-US': 'N/A' });
    expect(egilimEtiketi('CHOPPY')).toEqual({ 'tr-TR': 'CHOPPY', 'en-US': 'CHOPPY' });
  });

  it.each(SIGNAL)('%s: TR gövde TR söz, EN gövde veri değeri', (anahtar) => {
    const sablon = NOTIFICATION_TEMPLATES.find((t: { key: string }) => t.key === anahtar)!;
    const tr = sablon.variants.find((v: { locale: string }) => v.locale === 'tr-TR')!;
    const en = sablon.variants.find((v: { locale: string }) => v.locale === 'en-US')!;
    const veri = { marketTrend: egilimEtiketi('UPTREND') };
    expect(renderString(tr.body, veri, 'tr-TR')).toContain('YÜKSELİŞ');
    expect(renderString(tr.body, veri, 'tr-TR')).not.toContain('UPTREND');
    expect(renderString(en.body, veri, 'en-US')).toContain('UPTREND');
  });

  it('mission.service üç Signal bildiriminde eğilimi yerel haritasıyla yollar', () => {
    const src = readFileSync(join(__dirname, '../../src/features/mission/mission.service.ts'), 'utf-8');
    const ham = src.match(/marketTrend:\s*(result|signal)\.marketTrend\s*\?\?\s*'N\/A'/g) ?? [];
    expect(ham).toEqual([]);
    expect((src.match(/marketTrend:\s*egilimEtiketi\(/g) ?? []).length).toBe(3);
  });
});
