/**
 * KAYNAK ETİKETİ — Apple IP bloğu → `src=apple` (2026-09-05, HAT ⑮ · K1'')
 * MUTASYON: 139.178.128.0/17 bloğu listeden silinir ⇒ T1 kırmızı; maske hesabı
 * bozulur (`>>> 0` kalkar) ⇒ T1/T2 kırmızı; ipv6-mapped ön eki kaldırılır ⇒ T3 kırmızı.
 */
import { kaynakEtiketi } from '../../src/features/ui-log/kaynak-etiketi';

describe('kaynakEtiketi — Apple blokları', () => {
  it('🔴 T1 ölçülen blok 139.178.128.0/17 → apple; komşu 139.178.0.0 → değil', () => {
    expect(kaynakEtiketi('139.178.128.1')).toBe('apple');
    expect(kaynakEtiketi('139.178.255.254')).toBe('apple');
    expect(kaynakEtiketi('139.178.127.255')).toBeUndefined();
    expect(kaynakEtiketi('139.179.0.1')).toBeUndefined();
  });
  it('🔴 T2 17.0.0.0/8 → apple; 16.255.255.255 ve 18.0.0.0 → değil', () => {
    expect(kaynakEtiketi('17.0.0.1')).toBe('apple');
    expect(kaynakEtiketi('17.255.255.255')).toBe('apple');
    expect(kaynakEtiketi('16.255.255.255')).toBeUndefined();
    expect(kaynakEtiketi('18.0.0.0')).toBeUndefined();
  });
  it('🔴 T3 ipv6-mapped (::ffff:) ve boş/geçersiz girdi', () => {
    expect(kaynakEtiketi('::ffff:139.178.130.9')).toBe('apple');
    expect(kaynakEtiketi('::ffff:88.230.1.1')).toBeUndefined();
    expect(kaynakEtiketi('')).toBeUndefined();
    expect(kaynakEtiketi(undefined)).toBeUndefined();
    expect(kaynakEtiketi('999.1.1.1')).toBeUndefined();
    expect(kaynakEtiketi('2a02:1:2::3')).toBeUndefined();
  });
});
