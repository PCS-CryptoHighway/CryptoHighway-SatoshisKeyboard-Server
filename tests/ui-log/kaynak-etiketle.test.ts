/**
 * INGEST DAMGASI — huni satırı Apple bloğundan geliyorsa `meta.src='apple'` (2026-09-05, HAT ⑮ · K1'')
 * MUTASYON: `kaynakEtiketle` çağrısı `meta`ya döndürülür ⇒ T1 kırmızı; `event` şartı kalkar ⇒ T3 kırmızı.
 */
import { kaynakEtiketle } from '../../src/features/ui-log/ui-log.service';

describe('kaynakEtiketle', () => {
  it('🔴 T1 Apple IP + huni satırı → src=apple; diğer alanlar korunur', () => {
    const m = kaynakEtiketle({ event: 'app_launch', install_id: 'X', dbg: '0' }, '139.178.130.9') as Record<string, unknown>;
    expect(m.src).toBe('apple');
    expect(m.install_id).toBe('X');
  });
  it('🔴 T2 Apple dışı IP → meta DOKUNULMAZ (src yok)', () => {
    const giris = { event: 'app_launch', install_id: 'X' };
    const m = kaynakEtiketle(giris, '88.230.1.1');
    expect(m).toBe(giris);
  });
  it('🔴 T3 huni dışı satır (event yok) Apple IP\'den gelse de damgalanmaz; meta obje değilse aynen', () => {
    const giris = { stack: 'x' };
    expect(kaynakEtiketle(giris, '17.1.1.1')).toBe(giris);
    expect(kaynakEtiketle(undefined, '17.1.1.1')).toBeUndefined();
    expect(kaynakEtiketle('metin', '17.1.1.1')).toBe('metin');
  });
});
