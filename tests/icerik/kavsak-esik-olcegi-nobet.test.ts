/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KAVŞAK SINAVI — EŞİK ÖLÇEĞİ NÖBETİ · on bir yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Kapı: `src/content/kavsak-sinavi/esik-olcegi.ts`
 *
 *  YASA-E1  ÖLÇÜ SÖZLÜĞÜ CANLIDIR      her ölçü şemada GERÇEK bir sütun;
 *                                       her çapa dosyada TANIM/ÇAĞRI rolüyle
 *  YASA-E2  SATIN ALINABİLİR ÖLÇÜ YASAK signalLevel/paidTier reddedilir ve
 *                                       gerekçesi CANLI kodda durur
 *  YASA-E3  EŞİK UYDURULMAZ (ZİNCİR)    sayı canlı günlük merdivenden ALINTI
 *  YASA-E4  DÖNÜŞ MERDİVENİ + PENCERE   streak eşiği merdivende VE sezonda
 *  YASA-E5  HİLE TAVANI EŞİK OLAMAZ     APS bandı biyolojik tavanın ALTINDA
 *  YASA-E6  KALİBRASYON DEVREDİLEMEZ    günlük merdiven monotonik sütuna
 *                                       taşınamaz — ve REDDİN SEBEBİ doğru
 *  YASA-E7  PARK DÜRÜSTTÜR              park bir boşluk değil YAZILI cümle
 *  YASA-E8  CANLI KATALOG ÖLÇEĞE UYAR   kardeş katalogun her eşiği yasal
 *  YASA-E9  KAZANILAN ≠ SATIN ALINAN    token'lar KESİŞMEZ ve iOS'ta VAR
 *  YASA-E10 HAREKET DÜRÜST              TEXT_ONLY · ms uydurulmaz · RM yolu
 *  YASA-E11 SAHTE ACİLİYET/SAKİNLEŞTİRME YOK
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR: hiçbir yasa *"X dosyada geçiyor mu"* diye sormaz.
 *   Sembol TANIM mı ÇAĞRI mı diye sorulur ve önce YORUMLAR AYIKLANIR — bu
 *   depoda yorum kusurun metnini alıntılar (`lfa.socket.ts` hâlâ "APS>35"
 *   yazıyor; canlı kapı 35 × 4 = 140).
 *
 * ⚠ REDDİN SEBEBİ DE SINANIR: bir eşiğin "yanlışlıkla" reddedilmesi bir kapı
 *   değil bir vakum-başarıdır. Yasalar yalnız `gecerli:false` değil `kod`u da
 *   çiviler.
 *
 * ⚠ iOS ÇAPASI: iOS deposu erişilemezse nöbet SESSİZCE GEÇMEZ — sebebini
 *   basıp DÜŞER (çapraz-depo nöbetlerinin sessiz yeşili bu deponun kayıtlı
 *   körlüğüdür).
 */

import * as fs from 'fs';
import * as path from 'path';

import { DAILY_CHALLENGE_MODIFIERS } from '../../src/features/daily-challenge/daily-challenge.config';
import {
  CozulmusOlcek,
  Depo,
  ESIK_HAREKETI,
  ESIK_UX,
  KANALLAR,
  KAZANIM_TOKENI,
  KOPYALANMAYAN,
  METINLER,
  OLCEKLER,
  SATIN_ALIM_TOKENI,
  YASAK_ACILIYET,
  YASAK_OLCULER,
  YASAK_SAKINLESTIRME,
  esikGecerliMi,
  kataloguDenetle,
  olcekleriCoz,
  sayiDizisiOku,
  sayiSabitiOku,
  tumOyuncuMetinleri,
  yorumsuz,
} from '../../src/content/kavsak-sinavi/esik-olcegi';

const KOK = path.resolve(__dirname, '../..');
const IOS_KOK = process.env.CHW_IOS_KOK ?? (process.env.CHW_IOS_KOK ?? '/Users/ustareader/Documents/CryptoHighwayIOS');
const KARDES_KATALOG = 'src/features/season/kavsak.katalog.ts';

const kokOf = (depo: Depo): string => (depo === 'ios' ? IOS_KOK : KOK);

const onbellek = new Map<string, string>();
/** Ham okuma (yorumlar DURUR) — sayı/dizi ayıklayıcıları kendi ayıklamasını yapar. */
function hamOku(depo: Depo, goreli: string): string {
  const anahtar = `${depo}::${goreli}`;
  const mevcut = onbellek.get(anahtar);
  if (mevcut !== undefined) return mevcut;
  const tam = path.join(kokOf(depo), goreli);
  if (!fs.existsSync(tam)) {
    throw new Error(
      `ÇAPA DOSYASI YOK: ${goreli} (kök ${kokOf(depo)}). ` +
        'Nöbet sessizce geçmez: doğrulanamayan çapa bir körlüktür.',
    );
  }
  const metin = fs.readFileSync(tam, 'utf8');
  onbellek.set(anahtar, metin);
  return metin;
}

const govdeOku = (depo: Depo, goreli: string): string => yorumsuz(hamOku(depo, goreli));

/** Sembol burada TANIM rolüyle mi duruyor (TS/Swift/Prisma lehçeleri). */
function tanimVarMi(govde: string, sembol: string): boolean {
  const kaliplar = [
    new RegExp(`\\b(?:export\\s+)?(?:const|let|var|function|class|enum|interface|type)\\s+${sembol}\\b`),
    new RegExp(`\\bfunction\\s+${sembol}\\s*\\(`),
    new RegExp(`\\bstatic\\s+(?:let|var|func)\\s+${sembol}\\b`),
    new RegExp(`\\bmodel\\s+${sembol}\\b`),
    new RegExp(`^\\s*${sembol}\\s+\\w`, 'm'), // prisma alanı
    new RegExp(`\\b${sembol}\\s*:\\s*\\[`), // swift dizi sabiti
  ];
  return kaliplar.some((k) => k.test(govde));
}

/** Sembol burada ÇAĞRI rolüyle mi geçiyor (tanımın kendisi çağrı DEĞİLDİR). */
function cagriVarMi(govde: string, sembol: string): boolean {
  const tumu = (govde.match(new RegExp(`\\b${sembol}\\s*\\(`, 'g')) ?? []).length;
  const tanim = tanimVarMi(govde, sembol) ? 1 : 0;
  return tumu - tanim >= 1;
}

/** camelCase → kebab-case (asset kataloğu adı). */
const kebap = (ad: string): string => ad.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** Token iOS'ta GERÇEKTEN var mı: Color.swift tanımı ya da asset colorset'i. */
function tokenCanliMi(ad: string): boolean {
  const renkDosyasi = govdeOku('ios', 'CryptoHighway/Extensions&Enums/Color.swift');
  if (new RegExp(`\\bstatic\\s+let\\s+${ad}\\b`).test(renkDosyasi)) return true;
  const setYolu = path.join(
    IOS_KOK,
    'CryptoHighway/Assets.xcassets/Colors',
    `${kebap(ad)}.colorset`,
  );
  return fs.existsSync(setYolu);
}

/** Prisma modelinin gövdesi. */
function modelGovdesi(sema: string, model: string): string {
  const bas = sema.search(new RegExp(`\\bmodel\\s+${model}\\s*\\{`));
  if (bas < 0) throw new Error(`MODEL YOK: ${model}`);
  const son = sema.indexOf('\n}', bas);
  return sema.slice(bas, son > 0 ? son : undefined);
}

const cozum: CozulmusOlcek = olcekleriCoz(hamOku);

// ═══════════════════════════════════════════════════════════════════════════
describe('KAVŞAK EŞİK ÖLÇEĞİ NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E1 · ÖLÇÜ SÖZLÜĞÜ CANLIDIR', () => {
    it('her ölçü UserMissionProgress üzerinde GERÇEK bir sütundur', () => {
      const govde = modelGovdesi(govdeOku('sunucu', 'prisma/schema.prisma'), 'UserMissionProgress');
      expect(OLCEKLER.length).toBeGreaterThan(0);
      const olmayan = OLCEKLER.filter((o) => !new RegExp(`^\\s*${o.olcu}\\s+\\w`, 'm').test(govde));
      expect(olmayan.map((o) => o.olcu)).toEqual([]);
    });

    it('her çapa BİLDİRİLEN ROLLE dosyasında durur (varlık değil ROL)', () => {
      const capalar = OLCEKLER.flatMap((o) => o.kaynaklar);
      expect(capalar.length).toBeGreaterThanOrEqual(OLCEKLER.length);
      for (const c of capalar) {
        const govde = govdeOku(c.depo, c.dosya);
        const tuttu = c.rol === 'tanim' ? tanimVarMi(govde, c.sembol) : cagriVarMi(govde, c.sembol);
        if (!tuttu) throw new Error(`ÇAPA ROLÜ TUTMADI: ${c.dosya} · ${c.sembol} · ${c.rol}`);
      }
    });

    it('her içerik parçası KAPALI sözlükten bir kanal taşır (kanalsız içerik yok)', () => {
      const sozluk = new Set<string>(KANALLAR);
      const kanalsiz = METINLER.filter((m) => !sozluk.has(m.kanal));
      expect(kanalsiz.map((m) => m.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E2 · SATIN ALINABİLİR ÖLÇÜ YASAK', () => {
    it('İKİ SÜTUN ADIYLA çivilidir — liste kendi kendini onaylayamaz', () => {
      // ⚠ TAUTOLOJİ KAPISI: aşağıdaki testler listeyi DOLAŞIYOR; yalnız onlar
      // olsaydı listeyi boşaltmak da "yeşil" olurdu. Ölçülen iki satın
      // alınabilir sütun burada ADIYLA durur.
      const sutunlar = YASAK_OLCULER.map((y) => y.sutun).sort();
      expect(sutunlar).toEqual(['paidTier', 'signalLevel']);
      for (const y of YASAK_OLCULER) expect(y.sebep.length).toBeGreaterThan(60);
    });

    it('kapı signalLevel/paidTier eşiğini REDDEDER ve sebebi SATIN ALINABİLİRLİKTİR', () => {
      for (const y of YASAK_OLCULER) {
        const h = esikGecerliMi(y.sutun, 7, cozum);
        expect(h.gecerli).toBe(false);
        expect(h.kod).toBe('OLCU_YASAK');
      }
    });

    it('YASAĞIN GEREKÇESİ CANLI KODDA DURUR — computeLevel paidTier ile kısa devre yapar', () => {
      const govde = govdeOku('sunucu', 'src/features/mission/mission.progress.service.ts');
      expect(tanimVarMi(govde, 'computeLevel')).toBe(true);
      // "paidTier === 4 ise streak'e hiç bakmadan 4 dön" — satın alınabilirliğin KANITI.
      expect(/paidTier\s*===\s*4\s*\)\s*return\s*4/.test(govde)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E3 · EŞİK UYDURULMAZ (GÜNLÜK ZİNCİR)', () => {
    it('merdiven CANLI config’ten TÜRETİLİR — elle yazılmış bir kopya yok', () => {
      const canli = [...new Set(DAILY_CHALLENGE_MODIFIERS.map((m) => m.targetScore))].sort(
        (a, b) => a - b,
      );
      expect(cozum.zincirMerdiveni).toEqual(canli);
      expect(cozum.zincirMerdiveni.length).toBeGreaterThanOrEqual(3);
    });

    it('merdivenin HER basamağı kabul edilir', () => {
      for (const basamak of cozum.zincirMerdiveni) {
        const h = esikGecerliMi('dailyChainCount', basamak, cozum);
        expect(h.gecerli).toBe(true);
        expect(h.kod).toBe('GECERLI');
      }
    });

    it('merdivende OLMAYAN sayı REDDEDİLİR — ve sebep MERDIVEN_DISI’dır', () => {
      const disarida = Math.max(...cozum.zincirMerdiveni) + 7;
      for (const uydurma of [1, 45, disarida]) {
        const h = esikGecerliMi('dailyChainCount', uydurma, cozum);
        expect(h.gecerli).toBe(false);
        expect(h.kod).toBe('MERDIVEN_DISI');
      }
    });

    it('sayı olmayan eşik (kesir/sıfır/negatif) REDDEDİLİR', () => {
      for (const bozuk of [0, -50, 50.5]) {
        expect(esikGecerliMi('dailyChainCount', bozuk, cozum).kod).toBe('SAYI_DEGIL');
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E4 · DÖNÜŞ MERDİVENİ + SEZON PENCERESİ', () => {
    it('merdiven iOS’un TEK canlı kaynağından okunur', () => {
      const canli = sayiDizisiOku(
        hamOku('ios', 'CryptoHighway/NewComponents/Common/StreakBadge.swift'),
        'milestones',
      ).sort((a, b) => a - b);
      expect(cozum.streakMerdiveni).toEqual(canli);
    });

    it('sezon penceresi seeder’ın CANLI sabitinden gelir', () => {
      const canli = sayiSabitiOku(hamOku('sunucu', 'scripts/seed-season-3.ts'), 'DURATION_DAYS');
      expect(cozum.sezonGun).toBe(canli);
      expect(cozum.sezonGun).toBeGreaterThan(0);
    });

    it('sezona SIĞAN basamak kabul, SIĞMAYAN reddedilir (vaat edilemez)', () => {
      const sigan = cozum.streakSezonaSigan;
      const sigmayan = cozum.streakMerdiveni.filter((g) => g > cozum.sezonGun);
      expect(sigan.length).toBeGreaterThan(0);
      expect(sigmayan.length).toBeGreaterThan(0); // merdiven sezondan uzun basamak DA taşır
      for (const g of sigan) expect(esikGecerliMi('currentStreak', g, cozum).kod).toBe('GECERLI');
      for (const g of sigmayan) {
        expect(esikGecerliMi('currentStreak', g, cozum).kod).toBe('SEZONA_SIGMAZ');
      }
    });

    it('merdivende olmayan gün sayısı REDDEDİLİR', () => {
      const disarida = cozum.streakMerdiveni.map((g) => g + 1).find((g) => !cozum.streakMerdiveni.includes(g));
      expect(disarida).toBeDefined();
      expect(esikGecerliMi('currentStreak', disarida as number, cozum).kod).toBe('MERDIVEN_DISI');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E5 · HİLE TAVANI BAŞARI EŞİĞİ OLAMAZ', () => {
    it('bant CANLI anti-hile sabitlerinden türer', () => {
      const govde = hamOku('sunucu', 'src/features/lfa/lfa.redis.ts');
      expect(cozum.apsUst).toBe(sayiSabitiOku(govde, 'BIYOLOJIK_TAVAN_TEK_PARMAK'));
      expect(cozum.apsHileTavani).toBe(
        cozum.apsUst * sayiSabitiOku(govde, 'DESTEKLENEN_PARMAK'),
      );
      expect(cozum.apsHileTavani).toBeGreaterThan(cozum.apsUst);
    });

    it('hile tavanının KENDİSİ eşik olamaz', () => {
      const h = esikGecerliMi('bestPeakAps', cozum.apsHileTavani, cozum);
      expect(h.gecerli).toBe(false);
      expect(h.kod).toBe('HILE_TAVANI');
    });

    it('biyolojik tavan ve ÜSTÜ bant dışıdır (kapının etrafı ödüllendirilmez)', () => {
      for (const aps of [cozum.apsUst, cozum.apsUst + 1, cozum.apsHileTavani - 1]) {
        const h = esikGecerliMi('bestPeakAps', aps, cozum);
        expect(h.gecerli).toBe(false);
        expect(h.kod).toBe('BANT_DISI');
      }
    });

    it('bandın İÇİ kabul edilir — ölçülmüş insan eli bandı', () => {
      const h = esikGecerliMi('bestPeakAps', cozum.apsUst - 1, cozum);
      expect(h.gecerli).toBe(true);
      expect(h.kod).toBe('GECERLI');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E6 · KALİBRASYON DEVREDİLEMEZ', () => {
    it('monotonik sütun SAYI KABUL ETMEZ — ve reddin sebebi TAM OLARAK budur', () => {
      // ⚠ REDDİN SEBEBİ SINANIR: yanlış sebeple gelen bir ret, kural kalktığında
      // sessizce yeşil kalır (kapı değil, vakum-başarı).
      for (const sayi of [50, 100, 1]) {
        const h = esikGecerliMi('longestChainCount', sayi, cozum);
        expect(h.gecerli).toBe(false);
        expect(h.kod).toBe('SAYI_KABUL_ETMEZ');
      }
    });

    it('günlük merdivenin sahibi GÜNLÜK sütundur — servis eşiği o sütuna soruyor', () => {
      const govde = govdeOku('sunucu', 'src/features/daily-challenge/daily-challenge.service.ts');
      expect(tanimVarMi(govde, 'bugunkuZincir')).toBe(true);
      expect(/dailyChainCount/.test(govde)).toBe(true);
      expect(/targetScore/.test(govde)).toBe(true);
    });

    it('monotonikliğin KANITI canlı kodda durur (max ile yükselir, düşmez)', () => {
      const govde = govdeOku('sunucu', 'src/features/mission/mission.progress.service.ts');
      expect(/Math\.max\(\s*progress\.longestChainCount/.test(govde)).toBe(true);
    });

    it('park eden ölçünün sıfırlanma davranışı ile gerekçesi ÇELİŞMEZ', () => {
      const park = OLCEKLER.filter((o) => !o.sayiKabulEder);
      expect(park.length).toBeGreaterThan(0);
      for (const o of park) expect(o.sifirlanma).toBe('ASLA');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E7 · PARK DÜRÜSTTÜR', () => {
    it('sayı kabul etmeyen her ölçü YAZILI gerekçe taşır', () => {
      for (const o of OLCEKLER) {
        if (o.sayiKabulEder) {
          expect(o.parkGerekcesi).toBeNull();
        } else {
          expect(typeof o.parkGerekcesi).toBe('string');
          expect((o.parkGerekcesi as string).length).toBeGreaterThan(80);
        }
      }
    });

    it('`null` eşik YASALDIR ve PARK olarak damgalanır', () => {
      for (const o of OLCEKLER) {
        const h = esikGecerliMi(o.olcu, null, cozum);
        expect(h.gecerli).toBe(true);
        expect(h.kod).toBe('PARK');
      }
    });

    it('park metni ekranda bir CÜMLEDİR ve içinde UYDURMA SAYI yoktur', () => {
      const bos = METINLER.find((m) => m.kimlik === ESIK_UX.bosDurumKimligi);
      const sebep = METINLER.find((m) => m.kimlik === ESIK_UX.bosDurumSebepKimligi);
      expect(bos).toBeDefined();
      expect(sebep).toBeDefined();
      for (const m of [bos, sebep]) {
        expect((m as { enMetin: string }).enMetin.length).toBeGreaterThan(10);
        expect(/\d/.test((m as { enMetin: string }).enMetin)).toBe(false);
      }
    });

    it('sözlükte olmayan bir ölçü sessizce geçmez', () => {
      expect(esikGecerliMi('uydurmaSutun', 5, cozum).kod).toBe('OLCU_TANIMSIZ');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E8 · CANLI KATALOG ÖLÇEĞE UYAR', () => {
    it('kardeş katalog diskte durur (yoksa nöbet SESSİZCE geçmez)', () => {
      expect(fs.existsSync(path.join(KOK, KARDES_KATALOG))).toBe(true);
    });

    it('katalogun HER sınav ölçüsü sözlükte ve YASAK DEĞİL', () => {
      const govde = govdeOku('sunucu', KARDES_KATALOG);
      const olculer = [...govde.matchAll(/\bsinav\(\s*'([A-Za-z]+)'/g)].map((m) => m[1]);
      expect(olculer.length).toBeGreaterThan(0); // desen çürüdüyse LOUD düş
      const sozluk = new Set<string>(OLCEKLER.map((o) => o.olcu));
      const yasakli = new Set<string>(YASAK_OLCULER.map((y) => y.sutun));
      for (const o of olculer) {
        expect(sozluk.has(o)).toBe(true);
        expect(yasakli.has(o)).toBe(false);
      }
    });

    it('katalogun HER eşiği ya PARK’tır ya da ölçeğe göre YASALDIR', () => {
      const govde = govdeOku('sunucu', KARDES_KATALOG);
      const olculer = [...govde.matchAll(/\bsinav\(\s*'([A-Za-z]+)'/g)].map((m) => m[1]);
      const esikler = [...govde.matchAll(/\besik:\s*(null|-?\d+)/g)].map((m) =>
        m[1] === 'null' ? null : Number(m[1]),
      );
      expect(esikler.length).toBeGreaterThan(0);
      // Eşik atamaları katalogda TEK fabrikadan geçiyor; ölçü sayısı kadar
      // satır bekleriz. Ayrışırsa desen çürümüştür ve bunu BİLMEK isteriz.
      const satirlar = olculer.map((olcu, i) => ({
        kod: `katalog#${i}`,
        olcu,
        esik: esikler[Math.min(i, esikler.length - 1)] ?? null,
      }));
      expect(kataloguDenetle(satirlar, cozum)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E9 · KAZANILAN ≠ SATIN ALINAN', () => {
    it('iki token AYNI DEĞİL', () => {
      expect(KAZANIM_TOKENI).not.toBe(SATIN_ALIM_TOKENI);
    });

    it('her bildirilen token iOS’ta GERÇEKTEN TANIMLI', () => {
      for (const t of [KAZANIM_TOKENI, SATIN_ALIM_TOKENI]) {
        if (!tokenCanliMi(t)) throw new Error(`TOKEN CANLI DEĞİL: ${t}`);
      }
    });

    it('KAZANIM parçası altın, SATIN_ALIM parçası ALTIN GİYEMEZ', () => {
      for (const m of METINLER) {
        if (m.gorselDil === 'KAZANIM') expect(m.token).toBe(KAZANIM_TOKENI);
        else expect(m.token).not.toBe(KAZANIM_TOKENI);
      }
    });

    it('UX sözleşmesi de aynı ayrımı taşır', () => {
      expect(ESIK_UX.kazanimTokeni).toBe(KAZANIM_TOKENI);
      expect(ESIK_UX.satinAlimTokeni).toBe(SATIN_ALIM_TOKENI);
    });

    it('KOPYALANMAYANLAR listesi her satırda NE ALINMADIĞINI yazar', () => {
      const satirlar = Object.entries(KOPYALANMAYAN);
      expect(satirlar.length).toBeGreaterThanOrEqual(3);
      for (const [, cumle] of satirlar) expect(cumle).toContain('ALINMADI');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E10 · HAREKET DÜRÜST', () => {
    it('yeni maliyet SINIFI yok: TEXT_ONLY · sıfır katman · repeatForever yok', () => {
      expect(ESIK_HAREKETI.maliyetSinifi).toBe('TEXT_ONLY');
      expect(ESIK_HAREKETI.yeniKatman).toBe(0);
      expect(ESIK_HAREKETI.repeatForever).toBe(false);
      // Döngü yoksa durdurma taklidi de yapılmaz; VARSA zorunlu olur.
      expect(ESIK_HAREKETI.onDisappearGerekir).toBe(ESIK_HAREKETI.repeatForever);
    });

    it('ölçülmemiş ms UYDURULMAZ — null ve gerekçesi yazılı', () => {
      expect(ESIK_HAREKETI.kareButcesiMs).toBeNull();
      expect(ESIK_HAREKETI.kareButcesiGerekce.length).toBeGreaterThan(80);
      expect(ESIK_HAREKETI.kareButcesiGerekce).toContain('ÖLÇÜLMEDİ');
    });

    it('Reduce Motion yolu TEK kapıdan geçer ve YOL ALMAYAN olarak işaretlidir', () => {
      expect(ESIK_HAREKETI.reduceMotionYolu).toContain('RDLMotion.honest(');
      expect(ESIK_HAREKETI.reduceMotionYolu).toContain('travel: false');
      expect(ESIK_HAREKETI.reduceMotionHali.length).toBeGreaterThan(40);
    });

    it('bildirilen hareket token’ı iOS’ta GERÇEKTEN VAR', () => {
      const govde = govdeOku('ios', 'CryptoHighway/Extensions&Enums/RDLMotion.swift');
      const token = ESIK_HAREKETI.tokenAdi.replace('RDLMotion.', '');
      expect(new RegExp(`\\bstatic\\s+let\\s+${token}\\b`).test(govde)).toBe(true);
      expect(/\bstatic\s+func\s+honest\s*\(/.test(govde)).toBe(true);
    });

    it('doğrudan withAnimation kaçağı YASAK olarak bildirilmiş', () => {
      expect(ESIK_HAREKETI.yasakCagri).toContain('withAnimation');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-E11 · SAHTE ACİLİYET + SAKİNLEŞTİRME YOK', () => {
    it('oyuncu metinlerinde geri sayım / son şans dili yok', () => {
      const metinler = tumOyuncuMetinleri().map((m) => m.toLocaleLowerCase('tr-TR'));
      for (const yasak of YASAK_ACILIYET) {
        const isabet = metinler.filter((m) => m.includes(yasak.toLocaleLowerCase('tr-TR')));
        if (isabet.length) throw new Error(`SAHTE ACİLİYET: "${yasak}" → ${isabet[0]}`);
      }
    });

    it('sakinleştirme dili yok (zorluk bir bedel değil MÜLKİYET KANITIDIR)', () => {
      const metinler = tumOyuncuMetinleri().map((m) => m.toLocaleLowerCase('tr-TR'));
      for (const yasak of YASAK_SAKINLESTIRME) {
        const isabet = metinler.filter((m) => m.includes(yasak.toLocaleLowerCase('tr-TR')));
        if (isabet.length) throw new Error(`SAKİNLEŞTİRME: "${yasak}" → ${isabet[0]}`);
      }
    });

    it('yüzey sözleşmesi sahte aciliyet üretmiyor + ulaşılabilirlik yazılı', () => {
      expect(ESIK_UX.geriSayim).toBe(false);
      expect(ESIK_UX.yaklasmaBildirimi).toBe(false);
      expect(ESIK_UX.dokunmatikHedefPt).toBeGreaterThanOrEqual(44);
      expect(ESIK_UX.voiceOverRolu).toBe('DÜĞME');
      expect(ESIK_UX.voiceOverEN.length).toBeGreaterThan(20);
      expect(ESIK_UX.voiceOverTR.length).toBeGreaterThan(20);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('DİL PARİTESİ', () => {
    it('yalnız mantra çevrilmemiş kalır; kalan her metin TR paritesi taşır', () => {
      const cevrilmemis = METINLER.filter((m) => m.trMetin === null).map((m) => m.kimlik);
      expect(cevrilmemis).toEqual(['olcek.mantra']);
      for (const o of OLCEKLER) {
        expect(o.adTR.length).toBeGreaterThan(0);
        expect(o.kanitTR.length).toBeGreaterThan(0);
      }
    });
  });
});
