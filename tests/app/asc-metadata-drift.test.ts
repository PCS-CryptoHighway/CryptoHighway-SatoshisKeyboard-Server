/**
 * MAĞAZA METNİ SAPMA NÖBETİNİN NÖBETİ (2026-08-22)
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════════
 * Repo spec'i ile CANLI App Store sayfası arasındaki sapmayı ÖLÇEN hiçbir
 * nöbet yoktu; sapma ancak bir insan iki sekmeyi yan yana açarsa görülüyordu
 * (öyle görüldü: name · subtitle · keywords ÜÇÜ DE sapmıştı). `scripts/`
 * altında ASC'ye bakan 12 script vardı, `tests/` altında onlara bakan SIFIR.
 *
 * ═══ NEDEN BU DOSYA AĞA ÇIKMAZ ═══════════════════════════════════════════════
 * Nöbet ağ bağımlıdır ve ağ bağımlı bir nöbette **"fark yok" ile "API cevap
 * vermedi" AYNI ŞEKLE sahiptir** (exit 0 · boş liste). Bu yüzden ölçümün
 * ÇEKİRDEĞİ (`parseSpec` · `diffMetadata`) saf tutuldu ve ağ ayağı
 * (`fetchLive`) taşıyıcıyı parametre olarak alıyor. Buradaki testler o iki
 * şeklin AYRIŞTIĞINI sahte taşıyıcıyla kanıtlar — gerçek ağ olmadan.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════════
 *   1. `parseSpec` ASLA yarım/boş nesne döndürmez — çapası kayarsa THROW eder.
 *      ('spec okunamadı' ile 'spec boş' KASTEN farklı iki hatadır.)
 *   2. `diffMetadata` planlı sapmayı ALAN ADIYLA bulur; aynı iki nesnede boş
 *      liste döndürür (yani "hep dolu" diye kaba bir yeşil de veremez).
 *   3. `fetchLive` ölçemediğinde `{ok:false}` döner — BOŞ AMA BAŞARILI harita
 *      ASLA döndürmez. O harita "sapma yok" diye okunurdu.
 *
 * ⚠ Fikstürler ELLE yazılmıştır, `parseSpec` çıktısı DEĞİL: bir kapı kendi
 *   kurulumunu ölçmemelidir.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  APPLE_LIMIT,
  IZLENEN_ALANLAR,
  type CanliHaritasi,
  type MetadataAlan,
  type SpecHaritasi,
  diffMetadata,
  fetchLive,
  limitAsanlar,
  parseSpec,
  readSpec,
  specYolu,
} from '../../scripts/asc-metadata-drift';

/* ═══ ELLE YAZILMIŞ FİKSTÜRLER — parseSpec çıktısı DEĞİL ═══════════════════ */

const SPEC_FIX: SpecHaritasi = {
  'en-US': {
    name: 'CryptoHighway: Trade Sim Game',
    subtitle: 'Real prices. Real discipline.',
    keywords: 'crypto,bitcoin,paper trading,simulator',
    promotionalText: 'Live BTC/ETH/SOL prices, 100% simulated trades.',
  },
  tr: {
    name: 'CryptoHighway: Borsa Oyunu',
    subtitle: 'Gerçek fiyat, gerçek disiplin',
    keywords: 'kripto,bitcoin,simülasyon,sanal',
    promotionalText: 'Canlı BTC/ETH/SOL fiyatları, %100 simülasyon işlemler.',
  },
};

/** Spec'in birebir aynısı bir "canlı" — sapma YOK hâli. */
const CANLI_AYNI: CanliHaritasi = {
  'en-US': { ...SPEC_FIX['en-US'] },
  tr: { ...SPEC_FIX.tr },
};

function kopya<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

/* ═══ 1. AYRIŞTIRICI — SAF, HER ZAMAN KOŞAR ════════════════════════════════ */

describe('parseSpec — yarım nesne YERİNE throw', () => {
  it('🔴 VAKUM: BOŞ markdown → boş nesne DEĞİL, THROW', () => {
    // Boş nesne dönseydi `diffMetadata` hiçbir yerel gezmez, boş liste döner
    // ve nöbet "SAPMA YOK" diye YEŞİL yanardı. Kusurun tam şekli budur.
    expect(() => parseSpec('')).toThrow(/BOŞ/);
    expect(() => parseSpec('   \n\n  ')).toThrow(/BOŞ/);
  });

  it("🔴 VAKUM: 'spec okunamadı' ile 'spec boş' AYRI iki hata", () => {
    const yokYol = path.join(os.tmpdir(), 'kesinlikle-yok-asc-spec-xyz.md');
    expect(fs.existsSync(yokYol)).toBe(false);

    let okunamadi = '';
    let bos = '';
    try {
      readSpec(yokYol);
    } catch (e) {
      okunamadi = e instanceof Error ? e.message : String(e);
    }
    try {
      parseSpec('');
    } catch (e) {
      bos = e instanceof Error ? e.message : String(e);
    }

    expect(okunamadi).toMatch(/OKUNAMADI/);
    expect(bos).toMatch(/BOŞ/);
    // Teşhis bir tur gecikmesin: iki mesaj birbirinin yerine geçemez.
    expect(okunamadi).not.toEqual(bos);
    expect(okunamadi).not.toMatch(/BOŞ/);
    expect(bos).not.toMatch(/OKUNAMADI/);
  });

  it("içerik var ama '# LOCALE:' yok → THROW (sessiz boş küme değil)", () => {
    expect(() => parseSpec('# Başlık\n\nbir sürü metin\n\n```\ndeğer\n```\n')).toThrow(
      /AYRIŞTIRILAMADI/,
    );
  });

  it('elle yazılmış minimal spec DOĞRU ayrışır — çapa SEMBOLdür', () => {
    const md = [
      '# CryptoHighway',
      '## URLs & Categories (shared, all locales)', // `##` LOCALE değildir
      '',
      '# LOCALE: English (en-US) — PRIMARY',
      '### App Name (limit 30)',
      '```',
      'AD-EN',
      '```',
      'gerekçe satırı — çitin DIŞI, değere girmez',
      '### Subtitle (limit 30)',
      '```',
      'ALT-EN',
      '```',
      "### What's New — v1.2 (limit 4000)", // tabloda YOK → yok sayılmalı
      '```',
      'BU DEĞER HİÇBİR ALANA YAZILMAMALI',
      '```',
      '### Keywords (limit 100, comma-separated, no wasted spaces)',
      '```',
      'a,b,c',
      '```',
      '### Promotional Text (limit 170)',
      '```',
      'PROMO-EN',
      '```',
      '',
      '# LOCALE: Turkish (tr) — full diacritics',
      '### App Name (limit 30)',
      '```',
      'AD-TR',
      '```',
      '### Subtitle (limit 30)',
      '```',
      'ALT-TR',
      '```',
      '### Keywords (limit 100, comma-separated, no wasted spaces)',
      '```',
      'x,y,z',
      '```',
      '### Promotional Text (limit 170)',
      '```',
      'PROMO-TR',
      '```',
    ].join('\n');

    const s = parseSpec(md);
    expect(Object.keys(s).sort()).toEqual(['en-US', 'tr']);
    expect(s['en-US']).toEqual({
      name: 'AD-EN',
      subtitle: 'ALT-EN',
      keywords: 'a,b,c',
      promotionalText: 'PROMO-EN',
    });
    expect(s.tr.name).toBe('AD-TR');
    expect(s.tr.subtitle).toBe('ALT-TR');
    // "What's New" bloğu hiçbir alana sızmadı:
    expect(JSON.stringify(s)).not.toMatch(/HİÇBİR ALANA/);
  });

  it.each(IZLENEN_ALANLAR)(
    '🔴 MUTASYON: `%s` başlığı yeniden adlandırılırsa THROW — sessiz eksik YOK',
    alan => {
      const BASLIK: Record<MetadataAlan, string> = {
        name: '### App Name (limit 30)',
        subtitle: '### Subtitle (limit 30)',
        keywords: '### Keywords (limit 100, comma-separated, no wasted spaces)',
        promotionalText: '### Promotional Text (limit 170)',
      };
      const saglam = [
        '# LOCALE: English (en-US)',
        BASLIK.name,
        '```',
        'A',
        '```',
        BASLIK.subtitle,
        '```',
        'B',
        '```',
        BASLIK.keywords,
        '```',
        'C',
        '```',
        BASLIK.promotionalText,
        '```',
        'D',
        '```',
      ].join('\n');

      // ÖNCE sağlam hâlin YEŞİL olduğunu kanıtla (kapı her şeye kırmızı demiyor):
      expect(() => parseSpec(saglam)).not.toThrow();

      // SONRA tek çapayı boz → KIRMIZI, üstelik alan ADIYLA:
      const bozuk = saglam.replace(BASLIK[alan], '### Bozulmus Baslik (limit 30)');
      expect(bozuk).not.toEqual(saglam);
      expect(() => parseSpec(bozuk)).toThrow(new RegExp(`EKSİK ALAN.*${alan}`));
    },
  );

  it('çitli değeri BOŞ olan alan da THROW eder (boş dize sapma sayılmaz, kusurdur)', () => {
    const md = [
      '# LOCALE: English (en-US)',
      '### App Name (limit 30)',
      '```',
      'A',
      '```',
      '### Subtitle (limit 30)',
      '```',
      '',
      '```',
      '### Keywords (limit 100)',
      '```',
      'C',
      '```',
      '### Promotional Text (limit 170)',
      '```',
      'D',
      '```',
    ].join('\n');
    expect(() => parseSpec(md)).toThrow(/EKSİK ALAN.*subtitle/);
  });
});

/* ═══ 2. KARŞILAŞTIRICI — SAF, AĞSIZ, MUTASYON KAPISI ══════════════════════ */

describe('diffMetadata — planlı sapmayı ADIYLA bulur', () => {
  it('aynı iki nesne → BOŞ liste (kapı her şeye "sapma" demiyor)', () => {
    expect(diffMetadata(SPEC_FIX, CANLI_AYNI)).toEqual([]);
  });

  it.each(IZLENEN_ALANLAR)('🔴 MUTASYON: `%s` kasten bozulur → fark listesinde ADIYLA', alan => {
    const canli = kopya(CANLI_AYNI);
    canli['en-US'][alan] = 'KASTEN YANLIŞ DEĞER';

    const farklar = diffMetadata(SPEC_FIX, canli);

    // Liste uzunluğu 0 OLMAMALI — vakumun birebir şekli budur.
    expect(farklar.length).not.toBe(0);
    expect(farklar).toHaveLength(1);
    expect(farklar[0]).toMatchObject({
      locale: 'en-US',
      alan,
      spec: SPEC_FIX['en-US'][alan],
      canli: 'KASTEN YANLIŞ DEĞER',
    });

    // TERS YÖN: mutasyon geri alınınca YEŞİL (kapı kalıcı kırmızı değil).
    expect(diffMetadata(SPEC_FIX, CANLI_AYNI)).toEqual([]);
  });

  it("canlıda yerel HİÇ yoksa → `alan:'*'` ile BULGU (sessiz `continue` değil)", () => {
    // `asc-apply-metadata.ts` SEMBOL `if (!iLoc || !vLoc) { … continue; }`
    // burada atlıyordu: o yerel HİÇ ölçülmediği hâlde çıktı temiz görünüyordu.
    const canli = kopya(CANLI_AYNI);
    delete canli.tr;

    const farklar = diffMetadata(SPEC_FIX, canli);
    expect(farklar).toHaveLength(1);
    expect(farklar[0].locale).toBe('tr');
    expect(farklar[0].alan).toBe('*');
    expect(farklar[0].canli).toBeNull();
  });

  it('canlıda alan var ama BOŞ dize → sapma (ölçülmüş bir boşluk, bilinmeyen değil)', () => {
    const canli = kopya(CANLI_AYNI);
    canli.tr.keywords = '';
    const farklar = diffMetadata(SPEC_FIX, canli);
    expect(farklar).toHaveLength(1);
    expect(farklar[0]).toMatchObject({ locale: 'tr', alan: 'keywords', canli: '' });
  });

  it('canlıda alan HİÇ yok (undefined) → sapma, `canli: null`', () => {
    const canli = kopya(CANLI_AYNI);
    delete canli['en-US'].promotionalText;
    const farklar = diffMetadata(SPEC_FIX, canli);
    expect(farklar).toHaveLength(1);
    expect(farklar[0]).toMatchObject({ locale: 'en-US', alan: 'promotionalText', canli: null });
  });

  it('boşluk NORMALİZE EDİLMEZ — keywords içinde her boşluk 100 karakterden düşer', () => {
    const canli = kopya(CANLI_AYNI);
    canli['en-US'].keywords = 'crypto, bitcoin, paper trading, simulator'; // 3 fazla boşluk
    expect(diffMetadata(SPEC_FIX, canli)).toHaveLength(1);
  });

  it('yalnız baştaki/sondaki boşluk fark SAYILMAZ (ASC bazen kırpar)', () => {
    const canli = kopya(CANLI_AYNI);
    canli.tr.subtitle = `  ${SPEC_FIX.tr.subtitle}\n`;
    expect(diffMetadata(SPEC_FIX, canli)).toEqual([]);
  });

  it('canlı TAMAMEN boşsa her yerel bulgu olur — sessiz yeşil İMKÂNSIZ', () => {
    const farklar = diffMetadata(SPEC_FIX, {});
    expect(farklar).toHaveLength(Object.keys(SPEC_FIX).length);
    expect(farklar.every(f => f.alan === '*')).toBe(true);
  });
});

/* ═══ 3. AĞ AYAĞI — SAHTE TAŞIYICI ═════════════════════════════════════════ */

type SahteYanit = { status: number; json: unknown };

/** ASC şeklinde sağlam bir yanıt kümesi kurar. */
function sahteAsc(over: Partial<Record<string, SahteYanit>> = {}) {
  const govde: Record<string, SahteYanit> = {
    appInfos: { status: 200, json: { data: [{ id: 'INFO1' }] } },
    appInfoLocalizations: {
      status: 200,
      json: {
        data: [
          { attributes: { locale: 'en-US', name: SPEC_FIX['en-US'].name, subtitle: SPEC_FIX['en-US'].subtitle } },
          { attributes: { locale: 'tr', name: SPEC_FIX.tr.name, subtitle: SPEC_FIX.tr.subtitle } },
        ],
      },
    },
    appStoreVersions: {
      status: 200,
      json: { data: [{ id: 'VER1', attributes: { versionString: '1.2', appStoreState: 'IN_REVIEW' } }] },
    },
    appStoreVersionLocalizations: {
      status: 200,
      json: {
        data: [
          {
            attributes: {
              locale: 'en-US',
              keywords: SPEC_FIX['en-US'].keywords,
              promotionalText: SPEC_FIX['en-US'].promotionalText,
            },
          },
          {
            attributes: {
              locale: 'tr',
              keywords: SPEC_FIX.tr.keywords,
              promotionalText: SPEC_FIX.tr.promotionalText,
            },
          },
        ],
      },
    },
    ...over,
  };

  const gorulen: string[] = [];
  const get = async (url: string): Promise<SahteYanit> => {
    gorulen.push(url);
    if (url.includes('appInfoLocalizations')) return govde.appInfoLocalizations;
    if (url.includes('appStoreVersionLocalizations')) return govde.appStoreVersionLocalizations;
    if (url.includes('appStoreVersions')) return govde.appStoreVersions;
    if (url.includes('appInfos')) return govde.appInfos;
    return { status: 404, json: null };
  };
  return { get, gorulen };
}

describe('fetchLive — "ölçemedim" ile "fark yok" AYNI ŞEKLE sahip olamaz', () => {
  it('sağlam yanıt → dört alan da BİRLEŞTİRİLİR (app düzeyi + sürüm düzeyi)', async () => {
    const { get } = sahteAsc();
    const s = await fetchLive(get, 'APPID');
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.surum).toBe('1.2 (IN_REVIEW)');
    for (const l of ['en-US', 'tr']) {
      for (const alan of IZLENEN_ALANLAR) {
        expect(typeof s.live[l][alan]).toBe('string');
      }
    }
    // Ve bu canlı, spec ile BİREBİR aynı olduğu için sapma ÜRETMEMELİ:
    expect(diffMetadata(SPEC_FIX, s.live)).toEqual([]);
  });

  it.each([
    ['appInfos', 'appInfos'],
    ['appInfoLocalizations', 'appInfoLocalizations'],
    ['appStoreVersions', 'appStoreVersions'],
    ['appStoreVersionLocalizations', 'appStoreVersionLocalizations'],
  ])('🔴 VAKUM: `%s` HTTP 401 → {ok:false}, BOŞ-AMA-BAŞARILI harita DEĞİL', async (_ad, anahtar) => {
    const { get } = sahteAsc({ [anahtar]: { status: 401, json: null } });
    const s = await fetchLive(get, 'APPID');
    expect(s.ok).toBe(false);
    if (s.ok) return;
    expect(s.neden).toMatch(/401/);
  });

  it.each(['appInfoLocalizations', 'appStoreVersionLocalizations'])(
    '🔴 VAKUM: `%s` BOŞ DİZİ (HTTP 200!) → {ok:false} — 0 yerel "sapma yok" DEĞİLDİR',
    async anahtar => {
      // En sinsi şekil: istek BAŞARILI, gövde BOŞ. Naif kod burada boş harita
      // döndürür, `diffMetadata` her yereli "canlıda yok" der… ya da daha
      // kötüsü, spec de boşsa boş liste döner ve nöbet YEŞİL yanar.
      const { get } = sahteAsc({ [anahtar]: { status: 200, json: { data: [] } } });
      const s = await fetchLive(get, 'APPID');
      expect(s.ok).toBe(false);
      if (s.ok) return;
      expect(s.neden).toMatch(/BOŞ DİZİ/);
    },
  );

  it('🔴 VAKUM: gövde null / şema değişmiş → {ok:false}', async () => {
    const { get } = sahteAsc({ appInfos: { status: 200, json: null } });
    const s = await fetchLive(get, 'APPID');
    expect(s.ok).toBe(false);
  });

  it('🔴 VAKUM: `locale` alanı olmayan yanıt → {ok:false}, sessiz boş harita değil', async () => {
    const { get } = sahteAsc({
      appInfoLocalizations: { status: 200, json: { data: [{ attributes: { ad: 'şema değişti' } }] } },
      appStoreVersionLocalizations: { status: 200, json: { data: [{ attributes: { ad: 'şema değişti' } }] } },
    });
    const s = await fetchLive(get, 'APPID');
    expect(s.ok).toBe(false);
  });

  it('🔴 MUTASYON: canlı subtitle bozulur → uçtan uca sapma, ALAN ADIYLA', async () => {
    const bozuk = sahteAsc({
      appInfoLocalizations: {
        status: 200,
        json: {
          data: [
            { attributes: { locale: 'en-US', name: SPEC_FIX['en-US'].name, subtitle: 'Billionaire Simulation' } },
            { attributes: { locale: 'tr', name: SPEC_FIX.tr.name, subtitle: SPEC_FIX.tr.subtitle } },
          ],
        },
      },
    });
    const s = await fetchLive(bozuk.get, 'APPID');
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    const farklar = diffMetadata(SPEC_FIX, s.live);
    expect(farklar).toHaveLength(1);
    expect(farklar[0].alan).toBe('subtitle');
    expect(farklar[0].canli).toBe('Billionaire Simulation');
  });
});

/* ═══ 4. GERÇEK SPEC DOSYASI ═══════════════════════════════════════════════ */

const SPEC_YOLU = specYolu();
const specVar = fs.existsSync(SPEC_YOLU);

describe('gerçek app-store-metadata.md', () => {
  it('spec dosyası BULUNDU (yoksa aşağıdakiler atlanır — sessizce DEĞİL)', () => {
    if (!specVar) {
      console.warn(
        `⚠ ATLANDI: mağaza metni spec'i bulunamadı → ${SPEC_YOLU}\n` +
          '  Aşağıdaki gerçek-dosya testleri ÇALIŞMADI. CHW_IOS_DIR / SPEC_PATH ile yol verilebilir.\n' +
          '  (Saf testler — parseSpec/diffMetadata/fetchLive — bundan BAĞIMSIZ koştu.)',
      );
    }
    expect(true).toBe(true);
  });

  it('🔴 VAKUM: dosya GERÇEKTEN okundu ve içeriği önemsiz değil', () => {
    if (!specVar) return;
    const ham = readSpec(SPEC_YOLU);
    expect(ham.length).toBeGreaterThan(5000);
    expect(ham).toContain('# LOCALE:');
  });

  it('EN + TR yerellerinin DÖRT alanı da dolu ayrışır', () => {
    if (!specVar) return;
    const spec = parseSpec(readSpec(SPEC_YOLU));
    expect(Object.keys(spec)).toEqual(expect.arrayContaining(['en-US', 'tr']));
    for (const l of ['en-US', 'tr']) {
      for (const alan of IZLENEN_ALANLAR) {
        expect(typeof spec[l][alan]).toBe('string');
        expect(spec[l][alan].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("Apple tavanı aşılmıyor — aşan alan ASC'de PATCH EDİLEMEZ, yani sapma KALICI olur", () => {
    if (!specVar) return;
    const spec = parseSpec(readSpec(SPEC_YOLU));
    expect({
      asanlar: limitAsanlar(spec),
      neden:
        'Limit aşan alanı ASC reddeder; spec ile canlı ARASINDAKİ fark o alanda ' +
        'asla kapanamaz. Tavanlar: ' +
        IZLENEN_ALANLAR.map(a => `${a}=${APPLE_LIMIT[a]}`).join(' · '),
    }).toMatchObject({ asanlar: [] });
  });

  it('🔴 MUTASYON (gerçek dosya): tek bir çapa bozulursa ayrıştırıcı KIRILIR', () => {
    if (!specVar) return;
    const ham = readSpec(SPEC_YOLU);
    expect(() => parseSpec(ham)).not.toThrow(); // sağlam hâl YEŞİL

    const bozuk = ham.replace('### Subtitle (limit 30)', '### Alt Baslik (limit 30)');
    expect(bozuk).not.toEqual(ham); // ⚠ replace HİÇBİR ŞEY değiştirmediyse bu test yalancı olurdu
    expect(() => parseSpec(bozuk)).toThrow(/EKSİK ALAN.*subtitle/);
  });

  it('gerçek spec kendisiyle karşılaştırılınca sapma YOK; tek alan bozulunca VAR', () => {
    if (!specVar) return;
    const spec = parseSpec(readSpec(SPEC_YOLU));
    const canli: CanliHaritasi = kopya(spec);
    expect(diffMetadata(spec, canli)).toEqual([]);

    canli['en-US'].keywords = 'crypto,bitcoin';
    const farklar = diffMetadata(spec, canli);
    expect(farklar).toHaveLength(1);
    expect(farklar[0].alan).toBe('keywords');
  });
});
