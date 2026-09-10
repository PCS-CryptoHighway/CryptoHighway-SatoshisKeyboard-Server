/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KULLANIM YALDIZI NÖBETİ — dokuz yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/kullanim-yaldizi/kullanim-yaldizi.icerik.ts`
 * bildirimini çivileler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1  KANALSIZ İÇERİK YOK      her parça kapalı sözlükten bir kanal taşır
 *                                   VE o kanal CANLI: tanım rolü + çağrı rolü +
 *                                   çağrının Omegatsu faz bloğunun İÇİNDE
 *                                   olması + BAYRAKSIZLIK (pozitif kontrollü)
 *  YASA-2  KAZANILAN ≠ SATIN ALINAN token kümeleri KESİŞMEZ; ustalık ekseni
 *                                   brandGold, sahiplik ekseni NÖTR
 *  YASA-3  EŞİK METİNDE YALAN       metindeki sayı = sunucudaki GILD_THRESHOLD
 *          SÖYLEMEZ                 (kaynak metinden okunur, elle yazılmaz)
 *  YASA-4  USTALIK STAT VERMEZ      gildedAt|masteryCount LFA ve leaderboard
 *                                   ağaçlarında SIFIR — pozitif kontrollü
 *  YASA-5  İKİ EKSEN İKİ AD         kullanım unvanı ≠ sahiplik unvanı;
 *                                   kullanım yazıtı ≠ sahiplik yazıtı; tekil
 *  YASA-6  SATIN ALINAMAZ           satılmaz/sıfırlanmaz/devredilmez, itemCode
 *                                   yok, ücretli raylarda geçmez; ve PARÇANIN
 *                                   satılabildiği AÇIKÇA itiraf edilir
 *  YASA-7  SAHTE ACİLİYET YOK       geri sayım · zar dili · sakinleştirme
 *  YASA-8  HAREKET BÜTÇESİZ         CANLI hareket RDL yolundan geçer, Reduce
 *          EKLENMEZ                 Motion hâli + yaşam döngüsü yazılıdır;
 *                                   PARK sebepsiz olmaz; doğrudan
 *                                   withAnimation(...) YASAK
 *  YASA-9  KAPSAM TİPTİR            15 kod seed'den TÜRETİLİR; elle liste yok
 *
 * ═══ NEDEN DB YOK ══════════════════════════════════════════════════════════
 * Bu dosya prisma/redis İMPORT ETMEZ. Sunucu eşiği bile KAYNAK METNİNDEN
 * okunur — `identity-mastery.service.ts` prisma'yı import ediyor ve onu test
 * içinde yüklemek, mutasyonu "DB yok" gürültüsünün altında saklardı
 * ([[feedback_vakum_basari]]). Emsal: `tests/lfa/lfa-freeze.test.ts`.
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): YASA-1
 *   "sembol dosyada geçiyor mu" DEMEZ. TANIM rolünü ayrı, ÇAĞRI rolünü ayrı
 *   sayar, çağrının KONUMUNU ölçer ve yorumları AYIKLAR
 *   ([[feedback_yorum_kodu_taklit_eder]]).
 *
 * 🔴 BU TEST KIRILIRSA YAPILACAK ŞEY TESTİ GÜNCELLEMEK DEĞİLDİR. Kırmızı,
 * içerik bildirimi ile sunucu gerçeğinin AYRIŞTIĞINI söyler.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  AILE,
  BAYRAK_SOZLUGU,
  ESIK_METNI,
  HAREKET,
  HAT_UNVANLARI,
  KANALLAR,
  KANAL_KANITI,
  KAPSAM,
  KARDES_TICKLER,
  KAZANIM_TOKENLARI,
  MANTRA,
  METINLER,
  SATIS,
  SATIN_ALIM_TOKENLARI,
  SAYAC_GRAMERI,
  STAT_SIZINTI_TARAMASI,
  UCRETLI_RAYLAR,
  UX_KAPILARI,
  YASAK_ACILIYET,
  YASAK_ANIMASYON_API,
  YASAK_SAKINLESTIRME,
  YASAK_STAT,
  YASAK_ZAR,
  YAZITLAR,
} from '../../src/content/kullanim-yaldizi/kullanim-yaldizi.icerik';

const KOK = path.resolve(__dirname, '../..');
const BILDIRIM = 'src/content/kullanim-yaldizi/kullanim-yaldizi.icerik.ts';

const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

/**
 * Yorumları söker. Kusuru ANLATAN yorum kusurun metnini ALINTILAR; metin
 * nöbetleri önce yorumu ayıklamazsa kendi belgelerini kanıt sanar.
 */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map(s => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** Bir dizin ağacındaki .ts/.json dosyalarını toplar. */
function dosyalar(kokGoreli: string): string[] {
  const mutlak = path.join(KOK, kokGoreli);
  if (!fs.existsSync(mutlak)) return [];
  const cikti: string[] = [];
  const yuru = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) yuru(p);
      else if (/\.(ts|json)$/.test(e.name)) cikti.push(p);
    }
  };
  yuru(mutlak);
  return cikti;
}

/** Oyuncunun GÖRDÜĞÜ her metin — yasak sözlük taramaları bunları görür. */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const y of YAZITLAR) {
    cikti.push(y.kullanimSatiri);
    cikti.push(y.sahiplikSatiri);
    if (y.kullanimSatiriTR) cikti.push(y.kullanimSatiriTR);
  }
  for (const u of HAT_UNVANLARI) cikti.push(u.kullanimUnvani);
  cikti.push(MANTRA.text, MANTRA.earnedBy);
  return cikti;
}

/** Biçim belirteçlerini (`%d`, `%1$d`, `%@`) söker — rakamları onlar taşır. */
function bicimsiz(metin: string): string {
  return metin.replace(/%\d*\$?[ds@]/g, ' ');
}

/**
 * SÖZCÜK SINIRI — `\b` BURADA YETMEZ ve bu M0'da ÖLÇÜLDÜ: `'ten'` alt-dizgesi
 * *"writ**ten**"* ve *"comple**ted**"* içinde eşleşip metni "10 diyor" sandırdı.
 * Türkçe için de `\b` yanlıştır: `beş` sözcüğü `ş` ile biter ve `ş` JS regex'inde
 * SÖZCÜK KARAKTERİ DEĞİLDİR, yani `\b` orada ters çalışır. Sınır bu yüzden
 * elle yazılır: harf/rakam olmayan bir komşu ya da dizgenin ucu.
 */
function sozcukSayisi(metin: string, sozcuk: string): number {
  const kacir = sozcuk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const harf = 'a-z0-9çğıöşü';
  const desen = new RegExp(`(^|[^${harf}])${kacir}([^${harf}]|$)`, 'g');
  return (metin.match(desen) ?? []).length;
}

describe('KULLANIM YALDIZI — içerik nöbeti', () => {
  // ═══════════════════════════════════════════════════════════════════════
  // YASA-1 — KANALSIZ İÇERİK YOK
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-1 · kanalsız içerik yok', () => {
    it('her metin parçası kapalı sözlükten bir kanal taşır', () => {
      expect(METINLER.length).toBeGreaterThan(0);
      for (const m of METINLER) {
        expect(KANALLAR).toContain(m.kanal);
      }
      expect(KANALLAR).toContain(KANAL_KANITI.kanal);
    });

    it('kanalın TANIM rolü gerçektir (varlık değil, tanım)', () => {
      const kaynak = yorumsuz(oku(KANAL_KANITI.dosya));
      const tanim = new RegExp(
        `export\\s+async\\s+function\\s+${KANAL_KANITI.tanimSembolu}\\s*\\(`,
      );
      expect(kaynak).toMatch(tanim);
    });

    it('kanalın ÇAĞRI rolü gerçektir ve Omegatsu faz bloğunun İÇİNDEDİR', () => {
      const kaynak = yorumsuz(oku(KANAL_KANITI.cagriDosyasi));

      // Çağrı bir TANIM değil (aynı dosyada yeniden tanımlanmış olamaz).
      expect(kaynak).not.toMatch(
        new RegExp(`function\\s+${KANAL_KANITI.cagriSembolu}\\s*\\(`),
      );

      const cagriIdx = kaynak.indexOf(`${KANAL_KANITI.cagriSembolu}(`);
      expect(cagriIdx).toBeGreaterThan(-1);

      // Omegatsu fazının kapanışı — bir tick = bir TAMAMLANMIŞ faz.
      const kapanis = '}, LFA_CONFIG.OMEGATSU_PHASE_MS);';
      const kapanisIdx = kaynak.indexOf(kapanis);
      expect(kapanisIdx).toBeGreaterThan(-1);

      const acilisIdx = kaynak.lastIndexOf('setTimeout(', kapanisIdx);
      expect(acilisIdx).toBeGreaterThan(-1);

      // Çağrı, faz bloğunun açılışı ile kapanışı ARASINDA olmalı.
      expect(cagriIdx).toBeGreaterThan(acilisIdx);
      expect(cagriIdx).toBeLessThan(kapanisIdx);
    });

    it('kanal BAYRAKSIZ — ve tarayıcı ÖLÜ DEĞİL (pozitif kontrol)', () => {
      // Pozitif kontrol ÖNCE: kardeş tick'lerin hepsi bayrak sözlüğü taşır.
      // Taşımıyorlarsa tarayıcı bozulmuştur ve "bayraksız" iddiası bir
      // VAKUM BAŞARIDIR.
      for (const kardes of KARDES_TICKLER) {
        const k = yorumsuz(oku(kardes));
        const isabet = BAYRAK_SOZLUGU.filter(w => k.includes(w));
        expect(isabet.length).toBeGreaterThan(0);
      }

      const bizim = yorumsuz(oku(KANAL_KANITI.dosya));
      for (const w of BAYRAK_SOZLUGU) {
        expect(bizim).not.toContain(w);
      }
      expect(KANAL_KANITI.bayrak).toBeNull();
    });

    it('ikincil kapı (TAKILI olma şartı) serviste gerçekten okunuyor', () => {
      const kaynak = yorumsuz(oku(KANAL_KANITI.dosya));
      expect(kaynak).toContain(KANAL_KANITI.ikincilKapi);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-2 — KAZANILAN ≠ SATIN ALINAN
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-2 · kazanılan ile satın alınan aynı dili konuşmaz', () => {
    it('token kümeleri KESİŞMEZ', () => {
      const kesisim = KAZANIM_TOKENLARI.filter(t => SATIN_ALIM_TOKENLARI.includes(t));
      expect(kesisim).toEqual([]);
    });

    it('KAZANIM dilindeki her parça yalnız kazanım token\'ı kullanır', () => {
      const kazanimParcalari = METINLER.filter(m => m.gorselDil === 'KAZANIM');
      expect(kazanimParcalari.length).toBeGreaterThan(0);
      for (const m of kazanimParcalari) {
        expect(KAZANIM_TOKENLARI).toContain(m.token);
      }
      for (const u of HAT_UNVANLARI) {
        expect(KAZANIM_TOKENLARI).toContain(u.token);
      }
      expect(KAZANIM_TOKENLARI).toContain(MANTRA.token);
    });

    it('sahiplik ekseni NÖTR, ustalık ekseni brandGold', () => {
      const sahiplik = SAYAC_GRAMERI.find(s => s.eksen === 'SAHIPLIK');
      const ustalik = SAYAC_GRAMERI.find(s => s.eksen === 'USTALIK');
      expect(sahiplik).toBeDefined();
      expect(ustalik).toBeDefined();

      // Parça Gold ile SATIN ALINABİLİYOR ⇒ sahiplik sayacı kanıt değildir,
      // altın giyemez.
      expect(SATIN_ALIM_TOKENLARI).toContain(sahiplik!.token);
      expect(KAZANIM_TOKENLARI).not.toContain(sahiplik!.token);

      expect(KAZANIM_TOKENLARI).toContain(ustalik!.token);
      expect(SATIN_ALIM_TOKENLARI).not.toContain(ustalik!.token);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-3 — EŞİK METİNDE YALAN SÖYLEMEZ
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-3 · eşik metinde yalan söylemez', () => {
    /** Sunucudaki TEK gerçek — kaynak metninden okunur (import YOK). */
    const sunucuEsigi = (): number => {
      const kaynak = yorumsuz(oku(ESIK_METNI.kaynakDosya));
      const m = kaynak.match(
        new RegExp(`export\\s+const\\s+${ESIK_METNI.kaynakSembol}[^=]*=\\s*(\\d+)`),
      );
      // YOKLUK İDDİASI PAHALIDIR: bulunamadıysa SESSİZCE geçmez.
      expect(m).not.toBeNull();
      return Number(m![1]);
    };

    it('bildirimdeki sayı sunucudaki GILD_THRESHOLD ile AYNIDIR', () => {
      expect(ESIK_METNI.sayi).toBe(sunucuEsigi());
    });

    it('oyuncu metinlerindeki her sayı eşiğe eşittir', () => {
      const esik = sunucuEsigi();
      const sozcuk: Record<string, number> = {
        'twenty-five': 25,
        twenty: 20,
        ten: 10,
        thirty: 30,
        forty: 40,
        fifty: 50,
        'yirmi beş': 25,
        'yirmi bes': 25,
        otuz: 30,
        elli: 50,
      };

      for (const ham of oyuncuMetinleri()) {
        const metin = bicimsiz(ham).toLowerCase();

        // Sözcükle yazılmış sayılar — uzun eşleşme önce ('twenty-five'
        // 'twenty'den önce okunmalı), sınır elle çizilir (bkz. sozcukSayisi).
        let kalan = metin;
        for (const anahtar of Object.keys(sozcuk).sort((a, b) => b.length - a.length)) {
          const adet = sozcukSayisi(kalan, anahtar);
          for (let i = 0; i < adet; i++) {
            expect({ metin: ham, sayi: sozcuk[anahtar] }).toEqual({
              metin: ham,
              sayi: esik,
            });
          }
          if (adet > 0) kalan = kalan.split(anahtar).join(' ');
        }

        // Rakamla yazılmış sayılar (biçim belirteçleri zaten söküldü).
        for (const eslesme of metin.match(/\b\d{1,4}\b/g) ?? []) {
          expect({ metin: ham, sayi: Number(eslesme) }).toEqual({
            metin: ham,
            sayi: esik,
          });
        }
      }
    });

    it('eşik sözcüğü bildirimde ilan edildiği gibi geçiyor', () => {
      const kural = METINLER.find(m => m.kimlik === 'kural');
      expect(kural).toBeDefined();
      expect(kural!.enMetin).toContain(ESIK_METNI.sozcukEN);
      expect(kural!.trMetin).toContain(ESIK_METNI.sozcukTR.toLowerCase());
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-4 — USTALIK STAT VERMEZ
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-4 · ustalık hiçbir çarpan/stat/sıralama etkisi vermez', () => {
    const isabetSay = (kokGoreli: string): number => {
      let n = 0;
      for (const dosya of dosyalar(kokGoreli)) {
        const kaynak = yorumsuz(fs.readFileSync(dosya, 'utf8'));
        for (const s of STAT_SIZINTI_TARAMASI.semboller) {
          n += (kaynak.match(new RegExp(s, 'g')) ?? []).length;
        }
      }
      return n;
    };

    it('POZİTİF KONTROL — tarayıcı taşıyıcı dizinde bulmak ZORUNDA', () => {
      // Bu olmadan "0 isabet" bir vakum başarıdır: bozuk bir tarayıcı da
      // her yerde 0 döndürür.
      expect(isabetSay(STAT_SIZINTI_TARAMASI.kontrolDizini)).toBeGreaterThan(0);
    });

    it('LFA ve leaderboard ağaçlarında SIFIR isabet', () => {
      for (const dizin of STAT_SIZINTI_TARAMASI.yasakDizinler) {
        expect({ dizin, isabet: isabetSay(dizin) }).toEqual({ dizin, isabet: 0 });
      }
    });

    it('bildirim stat vermediğini beyan eder ve metinler stat dili taşımaz', () => {
      expect(SATIS.statVerir).toBe(false);
      for (const metin of oyuncuMetinleri()) {
        const kucuk = metin.toLowerCase();
        for (const w of YASAK_STAT) {
          expect({ metin, yasak: kucuk.includes(w) ? w : null }).toEqual({
            metin,
            yasak: null,
          });
        }
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-5 — İKİ EKSEN İKİ AD
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-5 · iki eksen iki ad', () => {
    it('kullanım unvanı sahiplik unvanından FARKLIDIR', () => {
      expect(HAT_UNVANLARI.length).toBe(3);
      for (const u of HAT_UNVANLARI) {
        expect(u.kullanimUnvani).not.toBe(u.sahiplikUnvani);
        expect(u.kullanimUnvani.trim().length).toBeGreaterThan(0);
      }
    });

    it('unvanlar birbirinden farklıdır (hat başına tek ad)', () => {
      const adlar = HAT_UNVANLARI.map(u => u.kullanimUnvani);
      expect(new Set(adlar).size).toBe(adlar.length);
      // Sahiplik unvanlarından hiçbiri kullanım tarafında YENİDEN kullanılmaz.
      const sahiplik = new Set(HAT_UNVANLARI.map(u => u.sahiplikUnvani));
      for (const ad of adlar) expect(sahiplik.has(ad)).toBe(false);
    });

    it('kullanım yazıtı sahiplik yazıtından FARKLIDIR ve tekildir', () => {
      const kullanim = YAZITLAR.map(y => y.kullanimSatiri);
      expect(new Set(kullanim).size).toBe(kullanim.length);
      for (const y of YAZITLAR) {
        expect(y.kullanimSatiri).not.toBe(y.sahiplikSatiri);
        expect(y.kullanimSatiri.trim().length).toBeGreaterThan(0);
      }
    });

    it('yazıtlar [K-BLOK] — TR karşılığı BİLEREK yazılmaz', () => {
      for (const y of YAZITLAR) {
        expect(y.dil).toBe('K-BLOK');
        expect(y.kullanimSatiriTR).toBeNull();
      }
      expect(MANTRA.dil).toBe('K-BLOK');
      expect(MANTRA.trMetin).toBeNull();
      // Chrome metinleri ise TR paritesi TAŞIMAK ZORUNDA.
      for (const m of METINLER) {
        expect({ kimlik: m.kimlik, tr: m.trMetin === null }).toEqual({
          kimlik: m.kimlik,
          tr: false,
        });
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-6 — SATIN ALINAMAZ
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-6 · yaldız satın alınamaz', () => {
    it('bildirim satış kapılarını KAPALI beyan eder', () => {
      expect(SATIS.satilir).toBe(false);
      expect(SATIS.sifirlanir).toBe(false);
      expect(SATIS.devredilir).toBe(false);
      // Bir itemCode yazıldığı an o kod bir MUSLUK olur.
      expect(SATIS.itemKodu).toBeNull();
    });

    it('kimlik hattı kodları ücretli raylarda GEÇMEZ', () => {
      for (const ray of UCRETLI_RAYLAR) {
        const kaynak = oku(ray);
        for (const p of KAPSAM.prefixler) {
          expect({ ray, prefix: p, gecti: kaynak.includes(p) }).toEqual({
            ray,
            prefix: p,
            gecti: false,
          });
        }
      }
    });

    it('PARÇANIN satılabildiği oyuncuya AÇIKÇA söylenir', () => {
      // Satın alınabileni inkâr etmek, kazanılanı da şüpheli yapar.
      expect(SATIS.parcaSatinAlinabilir).toBe(true);
      const itiraf = METINLER.find(m => m.kimlik === 'durustluk-itirafi');
      expect(itiraf).toBeDefined();
      expect(itiraf!.enMetin.toLowerCase()).toContain('bought');
      expect(itiraf!.enMetin.toLowerCase()).toContain('cannot');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-7 — SAHTE ACİLİYET / ZAR / SAKİNLEŞTİRME YOK
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-7 · sahte aciliyet, zar dili, sakinleştirme yok', () => {
    const tara = (sozluk: readonly string[], ad: string) => {
      for (const metin of oyuncuMetinleri()) {
        const kucuk = metin.toLowerCase();
        for (const w of sozluk) {
          expect({ ad, metin, yasak: kucuk.includes(w) ? w : null }).toEqual({
            ad,
            metin,
            yasak: null,
          });
        }
      }
    };

    it('geri sayım / son şans dili yok', () => tara(YASAK_ACILIYET, 'aciliyet'));
    it('zar / olasılık dili yok', () => tara(YASAK_ZAR, 'zar'));
    it('sakinleştirme dili yok', () => tara(YASAK_SAKINLESTIRME, 'sakinlestirme'));
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-8 — HAREKET BÜTÇESİZ EKLENMEZ
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-8 · ölçülmeden maliyet eklenmez', () => {
    it('CANLI hareket RDL yolundan geçer, hâli ve döngüsü yazılıdır', () => {
      const canli = HAREKET.filter(h => h.durum === 'CANLI');
      expect(canli.length).toBeGreaterThan(0);
      for (const h of canli) {
        expect(h.rdlYolu).not.toBeNull();
        expect(h.rdlYolu!.startsWith('RDLMotion.')).toBe(true);
        expect(h.reduceMotion.trim().length).toBeGreaterThan(0);
        expect(h.yasamDongusu.trim().length).toBeGreaterThan(0);
        // Bütçe ya ÖLÇÜLMÜŞTÜR ya da DAYANAĞI yazılıdır — ikisi de yoksa
        // "muhtemelen ucuz" demiş oluruz.
        if (h.kareButcesiMs === null) {
          expect(h.butceDayanagi.trim().length).toBeGreaterThan(40);
        } else {
          expect(h.kareButcesiMs).toBeLessThanOrEqual(8.33);
        }
        // Döngüsel hareket DURDURULMALI. Karar ALANDAN okunur, prose'dan
        // değil: M0'da bu kural `yasamDongusu` metninde 'repeatForever'
        // arayarak yazılmıştı ve *"repeatForever YOK"* cümlesi kuralı
        // KIRDI — yokluğu anlatan yorum, varlığın kanıtı sayıldı.
        if (h.dongusel) {
          expect(h.durdurucu).not.toBeNull();
          expect(h.durdurucu!).toContain('onDisappear');
        } else {
          expect(h.durdurucu).toBeNull();
        }
      }
    });

    it('PARK sebepsiz olmaz', () => {
      for (const h of HAREKET.filter(x => x.durum === 'PARK')) {
        expect(h.parkSebebi).not.toBeNull();
        expect(h.parkSebebi!.trim().length).toBeGreaterThan(20);
        expect(h.rdlYolu).toBeNull();
      }
    });

    it('doğrudan withAnimation(...) bildirimde GEÇMEZ', () => {
      // MUAFİYET TİPTİR: yalnız yasak-kelime LİSTESİNİN GÖVDESİ sökülür
      // (o liste tanımı gereği o kelimeleri içerir). Dosyanın tamamına
      // verilen bir af, bir sonraki satırdaki gerçek kaçağı da affederdi.
      const ham = yorumsuz(oku(BILDIRIM));
      const bas = ham.indexOf('export const YASAK_ANIMASYON_API');
      expect(bas).toBeGreaterThan(-1);
      const son = ham.indexOf('];', bas);
      expect(son).toBeGreaterThan(bas);
      const kaynak = ham.slice(0, bas) + ham.slice(son);

      for (const yasak of YASAK_ANIMASYON_API) {
        expect({ yasak, gecti: kaynak.includes(yasak) }).toEqual({
          yasak,
          gecti: false,
        });
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // YASA-9 — KAPSAM TİPTİR
  // ═══════════════════════════════════════════════════════════════════════
  describe('YASA-9 · kapsam elle yazılmaz, seed\'den türetilir', () => {
    const seedKodlari = (): string[] => {
      const cikti = new Set<string>();
      for (const seed of KAPSAM.seedDosyalari) {
        const kaynak = yorumsuz(oku(seed));
        for (const m of kaynak.matchAll(/itemCode:\s*'([A-Z0-9_]+)'/g)) {
          if (KAPSAM.prefixler.some(p => m[1].startsWith(p))) cikti.add(m[1]);
        }
      }
      return [...cikti].sort();
    };

    it('POZİTİF KONTROL — seed taraması gerçekten kod buluyor', () => {
      expect(seedKodlari().length).toBeGreaterThan(0);
    });

    it('yazıt kapsamı seed kapsamıyla TAM ÖRTÜŞÜR', () => {
      const yazit = YAZITLAR.map(y => y.itemCode).sort();
      expect(yazit).toEqual(seedKodlari());
      expect(new Set(yazit).size).toBe(yazit.length);
    });

    it('elle yazılan kod listesi YOK ve yeni nesne üretilmedi', () => {
      expect(KAPSAM.elleYazilanKodListesi).toBeNull();
      expect(AILE.yeniNesneSayisi).toBe(0);
    });

    it('UX kapıları CANLI ile AÇIK-İŞ\'i ayırır (bitmiş sanılmaz)', () => {
      expect(UX_KAPILARI.length).toBeGreaterThan(0);
      for (const k of UX_KAPILARI) {
        expect(['CANLI', 'ACIK-IS']).toContain(k.durum);
        expect(k.hedefAlaniTamamMi).toBe(true);
        expect(k.voiceOver.trim().length).toBeGreaterThan(0);
      }
      // En az biri CANLI olmalı (bildirim tamamen havada değil) ve en az biri
      // AÇIK-İŞ olmalı (bitmemiş iş "bitti" diye kapanmaz).
      expect(UX_KAPILARI.some(k => k.durum === 'CANLI')).toBe(true);
      expect(UX_KAPILARI.some(k => k.durum === 'ACIK-IS')).toBe(true);
    });
  });
});
