/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KAYIT SALONU NÖBETİ — on yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/kayit-salonu/kayit-salonu.icerik.ts` bildirimini
 * çiviler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1   KANALSIZ İÇERİK YOK       her parça kapalı sözlükten bir kanal
 *                                     taşır VE o kanalın TANIM + ÇAĞRI rolü
 *                                     repoda ölçülür, bayraksızlığı sınanır
 *  YASA-2   KAZANILAN ≠ SATIN ALINAN  token kümeleri KESİŞMEZ; salonda
 *                                     satın alınan hiçbir şey altın giymez
 *  YASA-3   DÖRT KATMAN DA ÜCRETSİZ   ücret/kilit/kırpma/bulanıklık/saklama
 *                                     penceresi YOK — kapı ardı sessiz kayıptır
 *  YASA-4   MASA KURULU               arşiv modeli + iki indeks şemada VE
 *                                     migration SQL'inde; yeni migration YOK
 *  YASA-5   DOSYA UYDURMAZ            her alanın kaynağı GERÇEK bir kolon,
 *                                     değilse PARK + YAZILI sebep
 *  YASA-6   EŞİK UYDURULMAZ           her eşik dayanak taşır; merdiven kesin
 *                                     artar; taban ölçü kaynakta doğrulanır
 *  YASA-7   ÖDÜL TEKRARLANMAZ         ikinci geçiş ödemez; kilit CANLI
 *  YASA-8   DİL                       sahte aciliyet · zar · sakinleştirme ·
 *                                     saklama penceresi · REFERANS IP yok
 *  YASA-9   ÖLÇÜSÜZ MALİYET YOK       CANLI hareket ya ölçülmüş ya EMSAL;
 *                                     Reduce Motion hâli + yaşam döngüsü ZORUNLU
 *  YASA-10  ULAŞILABİLİRLİK           ≤2 dokunuş · ≥44pt · VoiceOver DÜĞME ·
 *                                     her katmanın boş durumu YAZILI
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): YASA-1
 *   "sembol dosyada geçiyor mu" DEMEZ. TANIM rolünü ayrı, ÇAĞRI rolünü ayrı
 *   sayar ve yorum satırlarını AYIKLAR ([[feedback_yorum_kodu_taklit_eder]]).
 *
 * ⚠ HAM SUBSTRING YANILTIR ([[feedback_ham_sayi_yaniltir]]): YASA-8'in tek
 *   kelimelik yasakları KELİME olarak eşleşir, substring olarak DEĞİL —
 *   "yazar" içindeki "zar" bir zar dili değildir. Çok kelimeli kalıplar
 *   normalize metinde aranır.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  ARSIV_MASASI,
  DESENLER,
  DOSYA_ALANLARI,
  DUSUS_SEBEBI,
  ESIKLER,
  HAREKET,
  IKINCI_GECIS,
  KANALLAR,
  KANAL_KANITI,
  KATMANLAR,
  KAZANIM_TOKENLARI,
  KOPYALANMAYANLAR,
  METINLER,
  MUHUR,
  RDL_HAREKET_TOKENLARI,
  SATIR_ALANLARI,
  SATIN_ALIM_TOKENLARI,
  SATIS_POLITIKASI,
  TABAN_OLCU,
  YASAK_ACILIYET,
  YASAK_REFERANS_IP,
  YASAK_SAKINLESTIRME,
  YASAK_SAKLAMA,
  YASAK_ZAR,
  YUZEYLER,
  type Alan,
  type KazanimKanali,
} from '../../src/content/kayit-salonu/kayit-salonu.icerik';

const KOK = path.resolve(__dirname, '../..');

const oku = (goreli: string): string =>
  fs.readFileSync(path.join(KOK, goreli), 'utf8');

/**
 * Yorumları söker. Kusuru ANLATAN yorum kusurun metnini ALINTILAR; metin
 * nöbetleri önce yorumu ayıklamazsa kendi belgelerini kanıt sanar.
 */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((s) => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** Şemadan TEK bir `model X { ... }` gövdesini keser. */
function modelGovdesi(sema: string, model: string): string {
  const bas = sema.indexOf(`model ${model} {`);
  if (bas < 0) return '';
  const son = sema.indexOf('\n}', bas);
  return sema.slice(bas, son < 0 ? sema.length : son);
}

/** Bir model gövdesindeki kolon adları (yorumlar ayıklanmış). */
function modelKolonlari(sema: string, model: string): string[] {
  const govde = modelGovdesi(sema, model)
    .split('\n')
    .filter((s) => !s.trim().startsWith('///') && !s.trim().startsWith('//'))
    .join('\n');
  const adlar: string[] = [];
  for (const satir of govde.split('\n').slice(1)) {
    const m = satir.match(/^\s{2,}([a-zA-Z][a-zA-Z0-9_]*)\s+\S/);
    if (m && !satir.includes('@@')) adlar.push(m[1]);
  }
  return adlar;
}

/**
 * ASCII katlama — "şans" ↔ "sans" aynı kelimedir.
 * ⚠ NFKD + birleşen işaret ayıklaması ZORUNLU: JS'te 'İ'.toLowerCase() bir
 * BİRLEŞEN NOKTA üretir ('i' + U+0307) ve o nokta harf sınıfında değildir —
 * ayıklanmazsa "İKİNCİ" kelimesi ortadan ikiye bölünür ve tarama körleşir.
 */
function katla(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ş/g, 's').replace(/ı/g, 'i').replace(/ğ/g, 'g')
    .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
}

/** Metni KELİMELERE ayırır (Unicode harf sınırı; birleşen işaretler kelimede kalır). */
function kelimeler(metin: string): Set<string> {
  const kume = new Set<string>();
  for (const parca of metin.toLowerCase().split(/[^\p{L}\p{N}\p{M}']+/u)) {
    if (!parca) continue;
    kume.add(parca);
    kume.add(katla(parca));
  }
  return kume;
}

/** Oyuncunun GÖRDÜĞÜ tüm metinler — yasak sözlük taraması bunları görür. */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const k of KATMANLAR) cikti.push(k.ad, k.adTR);
  for (const d of DESENLER) {
    cikti.push(d.ad, d.adTR, d.enMetin, d.trMetin, d.seansEN, d.seansTR);
  }
  cikti.push(MUHUR.ad, MUHUR.adTR);
  return cikti;
}

/**
 * Yasak sözlük taraması. Tek kelimelik yasak KELİME olarak, çok kelimelik
 * kalıp normalize METİNDE aranır — "yazar" içindeki "zar" ısırmaz.
 */
function yasakIsabetleri(sozluk: readonly string[]): string[] {
  const isabet: string[] = [];
  for (const metin of oyuncuMetinleri()) {
    const kume = kelimeler(metin);
    const duz = katla(metin).replace(/\s+/g, ' ');
    for (const yasak of sozluk) {
      const tekKelime = !/\s/.test(yasak);
      const vurdu = tekKelime
        ? kume.has(yasak.toLowerCase()) || kume.has(katla(yasak))
        : duz.includes(katla(yasak));
      if (vurdu) isabet.push(`${yasak} → ${metin.slice(0, 60)}`);
    }
  }
  return isabet;
}

/** PARK olan her alanın sebebi ZORUNLU ve gerçek bir cümle olmalı. */
function parkSebepsizler(alanlar: readonly Alan[]): string[] {
  return alanlar
    .filter(
      (a) =>
        a.durum !== 'ARSIVDE' &&
        (!a.parkSebebi || a.parkSebebi.trim().length < 40),
    )
    .map((a) => a.kimlik);
}

// ═══════════════════════════════════════════════════════════════════════════
describe('KAYIT SALONU NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her içerik parçası kapalı sözlükten bir kanal taşır', () => {
      expect(METINLER.length).toBeGreaterThan(0);
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      const kanalsiz = METINLER.filter((m) => !m.kanal || !sozluk.has(m.kanal));
      expect(kanalsiz.map((m) => m.kimlik)).toEqual([]);
    });

    it('kullanılan HER kanalın canlı bir kanıtı bildirilmiş', () => {
      const kanitli = new Set(KANAL_KANITI.map((k) => k.kanal));
      const kullanilan = [...new Set(METINLER.map((m) => m.kanal))];
      expect(kullanilan.length).toBeGreaterThan(1); // kapsam kanıtı
      expect(kullanilan.filter((k) => !kanitli.has(k))).toEqual([]);
    });

    it('her kanalın TANIM rolü kaynakta gerçekten var', () => {
      for (const k of KANAL_KANITI) {
        const kaynak = yorumsuz(oku(k.dosya));
        const tanim = new RegExp(
          `(?:export\\s+)?(?:static\\s+)?(?:async\\s+)?` +
            `(?:function\\s+${k.tanimSembolu}\\s*\\(` +
            `|const\\s+${k.tanimSembolu}\\s*=\\s*async\\s*\\(` +
            `|${k.tanimSembolu}\\s*\\(\\s*userId\\s*:)`,
        );
        expect(`${k.kanal}:${kaynak.match(tanim) ? 'TANIM-VAR' : 'TANIM-YOK'}`).toBe(
          `${k.kanal}:TANIM-VAR`,
        );
      }
    });

    it('her kanalın en az bir ÇAĞRISI var (varlık ≠ rol)', () => {
      for (const k of KANAL_KANITI) {
        const govde = yorumsuz(oku(k.cagriDosyasi));
        expect(`${k.kanal}:${govde.includes(k.cagriKalibi)}`).toBe(
          `${k.kanal}:true`,
        );
      }
    });

    it('kanallar BAYRAKSIZ bildirildi — ve bayraksızlık ölçüldü', () => {
      expect(KANAL_KANITI.every((k) => k.bayrak === null)).toBe(true);

      // (a) leaderboard + lfa ağacında kullanıcı-bayrağı değerlendirmesi YOK.
      const dizinler = [
        'src/features/leaderboard',
        'src/features/lfa',
        'src/features/daily-challenge',
      ];
      const isabet: string[] = [];
      for (const dizin of dizinler) {
        for (const dosya of fs.readdirSync(path.join(KOK, dizin))) {
          if (!dosya.endsWith('.ts')) continue;
          const govde = yorumsuz(oku(`${dizin}/${dosya}`));
          if (govde.includes('evaluateFlagsForUser')) isabet.push(`${dizin}/${dosya}`);
        }
      }
      expect(isabet).toEqual([]);

      // (b) VAKUM KAPISI: tarama gerçekten dosya görüyor mu (boş liste yeşil vermez)
      const sayim = dizinler.reduce(
        (t, d) => t + fs.readdirSync(path.join(KOK, d)).filter((f) => f.endsWith('.ts')).length,
        0,
      );
      expect(sayim).toBeGreaterThan(5);

      // (c) mount satırı: kardeşlerde bayrak NOTu var, /leaderboards satırında YOK
      const app = oku('src/app.ts');
      expect(app).toMatch(/app\.use\('\/quests'[^\n]*QUESTS_ENABLED/);
      const mount = app.split('\n').find((s) => s.includes("app.use('/leaderboards'"));
      expect(mount).toBeDefined();
      expect(mount).not.toMatch(/_ENABLED/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-2 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t))).toEqual([]);
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(KAZANIM_TOKENLARI).toContain('brandGold');
      expect(SATIN_ALIM_TOKENLARI).not.toContain('brandGold');
    });

    it('kazanım kanallı her parça KAZANIM token kümesinden boyanır', () => {
      const sapan = METINLER.filter(
        (m) => m.gorselDil !== 'KAZANIM' || !KAZANIM_TOKENLARI.includes(m.token),
      );
      expect(sapan.map((m) => `${m.kimlik}:${m.gorselDil}:${m.token}`)).toEqual([]);
    });

    it('mühür kazanılmış izdir — altın, geri alınmaz, ÖDEMEZ', () => {
      expect(KAZANIM_TOKENLARI).toContain(MUHUR.token);
      expect(MUHUR.geriAlinir).toBe(false);
      expect(MUHUR.odulOder).toBe(false);
    });

    it('salonda satın alınabilen HİÇBİR şey yok — o yüzden nötr token da kullanılmaz', () => {
      expect(SATIS_POLITIKASI.satilir).toBe(false);
      expect(SATIS_POLITIKASI.sku).toBeNull();
      const notrGiyen = METINLER.filter((m) => SATIN_ALIM_TOKENLARI.includes(m.token));
      expect(notrGiyen.map((m) => m.kimlik)).toEqual([]);
    });

    it('miras alınan satış kuralı KAYNAKTA canlı', () => {
      const svc = oku(SATIS_POLITIKASI.mirasDosyasi);
      expect(svc).toContain(SATIS_POLITIKASI.mirasCumlesi);
      expect(svc).toContain('EKONOMİYE DOKUNMAZ');
      // ve düşüş dosyasının çapası o dosyanın KAPALI anahtar kümesinde
      expect(yorumsuz(svc)).toMatch(/'ceremony\.firstFall'/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-3 — DÖRT KATMAN DA ÜCRETSİZ', () => {
    it('dört katman da bildirilmiş', () => {
      expect(KATMANLAR.map((k) => k.kimlik).sort()).toEqual(
        ['FALL_FILE', 'PATTERN', 'ROW', 'SECOND_PASS'].sort(),
      );
    });

    it('hiçbir katman ücretli/kilitli DEĞİL', () => {
      const kapali = KATMANLAR.filter((k) => k.ucretli || k.kilitli);
      expect(kapali.map((k) => k.kimlik)).toEqual([]);
      expect(SATIS_POLITIKASI.kilitliKatmanSayisi).toBe(0);
    });

    it('hiçbir katman kırpılmaz/bulanıklaşmaz — "tamamını aç" satılamaz', () => {
      const kirpik = KATMANLAR.filter((k) => k.kirpilir || k.bulanik);
      expect(kirpik.map((k) => k.kimlik)).toEqual([]);
      expect(SATIS_POLITIKASI.kirpilipSatilir).toBe(false);
    });

    it('SAKLAMA PENCERESİ YOK — pencere bir kıtlık kaldıracıdır', () => {
      const pencereli = KATMANLAR.filter((k) => k.saklamaPenceresiGun !== null);
      expect(pencereli.map((k) => k.kimlik)).toEqual([]);
      expect(SATIS_POLITIKASI.saklamaPenceresiGun).toBeNull();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-4 — MASA KURULU, YENİ MIGRATION YOK', () => {
    it('arşiv modeli şemada VAR ve kolonları bildirimle birebir', () => {
      const sema = oku('prisma/schema.prisma');
      const kolonlar = modelKolonlari(sema, ARSIV_MASASI.model);
      expect(kolonlar.length).toBeGreaterThan(0); // vakum kapısı
      for (const k of ARSIV_MASASI.kolonlar) {
        expect(`${k}:${kolonlar.includes(k)}`).toBe(`${k}:true`);
      }
    });

    it('bir kayıt duvarının istediği İKİ indeks şemada duruyor', () => {
      const govde = modelGovdesi(oku('prisma/schema.prisma'), ARSIV_MASASI.model);
      for (const idx of ARSIV_MASASI.indeksler) {
        expect(govde).toContain(`@@index(${idx})`);
      }
    });

    it('tablo migration SQL\'inde GERÇEKTEN yaratılıyor (şema ≠ veritabanı)', () => {
      const sql = oku(ARSIV_MASASI.migrationDosyasi);
      expect(sql).toContain(`CREATE TABLE "${ARSIV_MASASI.model}"`);
      expect(sql).toContain(`CREATE INDEX "${ARSIV_MASASI.model}_userId_scoredAt_idx"`);
      expect(sql).toContain(`CREATE INDEX "${ARSIV_MASASI.model}_userId_score_mr_idx"`);
      expect(ARSIV_MASASI.yeniMigrationGerekir).toBe(false);
    });

    it('masa BUGÜN boş — bildirilen "sıfır kullanan" ölçümü hâlâ doğru', () => {
      // Kapsam: tüm src/ + prisma/ (node_modules HARİÇ). Yöntem: dosya taraması.
      const kokler = ['src', 'prisma'];
      const isabet: string[] = [];
      const gez = (dizin: string): void => {
        for (const ad of fs.readdirSync(path.join(KOK, dizin), { withFileTypes: true })) {
          if (ad.name === 'node_modules' || ad.name.startsWith('.')) continue;
          const goreli = `${dizin}/${ad.name}`;
          if (ad.isDirectory()) { gez(goreli); continue; }
          if (!/\.(ts|prisma|sql)$/.test(ad.name)) continue;
          // YORUM AYIKLANIR (2026-09-10 gece, ölçüldü): kardeş bildirim
          // `src/content/paralel-kulvar/paralel-kulvar.icerik.ts` tabloyu bir
          // /** */ bloğunda ADIYLA anıyordu ve bu sayım onu "kullanan" saydı —
          // suit commit'li ağaçta 49/50 kırmızıydı. Yorum kodu taklit eder
          // ([[feedback_yorum_kodu_taklit_eder]]); KULLANAN = kod, anan değil.
          const govde = yorumsuz(oku(goreli));
          if (!/lfascoreentry|lfa_score_entry/i.test(govde)) continue;
          // şema tanımı ve migration SQL'i BEKLENEN iki yer
          if (goreli === 'prisma/schema.prisma' || goreli.includes('migrations')) continue;
          // ADIYLA VERİLEN TEK MUAFİYET: bu bildirim tabloyu ADLANDIRIR, ama
          // ne yazar ne okur (route/Prisma çağrısı yoktur). Muafiyet TEK dosya
          // yoluna yazılır — dizine/desene genişletmek kimsenin vermediği bir aftır.
          if (goreli === 'src/content/kayit-salonu/kayit-salonu.icerik.ts') continue;
          isabet.push(goreli);
        }
      };
      kokler.forEach(gez);
      expect(isabet).toEqual([]);
      expect(ARSIV_MASASI.bugunkuKullanan).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-5 — DOSYA UYDURMAZ', () => {
    it('ARSIVDE bildirilen her SATIR alanı gerçek bir kolona oturur', () => {
      const sema = oku('prisma/schema.prisma');
      const kolonlar = new Set(modelKolonlari(sema, ARSIV_MASASI.model));
      expect(kolonlar.size).toBeGreaterThan(0);
      const sapan = SATIR_ALANLARI.filter((a) => a.durum === 'ARSIVDE').filter((a) => {
        const [model, kolon] = (a.kaynak ?? '').split('.');
        return model !== ARSIV_MASASI.model || !kolon || !kolonlar.has(kolon);
      });
      expect(sapan.map((a) => `${a.kimlik}:${a.kaynak}`)).toEqual([]);
    });

    it('ARSIVDE bildirilen her DOSYA alanı model ActiveMission kolonudur', () => {
      const sema = oku('prisma/schema.prisma');
      const kolonlar = new Set(modelKolonlari(sema, 'ActiveMission'));
      expect(kolonlar.size).toBeGreaterThan(10); // vakum kapısı
      const sapan = DOSYA_ALANLARI.filter((a) => a.durum === 'ARSIVDE').filter((a) => {
        const [model, kolon] = (a.kaynak ?? '').split('.');
        return model !== 'ActiveMission' || !kolon || !kolonlar.has(kolon);
      });
      expect(sapan.map((a) => `${a.kimlik}:${a.kaynak}`)).toEqual([]);
    });

    it('PARK olan hiçbir alanın kaynağı YOKTUR ve sebebi YAZILIDIR', () => {
      const tumu = [...SATIR_ALANLARI, ...DOSYA_ALANLARI];
      expect(tumu.filter((a) => a.durum !== 'ARSIVDE' && a.kaynak !== null)).toEqual([]);
      expect(parkSebepsizler(tumu)).toEqual([]);
      // ve park GERÇEKTEN var — "hepsi arşivde" diyen bir bildirim bu yasayı boşa düşürürdü
      expect(tumu.filter((a) => a.durum !== 'ARSIVDE').length).toBeGreaterThan(0);
    });

    it('dosyayı açan kapanış sebebi enum\'da GERÇEKTEN var', () => {
      const sema = oku('prisma/schema.prisma');
      const bas = sema.indexOf('enum ActiveMissionCloseReason {');
      expect(bas).toBeGreaterThan(0);
      const blok = sema.slice(bas, sema.indexOf('}', bas));
      expect(blok).toContain(DUSUS_SEBEBI);
    });

    it('desenler YALNIZ arşivdeki dosya kolonlarından okunur', () => {
      const arsivde = new Set(
        DOSYA_ALANLARI.filter((a) => a.durum === 'ARSIVDE').map((a) => a.kaynak as string),
      );
      expect(DESENLER.length).toBeGreaterThan(3);
      const sapan: string[] = [];
      for (const d of DESENLER) {
        expect(d.olcut.length).toBeGreaterThan(0);
        for (const o of d.olcut) if (!arsivde.has(o)) sapan.push(`${d.kimlik}:${o}`);
      }
      expect(sapan).toEqual([]);
    });

    it('her desen bir SEANS yazar (teşhis tek başına bir hüküm değildir)', () => {
      const seanssiz = DESENLER.filter(
        (d) => d.seansEN.trim().length < 10 || d.seansTR.trim().length < 10,
      );
      expect(seanssiz.map((d) => d.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-6 — EŞİK UYDURULMAZ', () => {
    it('her eşik YAZILI bir dayanak taşır', () => {
      expect(ESIKLER.length).toBeGreaterThanOrEqual(5);
      const dayanaksiz = ESIKLER.filter((e) => !e.dayanak || e.dayanak.trim().length < 40);
      expect(dayanaksiz.map((e) => e.kimlik)).toEqual([]);
    });

    it('ZİNCİR ve GÜN merdivenleri KESİN ARTAN, değerler pozitif tam sayı', () => {
      for (const olcu of ['ZINCIR', 'GUN'] as const) {
        const degerler = ESIKLER.filter((e) => e.olcu === olcu).map((e) => e.deger);
        expect(degerler.length).toBeGreaterThan(1);
        for (let i = 0; i < degerler.length; i++) {
          const v = degerler[i];
          expect(typeof v === 'number' && Number.isInteger(v) && v > 0).toBe(true);
          if (i > 0) expect(v as number).toBeGreaterThan(degerler[i - 1] as number);
        }
      }
    });

    it('OLAY eşiğinin SAYISI YOKTUR — dosyayı takvim değil düşüş açar', () => {
      const olay = ESIKLER.filter((e) => e.olcu === 'OLAY');
      expect(olay.length).toBeGreaterThan(0);
      expect(olay.filter((e) => e.deger !== null).map((e) => e.kimlik)).toEqual([]);
    });

    it('taban ölçü (3,7 sn) kaynağında YAZILI ve kıyas bandı ÇALIŞTIRILABİLİR sabitten', () => {
      // Kalibrasyon BEYANI bilerek yorumdan okunur: yayınlanmış ölçüm kaydı odur.
      const ham = oku(TABAN_OLCU.dayanakDosyasi);
      expect(ham).toContain('3,7 sn');
      expect(ham).toMatch(/ALT SINIRI/);
      expect(TABAN_OLCU.zincirAltSinirSn).toBeCloseTo(3.7, 5);

      // Kıyas ise KODDAN: günlük hedef bandı gerçek sabitlerden okunur.
      const govde = yorumsuz(ham);
      const hedefler = [...govde.matchAll(/targetScore:\s*(\d+)/g)].map((m) => Number(m[1]));
      expect(hedefler.length).toBeGreaterThan(4);
      expect(Math.min(...hedefler)).toBe(TABAN_OLCU.gunlukHedefAlt);
      expect(Math.max(...hedefler)).toBe(TABAN_OLCU.gunlukHedefUst);

      // Salonun ilk eşiği günlük hedefin ÇOK ALTINDA olmalı: fazladan iş İSTENMEZ.
      const ilkZincir = ESIKLER.find((e) => e.olcu === 'ZINCIR')?.deger as number;
      expect(ilkZincir).toBeLessThan(TABAN_OLCU.gunlukHedefAlt);
    });

    it('ilk satırın dayanağı CANLI: isFirstChainOfDay gerçekten üretiliyor', () => {
      const govde = yorumsuz(oku('src/features/mission/mission.progress.service.ts'));
      expect(govde).toMatch(/isFirstChainOfDay\s*=\s*type === 'EXECUTE'/);
      expect(govde).toMatch(/dailyChainDate/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-7 — ÖDÜL TEKRARLANMAZ', () => {
    it('ikinci geçiş ödemez ama sıralamaya girer', () => {
      expect(IKINCI_GECIS.odulOder).toBe(false);
      expect(IKINCI_GECIS.p1xBasar).toBe(false);
      expect(IKINCI_GECIS.siralamayaGirer).toBe(true);
    });

    it('gün+oyuncu kilidi KAYNAKTA canlı (söz değil YAPI)', () => {
      const govde = yorumsuz(oku(IKINCI_GECIS.kilitDosyasi));
      expect(govde).toMatch(
        new RegExp(`function ${IKINCI_GECIS.kilitSembolu}\\s*\\(`),
      );
      expect(govde).toContain(IKINCI_GECIS.kilitKalibi);
      // atomik claim-if-absent: get→grant→set yarışı bilerek kapatılmış
      expect(govde).toMatch(/redisClient\.set\(key,\s*'1',\s*\{\s*NX:\s*true/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-8 — DİL', () => {
    it('tarama kapsamı dolu (boş liste yeşil vermez)', () => {
      expect(oyuncuMetinleri().length).toBeGreaterThan(20);
      expect(YASAK_ACILIYET.length).toBeGreaterThan(5);
      expect(YASAK_REFERANS_IP.length).toBeGreaterThan(3);
      // ve tarayıcının kendisi ISIRIYOR mu: bilinen bir yasak kelime yakalanmalı
      const sahte = ['record hall'];
      expect(yasakIsabetleri(sahte).length).toBeGreaterThan(0);
    });

    it('sahte aciliyet / geri sayım dili yok', () => {
      expect(yasakIsabetleri(YASAK_ACILIYET)).toEqual([]);
    });

    it('zar dili yok — "yazar" içindeki "zar" ısırmaz (kelime sınırı)', () => {
      expect(yasakIsabetleri(YASAK_ZAR)).toEqual([]);
      expect(kelimeler('Satırı koşunun kendisi yazar.').has('zar')).toBe(false);
    });

    it('sakinleştirme dili yok — zorluk bir bedel değil MÜLKİYET KANITI', () => {
      expect(yasakIsabetleri(YASAK_SAKINLESTIRME)).toEqual([]);
    });

    it('saklama penceresi / çürüme dili yok', () => {
      expect(yasakIsabetleri(YASAK_SAKLAMA)).toEqual([]);
    });

    it('REFERANS IP\'si taşınmadı — alınan MEKANİZMA, ad değil', () => {
      expect(yasakIsabetleri(YASAK_REFERANS_IP)).toEqual([]);
      const gerekce = KOPYALANMAYANLAR.find((k) => k.kimlik === 'referans-ip');
      expect(gerekce?.niye.length).toBeGreaterThan(40);
      expect(KOPYALANMAYANLAR.length).toBeGreaterThanOrEqual(5);
    });

    it('EN kanonik: her parçanın EN metni var; TR yoksa mühürlü sebebi vardır', () => {
      const ensiz = METINLER.filter((m) => !m.enMetin || m.enMetin.trim().length < 3);
      expect(ensiz.map((m) => m.kimlik)).toEqual([]);
      // TR'siz olanlar YALNIZ mantra ailesidir ([K-BLOK]: ustanın sesi tek dilde)
      const trsiz = METINLER.filter((m) => m.trMetin === null).map((m) => m.kimlik);
      expect(trsiz.every((k) => k.startsWith('mantra'))).toBe(true);
      expect(trsiz.length).toBeGreaterThan(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-9 — ÖLÇÜLMEMİŞ MALİYET EKLENMEZ', () => {
    it('CANLI her hareket RDLMotion kapısından geçer', () => {
      const canli = HAREKET.filter((h) => h.durum === 'CANLI');
      expect(canli.length).toBeGreaterThan(0);
      const sapan = canli.filter(
        (h) => !h.rdlYolu || !/^RDLMotion\.(honest|akici)\(/.test(h.rdlYolu),
      );
      expect(sapan.map((h) => `${h.kimlik}:${h.rdlYolu}`)).toEqual([]);
    });

    it('hareket yolları KAPALI RDL sözlüğünden token kullanır', () => {
      const sapan: string[] = [];
      for (const h of HAREKET) {
        if (!h.rdlYolu) continue;
        for (const m of h.rdlYolu.matchAll(/RDLMotion\.([a-zA-Z]+)/g)) {
          const tok = m[1];
          if (tok === 'honest' || tok === 'akici') continue;
          if (!RDL_HAREKET_TOKENLARI.includes(tok)) sapan.push(`${h.kimlik}:${tok}`);
        }
      }
      expect(sapan).toEqual([]);
    });

    it('doğrudan withAnimation(.easeInOut(duration:)) kaçağı bildirimde YOK', () => {
      // ⚠ YORUM AYIKLANIR: bildirimin kendi belgesi bu kaçağı ALINTILIYOR
      // ([[feedback_yorum_kodu_taklit_eder]]) — ham tarama kendi belgesini
      // kanıt sanardı ve nöbet ilk koşuda tam olarak buna takıldı.
      const bildirim = yorumsuz(oku('src/content/kayit-salonu/kayit-salonu.icerik.ts'));
      expect(bildirim).not.toMatch(/withAnimation\(\s*\.easeInOut\(duration:/);
    });

    it('ÖLÇÜLMEMİŞ bir CANLI efektin tek meşru dayanağı EMSAL yeniden-kullanımıdır', () => {
      const sapan = HAREKET.filter(
        (h) => h.durum === 'CANLI' && !h.olculdu && !h.dayanak.startsWith('EMSAL'),
      );
      expect(sapan.map((h) => `${h.kimlik}:${h.dayanak.slice(0, 24)}`)).toEqual([]);
    });

    it('ölçülmemiş YENİ maliyet sınıfı (Canvas/TimelineView) CANLI olamaz', () => {
      const sapan = HAREKET.filter(
        (h) => h.durum === 'CANLI' && h.timelineViewVeyaCanvas && !h.olculdu,
      );
      expect(sapan.map((h) => h.kimlik)).toEqual([]);
    });

    it('her hareketin REDUCE MOTION hâli yazılı — boşluk değil DÜRÜST hâl', () => {
      const sapan = HAREKET.filter(
        (h) => !h.reduceMotionHali || h.reduceMotionHali.trim().length < 20,
      );
      expect(sapan.map((h) => h.kimlik)).toEqual([]);
    });

    it('repeatForever varsa onDisappear ile DURUR', () => {
      const sapan = HAREKET.filter(
        (h) => h.repeatForever && !h.yasamDongusu.includes('onDisappear'),
      );
      expect(sapan.map((h) => h.kimlik)).toEqual([]);
      const dongusuz = HAREKET.filter((h) => h.yasamDongusu.trim().length < 4);
      expect(dongusuz.map((h) => h.kimlik)).toEqual([]);
    });

    it('izole ses YOK — kutlama achievement host\'a bağlanır', () => {
      expect(HAREKET.filter((h) => h.izoleSes).map((h) => h.kimlik)).toEqual([]);
    });

    it('PARK edilen efektin bile Reduce Motion\'da GÖRÜNEN bir hâli var', () => {
      const park = HAREKET.filter((h) => h.durum === 'PARK-OLCUM');
      expect(park.length).toBeGreaterThan(0);
      for (const h of park) {
        expect(h.rdlYolu).toBeNull();
        expect(h.dayanak.length).toBeGreaterThan(40);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-10 — ULAŞILABİLİRLİK', () => {
    it('her katmanın bir yüzeyi var ve ≤2 dokunuşta açılır', () => {
      expect(YUZEYLER.length).toBe(KATMANLAR.length);
      const uzak = YUZEYLER.filter((y) => y.dokunusSayisi > 2 || y.dokunusSayisi < 1);
      expect(uzak.map((y) => `${y.katman}:${y.dokunusSayisi}`)).toEqual([]);
    });

    it('hedef alanı ≥44pt ve tap jesti VoiceOver\'a DÜĞME der', () => {
      const kucuk = YUZEYLER.filter((y) => y.hedefAlaniPt < 44);
      expect(kucuk.map((y) => `${y.katman}:${y.hedefAlaniPt}`)).toEqual([]);
      const sessiz = YUZEYLER.filter((y) => y.voiceOverRolu !== 'DÜĞME');
      expect(sessiz.map((y) => y.katman)).toEqual([]);
    });

    it('her katmanın BOŞ DURUMU yazılı ve bir çıkış adresi veriyor', () => {
      const kimlikler = new Set(METINLER.map((m) => m.kimlik));
      const eksik = KATMANLAR.filter((k) => !kimlikler.has(k.bosDurumKimligi));
      expect(eksik.map((k) => k.kimlik)).toEqual([]);
      for (const k of KATMANLAR) {
        const metin = METINLER.find((m) => m.kimlik === k.bosDurumKimligi);
        expect(metin?.enMetin.length ?? 0).toBeGreaterThan(40);
        expect(metin?.yuzey).toMatch(/empty/);
      }
    });
  });
});
