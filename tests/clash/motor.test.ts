/**
 * CLASH MOTORU — M4 (2026-08-27)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ ÜÇ İDDİA ════════════════════════════════════
 *
 * 1. 🔴 **SIRALAMA SATIN ALINAMAZ.** Kart gücü sahiplikten/tier'dan/ödemeden
 *    HİÇ etkilenmez. Bu, oyunun kendi kanonu (`lfa.redis.ts scoreBN += 1n`)
 *    ve rekabetçi bir modda pay-to-win'in tek yapısal panzehiri.
 *
 * 2. 🔴 **SUNUCU OTORİTER.** Motor sonucu kendi hesaplar. Legacy
 *    `completeFightArena` kazananı İSTEMCİDEN alıyordu (audit CRITICAL) —
 *    bu motorda öyle bir giriş YOK.
 *
 * 3. 🔴 **DETERMİNİZM.** Aynı tohum aynı dağıtımı verir; `Math.random` yok.
 *    Bir maç yeniden üretilebilir olmalı ki itiraza hesap gösterilebilsin.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  CLASH_HAVUZ,
  CLASH_TUR_SAYISI,
  CLASH_ALAN_SAYISI,
  CLASH_ALAN_KAPASITE,
  CLASH_ALANLAR,
  CLASH_AZAMI_KATLAMA,
  turEnerjisi,
  alanAcikMi,
  destesiniKar,
  eldekiler,
  elBoyutu,
  hamleleriDogrula,
  alanlariCoz,
  macıCoz,
  bahis,
  kartBul,
  type ClashOynanmis,
} from '../../src/features/clash/clash.engine';

const oyna = (turn: number, cardKey: string, slot: number): ClashOynanmis => ({
  turn,
  cardKey,
  slot,
});

describe('clash motoru — adalet · otorite · determinizm', () => {
  it('🔴 VAKUM: havuz ve sabitler makul aralıkta', () => {
    expect(CLASH_HAVUZ.length).toBeGreaterThanOrEqual(12);
    expect(CLASH_TUR_SAYISI).toBe(6);
    expect(CLASH_ALAN_SAYISI).toBe(3);
    expect(CLASH_ALANLAR).toEqual(['BTC', 'ETH', 'SOL']);
    // Anahtarlar benzersiz — mükerrer anahtar `kartBul`u sessizce yanıltırdı.
    expect(new Set(CLASH_HAVUZ.map(k => k.key)).size).toBe(CLASH_HAVUZ.length);
  });

  it('🔴 SIRALAMA SATIN ALINAMAZ — güç sahiplikten/ödemeden ETKİLENMEZ', () => {
    // Davranışsal yarısı: kartın gücü YALNIZ anahtarına bağlı. Aynı anahtar,
    // kim oynarsa oynasın, aynı gücü verir.
    // ⚠ DÜZ KART (2026-08-27): sayı ham TABAN gücü olsun — yetenekli bir kart
    // konsaydı `3` beklentisi sessizce "taban + bonus" ölçerdi.
    const a = [oyna(1, 'clash.card.focus', 0)];
    const b = [oyna(1, 'clash.card.focus', 0)];
    expect(alanlariCoz(a, b)[0]).toMatchObject({ aPower: 3, bPower: 3, kazanan: null });

    // 🔴 VE SİMETRİ YETENEKLİ KARTTA DA GEÇERLİ: yetenek bir SAHİPLİK değil
    // TAHTA okumasıdır — aynı tahtada iki taraf aynı bonusu alır.
    const ya = [oyna(1, 'clash.card.tap', 0)];
    const yb = [oyna(1, 'clash.card.tap', 0)];
    const ys = alanlariCoz(ya, yb)[0];
    expect(ys.aPower).toBe(ys.bPower);
    expect(ys.kazanan).toBeNull();

    // 🔴 Kaynak çivisi: motorda item/tier/seviye/satın alma OKUYAN hiçbir
    // sembol olamaz. Davranış testi bunu göremez — biri `power * tierMul`
    // eklerse yukarıdaki test yine simetrik kalırdı (İKİ taraf da çarpılır).
    const govde = fs.readFileSync(
      path.join(__dirname, '../../src/features/clash/clash.engine.ts'),
      'utf8',
    );
    // Yorum bloklarını AT — kural yorumda anılıyor, kodda anılmamalı
    // ([[feedback_yokluk_iddiasi]]: yorumun kodu taklidi bir yokluk şeklidir).
    const kod = govde.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const yasak of [
      'userItem',
      'UserItem',
      'origin',
      'tier',
      'Tier',
      'level',
      'purchase',
      'Purchase',
      'subscription',
      'vip',
      'VIP',
      'gold',
      'Gold',
    ]) {
      expect(kod).not.toContain(yasak);
    }
  });

  it('🔴 İKİ OYUNCU AYNI HAVUZDAN ÇEKER — farklı SIRAYLA', () => {
    const A = destesiniKar('tohum-1', 'A');
    const B = destesiniKar('tohum-1', 'B');
    // Aynı kart KÜMESİ — biri daha iyi kartlara sahip olamaz.
    expect([...A.map(k => k.key)].sort()).toEqual([...B.map(k => k.key)].sort());
    // Farklı SIRA — yoksa maç tamamen simetrik olur ve çekiliş bir değişken
    // olmaktan çıkar.
    expect(A.map(k => k.key)).not.toEqual(B.map(k => k.key));
  });

  it('🔴 DETERMİNİSTİK — aynı tohum aynı dağıtım, `Math.random` YOK', () => {
    expect(destesiniKar('x', 'A').map(k => k.key)).toEqual(
      destesiniKar('x', 'A').map(k => k.key),
    );
    expect(destesiniKar('x', 'A').map(k => k.key)).not.toEqual(
      destesiniKar('y', 'A').map(k => k.key),
    );
    const govde = fs.readFileSync(
      path.join(__dirname, '../../src/features/clash/clash.engine.ts'),
      'utf8',
    );
    const kod = govde.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(kod).not.toContain('Math.random');
    expect(kod).not.toContain('Date.now');
  });

  it('🔴 ENERJİ = TUR · EL her tur BİR büyür', () => {
    for (let t = 1; t <= CLASH_TUR_SAYISI; t++) expect(turEnerjisi(t)).toBe(t);
    expect(elBoyutu(1)).toBe(3);
    expect(elBoyutu(2)).toBe(4);
    expect(elBoyutu(6)).toBe(8);
    // El havuzu AŞAMAZ.
    expect(elBoyutu(99)).toBe(CLASH_HAVUZ.length);
  });

  it('🔴 ALANLAR SIRAYLA AÇILIR — 3. alan 3. turdan önce oynanamaz', () => {
    expect(alanAcikMi(0, 1)).toBe(true);
    expect(alanAcikMi(1, 1)).toBe(false);
    expect(alanAcikMi(1, 2)).toBe(true);
    expect(alanAcikMi(2, 2)).toBe(false);
    expect(alanAcikMi(2, 3)).toBe(true);

    const elde = eldekiler('t', 'A', 1);
    const sonuc = hamleleriDogrula({
      tur: 1,
      hamleler: [{ cardKey: elde[0].key, slot: 2 }],
      elde,
      oncekiler: [],
    });
    expect(sonuc).toMatchObject({ ok: false, kod: 'CLASH_LOCATION_LOCKED' });
  });

  it('🔴 ENERJİ BÜTÇESİ AŞILAMAZ', () => {
    const elde = eldekiler('t', 'A', 6);
    // 1. turda 1 enerji var; maliyeti 2+ olan bir kart oynanamaz.
    const pahali = elde.find(k => k.cost > 1);
    expect(pahali).toBeDefined();
    expect(
      hamleleriDogrula({ tur: 1, hamleler: [{ cardKey: pahali!.key, slot: 0 }], elde, oncekiler: [] }),
    ).toMatchObject({ ok: false, kod: 'CLASH_NOT_ENOUGH_ENERGY' });
  });

  it('🔴 ELDE OLMAYAN KART OYNANAMAZ — yoksa hep en güçlüsü oynanırdı', () => {
    const elde = eldekiler('t', 'A', 1);
    const disarda = CLASH_HAVUZ.find(k => !elde.some(e => e.key === k.key));
    expect(disarda).toBeDefined();
    expect(
      hamleleriDogrula({ tur: 1, hamleler: [{ cardKey: disarda!.key, slot: 0 }], elde, oncekiler: [] }),
    ).toMatchObject({ ok: false, kod: 'CLASH_NOT_IN_HAND' });
  });

  it('🔴 AYNI KART İKİ KEZ OYNANAMAZ — aynı turda da, sonraki turda da', () => {
    const elde = eldekiler('t', 'A', 3);
    const ucuz = elde.filter(k => k.cost === 1);
    if (ucuz.length) {
      expect(
        hamleleriDogrula({
          tur: 3,
          hamleler: [
            { cardKey: ucuz[0].key, slot: 0 },
            { cardKey: ucuz[0].key, slot: 1 },
          ],
          elde,
          oncekiler: [],
        }),
      ).toMatchObject({ ok: false, kod: 'CLASH_CARD_ALREADY_PLAYED' });

      expect(
        hamleleriDogrula({
          tur: 3,
          hamleler: [{ cardKey: ucuz[0].key, slot: 0 }],
          elde,
          oncekiler: [oyna(1, ucuz[0].key, 0)],
        }),
      ).toMatchObject({ ok: false, kod: 'CLASH_CARD_ALREADY_PLAYED' });
    }
  });

  it('🔴 ALAN KAPASİTESİ — bir alana 4\'ten fazla kart konamaz', () => {
    const elde = eldekiler('t', 'A', 6);
    const oncekiler = Array.from({ length: CLASH_ALAN_KAPASITE }, (_, i) =>
      oyna(i + 1, `dolgu-${i}`, 0),
    );
    const ucuz = elde.find(k => k.cost <= 6)!;
    expect(
      hamleleriDogrula({ tur: 6, hamleler: [{ cardKey: ucuz.key, slot: 0 }], elde, oncekiler }),
    ).toMatchObject({ ok: false, kod: 'CLASH_LOCATION_FULL' });
  });

  it('🔴 BİLİNMEYEN KART · GEÇERSİZ ALAN · GEÇERSİZ TUR ayrı kodlarla reddedilir', () => {
    const elde = eldekiler('t', 'A', 2);
    expect(
      hamleleriDogrula({ tur: 2, hamleler: [{ cardKey: 'yok', slot: 0 }], elde, oncekiler: [] }),
    ).toMatchObject({ kod: 'CLASH_UNKNOWN_CARD' });
    expect(
      hamleleriDogrula({ tur: 2, hamleler: [{ cardKey: elde[0].key, slot: 9 }], elde, oncekiler: [] }),
    ).toMatchObject({ kod: 'CLASH_BAD_SLOT' });
    expect(hamleleriDogrula({ tur: 0, hamleler: [], elde, oncekiler: [] })).toMatchObject({
      kod: 'CLASH_BAD_TURN',
    });
    expect(
      hamleleriDogrula({ tur: CLASH_TUR_SAYISI + 1, hamleler: [], elde, oncekiler: [] }),
    ).toMatchObject({ kod: 'CLASH_BAD_TURN' });
  });

  it('🔴 ÜÇ ALANIN İKİSİNİ ALAN KAZANIR', () => {
    // ⚠ YALNIZ DÜZ KARTLAR (2026-08-27): bu testin konusu ÇOĞUNLUK kuralı.
    // Yetenekli kart koyulursa test iki şeyi birden ölçer ve kırıldığında
    // hangisinin bozulduğu ayırt edilemez. `focus`/`strike` düz, `tap`/`parry`
    // artık yetenekli — bu yüzden karşı taraf `streak`/`temper` ile kuruldu.
    const a = [oyna(1, 'clash.card.streak', 0), oyna(2, 'clash.card.temper', 1)]; // 7 · 9
    const b = [oyna(1, 'clash.card.focus', 0), oyna(2, 'clash.card.strike', 1)]; //  3 · 5
    const s = macıCoz(a, b);
    expect(s.aAlan).toBe(2);
    expect(s.bAlan).toBe(0);
    expect(s.kazanan).toBe('A');
  });

  it('🔴 EŞİT ALAN KİMSEYE YAZILMAZ — "önce oynayan kazanır" avantajı doğmaz', () => {
    const a = [oyna(1, 'clash.card.tap', 0)];
    const b = [oyna(1, 'clash.card.tap', 0)];
    expect(alanlariCoz(a, b)[0].kazanan).toBeNull();
  });

  it('🔴 ALAN SAYISI EŞİTSE TOPLAM GÜÇ AYIRIR · O DA EŞİTSE BERABERE', () => {
    // 1-1 alan, A'nın toplam gücü daha yüksek.
    const a = [oyna(1, 'clash.card.unbroken', 0), oyna(2, 'clash.card.tap', 1)]; // 13 · 2
    const b = [oyna(1, 'clash.card.focus', 0), oyna(2, 'clash.card.strike', 1)]; //  3 · 5
    const s = macıCoz(a, b);
    expect(s.aAlan).toBe(1);
    expect(s.bAlan).toBe(1);
    expect(s.kazanan).toBe('A');

    // Tam simetri ⇒ BERABERE. Berabereyi bir tarafa vermek bahsi haksız kılardı.
    const t = macıCoz([oyna(1, 'clash.card.tap', 0)], [oyna(1, 'clash.card.tap', 0)]);
    expect(t.kazanan).toBeNull();
  });

  it('🔴 BAHİS İKİYE KATLANIR VE TAVANI VAR — sınırsız bahis yok', () => {
    expect(bahis(0)).toBe(1);
    expect(bahis(1)).toBe(2);
    expect(bahis(2)).toBe(4);
    // Tavan: sınırsız katlama, bir maçı sıralamanın tamamını yakabilir hâle
    // getirirdi — acı HAK EDİLMİŞ olmalı, yıkıcı değil.
    expect(bahis(CLASH_AZAMI_KATLAMA + 5)).toBe(bahis(CLASH_AZAMI_KATLAMA));
    // Negatif/kesirli girdi tabana düşer, patlamaz.
    expect(bahis(-3)).toBe(1);
    expect(bahis(1.9)).toBe(2);
  });

  it('🔴 GÜÇ EĞRİSİ TEK KURALDA — power ≈ cost × 2 (±1)', () => {
    // Eğri yazılı olmasaydı yeni kart eklendiğinde denge sessizce kayardı.
    for (const k of CLASH_HAVUZ) {
      expect(k.cost).toBeGreaterThanOrEqual(1);
      expect(k.cost).toBeLessThanOrEqual(CLASH_TUR_SAYISI);
      expect(Math.abs(k.power - k.cost * 2)).toBeLessThanOrEqual(1);
    }
    // Ve `kartBul` gerçekten buluyor (vakum: boş liste her şeyi geçirir).
    expect(kartBul(CLASH_HAVUZ[0].key)).toEqual(CLASH_HAVUZ[0]);
    expect(kartBul('yok')).toBeUndefined();
  });

  it('🔴 GEÇERLİ BİR TUR GERÇEKTEN GEÇER — nöbet yanlış suçlamıyor', () => {
    // Yalnız RED eden bir doğrulayıcı, her şeyi reddederek de "yeşil" görünür.
    const elde = eldekiler('t', 'A', 2);
    const ucuz = elde.find(k => k.cost <= 2);
    expect(ucuz).toBeDefined();
    expect(
      hamleleriDogrula({ tur: 2, hamleler: [{ cardKey: ucuz!.key, slot: 0 }], elde, oncekiler: [] }),
    ).toEqual({ ok: true });
    // Boş tur da geçerli — oyuncu pas geçebilir.
    expect(hamleleriDogrula({ tur: 1, hamleler: [], elde, oncekiler: [] })).toEqual({ ok: true });
  });
});
