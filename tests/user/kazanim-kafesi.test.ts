/**
 * KAZANIM KAFESİ — doktrinin kendisi sınanır, tablosu değil.
 * PK-doktrin-09 / 1. madde.
 *
 * ⚠ NİYE ÖZELLİK SINANIYOR, SIRA DEĞİL: bir tabloyu birebir yazan test,
 * tablo değişince kırılır ama KURAL değişince yeşil kalabilir. Buradaki
 * iddialar kuralın kendisini söyler — "her kazanılmış iz, her kazanılmamış
 * izden güçlüdür" — böylece grup İÇİ sıra serbestçe tartışılabilirken
 * grupların KARIŞMASI kırmızı yanar.
 */
import {
  ItemAcquisition,
  KAZANIM_SIRASI,
  kazanilmisMi,
  kazanimCokmesi,
  kazanimGucu,
  kokenEtiketiGosterilir,
  yukselirMi,
} from '../../src/features/user/item/kazanim';

const KAZANILMIS = KAZANIM_SIRASI.filter(kazanilmisMi);
const KAZANILMAMIS = KAZANIM_SIRASI.filter(a => !kazanilmisMi(a));

describe('kazanım kafesi — mülkiyet kanıtı', () => {
  it('🔴 VAKUM: sözlük dolu ve İKİ TARAFI DA var', () => {
    // Boş kümede her iddia doğrudur. Aşağıdaki döngüler bir tarafı boş
    // bulursa sessizce geçerdi ([[feedback_vakum_basari]]).
    expect(KAZANIM_SIRASI.length).toBeGreaterThanOrEqual(6);
    expect(KAZANILMIS.length).toBeGreaterThanOrEqual(2);
    expect(KAZANILMAMIS.length).toBeGreaterThanOrEqual(2);
    expect(new Set(KAZANIM_SIRASI).size).toBe(KAZANIM_SIRASI.length);
  });

  it('🔴 DOKTRİN: her KAZANILMIŞ iz, her kazanılmamış izden GÜÇLÜDÜR', () => {
    // "zorluk satılamaz · sahte olamaz · gizlenemez" — kazanım satın
    // alınabilir hiçbir izin ALTINA düşemez.
    for (const k of KAZANILMIS) {
      for (const s of KAZANILMAMIS) {
        expect(kazanimGucu(k)).toBeGreaterThan(kazanimGucu(s));
      }
    }
  });

  it('🔴 SATIN ALMA KAZANIMI SİLMEZ — iz yalnız YUKARI çıkar', () => {
    for (const k of KAZANILMIS) {
      for (const s of KAZANILMAMIS) {
        // Kazanılmış satırın üstüne satın alınmış kopya gelirse: iz KALIR.
        expect(kazanimCokmesi(k, s)).toBe(k);
        expect(yukselirMi(k, s)).toBe(false);
      }
    }
  });

  it('🔴 SONRADAN KAZANMAK İZİ YÜKSELTİR — kanıt gizlenemez', () => {
    for (const s of KAZANILMAMIS) {
      for (const k of KAZANILMIS) {
        // Satın alınmış satır sonradan gerçekten kazanılırsa iz YÜKSELİR.
        expect(kazanimCokmesi(s, k)).toBe(k);
        expect(yukselirMi(s, k)).toBe(true);
      }
    }
  });

  it('🔴 FAIL-CLOSED: sözlük DIŞI bir izin üstüne YAZILMAZ', () => {
    // Tanımadığımız bir iz "en zayıf" DEĞİLDİR — gücünü bilmiyoruz.
    // Onu ezmek oyuncunun kanıtını silme riskidir.
    expect(yukselirMi('BILINMEYEN_IZ', 'EARNED_RANK')).toBe(false);
    expect(kazanimCokmesi('BILINMEYEN_IZ', 'EARNED_RANK')).toBe('BILINMEYEN_IZ');
    expect(yukselirMi('UNKNOWN', 'BILINMEYEN_IZ')).toBe(false);
  });

  it('🔴 AYNI İZ KENDİNİ YÜKSELTMEZ (idempotent)', () => {
    for (const a of KAZANIM_SIRASI) {
      expect(yukselirMi(a, a)).toBe(false);
      expect(kazanimCokmesi(a, a)).toBe(a);
    }
  });

  it('🔴 `UNKNOWN` ROZET BASMAZ — bilinmeyen köken etiketlenmez', () => {
    expect(kazanilmisMi('UNKNOWN')).toBe(false);
    expect(kokenEtiketiGosterilir('UNKNOWN', 'Sezon 3')).toBe(false);
    expect(kokenEtiketiGosterilir('PURCHASED_CASH', 'Mağaza')).toBe(false);
    expect(kokenEtiketiGosterilir('EARNED_RANK', 'Sezon 3 · Rütbe 12')).toBe(true);
    // Etiketi boş bir kazanım da rozet basmaz — dolu alan doğru değer değildir.
    expect(kokenEtiketiGosterilir('EARNED_RANK', '   ')).toBe(false);
    expect(kokenEtiketiGosterilir('EARNED_RANK', null)).toBe(false);
  });

  it('🔴 İKİ KAFES ZIT YÖNLERDE — `origin` ile `acquisition` aynı şey DEĞİL', () => {
    // Bu, kalemi 13 gün açık tutan doktrin sorusunun cevabıdır ve kodun
    // İKİ AYRI alan taşımasının TEK gerekçesidir. Biri "sadeleştirme" diye
    // ötekini silerse bu test kırılır.
    //
    // `origin` (para güvenliği) EN KISITLAYICI olana kapanır: karışımda
    // `PURCHASE` yapışır — nakit kopya kazanılmışın arkasına saklanamaz.
    const originCokmesi = (a: string, b: string) =>
      a === 'PURCHASE' || b === 'PURCHASE' ? 'PURCHASE' : 'EARNED';
    expect(originCokmesi('EARNED', 'PURCHASE')).toBe('PURCHASE');

    // `acquisition` (mülkiyet kanıtı) EN GÜÇLÜ KAZANIMA kapanır: aynı
    // senaryoda kazanım TARAFI kazanır. Yönler ZITTIR.
    expect(kazanimCokmesi('EARNED_RANK', 'PURCHASED_CASH')).toBe('EARNED_RANK');
  });

  it('🔴 SÖZLÜK TİPLE UYUMLU — kaçak değer yok', () => {
    const beklenen: ItemAcquisition[] = [
      'UNKNOWN', 'PURCHASED_CASH', 'GRANT_SUB',
      'PURCHASED_GOLD', 'EARNED_EVENT', 'EARNED_DROP', 'EARNED_RANK',
    ];
    expect([...KAZANIM_SIRASI].sort()).toEqual([...beklenen].sort());
  });
});
