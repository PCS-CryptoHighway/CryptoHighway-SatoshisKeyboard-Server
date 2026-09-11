/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ASILI TABELA NÖBETİ — on bir yasa (2026-09-10 · YASA-11: 2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/asili-tabela/asili-tabela.icerik.ts` bildirimini
 * çivileler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1   KANALSIZ İÇERİK YOK       her parça kapalı sözlükten bir kanal
 *                                     taşır VE o kanal repoda CANLI (TANIM +
 *                                     ÇAĞRI + bayraksızlık AYRI AYRI ölçülür)
 *  YASA-2   ORAN İLAN EDİLMİŞ, SABİT  satır ŞEKLİ kilitli — kademe/çarpan
 *                                     alanı EKLENEMEZ; tam sayı, zarsız
 *  YASA-2b  KESE MUTLAK SAYI DEĞİL    canlı çıpanın KATI; çıpa TANIM olarak
 *                                     canlı dosyada duruyor
 *  YASA-3   KOTA SATIN ALINAMAZ       kişiye özel, dönem başına, genişletme
 *                                     kodu YOK
 *  YASA-4   GİRDİ SATIN ALINAMAZ      girdi bir SAYAÇ; itemCode girdisi YOK,
 *                                     ters yön YOK
 *  YASA-5   ÇIKTI REFORGE SARFI DEĞİL yasak küme CANLI KAYNAKTAN okunur
 *                                     (elle yazılmış ikinci liste YASAK)
 *  YASA-6   SAHTE ACİLİYET YOK        geri sayım/son şans + zar + sakinleştirme
 *  YASA-7   SIRALAMA ÜSTTE KALIR      tabela skora dokunmaz
 *  YASA-8   KAZANILAN ≠ SATIN ALINAN  token kümeleri KESİŞMEZ; bu yüzeyde
 *                                     satın alma çağrısı YOK
 *  YASA-9   SAYAÇ DÜŞÜRÜLMEZ          `dailyChainCount` OKUNUR, tüketilmez
 *                                     (kardeş hat SEFER onu eşik olarak okuyor)
 *  YASA-10  PARK SEBEPSİZ OLMAZ       kapalı satır + park edilen efekt
 *                                     gerekçesini YAZILI taşır
 *  YASA-11  TEK GERÇEK, İKİ AD +      üretim adı dosyaya BAĞLI; park sebebi
 *           PARK SAYISINI TAŞIR       ÖLÇÜLMÜŞ sayı taşır ("ölçmedim" ile
 *                                     "ölçtüm, kırmızı" aynı şekle sahip olamaz)
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): YASA-1
 *   "sembol dosyada geçiyor mu" DEMEZ. TANIM rolünü ayrı, ÇAĞRI rolünü ayrı
 *   sayar ve YORUMLARI AYIKLAR ([[feedback_yorum_kodu_taklit_eder]]) — bu
 *   dosyanın kendi başlığı zaten kusurun metnini alıntılıyor.
 *
 * ⚠ VAKUM ([[feedback_vakum_basari]]): her tarama önce KENDİ GİRDİSİNİN dolu
 *   olduğunu kanıtlar. `all([])` yeşildir ve hiçbir şey söylemez.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  YASAK_ACILIYET,
  YASAK_ZAR,
  YASAK_SAKINLESTIRME,
  KANAL_KANITLARI,
  KESE_CIPASI,
  TABELA,
  DONEM,
  CIVILER,
  KOPYALANMAYANLAR,
  HAREKET,
  UX,
  METINLER,
  KIMLIK,
  type KazanimKanali,
} from '../../src/content/asili-tabela/asili-tabela.icerik';

const KOK = path.resolve(__dirname, '../..');
const BILDIRIM = 'src/content/asili-tabela/asili-tabela.icerik.ts';

const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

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

/** Oyuncunun GÖRDÜĞÜ tüm metinler — yasak sözlük taraması bunları görür. */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const s of TABELA) {
    cikti.push(s.tabelaEn, s.tabelaTr);
    if (s.kapaliSebebiEn) cikti.push(s.kapaliSebebiEn);
    if (s.kapaliSebebiTr) cikti.push(s.kapaliSebebiTr);
  }
  cikti.push(DONEM.sifirlanmaEn, DONEM.sifirlanmaTr);
  return cikti;
}

/**
 * YALNIZ KOD — yorumlar VE dize sabitleri sökülür.
 *
 * 🔴 BU HELPER BİR KUSURDAN DOĞDU (M0 iki kez kırmızı yandı): bildirim,
 *    YASAKLADIĞI şeyin ADINI taşıyor (`KOPYALANMAYANLAR[].sebep` içinde
 *    "DEPTH [3×1.00…]", `HAREKET.yasakYol` içinde "withAnimation(...)").
 *    Yorum ayıklamak YETMEDİ çünkü bunlar yorum değil DEĞER.
 *    [[feedback_yorum_kodu_taklit_eder]]'in kardeşi: **beyan da kusurun
 *    metnini alıntılar.** Ayrım semantiktir ve bu dosya için kesindir:
 *    bir MEKANİZMA koddur, dize değildir. Bu bildirimde çalışan tek şey kod
 *    olduğuna göre, mekanik taraması yalnız kodu görmelidir.
 */
function kodGovdesi(goreli: string): string {
  return yorumsuz(oku(goreli))
    .replace(/`(?:[^`\\]|\\.)*`/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, '""')
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
}

/** `sembol` o dosyada TANIM rolünde mi (çağrı taklidi SAYILMAZ). */
function tanimVarMi(kaynak: string, sembol: string): boolean {
  const s = sembol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const kaliplar = [
    new RegExp(`function\\s+${s}\\s*[(<]`),
    new RegExp(`(const|let|var)\\s+${s}\\s*[:=]`),
    new RegExp(`export\\s+(const|function|async\\s+function)\\s+${s}\\b`),
  ];
  return kaliplar.some((r) => r.test(kaynak));
}

describe('ASILI TABELA NÖBETİ', () => {
  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('VAKUM: bildirimde içerik ve kanal kanıtı GERÇEKTEN var', () => {
      expect(METINLER.length).toBeGreaterThanOrEqual(8);
      expect(TABELA.length).toBeGreaterThanOrEqual(2);
      expect(KANAL_KANITLARI.length).toBeGreaterThanOrEqual(2);
      expect(KANALLAR.length).toBeGreaterThan(5);
    });

    it('her içerik parçası KAPALI sözlükten bir kanal taşır', () => {
      const kanalsiz: string[] = [];
      for (const m of METINLER) {
        if (!m.kanal || !KANALLAR.includes(m.kanal as KazanimKanali)) {
          kanalsiz.push(`${m.kimlik} → ${String(m.kanal)}`);
        }
      }
      for (const s of TABELA) {
        if (!s.kanal || !KANALLAR.includes(s.kanal as KazanimKanali)) {
          kanalsiz.push(`${s.kod} → ${String(s.kanal)}`);
        }
      }
      expect(kanalsiz).toEqual([]);
    });

    it('her kanal kanıtı TANIM rolünde var (varlık ≠ rol)', () => {
      const eksik: string[] = [];
      for (const k of KANAL_KANITLARI) {
        const govde = yorumsuz(oku(k.dosya));
        if (!tanimVarMi(govde, k.tanimSembolu)) {
          eksik.push(`${k.tanimSembolu} TANIM DEĞİL → ${k.dosya}`);
        }
      }
      expect(eksik).toEqual([]);
    });

    it('her kanal kanıtı ÇAĞRI rolünde var (yorum satırı kanıt değildir)', () => {
      const eksik: string[] = [];
      for (const k of KANAL_KANITLARI) {
        const govde = yorumsuz(oku(k.cagriDosyasi));
        if (!govde.includes(k.cagriKalibi)) {
          eksik.push(`${k.cagriKalibi} ÇAĞRI YOK → ${k.cagriDosyasi}`);
        }
      }
      expect(eksik).toEqual([]);
    });

    it('kanallar BAYRAKSIZ — hiçbiri karanlık bir bayrağın arkasında değil', () => {
      for (const k of KANAL_KANITLARI) expect(k.bayrak).toBeNull();

      // Yapısal kanıt: `/daily-challenge` mount'u SÜTUN 0'da, yani hiçbir
      // `if (...) {` bloğunun İÇİNDE değil. `LFA_ONLY_LAUNCH` blokları
      // girintili yazıyor — girintisiz satır blok dışındadır.
      const app = yorumsuz(oku('src/app.ts'));
      expect(app).toMatch(/\napp\.use\('\/daily-challenge', dailyChallengeRouter\)/);
      expect(app).toMatch(/\napp\.use\('\/lfa', lfaRouter\)/);

      // Uçların kendi dosyalarında bayrak okuması SIFIR olmalı.
      for (const yol of [
        'src/features/daily-challenge/daily-challenge.route.ts',
        'src/features/lfa/lfa.route.ts',
      ]) {
        const govde = yorumsuz(oku(yol));
        expect(govde).not.toMatch(/ENABLED/);
      }
    });

    it('bildirim KARANLIK kanal adlarına yaslanmıyor', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      const karanlik = ['QUESTS_ENABLED', 'SEASON_ENABLED', 'EVENTS_ENABLED', 'FIGHTARENA_ENABLED'];
      const isabet = karanlik.filter((f) => govde.includes(f));
      expect(isabet).toEqual([]);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-2 — ORAN İLAN EDİLMİŞ ve SABİT', () => {
    /**
     * Satırın ŞEKLİ kilitli. Bir kademe/çarpan alanı EKLEMEK bu testi kırar —
     * kural metinde değil ŞEKİLDE durur, çünkü metin taraması yeni bir alan
     * adını (`carpan2`, `tier`, `depth`) göremez.
     */
    const IZINLI_ALANLAR = [
      'kod', 'ad', 'adTR',
      'fazlaZincir', 'keseKati', 'kota', 'kotaGenisletmeKodu',
      'durum', 'kapaliSebebiEn', 'kapaliSebebiTr',
      'tabelaEn', 'tabelaTr', 'kanal', 'token',
    ].sort();

    it('VAKUM: tabela boş değil', () => {
      expect(TABELA.length).toBeGreaterThanOrEqual(2);
    });

    it('satır ŞEKLİ kilitli — kademe/çarpan alanı EKLENEMEZ', () => {
      const sapan: string[] = [];
      for (const s of TABELA) {
        const alanlar = Object.keys(s).sort();
        if (JSON.stringify(alanlar) !== JSON.stringify(IZINLI_ALANLAR)) {
          sapan.push(`${s.kod} → ${alanlar.join(',')}`);
        }
      }
      expect(sapan).toEqual([]);
    });

    it('oranlar TAM SAYI ve pozitif — kesir/oran kayması yok', () => {
      for (const s of TABELA) {
        expect(Number.isInteger(s.fazlaZincir)).toBe(true);
        expect(s.fazlaZincir).toBeGreaterThan(0);
        expect(Number.isInteger(s.keseKati)).toBe(true);
        expect(s.keseKati).toBeGreaterThan(0);
      }
    });

    it('bildirimde kademe/kayma MEKANİĞİ yok (yorum VE dize ayıklanır)', () => {
      const kod = kodGovdesi(BILDIRIM);
      const yasakMekanik = ['DEPTH', 'slippage', 'kademeFiyati', 'Math.random'];
      const isabet = yasakMekanik.filter((y) => kod.includes(y));
      expect(isabet).toEqual([]);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-2b — KESE MUTLAK SAYI DEĞİL, CANLI ÇIPANIN KATI', () => {
    it('mutlak kese YASAK — çıpa katı kullanılır', () => {
      expect(KESE_CIPASI.mutlakKese).toBeNull();
      expect(KESE_CIPASI.birim).toBe('P1X');
    });

    it('çıpa CANLI dosyada TANIM olarak duruyor', () => {
      const govde = yorumsuz(oku(KESE_CIPASI.dosya));
      expect(tanimVarMi(govde, KESE_CIPASI.sembol)).toBe(true);
      // Çıpanın kendi sabiti de canlı olmalı — ölçüm bir hikâye değil.
      expect(govde).toMatch(/DAILY_STREAK_P1X_PER_DAY\s*=\s*\d+/);
    });

    it('günlük tavan YAZILI ve sınırlı (sekiz birim kese)', () => {
      const tavan = TABELA.reduce((t, s) => t + s.keseKati * s.kota, 0);
      expect(tavan).toBeGreaterThan(0);
      expect(tavan).toBeLessThanOrEqual(8);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-3 — KOTA KİŞİYE AİT ve SATIN ALINAMAZ', () => {
    it('her satırda sonlu, pozitif, kişiye özel kota var', () => {
      for (const s of TABELA) {
        expect(Number.isInteger(s.kota)).toBe(true);
        expect(s.kota).toBeGreaterThan(0);
        expect(s.kota).toBeLessThanOrEqual(10);
      }
    });

    it('kota GENİŞLETME kodu hiçbir yerde YOK', () => {
      const satilan = TABELA.filter((s) => s.kotaGenisletmeKodu !== null).map((s) => s.kod);
      expect(satilan).toEqual([]);
      expect(CIVILER.kotaSatilir).toBe(false);
      expect(CIVILER.kotaGenisletmeKodu).toBeNull();
    });

    it('dönem mandalı canlı desenden kopyalanmış, telafi YOK', () => {
      expect(DONEM.anahtar).toBe('dayKeyUtc');
      expect(DONEM.telafiEdilir).toBe(false);
      expect(DONEM.geriSayimGosterilir).toBe(false);
      // Desenin canlı emsali gerçekten duruyor mu — iddia koda vurulur.
      const sema = oku('prisma/schema.prisma');
      expect(sema).toMatch(/@@unique\(\[userId,\s*questId,\s*dayKeyUtc\]\)/);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-4 — GİRDİ SATIN ALINAMAZ', () => {
    it('girdi bir SAYAÇ — itemCode girdisi YOK, ters yön YOK', () => {
      expect(CIVILER.girdiKodu).toBeNull();
      expect(CIVILER.tersYon).toBe(false);
      expect(CIVILER.girdiSayaci).toBe('UserMissionProgress.dailyChainCount');
    });

    it('girdi sayacı CANLI şemada ve CANLI kodda gerçekten var', () => {
      expect(oku('prisma/schema.prisma')).toMatch(/dailyChainCount\s+Int/);
      const govde = yorumsuz(oku('src/features/mission/mission.progress.service.ts'));
      expect(govde).toContain('dailyChainCount');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-5 — ÇIKTI QUANTUM REFORGE SARFI DEĞİL', () => {
    /**
     * Yasak küme ELLE YAZILMAZ — canlı kaynaktan sökülür. Elle yazılan ikinci
     * bir liste bir gün ayrışır ve nöbet yeşil kalırdı
     * ([[feedback_mutasyon_yesil_kalirsa]]: kural İKİ YERDE ise mutasyon
     * yeşil kalır).
     */
    function canliSarfKodlari(): string[] {
      const govde = yorumsuz(oku('src/features/lfa/lfa.drop.ts'));
      const m = govde.match(/BASIC_CONSUMABLE_CODES\s*=\s*\[([^\]]+)\]/);
      if (!m) return [];
      return m[1]
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }

    it('VAKUM: canlı sarf listesi GERÇEKTEN okundu (boş liste zafer değildir)', () => {
      const kodlar = canliSarfKodlari();
      expect(kodlar.length).toBeGreaterThanOrEqual(3);
      expect(kodlar).toContain('REFINEMENT_BOOST_SCROLL');
      expect(kodlar).toContain('REFINEMENT_COPY_SCROLL');
      expect(CIVILER.yasakCiktiKaynagi).toContain('BASIC_CONSUMABLE_CODES');
    });

    it('çıktı bir itemCode DEĞİL, ve sarf kodlarından hiçbiri değil', () => {
      const kodlar = canliSarfKodlari();
      expect(CIVILER.ciktiItemKodu).toBeNull();
      expect(CIVILER.ciktiBirimi).toBe('P1X');
      if (CIVILER.ciktiItemKodu !== null) {
        expect(kodlar).not.toContain(CIVILER.ciktiItemKodu);
      }
    });

    it('bildirim hiçbir sarf kodunu ÇIKTI olarak adlandırmıyor', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      const isabet = canliSarfKodlari().filter((k) => govde.includes(k));
      expect(isabet).toEqual([]);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-6 — SAHTE ACİLİYET + ZAR + SAKİNLEŞTİRME YOK', () => {
    it('VAKUM: yasak sözlükler ve oyuncu metinleri dolu', () => {
      expect(YASAK_ACILIYET.length).toBeGreaterThan(5);
      expect(YASAK_ZAR.length).toBeGreaterThan(5);
      expect(YASAK_SAKINLESTIRME.length).toBeGreaterThan(3);
      expect(oyuncuMetinleri().length).toBeGreaterThanOrEqual(20);
    });

    it('hiçbir oyuncu metninde geri sayım / "son şans" dili yok', () => {
      const isabet: string[] = [];
      for (const t of oyuncuMetinleri()) {
        const alt = t.toLowerCase();
        for (const y of YASAK_ACILIYET) if (alt.includes(y)) isabet.push(`${y} → ${t.slice(0, 50)}`);
      }
      expect(isabet).toEqual([]);
    });

    it('hiçbir oyuncu metninde zar dili yok — tabela ilan edilmiştir', () => {
      const isabet: string[] = [];
      for (const t of oyuncuMetinleri()) {
        const alt = t.toLowerCase();
        for (const y of YASAK_ZAR) if (alt.includes(y)) isabet.push(`${y} → ${t.slice(0, 50)}`);
      }
      expect(isabet).toEqual([]);
    });

    it('hiçbir oyuncu metninde "sakinleştirme" dili yok', () => {
      const isabet: string[] = [];
      for (const t of oyuncuMetinleri()) {
        const alt = t.toLowerCase();
        for (const y of YASAK_SAKINLESTIRME) if (alt.includes(y)) isabet.push(`${y} → ${t.slice(0, 50)}`);
      }
      expect(isabet).toEqual([]);
    });

    it('pencere bir GERÇEK olarak yazılır, bir baskı aracı olarak değil', () => {
      expect(DONEM.sifirlanmaEn).toContain('00:00 UTC');
      expect(DONEM.geriSayimGosterilir).toBe(false);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-7 — SIRALAMA ÜSTTE KALIR', () => {
    it('tabela skora dokunmaz — beyan', () => {
      expect(CIVILER.skoraDokunur).toBe(false);
    });

    it('bildirimde skor/sıralama YAZAN bir sembol yok', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      const yasak = ['scoreBN', 'leaderboardQueue', 'yuksekSuIsaretiYaz', 'peakCombo'];
      expect(yasak.filter((y) => govde.includes(y))).toEqual([]);
    });

    it('sıralamanın ham vuruş saydığı CANLI kodda hâlâ doğru', () => {
      const govde = yorumsuz(oku('src/features/lfa/lfa.redis.ts'));
      expect(govde).toMatch(/scoreBN/);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-8 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('token kümeleri KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
      const kesisim = KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t));
      expect(kesisim).toEqual([]);
    });

    it('KANIT taşıyan her unsur brandGold, BİLGİ taşıyan hiçbiri değil', () => {
      expect(UX.kanitTokeni).toBe('brandGold');
      expect(KAZANIM_TOKENLARI).toContain(UX.kanitTokeni);
      expect(KAZANIM_TOKENLARI).not.toContain(UX.bilgiTokeni);
      expect(UX.kanitTasiyanUnsurlar.length).toBeGreaterThan(0);
      expect(UX.bilgiTasiyanUnsurlar.length).toBeGreaterThan(0);
    });

    it('bu yüzeyde satın alma çağrısı YOK', () => {
      expect(UX.satinAlmaCagrisiVar).toBe(false);
      const govde = yorumsuz(oku(BILDIRIM));
      const yasak = ['pushPurchase', 'paywallView', 'StoreKit', 'purchaseCTA'];
      expect(yasak.filter((y) => govde.includes(y))).toEqual([]);
    });

    it('erişilebilirlik tabanı RDL ile hizalı', () => {
      expect(UX.minHedefAlaniPt).toBeGreaterThanOrEqual(44);
      expect(UX.satirYuksekligiPt).toBeGreaterThanOrEqual(44);
      expect(UX.voiceOverRolu).toBe('button');
      expect(UX.dokunusSayisi).toBeLessThanOrEqual(3);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-9 — SAYAÇ DÜŞÜRÜLMEZ (kardeş hat çakışması)', () => {
    it('tabela sayacı tüketmez — beyan', () => {
      expect(CIVILER.sayaciDusurur).toBe(false);
    });

    it('bildirimde sayaca YAZAN bir kalıp yok', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      expect(govde).not.toMatch(/dailyChainCount\s*:/);
      expect(govde).not.toMatch(/decrement/);
    });

    it('kardeş hat SEFER o sayacı GERÇEKTEN eşik olarak okuyor', () => {
      // Bağımlılık bir yorum değil ÖLÇÜM: sayaç tüketilirse SEFER'in eşikleri
      // sessizce kırılırdı. Kardeş dosya kaybolursa bu yasa da yeniden bakılır.
      const yol = 'src/features/sefer/sefer.icerik.ts';
      if (!fs.existsSync(path.join(KOK, yol))) return;
      expect(oku(yol)).toContain('dailyChainCount');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-10 — PARK SEBEPSİZ OLMAZ', () => {
    it('KAPALI her satır gerekçesini İKİ DİLDE taşır', () => {
      const sessiz: string[] = [];
      for (const s of TABELA) {
        if (s.durum === 'KAPALI') {
          if (!s.kapaliSebebiEn || s.kapaliSebebiEn.trim().length < 20) sessiz.push(`${s.kod} EN`);
          if (!s.kapaliSebebiTr || s.kapaliSebebiTr.trim().length < 20) sessiz.push(`${s.kod} TR`);
        } else {
          if (s.kapaliSebebiEn !== null || s.kapaliSebebiTr !== null) {
            sessiz.push(`${s.kod} AÇIK ama sebep yazılı`);
          }
        }
      }
      expect(sessiz).toEqual([]);
    });

    it('en az bir satır KAPALI doğar (boş ekran yerine sebep)', () => {
      expect(TABELA.some((s) => s.durum === 'KAPALI')).toBe(true);
      expect(TABELA.some((s) => s.durum === 'ACIK')).toBe(true);
    });

    it('park edilen efekt SEBEBİNİ taşır ve varsayılan hâl STATİK', () => {
      expect(HAREKET.varsayilanHal).toBe('STATIK');
      expect(HAREKET.parkSebebi.length).toBeGreaterThan(30);
      expect(HAREKET.reduceMotionHali.length).toBeGreaterThan(30);
      expect(HAREKET.repeatForeverKullanilir).toBe(false);
      expect(HAREKET.kutlamaVar).toBe(false);
      expect(HAREKET.kutlamaSebebi.length).toBeGreaterThan(20);
    });

    it('doğrudan `withAnimation` YASAK, tek izinli yol RDLMotion', () => {
      expect(HAREKET.izinliYol).toContain('RDLMotion');
      expect(HAREKET.yasakYol).toContain('withAnimation');
      // Mekanik taraması KODA bakar: `yasakYol` bir DEĞER, bir çağrı değil.
      expect(kodGovdesi(BILDIRIM)).not.toMatch(/withAnimation\s*\(/);
    });

    it('KOPYALANMAYANLAR dolu ve her kalem gerekçeli', () => {
      expect(KOPYALANMAYANLAR.length).toBeGreaterThanOrEqual(4);
      for (const k of KOPYALANMAYANLAR) {
        expect(k.kalem.trim().length).toBeGreaterThan(5);
        expect(k.sebep.trim().length).toBeGreaterThan(20);
      }
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  describe('YASA-11 — TEK GERÇEK, İKİ AD + PARK SAYISINI TAŞIR', () => {
    it('üretim adı (sabit-tabela-tezgahi) bu dosyaya BAĞLI — plan defteri ile bildirim ayrışamaz', () => {
      expect(KIMLIK.uretimAdi).toBe('sabit-tabela-tezgahi');
      expect(KIMLIK.icAd).toBe('asili-tabela');
      expect(BILDIRIM).toContain(`/${KIMLIK.icAd}/`);
      expect(METINLER.find((m) => m.kimlik === 'baslik')?.enMetin).toBe(KIMLIK.adEN);
      expect(METINLER.find((m) => m.kimlik === 'baslik')?.trMetin).toBe(KIMLIK.adTR);
    });

    it('park sebebi ÖLÇÜLMÜŞ bir sayı taşır — "ölçmedim" ile "ölçtüm, kırmızı" aynı şekle sahip olamaz', () => {
      expect(HAREKET.parkSebebi).toMatch(/\d+\s*fps/i);
      expect(HAREKET.parkSebebi).toMatch(/ms\/s/i);
      expect(HAREKET.tabanOlcumu).toContain('OLCUM.md');
      // Taban dosyası bu depoda değil (iki repo birbirine BAĞLANMAZ); ama
      // sayının kaynağı ADIYLA yazılıdır ve bir ms iddiası YOKTUR.
      expect(HAREKET.kareButcesiMs).toBeNull();
      expect(HAREKET.yeniKatman).toBe(0);
    });

    it('izinli yol GERÇEK çağrı biçimi — RDLMotion + travel:false (Reduce Motion kapısı)', () => {
      expect(HAREKET.izinliYol).toMatch(/^RDLMotion\./);
      expect(HAREKET.izinliYol).toContain('travel: false');
      expect(HAREKET.rdlToken).toBe('state');
      expect(HAREKET.acilisKosulu).toMatch(/HUD/);
    });
  });
});
