/**
 * §1.6 · DAĞITIM HÜKMÜ — "kapı açık" ile "kapıdan girilebilir" ayrı iki soru.
 *
 * ÖLÇÜM (2026-09-09): halka açık link ZATEN açıktı (`CryptoTesters`, tavansız,
 * 10 geçerli build). Plan onu "kaçırdığımız en büyük hamle" sanıyordu; gerçek
 * kusur başkaydı — hamle YAPILMIŞ ama HİÇBİR DEFTERE YAZILMAMIŞTI, ve
 * TestFlight build'leri 90 günde dolduğu için kapı bir gün SESSİZCE ölebilir.
 *
 * Bu süit o sessiz ölümü sınar. Ağa dokunmaz: hüküm SAF bir fonksiyondur,
 * çünkü ağa bağlı bir kural sınanmayan bir kuraldır.
 */
import { dagitimHukmu, type BetaGrubu } from '../../src/features/app/dagitim-hukmu';

const grup = (o: Partial<BetaGrubu> = {}): BetaGrubu => ({
  name: 'CryptoTesters',
  isInternalGroup: false,
  publicLinkEnabled: true,
  gecerliBuild: 10,
  ...o,
});

describe('§1.6 · dağıtım hükmü', () => {
  it('AÇIK + geçerli build ⇒ girilebilir (bugünkü prod hâli)', () => {
    const h = dagitimHukmu([
      grup({ name: 'uzayzihin@gmail.com', isInternalGroup: true, publicLinkEnabled: false }),
      grup(),
    ]);
    expect(h.durum).toBe('ACIK_VE_GIRILEBILIR');
    expect(h.cikis).toBe(0);
  });

  it('🔴 AÇIK ama build SÜRESİ DOLMUŞ ⇒ boş kapı, çıkış 1', () => {
    const h = dagitimHukmu([grup({ gecerliBuild: 0 })]);
    expect(h.durum).toBe('ACIK_AMA_GIRILEMEZ');
    expect(h.cikis).toBe(1);
    // Mesaj SEBEBİ anlatmalı — "kapalı" demek yetmez, oyuncunun ne göreceği yazılır.
    expect(h.neden).toContain('90');
    expect(h.neden).toContain('BOŞ KAPIYA');
  });

  it('halka açık link hiç YOKSA ⇒ kapalı, çıkış 1', () => {
    const h = dagitimHukmu([grup({ publicLinkEnabled: false })]);
    expect(h.durum).toBe('KAPALI');
    expect(h.cikis).toBe(1);
  });

  it('🔴 İÇ grup halka açık link SAYILMAZ — dış test başka bir şeydir', () => {
    const h = dagitimHukmu([
      grup({ isInternalGroup: true, publicLinkEnabled: true, gecerliBuild: 10 }),
    ]);
    expect(h.durum).toBe('KAPALI');
  });

  it('🔴 ÖLÇÜLEMEDİ ≠ KAPALI — null ayrı hüküm alır', () => {
    const h = dagitimHukmu(null);
    expect(h.durum).toBe('OLCULEMEDI');
    expect(h.cikis).toBe(1);
    expect(h.neden).toContain('bakamamak');
  });

  it('🔴 VAKUM: hiç grup yokken "girilebilir" DENMEZ', () => {
    const h = dagitimHukmu([]);
    expect(h.durum).toBe('KAPALI');
    expect(h.cikis).toBe(1);
  });

  it('BİRDEN ÇOK açık grubun BİRİ ölüyse hüküm KIRMIZI — en zayıf halka', () => {
    const h = dagitimHukmu([
      grup({ name: 'A', gecerliBuild: 4 }),
      grup({ name: 'B', gecerliBuild: 0 }),
    ]);
    expect(h.durum).toBe('ACIK_AMA_GIRILEMEZ');
    expect(h.neden).toContain('B');
    expect(h.neden).not.toContain('A ·');
  });
});
