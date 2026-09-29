import * as fs from 'fs';
import * as path from 'path';

import { kazanilmisMi } from '../../src/features/user/item/kazanim';
import {
  HARITA_METINLERI,
  HaritaBaglami,
  ItemGercegi,
  KADEMELI_HAVUZ_FILTRE_IMZASI,
  LFA_DROP_HAVUZ_FILTRE_IMZASI,
  KANAL_DEFTERI,
  KanalTanimi,
  TEMEL_HAVUZ_FILTRE_IMZASI,
  TEMEL_HAVUZ_KODLARI,
  TIER_GRANT_KODLARI,
  VENDOR_KODLARI,
  havuzUyeligi,
  lfaDropUyeligi,
  izTutarliMi,
  kanallariCoz,
  renkRolu,
  yalnizOdemeMi,
  yolsuzMu,
} from '../../src/features/user/item/kanal-haritasi';
import {
  bosDurumMetni,
  haritaKur,
  odulKodlari,
} from '../../src/features/user/item/envanter-haritasi.kurulum';
import { GOLD_PRICES } from '../../src/features/marketplace/vendor/vendor-liquidity.config';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';

/**
 * ENVANTER HARİTASI NÖBETİ — dokuz yasa.
 *
 * ═══ NE ÇİVİLİYOR ═════════════════════════════════════════════════════════
 * Envanter haritası bir DEPO listesini bir KANAL HARİTASINA çeviriyor: sahip
 * olunmayan kalem gizlenmiyor, şartını söylüyor. Böyle bir yüzeyin ölme şekli
 * bellidir ve üçü de bu depoda ölçülmüş desenlerdir:
 *   ① liste ELLE yazılır → yeni bir kalem eklenir → harita sessizce ayrışır
 *   ② kazanım ile satın alma AYNI dille gösterilir → kanıt sahteleşir
 *   ③ bayrağı kapalı bir kanal vaat edilir → tamamlanamaz söz doğar
 *
 * ═══ NEDEN DB YOK ═════════════════════════════════════════════════════════
 * Bu dosya prisma/redis İMPORT ETMEZ. Kararların hepsi saf modüllerde durur;
 * DB'nin arkasına konan bir karar, mutasyonu "seed eksik" gürültüsünün altında
 * saklardı ([[feedback_vakum_basari]]).
 *
 * ═══ NEDEN KAYNAK METNİ OKUYOR (YASA-6) ══════════════════════════════════
 * `BASIC_CONSUMABLE_CODES` ÜÇ yerde duruyor: `lfa.drop.ts`,
 * `lfa-leaderboard-reward.worker.ts` ve bu haritanın kendi sabiti. İlk ikisi
 * DONUK LFA yüzeyinde ve export EDİLMİYOR — yani import edilemez, yalnız
 * OKUNABİLİR. Emsal `tests/lfa/lfa-freeze.test.ts`: export edilmeyen sabit
 * kaynak metni olarak ölçülür. Buradaki her karşılaştırma DEĞER-DEĞERdir;
 * hiçbir yerde `toMatch(/AD/)` yoktur ([[feedback_varlik_sorgusu_kordur]]).
 *
 * 🔴 BU TEST KIRILIRSA YAPILACAK ŞEY TESTİ GÜNCELLEMEK DEĞİLDİR. Kırmızı,
 * haritanın kaynağı ile gerçeğin ayrıştığını söyler: önce hangisinin doğru
 * olduğu karara bağlanır, sonra İKİSİ BİRLİKTE taşınır.
 */

const KOK = path.resolve(__dirname, '..', '..');
const DROP_YOLU = path.join(KOK, 'src/features/lfa/lfa.drop.ts');
const WORKER_YOLU = path.join(KOK, 'src/workers/lfa-leaderboard-reward.worker.ts');

/** Boşlukları tekleştirir, son virgülü siler — biçim farkı imzayı bozmasın. */
function normalize(metin: string): string {
  return metin.replace(/\s+/g, ' ').replace(/,\s*\}/g, ' }');
}

/** Dosyadaki `where: { ... }` bloklarından BASIC_CONSUMABLE_CODES geçenler. */
function havuzFiltreleri(kaynak: string): string[] {
  const n = normalize(kaynak);
  const bulunan: string[] = [];
  const desen = /where:\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g;
  let eslesme: RegExpExecArray | null;
  while ((eslesme = desen.exec(n)) !== null) {
    if (eslesme[0].includes('BASIC_CONSUMABLE_CODES')) bulunan.push(eslesme[0]);
  }
  return bulunan;
}

/** `const BASIC_CONSUMABLE_CODES = [...]` literalinin DEĞERLERİ. */
function havuzKodlari(kaynak: string): string[] {
  const govde = kaynak.match(/BASIC_CONSUMABLE_CODES\s*=\s*\[([^\]]*)\]/);
  if (!govde) return [];
  return Array.from(govde[1].matchAll(/'([^']+)'/g)).map(m => m[1]);
}

const tanimlar: KanalTanimi[] = Object.values(KANAL_DEFTERI);

/** Her testin kendi bağlamı — bayraklar VARSAYILAN olarak kapalı (canlı gerçek). */
function baglam(ek?: Partial<HaritaBaglami>): HaritaBaglami {
  return { bayraklar: {}, ...ek };
}

/** Kademeli havuzun tipik üyesi (donuk olmayan ekipman). */
const KADEMELI_ITEM: ItemGercegi = { itemCode: 'ITM_001', consumable: false, status: 'ACTIVE' };
/** Temel havuzun üyesi. */
const TEMEL_ITEM: ItemGercegi = {
  itemCode: 'REFINEMENT_BOOST_SCROLL',
  consumable: true,
  status: 'ACTIVE',
};

describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
  it('her kanal EN ve TR metnini eksiksiz taşır (ad + tek satır mekanizma)', () => {
    for (const tanim of tanimlar) {
      for (const metin of [tanim.en, tanim.tr]) {
        expect(metin.ad.trim().length).toBeGreaterThan(0);
        expect(metin.satir.trim().length).toBeGreaterThan(0);
        // Cümle bir MEKANİZMA söyler; tek kelimelik etiket yeterli değil.
        expect(metin.satir.trim().split(/\s+/).length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('yolu olmayan kalem BOŞ bırakılmaz — dürüst cümle basılır', () => {
    // Tüketilebilir ama TEMEL havuzda olmayan kalem: temel havuz onu koduyla
    // seçmez, kademeli havuz `consumable: false` ile eler. Bugün seed'de yok;
    // yarın bir "scroll" eklenirse SESSİZCE yolsuz doğar.
    const yetim: ItemGercegi = { itemCode: 'YENI_SCROLL', consumable: true, status: 'ACTIVE' };
    expect(havuzUyeligi(yetim)).toBe('YOK');

    const kanallar = kanallariCoz(yetim, baglam());
    expect(kanallar).toHaveLength(0);
    expect(yolsuzMu(kanallar)).toBe(true);

    const kart = haritaKur(
      [{ id: 'i1', name: 'Yeni Scroll', imageUrl: '', ...yetim }],
      [],
      baglam(),
    )[0];
    expect(kart.bosDurum).toBe('YOLSUZ');
    expect(bosDurumMetni(kart.bosDurum, 'en')).toEqual(HARITA_METINLERI.yolsuz.en);
    expect(bosDurumMetni(kart.bosDurum, 'tr')).toEqual(HARITA_METINLERI.yolsuz.tr);
  });

  it('yalnız ödeme yolu olan kalem KAZANIM YOKLUĞUNU söyler, ima etmez', () => {
    // Kademeli havuz dışı, satılamaz statüde ama abonelik teslimatında olan bir
    // kod: tek yol ödemedir ve kart bunu AÇIKÇA söylemek zorundadır.
    const pasif: ItemGercegi = { itemCode: 'ITM_001', consumable: false, status: 'PASSIVE' };
    const kanallar = kanallariCoz(pasif, baglam());
    expect(kanallar.length).toBeGreaterThan(0);
    expect(yalnizOdemeMi(kanallar)).toBe(true);
    expect(kanallar.every(k => k.renkRolu === 'notr')).toBe(true);

    const kart = haritaKur([{ id: 'i2', name: 'Chaos Blade', imageUrl: '', ...pasif }], [], baglam())[0];
    expect(kart.bosDurum).toBe('YALNIZ_ODEME');
    expect(bosDurumMetni(kart.bosDurum, 'en')).toEqual(HARITA_METINLERI.yalnizOdeme.en);
  });
});

describe('YASA-2 — KAZANILAN ve SATIN ALINAN aynı görsel dili PAYLAŞMAZ', () => {
  it('renk elle yazılmaz, yolun cinsinden TÜRETİLİR', () => {
    for (const tanim of tanimlar) {
      expect(renkRolu(tanim)).toBe(tanim.kazanimYolu ? 'brandGold' : 'notr');
    }
  });

  it('brandGold satır YALNIZ kazanım yolundadır — ödeme kanalı asla altın olmaz', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, baglam());
    for (const satir of kanallar) {
      expect(satir.renkRolu).toBe(satir.kazanim ? 'brandGold' : 'notr');
    }
    const odeme = kanallar.filter(k => !k.kazanim);
    expect(odeme.length).toBeGreaterThan(0);
    expect(odeme.every(k => k.renkRolu === 'notr')).toBe(true);
  });

  it('YASA-2A — canlı bir KAZANIM yolu KANIT BASMAK ZORUNDADIR', () => {
    for (const tanim of tanimlar) {
      if (tanim.talep !== 'ACIK') continue;
      // Kart brandGold söz verirken teslimat rozetsiz gelemez.
      expect(izTutarliMi(tanim)).toBe(true);
      expect(tanim.kazanimYolu).toBe(kazanilmisMi(tanim.izYazar));
    }
  });

  it('YASA-2A — çelişen kanal SEBEBİNİ yazmak zorundadır (sessiz muafiyet yok)', () => {
    const celisenler = tanimlar.filter(t => !izTutarliMi(t));
    // ÖLÇÜLEN ÇELİŞKİ — DONMUŞ LİSTE, VE DONMASI KASITLI: bir kanal bu listeye
    // GİRDİĞİNDE de ÇIKTIĞINDA da bu test kırılır ve yazan kişi KARAR VERMEK
    // ZORUNDA kalır. Sessiz üçüncü yol (çelişki doğdu/kapandı, kimse görmedi)
    // kapalıdır.
    //
    // 2026-09-12 · ÜÇTEN BİRE DÜŞTÜ. `QUEST_REWARD` ve `SEASON_TIER` çıktı:
    // üçünün de sebebi AYNI tek cümleydi — `applyMutationTx` kazanımın CİNSİNİ
    // bilmiyordu, `UNKNOWN` yazıyordu, `UNKNOWN` da rozet basmıyordu. Geçit
    // artık `acquisition`ı ÇAĞIRANDAN taşıyor; iki çağıran da izini söylüyor.
    // `EVENT_TRACK` kaldı çünkü onun musluğu HENÜZ YOK: `EARNED_EVENT` bugün
    // yalnız erken-varış kohortunda yazılıyor, LiveOps ödül tablosunun kendisi
    // hiç satır üretmiyor (F09 PARK-PROD). Yani kalan çelişki bir UNUTMA değil,
    // ÖLÇÜLMÜŞ bir boşluktur — ve kanal bu yüzden `ACIK` değildir.
    expect(celisenler.map(t => t.id).sort()).toEqual(['EVENT_TRACK']);
    for (const tanim of celisenler) {
      expect(tanim.talep).not.toBe('ACIK');
      expect((tanim.izKusuru ?? '').trim().length).toBeGreaterThan(20);
    }
  });

  it('sahip olunan kopyada rozet YALNIZ EARNED_* izde basılır', () => {
    const katalog = [{ id: 'i3', name: 'Chaos Blade', imageUrl: '', ...KADEMELI_ITEM }];
    const altin = haritaKur(
      katalog,
      [{ itemId: 'i3', quantity: 1, acquisition: 'EARNED_DROP', sourceLabel: 'LFA düşüşü' }],
      baglam(),
    )[0];
    expect(altin.kanitRozeti).toBe(true);

    const notr = haritaKur(
      katalog,
      [{ itemId: 'i3', quantity: 1, acquisition: 'PURCHASED_GOLD', sourceLabel: null }],
      baglam(),
    )[0];
    expect(notr.kanitRozeti).toBe(false);
    expect(notr.bosDurum).toBe('KOKENSIZ');
    expect(bosDurumMetni(notr.bosDurum, 'tr')).toEqual(HARITA_METINLERI.kokensiz.tr);
  });

  it('satın alınmış ikinci kopya KAZANILMIŞ izi SİLMEZ (iz yalnız yukarı çıkar)', () => {
    const kart = haritaKur(
      [{ id: 'i4', name: 'Chaos Blade', imageUrl: '', ...KADEMELI_ITEM }],
      [
        { itemId: 'i4', quantity: 1, acquisition: 'PURCHASED_GOLD', sourceLabel: null },
        { itemId: 'i4', quantity: 1, acquisition: 'EARNED_RANK', sourceLabel: 'Sıralama · Primal' },
      ],
      baglam(),
    )[0];
    expect(kart.acquisition).toBe('EARNED_RANK');
    expect(kart.kanitRozeti).toBe(true);
    expect(kart.adet).toBe(2);
  });
});

describe('YASA-3 — KARANLIK KANAL VAAT ETMEZ', () => {
  const veri = { veriUyelikleri: { QUEST_REWARD: new Set(['ITM_001']) } };

  it('bayrak KAPALIYKEN kanal listede YOKTUR', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, baglam(veri));
    expect(kanallar.map(k => k.id)).not.toContain('QUEST_REWARD');
  });

  it('bayrak EKSİKSE de yoktur (fail-closed — bilinmeyen bayrak vaat açmaz)', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, {
      bayraklar: { BASKA_BIR_BAYRAK: true },
      ...veri,
    });
    expect(kanallar.map(k => k.id)).not.toContain('QUEST_REWARD');
  });

  it('bayrak AÇILDIĞINDA satır kendiliğinden belirir — elle güncelleme gerekmez', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, {
      bayraklar: { QUESTS_ENABLED: true },
      ...veri,
    });
    expect(kanallar.map(k => k.id)).toContain('QUEST_REWARD');
  });

  it('bayrak açık ama VERİ yoksa satır yine YOKTUR (veri gelmediyse vaat de yok)', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, { bayraklar: { QUESTS_ENABLED: true } });
    expect(kanallar.map(k => k.id)).not.toContain('QUEST_REWARD');
  });
});

describe('YASA-4 — SIRA: kazanım önce, ödeme SONDA', () => {
  it('hiçbir nötr satır bir altın satırdan ÖNCE gelmez', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, baglam());
    const ilkNotr = kanallar.findIndex(k => k.renkRolu === 'notr');
    const sonAltin = kanallar.map(k => k.renkRolu).lastIndexOf('brandGold');
    expect(ilkNotr).toBeGreaterThan(-1);
    expect(sonAltin).toBeGreaterThan(-1);
    expect(sonAltin).toBeLessThan(ilkNotr);
  });

  it('ödeme kanalı listenin SON satırıdır', () => {
    const kanallar = kanallariCoz(KADEMELI_ITEM, baglam());
    expect(kanallar[kanallar.length - 1].kazanim).toBe(false);
  });
});

describe('YASA-5 — KAPANMIŞ KOHORT BİR YOL DEĞİLDİR', () => {
  it('KAPALI_KOHORT kanalı hiçbir kartta listelenmez', () => {
    const kohortlar = tanimlar.filter(t => t.talep === 'KAPALI_KOHORT').map(t => t.id);
    expect(kohortlar).toContain('EARLY_ARRIVAL');

    for (const item of [KADEMELI_ITEM, TEMEL_ITEM]) {
      const kanallar = kanallariCoz(item, {
        bayraklar: { QUESTS_ENABLED: true, SEASON_ENABLED: true, EVENTS_ENABLED: true },
        veriUyelikleri: {
          EARLY_ARRIVAL: new Set([item.itemCode]),
          QUEST_REWARD: new Set([item.itemCode]),
        },
      });
      for (const kohort of kohortlar) expect(kanallar.map(k => k.id)).not.toContain(kohort);
    }
  });
});

describe('YASA-6 — HAVUZ TEK DEFTERDİR (üç kopya, tek değer)', () => {
  const dropKaynak = fs.readFileSync(DROP_YOLU, 'utf8');
  const workerKaynak = fs.readFileSync(WORKER_YOLU, 'utf8');

  it('üç kopyanın KODLARI birebir aynıdır', () => {
    const beklenen = [...TEMEL_HAVUZ_KODLARI];
    expect(havuzKodlari(dropKaynak)).toEqual(beklenen);
    expect(havuzKodlari(workerKaynak)).toEqual(beklenen);
    expect(beklenen.length).toBe(3);
  });

  it('havuz SORGULARININ yüklemi donuktur — `consumable: false` sessizce düşemez', () => {
    // 2026-09-11 (R2 "çıkar", T23): iki havuz BİLEREK farklı — LFA düşüşü relik DIŞLAR,
    // sıralama ödülü işçisi dışlamaz (relik KAZANILIR, düşmez). Harita ikisini ayrı okur.
    const dropFiltreleri = havuzFiltreleri(dropKaynak);
    expect(dropFiltreleri).toHaveLength(2);
    expect(dropFiltreleri).toContain(TEMEL_HAVUZ_FILTRE_IMZASI);
    expect(dropFiltreleri).toContain(LFA_DROP_HAVUZ_FILTRE_IMZASI);
    const workerFiltreleri = havuzFiltreleri(workerKaynak);
    expect(workerFiltreleri).toHaveLength(2);
    expect(workerFiltreleri).toContain(TEMEL_HAVUZ_FILTRE_IMZASI);
    expect(workerFiltreleri).toContain(KADEMELI_HAVUZ_FILTRE_IMZASI);
    // LFA imzası kademeli imzanın ÜSTÜNE yalnız relik dışlaması ekler — başka hiçbir yüklem düşmez.
    expect(LFA_DROP_HAVUZ_FILTRE_IMZASI).toBe(
      KADEMELI_HAVUZ_FILTRE_IMZASI.replace(/ \}$/, ', NOT: RELIK_DISLAMA }'),
    );
    // Ve `RELIK_DISLAMA` seçicide gerçekten önek listesinden türer (harita sabiti boşluğa bakmaz).
    expect(normalize(dropKaynak)).toContain(
      'const RELIK_DISLAMA = DOKTRIN_RELIK_ONEKLERI.map(onek => ({ itemCode: { startsWith: onek } }))',
    );
  });

  it('haritanın havuz kararı imzaların TÜRKÇESİDİR', () => {
    expect(havuzUyeligi(TEMEL_ITEM)).toBe('TEMEL');
    expect(havuzUyeligi(KADEMELI_ITEM)).toBe('KADEMELI');
    // status ACTIVE değilse iki havuz da onu görmez.
    expect(havuzUyeligi({ ...KADEMELI_ITEM, status: 'PASSIVE' })).toBe('YOK');
  });

  it('🔴 RELİK: LFA düşüşü havuzunda DEĞİL, sıralama dilimi havuzunda VAR — kart yalan söylemez', () => {
    for (const onek of ['BUSHIDO_', 'TEMPEST_', 'TETSU_']) {
      const relik: ItemGercegi = { itemCode: `${onek}TEST_RELIK`, consumable: false, status: 'ACTIVE' };
      expect(havuzUyeligi(relik)).toBe('KADEMELI'); // rank havuzu: kazanılır
      expect(lfaDropUyeligi(relik)).toBe('RELIK'); // LFA havuzu: düşmez
      const kanallar = kanallariCoz(relik, baglam()).map(k => k.id);
      expect(kanallar).not.toContain('LFA_DROP');
      expect(kanallar).toContain('RANK_SLICE');
    }
    // Relik olmayan kademeli kalem her iki satırı da taşır — dışlama yalnız reliğe dokunur.
    expect(lfaDropUyeligi(KADEMELI_ITEM)).toBe('KADEMELI');
    const normal = kanallariCoz(KADEMELI_ITEM, baglam()).map(k => k.id);
    expect(normal).toContain('LFA_DROP');
    expect(normal).toContain('RANK_SLICE');
    // Pasif relik hiçbir havuzda değil (RELIK dalı yalnız KADEMELI üyeye uygulanır).
    expect(lfaDropUyeligi({ itemCode: 'BUSHIDO_PASIF', consumable: false, status: 'PASSIVE' })).toBe('YOK');
  });
});

describe('YASA-7 — ORAN İDDİASI ve SAHTE ACİLİYET YASAK', () => {
  const yasakli: Array<[string, RegExp]> = [
    ['yüzde', /%|percent|yüzde/i],
    ['kademe iddiası', /\b(Primal|Ancient|Paragon|Basic)\b/],
    ['geri sayım', /countdown|geri say|ends in|kalan süre/i],
    ['son şans', /last chance|son şans|hurry|acele|only today|sadece bugün/i],
    ['sınırlı süre', /limited time|sınırlı süre|expires/i],
    ['garanti/şans dili', /guaranteed drop|garantili düşüş|chance to|şansı/i],
  ];

  it('kanal metinlerinin hiçbiri oran/kademe/aciliyet dili taşımaz', () => {
    for (const tanim of tanimlar) {
      for (const metin of [tanim.en.ad, tanim.en.satir, tanim.tr.ad, tanim.tr.satir]) {
        for (const [ad, desen] of yasakli) {
          expect({ kanal: tanim.id, ad, metin, kirli: desen.test(metin) }).toEqual({
            kanal: tanim.id,
            ad,
            metin,
            kirli: false,
          });
        }
      }
    }
  });

  it('boş durum metinleri de aynı yasağa tabidir', () => {
    for (const grup of Object.values(HARITA_METINLERI)) {
      for (const dil of [grup.en, grup.tr]) {
        for (const [, desen] of yasakli) {
          expect(desen.test(`${dil.ad} ${dil.satir}`)).toBe(false);
        }
      }
    }
  });
});

describe('YASA-8 — ÜRETİCİSİZ KANAL YOKTUR', () => {
  it('her kanal, izini yazan kod noktasını SEMBOLLE çapalar', () => {
    for (const tanim of tanimlar) {
      expect(tanim.uretici.trim().length).toBeGreaterThan(0);
      // Satır numarası ile çapalanmış bir referans BAYATLAR — yasak.
      expect(/:\d+/.test(tanim.uretici)).toBe(false);
    }
  });

  it('adı geçen üretici dosyalar DİSKTE durur (yeniden adlandırma sessiz kalamaz)', () => {
    const dosyalar = [
      'src/features/lfa/lfa.drop.ts',
      'src/workers/lfa-leaderboard-reward.worker.ts',
      'src/features/reward/early-user-reward.service.ts',
      'src/features/marketplace/engine/matching.engine.ts',
      'src/features/caravan/official/caravan-official.service.ts',
      'src/features/subscription/grant/subscription-grant.service.ts',
      'src/features/purchase/purchase.service.ts',
    ];
    for (const yol of dosyalar) expect(fs.existsSync(path.join(KOK, yol))).toBe(true);
  });

  it('canlı kazanım kanallarının izi GERÇEKTEN o dosyalarda yazılıyor', () => {
    const drop = fs.readFileSync(DROP_YOLU, 'utf8');
    const worker = fs.readFileSync(WORKER_YOLU, 'utf8');
    // Değer sayımı: iz iki düşüş dalında da yazılmalı (basic + tiered).
    expect((drop.match(/acquisition: 'EARNED_DROP'/g) ?? []).length).toBe(2);
    expect((worker.match(/acquisition: 'EARNED_RANK'/g) ?? []).length).toBe(1);
  });
});

describe('YASA-9 — ÜYELİK TÜRETİLİR, ELLE YAZILMAZ', () => {
  it('kervan üyeliği GOLD_PRICES ile ÇALIŞMA ZAMANINDA bağlıdır', () => {
    const yeniKod = 'NOBET_GECICI_KOD';
    const oncesi = kanallariCoz(
      { itemCode: yeniKod, consumable: false, status: 'ACTIVE' },
      baglam(),
    );
    expect(oncesi.map(k => k.id)).not.toContain('TERMINAL_CARAVAN');

    // Emsal: `vendor-liquidity.config.ts` başlığı bu tekniği tarif ediyor —
    // config nesnesi test içinde değiştirilir, tüketicinin çıktısının DEĞİŞMESİ
    // beklenir. Kendi kopyasını tutan bir taraf burada kırmızı yanar.
    GOLD_PRICES[yeniKod] = 42;
    try {
      const sonrasi = kanallariCoz(
        { itemCode: yeniKod, consumable: false, status: 'ACTIVE' },
        baglam(),
      );
      expect(sonrasi.map(k => k.id)).toContain('TERMINAL_CARAVAN');
    } finally {
      delete GOLD_PRICES[yeniKod];
    }
    expect(VENDOR_KODLARI.has('OMEGATSU_MASTER')).toBe(true);
  });

  it('abonelik üyeliği TIER_GRANTS gövdesinden yürünerek çıkar', () => {
    // Bağımsız İKİNCİ yürüyüş: modül kendi listesini elle yazsaydı ayrışırdı.
    const beklenen = new Set<string>();
    for (const paket of Object.values(TIER_GRANTS)) {
      for (const icerik of [paket.firstGrant, paket.monthly]) {
        if (icerik.gold > 0) beklenen.add('GOLD');
        if (icerik.boostScrolls > 0) beklenen.add('REFINEMENT_BOOST_SCROLL');
        if (icerik.copyScrolls > 0) beklenen.add('REFINEMENT_COPY_SCROLL');
        for (const satir of icerik.equipment) beklenen.add(satir.itemCode);
        for (const satir of icerik.masters) beklenen.add(satir.itemCode);
      }
    }
    expect([...TIER_GRANT_KODLARI].sort()).toEqual([...beklenen].sort());
    expect(beklenen.size).toBeGreaterThan(10);
  });

  it('ödül JSON okuyucusu BOZUK satırdan kanal DOĞURMAZ', () => {
    expect([...odulKodlari([[{ itemCode: 'ITM_001', quantity: 1 }]])]).toEqual(['ITM_001']);
    expect([...odulKodlari([null, 'metin', [{ quantity: 1 }], [{ itemCode: '' }]])]).toEqual([]);
  });
});

describe('YASA-10 — HARİTA ULAŞILABİLİR OLMALI (kanalsız sözleşme de ölüdür)', () => {
  const ROTA_YOLU = path.join(KOK, 'src/features/user/item/user.item.route.ts');
  const rota = fs.readFileSync(ROTA_YOLU, 'utf8');

  it('harita ucu rotaya BAĞLIDIR', () => {
    expect(rota).toContain("router.get('/harita', getEnvanterHaritasiHandler)");
  });

  it("`/harita` her şeyi yakalayan `/:itemId`DEN ÖNCE tanımlıdır", () => {
    // Sıra bozulursa uç 404 değil, "itemId=harita" ile SESSİZ bir yanlış
    // cevap döner — en pahalı arıza sınıfı.
    const haritaIndeksi = rota.indexOf("router.get('/harita'");
    const yakalayiciIndeks = rota.indexOf("router.get('/:itemId'");
    expect(haritaIndeksi).toBeGreaterThan(-1);
    expect(yakalayiciIndeks).toBeGreaterThan(-1);
    expect(haritaIndeksi).toBeLessThan(yakalayiciIndeks);
  });
});

describe('YASA-11 — İKİ DEFTER AYRIŞAMAZ (harita ↔ kazanım mührü)', () => {
  /**
   * Aynı kartın İKİ hücresi iki AYRI defterden besleniyor:
   *   · sahip DEĞİLSE → bu dosyanın `KANAL_DEFTERI`si (yol)
   *   · sahip İSE     → `kazanim-muhru.ts` · `MUHUR_KANALLARI` (mühür)
   * İkisi aynı kafesin (`kazanim.ts`) değerlerine yaslanır. Biri bir kazanım
   * izini tanır, öteki tanımazsa kart tek yüzünde konuşup öteki yüzünde
   * susar. Nöbet o dikişi ölçer.
   *
   * ⚠ Mühür defteri BAŞKA BİR HATTIN ürünüdür ve henüz birleşmemiş olabilir:
   * dosya yoksa yasa ATLANIR (yokluk bir hüküm değildir), varsa ÖLÇÜLÜR.
   */
  const MUHUR_YOLU = path.join(KOK, 'src/features/user/item/kazanim-muhru.ts');

  it('haritanın her KAZANIM izinin mühür defterinde karşılığı vardır', () => {
    if (!fs.existsSync(MUHUR_YOLU)) {
      // Ölçülemedi ≠ sorun yok. Dosya doğduğu gün bu yasa kendiliğinden ölçer.
      expect(fs.existsSync(MUHUR_YOLU)).toBe(false);
      return;
    }
    const muhur = fs.readFileSync(MUHUR_YOLU, 'utf8');
    const muhurKanallari = new Set(
      Array.from(muhur.matchAll(/kanal:\s*'([A-Z_]+)'/g)).map(m => m[1]),
    );
    const muhursuzSebepler = new Set(
      Array.from(muhur.matchAll(/^\s{2}([A-Z_]+):\s*'/gm)).map(m => m[1]),
    );
    expect(muhurKanallari.size).toBeGreaterThan(0);

    for (const tanim of tanimlar) {
      if (!kazanilmisMi(tanim.izYazar)) continue;
      const taniniyor = muhurKanallari.has(tanim.izYazar) || muhursuzSebepler.has(tanim.izYazar);
      expect({ kanal: tanim.id, iz: tanim.izYazar, taniniyor }).toEqual({
        kanal: tanim.id,
        iz: tanim.izYazar,
        taniniyor: true,
      });
    }
  });
});
