/**
 * CLASH ALAN ETKİLERİ — M4d (2026-08-27)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ BEŞ İDDİA ════════════════════════════════════
 *
 * 1. 🔴 **TOHUMDAN DOĞAR.** Aynı tohum aynı alanları verir; `Math.random` yok.
 *    Bir maç yeniden üretilebilir olmalı ki itiraza hesap gösterilebilsin.
 * 2. 🔴 **AYRI AKIŞ.** Alan akışı deste akışından bağımsız — aynı akıştan
 *    türeseydi "kötü el + kötü alan" aynı tohumda sistematik birlikte gelirdi.
 * 3. 🔴 **TABAN BOZULMAZ.** Etki geçirilmeyen her çağrı bit-birebir eski
 *    sonucu üretir; yeni mekanik eski davranışı sessizce değiştirmez.
 * 4. 🔴 **SIRASIZ + SİMETRİK.** A↔B takasında sonuç tam ayna; aynı tahtada
 *    iki taraf aynı bonusu alır.
 * 5. 🔴 **TAVAN.** Kart başına alan bonusu `CLASH_ALAN_ETKI_TAVANI`ı aşamaz.
 */
import {
  CLASH_ALAN_SAYISI,
  CLASH_ALAN_KAPASITE,
  CLASH_ALAN_ETKILERI,
  CLASH_ALAN_ETKI_TAVANI,
  CLASH_TUR_SAYISI,
  CLASH_HAVUZ,
  alanEtkileri,
  CLASH_TOHUM,
  alanEtkiBonusu,
  alanlariCoz,
  macıCoz,
  destesiniKar,
  kartBul,
  type ClashAlanEtkisi,
  type ClashOynanmis,
} from '../../src/features/clash/clash.engine';

const oyna = (turn: number, cardKey: string, slot = 0): ClashOynanmis => ({
  turn,
  cardKey,
  slot,
});
const guc = (a: ClashOynanmis[], etki: ClashAlanEtkisi, b: ClashOynanmis[] = []) =>
  alanlariCoz(a, b, [etki])[0].aPower;
const taban = (key: string) => kartBul(key)!.power;
const safToplam = (l: ClashOynanmis[]) => l.reduce((t, o) => t + taban(o.cardKey), 0);

describe('clash alan etkileri', () => {
  // ═══ VAKUM ÖNCE — boş küme hüküm veremez ═════════════════════════════
  it('🔴 VAKUM: dağıtım GERÇEKTEN alan üretiyor ve etki GERÇEKTEN güce giriyor', () => {
    const alanlar = alanEtkileri('tohum-vakum');
    expect(alanlar).toHaveLength(CLASH_ALAN_SAYISI);
    for (const e of alanlar) expect(CLASH_ALAN_ETKILERI).toContain(e);

    // `agirlik` maliyeti 4+ karta +2 verir — taban gücün ÜSTÜNDE bir sayı çıkmalı.
    const agir = guc([oyna(1, 'clash.card.forge')], 'agirlik');
    expect(agir).toBeGreaterThan(taban('clash.card.forge'));
  });

  it('🔴 TOHUMDAN: aynı tohum aynı alanları verir, farklı tohum dağılır', () => {
    expect(alanEtkileri('t1')).toEqual(alanEtkileri('t1'));
    const gorulen = new Set<string>();
    for (let i = 0; i < 300; i++) gorulen.add(alanEtkileri(`t-${i}`).join('|'));
    // Sabit dönen bir fonksiyon burada 1 üretirdi.
    expect(gorulen.size).toBeGreaterThan(10);
  });

  it('🔴 TEKRARSIZ: bir maçta aynı etki iki alanda çıkamaz', () => {
    for (let i = 0; i < 300; i++) {
      const a = alanEtkileri(`tekrar-${i}`);
      expect(new Set(a).size).toBe(CLASH_ALAN_SAYISI);
    }
  });

  it('🔴 AYRI AKIŞ: alan akışı deste akışıyla ASLA aynı anahtardan doğmaz', () => {
    // ⚠ BU TEST BİR KEZ YALANCI ÇIKTI. İlk yazımı istatistikti ("ilk kart ↔ ilk
    // alan çeşitli mi") ve akışları BİRLEŞTİREN mutasyon YEŞİL geçti — çünkü o
    // çeşitlilik akışlar aynı olsa da doğuyordu (deste 11, alan 4 çekim tüketir).
    // İddia yapısal olduğu için ölçüm de yapısal olmalı.
    for (let i = 0; i < 50; i++) {
      const t = `ayrik-${i}`;
      expect(CLASH_TOHUM.alan(t)).not.toBe(CLASH_TOHUM.deste(t, 'A'));
      expect(CLASH_TOHUM.alan(t)).not.toBe(CLASH_TOHUM.deste(t, 'B'));
    }
    // Ve iki oyuncunun destesi de birbirinden ayrı akıştan gelir.
    expect(CLASH_TOHUM.deste('t', 'A')).not.toBe(CLASH_TOHUM.deste('t', 'B'));
    expect(destesiniKar('t', 'A').map(k => k.key)).not.toEqual(
      destesiniKar('t', 'B').map(k => k.key),
    );
  });

  // ═══ TABAN BOZULMAZ ══════════════════════════════════════════════════
  it('🔴 TABAN: etki geçirilmezse sonuç `bos` ile BİT-BİREBİR aynı', () => {
    const a = [oyna(1, 'clash.card.tap', 0), oyna(2, 'clash.card.forge', 1)];
    const b = [oyna(1, 'clash.card.focus', 0), oyna(CLASH_TUR_SAYISI, 'clash.card.mugetsu', 1)];
    expect(alanlariCoz(a, b)).toEqual(alanlariCoz(a, b, ['bos', 'bos', 'bos']));
    expect(macıCoz(a, b)).toEqual(macıCoz(a, b, ['bos', 'bos', 'bos']));
  });

  // ═══ HER ETKİNİN KENDİ KOŞULU ════════════════════════════════════════
  it('🔴 bos: hiçbir şey eklemez', () => {
    const l = [oyna(CLASH_TUR_SAYISI, 'clash.card.mugetsu')];
    expect(guc(l, 'bos')).toBe(safToplam(l)); // mugetsu yalnız, direnc tetiklenmez
  });

  it('🔴 sessizlik: KART YETENEKLERİ çalışmaz — ama taban güç dokunulmaz', () => {
    const tap = [oyna(1, 'clash.card.tap')]; // yalniz → normalde +2
    expect(guc(tap, 'bos')).toBe(taban('clash.card.tap') + 2);
    expect(guc(tap, 'sessizlik')).toBe(taban('clash.card.tap'));
    // Yeteneksiz kart sessizlikten etkilenmez.
    const focus = [oyna(1, 'clash.card.focus')];
    expect(guc(focus, 'sessizlik')).toBe(guc(focus, 'bos'));
  });

  it('🔴 kalabalik: 3+ kartta her karta +1, 2 kartta hiç', () => {
    const iki = [oyna(1, 'clash.card.focus'), oyna(2, 'clash.card.strike')];
    const uc = [...iki, oyna(3, 'clash.card.streak')];
    expect(guc(iki, 'kalabalik')).toBe(safToplam(iki));
    expect(guc(uc, 'kalabalik')).toBe(safToplam(uc) + 3);
  });

  it('🔴 sonSaat: yalnız SON turda oynanan kart +2', () => {
    expect(guc([oyna(1, 'clash.card.focus')], 'sonSaat')).toBe(taban('clash.card.focus'));
    expect(guc([oyna(CLASH_TUR_SAYISI, 'clash.card.focus')], 'sonSaat')).toBe(
      taban('clash.card.focus') + 2,
    );
  });

  it('🔴 agirlik: maliyeti 4+ olan karta +2, ucuz karta hiç', () => {
    expect(guc([oyna(1, 'clash.card.focus')], 'agirlik')).toBe(taban('clash.card.focus'));
    expect(guc([oyna(1, 'clash.card.temper')], 'agirlik')).toBe(taban('clash.card.temper') + 2);
  });

  // ═══ TAVAN ═══════════════════════════════════════════════════════════
  it('🔴 TAVAN: hiçbir etki, hiçbir kartta, hiçbir tahtada tavanı aşamaz', () => {
    for (const etki of CLASH_ALAN_ETKILERI) {
      for (const kart of CLASH_HAVUZ) {
        for (let sayi = 1; sayi <= CLASH_ALAN_KAPASITE; sayi++) {
          for (let tur = 1; tur <= CLASH_TUR_SAYISI; tur++) {
            const b = alanEtkiBonusu(etki, kart, sayi, tur);
            expect(b).toBeGreaterThanOrEqual(0);
            expect(b).toBeLessThanOrEqual(CLASH_ALAN_ETKI_TAVANI);
          }
        }
      }
    }
    expect(alanEtkiBonusu('agirlik', undefined, 1, 1)).toBe(0);
  });

  // ═══ EN AĞIR ÇİVİ ════════════════════════════════════════════════════
  it('🔴 KOMÜTATİF: etkiler altında da A↔B takası TAM AYNA', () => {
    for (const etki of CLASH_ALAN_ETKILERI) {
      for (const ka of CLASH_HAVUZ) {
        for (const tur of [1, CLASH_TUR_SAYISI]) {
          const a = [oyna(tur, ka.key)];
          const b = [
            oyna(tur, 'clash.card.parry'),
            oyna(tur, 'clash.card.focus'),
            oyna(tur, 'clash.card.forge'),
          ];
          const duz = alanlariCoz(a, b, [etki])[0];
          const ters = alanlariCoz(b, a, [etki])[0];
          expect({ g: ters.bPower, r: ters.aPower }).toEqual({ g: duz.aPower, r: duz.bPower });
          expect(ters.kazanan).toBe(
            duz.kazanan === null ? null : duz.kazanan === 'A' ? 'B' : 'A',
          );
        }
      }
    }
  });

  it('🔴 SİMETRİK: aynı tahtada iki taraf aynı bonusu alır — etki satın alınamaz', () => {
    for (const etki of CLASH_ALAN_ETKILERI) {
      for (const kart of CLASH_HAVUZ) {
        const l = [oyna(CLASH_TUR_SAYISI, kart.key)];
        const s = alanlariCoz(l, [...l], [etki])[0];
        expect({ etki, k: kart.key, a: s.aPower }).toEqual({ etki, k: kart.key, a: s.bPower });
        expect(s.kazanan).toBeNull();
      }
    }
  });

  it('🔴 ALAN KENDİ SLOTUNU OKUR: komşu alanın etkisi buraya sızmaz', () => {
    // ⚠ DÜZ KART: `forge` cost-4'ün YETENEKLİ yarısı (`yalniz`) — onunla
    // yazsaydım sayı "alan etkisi + kart yeteneği" olurdu ve bu test iki şeyi
    // birden ölçerdi. `temper` aynı maliyette, düz.
    const a = [oyna(1, 'clash.card.temper', 0), oyna(2, 'clash.card.temper', 1)];
    const s = alanlariCoz(a, [], ['bos', 'agirlik', 'bos']);
    expect(s[0].aPower).toBe(taban('clash.card.temper')); // bos ⇒ saf taban
    expect(s[1].aPower).toBe(taban('clash.card.temper') + 2); // agirlik ⇒ +2
  });
});
