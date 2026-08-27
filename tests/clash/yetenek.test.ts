/**
 * CLASH KART YETENEKLERİ — M4c (2026-08-27)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ DÖRT İDDİA ═══════════════════════════════════
 *
 * 1. 🔴 **SIRASIZLIK (komütatiflik).** Yetenekler TABAN TAHTAYI okur, birbirinin
 *    DEĞİŞTİRDİĞİ gücü değil. Aksi hâlde sonuç değerlendirme SIRASINA bağlanır
 *    ve "önce hesaplanan kazanır" gibi GÖRÜNMEZ bir avantaj doğar — motorun
 *    kendi eşitlik kuralının (`eşitliği bir tarafa vermek…`) tam yasakladığı şey.
 *
 * 2. 🔴 **BEDEL.** Yetenek bedava değil: yetenekli kart, aynı maliyetteki
 *    kardeşinden BİR EKSİK güçle doğar. Bu bir HAVUZ invariantıdır; ilk
 *    yazımım bunu ihlal edip DOMİNANT kart üretmişti (mevcut bir test yakaladı).
 *
 * 3. 🔴 **TAVAN.** Hiçbir yetenek `CLASH_YETENEK_TAVANI`ndan fazla veremez —
 *    türü ne olursa olsun, tahta ne kadar kalabalık olursa olsun.
 *
 * 4. 🔴 **SAHİPLİKTEN GELMEZ.** Yetenek kartın kendisine aittir; aynı tahtada
 *    iki oyuncu aynı bonusu alır. (Motor testindeki simetri çivisinin kardeşi.)
 */
import {
  CLASH_HAVUZ,
  CLASH_TUR_SAYISI,
  CLASH_ALAN_KAPASITE,
  CLASH_YETENEK_TAVANI,
  alanlariCoz,
  yetenekBonusu,
  kartBul,
  type ClashOynanmis,
} from '../../src/features/clash/clash.engine';

const oyna = (turn: number, cardKey: string, slot = 0): ClashOynanmis => ({
  turn,
  cardKey,
  slot,
});
const guc = (a: ClashOynanmis[], b: ClashOynanmis[] = []) => alanlariCoz(a, b)[0].aPower;
const taban = (key: string) => kartBul(key)!.power;

describe('clash kart yetenekleri', () => {
  // ═══ VAKUM TESTİ — ÖNCE BU ═══════════════════════════════════════════
  // Boş küme hüküm veremez: yetenek GERÇEKTEN uygulanıyor mu? Bu iddia
  // olmadan aşağıdaki her "koşul tutmadı" testi, hiç çalışmayan bir kodu
  // da yeşille geçerdi.
  it('🔴 VAKUM: yetenek GERÇEKTEN güce ekleniyor (tap yalnızken tabanın üstünde)', () => {
    expect(guc([oyna(1, 'clash.card.tap')])).toBeGreaterThan(taban('clash.card.tap'));
    expect(guc([oyna(1, 'clash.card.tap')])).toBe(taban('clash.card.tap') + CLASH_YETENEK_TAVANI);
  });

  it('🔴 BEDEL: her maliyet basamağında yetenekli kart, düz kardeşinden BİR EKSİK', () => {
    const basamaklar = new Map<number, typeof CLASH_HAVUZ>();
    for (const k of CLASH_HAVUZ) {
      basamaklar.set(k.cost, [...(basamaklar.get(k.cost) ?? []), k]);
    }
    expect(basamaklar.size).toBeGreaterThan(0);
    for (const [cost, kartlar] of basamaklar) {
      const yetenekli = kartlar.filter(k => k.yetenek);
      const duz = kartlar.filter(k => !k.yetenek);
      // Her basamak gerçek bir SEÇİM sunmalı: garanti mi, koşullu mu.
      expect({ cost, y: yetenekli.length, d: duz.length }).toEqual({ cost, y: 1, d: 1 });
      expect(yetenekli[0].power).toBe(duz[0].power - 1);
    }
  });

  it('🔴 TAVAN: hiçbir yetenek tavandan fazla veremez — havuz VE fonksiyon', () => {
    for (const k of CLASH_HAVUZ) {
      if (k.yetenek) expect(k.yetenek.deger).toBeLessThanOrEqual(CLASH_YETENEK_TAVANI);
    }
    // ⚠ Havuz invariantı TEK BAŞINA yetmez: bugün hiçbir kart tavanı aşmıyor,
    // yani kırpmayı sökmek havuza karşı GÖRÜNMEZ olurdu. Fonksiyon doğrudan
    // ölçülür — yarın deger:9 bir kart eklenirse kırpma orada durmalı.
    expect(yetenekBonusu({ tur: 'yalniz', deger: 9 }, 1, 0, 1)).toBe(CLASH_YETENEK_TAVANI);
    expect(yetenekBonusu({ tur: 'yigin', deger: 9 }, 3, 0, 1)).toBe(CLASH_YETENEK_TAVANI);
    expect(yetenekBonusu({ tur: 'direnc', deger: 9 }, 1, 3, 1)).toBe(CLASH_YETENEK_TAVANI);
    expect(yetenekBonusu({ tur: 'sonSoz', deger: 9 }, 1, 0, CLASH_TUR_SAYISI)).toBe(
      CLASH_YETENEK_TAVANI,
    );
    // Yeteneksiz kart hiçbir şey almaz — `?? 0` yolu da ölçülür.
    expect(yetenekBonusu(undefined, 1, 0, CLASH_TUR_SAYISI)).toBe(0);
  });

  // ═══ HER TÜRÜN KENDİ KOŞULU ══════════════════════════════════════════
  it('🔴 yalniz: alanda TEK kartsa +bonus, yanına biri gelince DÜŞER', () => {
    const yalnizken = guc([oyna(1, 'clash.card.tap')]);
    const kalabalikken = guc([oyna(1, 'clash.card.tap'), oyna(2, 'clash.card.focus')]);
    expect(yalnizken).toBe(taban('clash.card.tap') + CLASH_YETENEK_TAVANI);
    // Bonus gitti: toplam artık iki kartın SAF tabanı.
    expect(kalabalikken).toBe(taban('clash.card.tap') + taban('clash.card.focus'));
  });

  it('🔴 yigin: yalnızken bonus YOK, yanına biri gelince gelir (yalniz’ın simetriği)', () => {
    const tek = guc([oyna(1, 'clash.card.combo')]);
    const iki = guc([oyna(1, 'clash.card.combo'), oyna(2, 'clash.card.focus')]);
    expect(tek).toBe(taban('clash.card.combo'));
    expect(iki).toBe(taban('clash.card.combo') + taban('clash.card.focus') + CLASH_YETENEK_TAVANI);
  });

  it('🔴 yigin ÇARPMAZ: alan dolduğunda bile bonus tavanı aşmaz', () => {
    const dolu = [
      oyna(1, 'clash.card.combo'),
      oyna(2, 'clash.card.focus'),
      oyna(3, 'clash.card.strike'),
      oyna(4, 'clash.card.streak'),
    ];
    expect(dolu).toHaveLength(CLASH_ALAN_KAPASITE);
    const safToplam = dolu.reduce((t, o) => t + taban(o.cardKey), 0);
    expect(guc(dolu)).toBe(safToplam + CLASH_YETENEK_TAVANI);
  });

  it('🔴 sonSoz: yalnız SON turda oynandıysa', () => {
    const erken = guc([oyna(1, 'clash.card.omegatsu')]);
    const son = guc([oyna(CLASH_TUR_SAYISI, 'clash.card.omegatsu')]);
    expect(erken).toBe(taban('clash.card.omegatsu'));
    expect(son).toBe(taban('clash.card.omegatsu') + CLASH_YETENEK_TAVANI);
  });

  it('🔴 direnc: yalnız rakip bu alanda DAHA ÇOK kart taşıyorsa', () => {
    const esit = guc([oyna(1, 'clash.card.parry')], [oyna(1, 'clash.card.focus')]);
    const azinlikta = guc(
      [oyna(1, 'clash.card.parry')],
      [oyna(1, 'clash.card.focus'), oyna(2, 'clash.card.strike')],
    );
    expect(esit).toBe(taban('clash.card.parry'));
    expect(azinlikta).toBe(taban('clash.card.parry') + CLASH_YETENEK_TAVANI);
  });

  // ═══ EN AĞIR ÇİVİ: SIRASIZLIK ════════════════════════════════════════
  it('🔴 KOMÜTATİF: A ile B takas edilince sonuç TAM AYNA — her kart, her tahta', () => {
    // Kapsamlı tarama: havuzun her kartı × rakibin her kartı × iki tur.
    for (const ka of CLASH_HAVUZ) {
      for (const kb of CLASH_HAVUZ) {
        for (const tur of [1, CLASH_TUR_SAYISI]) {
          // Asimetrik tahta: A tek kart, B iki kart — `direnc` tetiklensin.
          const a = [oyna(tur, ka.key)];
          const b = [oyna(tur, kb.key), oyna(tur, 'clash.card.focus')];

          const duz = alanlariCoz(a, b)[0];
          const ters = alanlariCoz(b, a)[0];

          expect({ g: ters.bPower, r: ters.aPower }).toEqual({ g: duz.aPower, r: duz.bPower });
          const beklenen =
            duz.kazanan === null ? null : duz.kazanan === 'A' ? 'B' : 'A';
          expect(ters.kazanan).toBe(beklenen);
        }
      }
    }
  });

  it('🔴 SAHİPLİKTEN GELMEZ: aynı tahtada iki taraf aynı bonusu alır', () => {
    for (const k of CLASH_HAVUZ.filter(x => x.yetenek)) {
      const s = alanlariCoz([oyna(CLASH_TUR_SAYISI, k.key)], [oyna(CLASH_TUR_SAYISI, k.key)])[0];
      expect(s.aPower).toBe(s.bPower);
      expect(s.kazanan).toBeNull();
    }
  });

  it('🔴 BİLGİ SIZMAZ: yetenek yalnız KENDİ alanını okur, komşu alan etkilemez', () => {
    const yalniz = alanlariCoz([oyna(1, 'clash.card.tap', 0)], [])[0].aPower;
    const komsuDolu = alanlariCoz(
      [oyna(1, 'clash.card.tap', 0), oyna(2, 'clash.card.focus', 1)],
      [oyna(1, 'clash.card.streak', 1)],
    )[0].aPower;
    expect(komsuDolu).toBe(yalniz);
  });
});
