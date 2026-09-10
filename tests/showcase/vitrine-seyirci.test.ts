/**
 * ═══ SEYİRCİ YASALARI — vitrine seyirci (F21.6) ════════════════════════════
 *
 * "Vitrini değerli yapan şey bedeli değil SEYİRCİSİDİR."
 *
 * Bu nöbet ONE cümleyi koda çivilemek için var: **görünürlük satılmaz,
 * kazanılır** — ve kazanılmış olan, satın alınmışla AYNI görsel dili konuşamaz.
 *
 * ═══ YASALAR (adları vardır; kırmızı yanan yasa ADIYLA raporlanır) ══════════
 *  §0  VAKUM              — modüller gerçekten yüklendi, listeler dolu.
 *  §1  KANAL YASASI       — kanalsız içerik YOKTUR; her kanal DİSKTE kod
 *                           kanıtına çapalıdır (yorum kanıt sayılmaz).
 *  §2  GÖRÜNÜRLÜK SATILMAZ— kapı YALNIZ sıraya bakar; para/VIP/slot girdisi yok.
 *  §3  DİLİM UYDURMA DEĞİL— 100 sayısı ödül worker'ından TÜRETİLİR, iki yerde
 *                           ayrı ayrı yazılmaz.
 *  §4  KAZANILAN ≠ SATIN ALINAN — ton kuralı `kazanim.ts` SÖZLÜĞÜNDEN türetilir;
 *                           elle yazılmış ikinci bir liste YOKTUR.
 *  §5  YALDIZ AYRI KANAL  — satın alınmış parça yaldızlanabilir: çerçeve NÖTR
 *                           kalır, yaldız ALTIN olur (yaldız kullanımla gelir).
 *  §6  BEYAZ LİSTE        — envanter miktarı · ham anahtar · e-posta · bakiye
 *                           zarfa ASLA çıkmaz; çıktı alanları SAYILIDIR.
 *  §7  KAPALI VİTRİN DÜRÜST— görülmemiş vitrin BOŞ döner ama kuralı SÖYLER;
 *                           sahip kendi aynasını gerçek hâliyle görür.
 *  §8  SAHTE ACİLİYET YOK — geri sayım / "son şans" dili hiçbir metinde yok.
 *  §9  EN KANONİK + TR PARİTESİ — damga EN kalır (tr=null), normal metin TR ister.
 *  §10 ÇAPA `username`    — ham `userId` ne istenir ne kabul edilir.
 *  §11 MOUNT AUTH ALTINDA — uç kimlik sınırının ALTINDA mount edilir
 *                           (PK-güvenlik-28 ile bilerek kenetli).
 *
 * ⚠ NÖBET DAVRANIŞI SINAR, METNİ DEĞİL: hiçbir yasa "şu kelime dosyada geçiyor
 *   mu" diye sormaz — o soru bu depoda SÜS ilan edildi. Kanal çapaları tek
 *   istisnadır ve orada da soru "geçiyor mu" değil, "ANLATILAN KANAL GERÇEKTEN
 *   O DOSYADA YAŞIYOR MU"dur; mutasyon karnesi çapanın ısırdığını gösterir.
 */
import fs from 'fs';
import path from 'path';

import { KAZANIM_SIRASI, kazanilmisMi } from '../../src/features/user/item/kazanim';
import {
  ACELE_YASAK,
  KANALLAR,
  MANTRALAR,
  MUHURLER,
  SEYIRCI_METINLERI,
  TUM_ICERIK,
  YALDIZ_MUHRU,
  aciliyetDenetle,
} from '../../src/features/showcase/seyirci/seyirci.icerik';
import {
  RELIC_IZINLI_ALANLAR,
  SEYIRCI_DILIMI,
  SiraGirdisi,
  kokenMuhru,
  seyirciKapisi,
  vitrinKalemi,
  vitrinTonu,
  yaldizMuhru,
} from '../../src/features/showcase/seyirci/seyirci.kapi';
import {
  OYUNCU_IZINLI_ALANLAR,
  ZARF_IZINLI_ALANLAR,
  seyirciZarfi,
  tamamlananHatlar,
} from '../../src/features/showcase/seyirci/seyirci.cevap';
import { seyirciRequestSchema } from '../../src/features/showcase/seyirci/seyirci.schema';

const KOK = path.resolve(__dirname, '../..');
const WORKER_YOLU = path.join(KOK, 'src/workers/lfa-leaderboard-reward.worker.ts');
const APP_YOLU = path.join(KOK, 'src/app.ts');

/** Yorumları düşür — belge, kanıt sanılmasın (yorum kodu taklit eder). */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const oku = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '');

// ════════════════════════════════════════════════════════════════════════════
describe('§0 VAKUM — boş listede her iddia doğrudur', () => {
  it('içerik listeleri GERÇEKTEN dolu', () => {
    expect({
      kanal: KANALLAR.length,
      mantra: MANTRALAR.length,
      metin: SEYIRCI_METINLERI.length,
      muhur: MUHURLER.length,
      acele: ACELE_YASAK.length,
    }).toEqual({
      kanal: expect.any(Number),
      mantra: expect.any(Number),
      metin: expect.any(Number),
      muhur: expect.any(Number),
      acele: expect.any(Number),
    });
    expect(KANALLAR.length).toBeGreaterThanOrEqual(3);
    expect(MANTRALAR.length).toBeGreaterThanOrEqual(2);
    expect(SEYIRCI_METINLERI.length).toBeGreaterThanOrEqual(5);
    expect(MUHURLER.length).toBeGreaterThanOrEqual(3);
    expect(ACELE_YASAK.length).toBeGreaterThanOrEqual(8);
    expect(TUM_ICERIK.length).toBe(MANTRALAR.length + SEYIRCI_METINLERI.length);
  });

  it('kaynak dosyalar okunabildi (kanal çapaları boşluğa bakmıyor)', () => {
    expect(oku(WORKER_YOLU).length).toBeGreaterThan(2000);
    expect(oku(APP_YOLU).length).toBeGreaterThan(2000);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§1 KANAL YASASI — kanalsız içerik ÜRETİLMEZ', () => {
  it('🔴 HER içerik parçası bir kanal ADI taşır', () => {
    const kanalsiz = TUM_ICERIK.filter(p => !p.kanal || String(p.kanal).trim() === '');
    expect({
      kanalsizKodlar: kanalsiz.map(p => p.kod),
      neden: 'Bir metin "oyuncu bunu nasıl kazanır" sorusuna kanal adıyla cevap veremiyorsa ÖLÜ İÇERİKTİR.',
    }).toMatchObject({ kanalsizKodlar: [] });
  });

  it('🔴 HER mühür de bir kanal taşır (mühür de içeriktir)', () => {
    expect(MUHURLER.filter(m => !m.kanal).map(m => m.acquisition)).toEqual([]);
    expect(YALDIZ_MUHRU.kanal).toBeTruthy();
  });

  it('🔴 içerikte adı geçen HER kanal, kanal defterinde TANIMLI', () => {
    const tanimli = new Set(KANALLAR.map(k => k.kod));
    const kullanilan = [
      ...TUM_ICERIK.map(p => p.kanal),
      ...MUHURLER.map(m => m.kanal),
      YALDIZ_MUHRU.kanal,
    ];
    const uydurma = [...new Set(kullanilan)].filter(k => !tanimli.has(k));
    expect({ tanimsizKanallar: uydurma }).toMatchObject({ tanimsizKanallar: [] });
  });

  it('🔴 HER kanal DİSKTE kod kanıtına çapalı (yorum kanıt DEĞİL)', () => {
    const kirik: Array<{ kanal: string; dosya: string; sebep: string }> = [];
    for (const k of KANALLAR) {
      const tam = path.join(KOK, k.dosya);
      if (!fs.existsSync(tam)) {
        kirik.push({ kanal: k.kod, dosya: k.dosya, sebep: 'DOSYA YOK' });
        continue;
      }
      const kod = koduAyikla(fs.readFileSync(tam, 'utf-8'));
      if (!kod.includes(k.kanit)) {
        kirik.push({ kanal: k.kod, dosya: k.dosya, sebep: `KANIT YOK: ${k.kanit}` });
      }
    }
    expect({
      kirikKanallar: kirik,
      neden: 'Kanal bir SÖZ değil bir ÇAPADIR: kanıt literali o dosyada KOD olarak yaşamıyorsa, o kanaldan kazanıldığı iddiası doğrulanmamıştır.',
    }).toMatchObject({ kirikKanallar: [] });
  });

  it('🔴 çapa GERÇEKTEN ısırıyor — sahte kanıt YAKALANIR (yalancı yeşil yok)', () => {
    const kod = koduAyikla(oku(WORKER_YOLU));
    expect(kod.includes("acquisition: 'EARNED_RANK'")).toBe(true);
    expect(kod.includes("acquisition: 'EARNED_HAYALET'")).toBe(false);
  });

  it('🔴 kanıt YORUMDA olsaydı kabul EDİLMEZDİ', () => {
    const sahte = `// acquisition: 'EARNED_RANK'\nconst x = 1;`;
    expect(koduAyikla(sahte).includes("acquisition: 'EARNED_RANK'")).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§2 GÖRÜNÜRLÜK SATILMAZ — kapı YALNIZ sıraya bakar', () => {
  const sira = (rank: number | null, periodType: SiraGirdisi['periodType'] = 'DAILY') => ({
    periodType,
    rank,
  });

  it('🔴 tahtada satır YOKSA vitrin KAPALI (uydurma sıra yok)', () => {
    expect(seyirciKapisi([sira(null), sira(null, 'WEEKLY'), sira(null, 'MONTHLY')])).toEqual({
      witnessed: false,
      standing: null,
    });
  });

  it('🔴 dilimin İÇİ açar, DIŞI açmaz — sınır iki taraftan sınanır', () => {
    expect(seyirciKapisi([sira(SEYIRCI_DILIMI)]).witnessed).toBe(true);
    expect(seyirciKapisi([sira(SEYIRCI_DILIMI + 1)]).witnessed).toBe(false);
    expect(seyirciKapisi([sira(1)]).witnessed).toBe(true);
    // 0 ve negatif sıra fiziksel olarak yoktur; "en iyi" sanılıp açmamalı.
    expect(seyirciKapisi([sira(0)]).witnessed).toBe(false);
    expect(seyirciKapisi([sira(-5)]).witnessed).toBe(false);
  });

  it('🔴 tek bir dönem yetiyor — üç tahtadan biri açar', () => {
    const d = seyirciKapisi([sira(400), sira(9, 'MONTHLY'), sira(null, 'WEEKLY')]);
    expect(d).toEqual({ witnessed: true, standing: { periodType: 'MONTHLY', rank: 9 } });
  });

  it('🔴 EŞİT sırada UZUN dönem kazanır (aylık 7. > günlük 7.)', () => {
    expect(seyirciKapisi([sira(7, 'DAILY'), sira(7, 'MONTHLY')]).standing).toEqual({
      periodType: 'MONTHLY',
      rank: 7,
    });
    // Sıra farkı varsa dönem HİÇ konuşmaz — küçük sıra her zaman kazanır.
    expect(seyirciKapisi([sira(3, 'DAILY'), sira(7, 'MONTHLY')]).standing).toEqual({
      periodType: 'DAILY',
      rank: 3,
    });
  });

  it('🔴 PARA KAPIYI AÇAMAZ — satın alınabilir her sinyal görmezden gelinir', () => {
    // Kapının imzası YALNIZ sıra alır. Para/VIP/slot alanları taşıyan bir
    // girdi ile çağrıldığında bile karar DEĞİŞMEZ: satın alınabilir hiçbir
    // sinyalin kapıya erişimi yoktur.
    const parali = [
      {
        periodType: 'DAILY' as const,
        rank: null,
        vipTier: 5,
        showcaseSlotBonus: 99,
        goldSpent: 1_000_000,
        subscriptionActive: true,
      },
    ];
    expect(seyirciKapisi(parali as unknown as SiraGirdisi[]).witnessed).toBe(false);
    expect(seyirciKapisi([]).witnessed).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§3 DİLİM UYDURMA DEĞİL — 100 sayısı worker\'dan TÜRETİLİR', () => {
  const kod = koduAyikla(oku(WORKER_YOLU));

  it('🔴 ödül tablosunun son kademesi ile kapı AYNI sayıyı kullanır', () => {
    const rankEndler = [...kod.matchAll(/rankEnd:\s*(\d+)/g)].map(m => Number(m[1]));
    expect(rankEndler.length).toBeGreaterThanOrEqual(3); // tablo gerçekten okundu
    const enGenis = Math.max(...rankEndler);
    expect({
      workerRankEnd: enGenis,
      kapiDilimi: SEYIRCI_DILIMI,
      neden: 'Oyunun "sıralı" saydığı dilim ile vitrini açan dilim FARKLI olursa oyuncu ödül alır ama görünmez (ya da tersi).',
    }).toMatchObject({ workerRankEnd: SEYIRCI_DILIMI });
  });

  it('🔴 dağıtım döngüsünün tavanı da AYNI sayı', () => {
    const m = /Math\.min\(\s*rankedUserIds\.length\s*,\s*(\d+)\s*\)/.exec(kod);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(SEYIRCI_DILIMI);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§4 KAZANILAN ≠ SATIN ALINAN — ton sözlükten TÜRETİLİR', () => {
  it('🔴 kapsam SÖZLÜKTEN gelir — elle yazılmış ikinci liste yok', () => {
    // KAZANIM_SIRASI büyürse bu test kendiliğinden yeni değeri de sınar.
    expect(KAZANIM_SIRASI.length).toBeGreaterThanOrEqual(7);
    for (const iz of KAZANIM_SIRASI) {
      const beklenen = kazanilmisMi(iz) ? 'brandGold' : 'brandMuted';
      expect({ iz, ton: vitrinTonu(iz) }).toEqual({ iz, ton: beklenen });
    }
  });

  it('🔴 satın alınmış hiçbir iz ALTIN yakamaz', () => {
    const altinYakanlar = KAZANIM_SIRASI.filter(
      iz => !kazanilmisMi(iz) && vitrinTonu(iz) === 'brandGold',
    );
    expect({
      altinYakanSatinAlinmisIzler: altinYakanlar,
      neden: 'Kanıt-rozeti brandGold, satın alınan NÖTR. Aynı dili konuşurlarsa zorluk SATILMIŞ olur.',
    }).toMatchObject({ altinYakanSatinAlinmisIzler: [] });
  });

  it('🔴 mühür yalnız KAZANILMIŞ ize basılır; UNKNOWN rozet BASMAZ', () => {
    expect(kokenMuhru('UNKNOWN')).toBeNull();
    expect(kokenMuhru('PURCHASED_CASH')).toBeNull();
    expect(kokenMuhru('PURCHASED_GOLD')).toBeNull();
    expect(kokenMuhru('GRANT_SUB')).toBeNull();
    expect(kokenMuhru('EARNED_RANK')).toMatchObject({ code: 'EARNED_RANK', en: 'BY RANK' });
    expect(kokenMuhru('EARNED_DROP')).not.toBeNull();
    expect(kokenMuhru('EARNED_EVENT')).not.toBeNull();
  });

  it('🔴 unvan da aynı yasaya tabi: satın alınmış set ALTIN yakmaz', () => {
    const BUSHIDO = [
      'BUSHIDO_ZANSHIN_BLADE',
      'BUSHIDO_ENSO_BRUSH',
      'BUSHIDO_MUSHIN_KEYS',
      'BUSHIDO_FUDO_EMBER',
      'BUSHIDO_IKKEN_TAIKO',
    ];
    const sahip = new Set(BUSHIDO);
    const hicbiriKazanilmamis = tamamlananHatlar(sahip, new Set());
    expect(hicbiriKazanilmamis).toEqual([
      { title: 'STILL HAND', earned: false, tone: 'brandMuted' },
    ]);
    // DÖRDÜ kazanılmış, biri satın alınmış → hâlâ kanıt DEĞİL.
    const dortu = tamamlananHatlar(sahip, new Set(BUSHIDO.slice(0, 4)));
    expect(dortu).toEqual([{ title: 'STILL HAND', earned: false, tone: 'brandMuted' }]);
    // BEŞİN BEŞİ kazanılmış → altın.
    const besi = tamamlananHatlar(sahip, new Set(BUSHIDO));
    expect(besi).toEqual([{ title: 'STILL HAND', earned: true, tone: 'brandGold' }]);
  });

  it('🔴 tamamlanmamış hat listede HİÇ görünmez', () => {
    expect(tamamlananHatlar(new Set(['BUSHIDO_ZANSHIN_BLADE']), new Set())).toEqual([]);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§5 YALDIZ AYRI KANAL — aşınma kazanılır, parça satın alınmış olsa da', () => {
  it('🔴 satın alınmış + yaldızlı: çerçeve NÖTR, yaldız ALTIN', () => {
    const k = vitrinKalemi({
      name: 'Worn Costume',
      imageUrl: 'https://x.invalid/a.png',
      level: 3,
      acquisition: 'PURCHASED_GOLD',
      gildedAt: new Date('2026-09-01T00:00:00Z'),
    });
    expect({ tone: k.tone, seal: k.seal, gildTone: k.gild?.tone }).toEqual({
      tone: 'brandMuted',
      seal: null,
      gildTone: 'brandGold',
    });
  });

  it('🔴 yaldız YOKSA yaldız bloğu da yok (boş süs basılmaz)', () => {
    expect(yaldizMuhru(null)).toBeNull();
    expect(yaldizMuhru(undefined)).toBeNull();
    expect(yaldizMuhru(new Date())).toMatchObject({ tone: 'brandGold' });
  });

  it('🔴 kazanılmış + yaldızlı: iki kanal da altın', () => {
    const k = vitrinKalemi({
      name: 'Earned Relic',
      imageUrl: null,
      level: 0,
      acquisition: 'EARNED_RANK',
      gildedAt: '2026-09-01T00:00:00Z',
    });
    expect(k.tone).toBe('brandGold');
    expect(k.gild?.tone).toBe('brandGold');
    expect(k.imageUrl).toBe(''); // null görsel string'e iner, `null` sızmaz
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§6 BEYAZ LİSTE — envanter/anahtar/e-posta ASLA çıkmaz', () => {
  /** Gerçek Prisma satırının ŞİŞMAN hâli — kusur "DTO'yu aynen dökmek"tir. */
  const sisman = {
    id: 'ui_secret_1',
    itemId: 'item_secret_1',
    userId: 'user_secret_1',
    quantity: 999,
    email: 'kimse@gormemeli.invalid',
    goldBalance: 123456,
    sourceLabel: 'Sıralama · Primal',
    name: 'Relic',
    imageUrl: 'https://x.invalid/a.png',
    level: 2,
    acquisition: 'EARNED_DROP',
    gildedAt: null,
  };

  it('🔴 kalem anahtarları TAM OLARAK beyaz liste', () => {
    const k = vitrinKalemi(sisman);
    expect(Object.keys(k).sort()).toEqual([...RELIC_IZINLI_ALANLAR].sort());
  });

  it('🔴 yasak alanların HİÇBİRİ zarfa sızmaz (serileştirilmiş gövdede aranır)', () => {
    const zarf = seyirciZarfi({
      durum: { witnessed: true, standing: { periodType: 'WEEKLY', rank: 12 } },
      viewerIsOwner: false,
      player: { username: 'reader', name: 'Reader', avatarUrl: 'https://x.invalid/a.png' },
      relics: [vitrinKalemi(sisman)],
      lines: [],
    });
    const govde = JSON.stringify(zarf);
    for (const gizli of ['ui_secret_1', 'item_secret_1', 'user_secret_1', '999', 'kimse@gormemeli.invalid', '123456']) {
      expect({ gizli, sizdiMi: govde.includes(gizli) }).toEqual({ gizli, sizdiMi: false });
    }
  });

  it('🔴 zarf ve oyuncu bloğu anahtarları TAM OLARAK sayılı', () => {
    const zarf = seyirciZarfi({
      durum: { witnessed: false, standing: null },
      viewerIsOwner: false,
      player: { username: 'reader', name: null, avatarUrl: '' },
      relics: [],
      lines: [],
    });
    expect(Object.keys(zarf).sort()).toEqual([...ZARF_IZINLI_ALANLAR].sort());
    expect(Object.keys(zarf.player).sort()).toEqual([...OYUNCU_IZINLI_ALANLAR].sort());
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§7 KAPALI VİTRİN DÜRÜST — gizlenmiş değil, AÇILMAMIŞ', () => {
  const kapali = { witnessed: false as const, standing: null };
  const oyuncu = { username: 'reader', name: null, avatarUrl: '' };
  const relic = vitrinKalemi({
    name: 'Relic',
    imageUrl: 'https://x.invalid/a.png',
    level: 1,
    acquisition: 'EARNED_RANK',
    gildedAt: null,
  });

  it('🔴 YABANCI kapalı vitrinde relic/unvan GÖRMEZ ama kuralı OKUR', () => {
    const z = seyirciZarfi({
      durum: kapali,
      viewerIsOwner: false,
      player: oyuncu,
      relics: [relic],
      lines: [{ title: 'STILL HAND', earned: true, tone: 'brandGold' }],
    });
    expect({ state: z.state, relics: z.relics.length, lines: z.lines.length, title: z.title }).toEqual({
      state: 'UNWITNESSED',
      relics: 0,
      lines: 0,
      title: null,
    });
    // Kural zarfın İÇİNDE yazılı — oyuncu niye kapalı olduğunu okur.
    expect(z.copy.body.en).toMatch(/standing, not by paying/i);
    expect(z.copy.body.tr).toMatch(/DURARAK/);
  });

  it('🔴 SAHİP kendi aynasını gerçek hâliyle görür (sessiz kayıp kapanır)', () => {
    const z = seyirciZarfi({
      durum: kapali,
      viewerIsOwner: true,
      player: oyuncu,
      relics: [relic],
      lines: [],
    });
    expect({ state: z.state, witnessed: z.witnessed, relics: z.relics.length }).toEqual({
      state: 'UNWITNESSED',
      witnessed: false,
      relics: 1,
    });
    expect(z.copy.body.en).toMatch(/mirror/i);
  });

  it('🔴 AÇIK vitrin NİYE açık olduğunu söyler (kapı gizli değil)', () => {
    const z = seyirciZarfi({
      durum: { witnessed: true, standing: { periodType: 'DAILY', rank: 4 } },
      viewerIsOwner: false,
      player: oyuncu,
      relics: [relic],
      lines: [],
    });
    expect(z.standing).toEqual({ periodType: 'DAILY', rank: 4 });
    expect(z.state).toBe('WITNESSED');
  });

  it('🔴 relic yoksa boş durum KENDİ cümlesini söyler (boşluk değil)', () => {
    const z = seyirciZarfi({
      durum: { witnessed: true, standing: { periodType: 'DAILY', rank: 4 } },
      viewerIsOwner: false,
      player: oyuncu,
      relics: [],
      lines: [],
    });
    expect(z.copy.legend.en.length).toBeGreaterThan(10);
    expect(z.copy.legend.tr && z.copy.legend.tr.length).toBeGreaterThan(10);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§8 SAHTE ACİLİYET YOK — kıtlık ancak şeffafsa statüdür', () => {
  it('🔴 hiçbir metinde geri sayım / "son şans" dili yok', () => {
    const bulgular: Array<{ kod: string; ifade: string }> = [];
    for (const p of TUM_ICERIK) {
      for (const metin of [p.en, p.tr ?? '']) {
        const v = aciliyetDenetle(metin);
        if (v) bulgular.push({ kod: p.kod, ifade: v });
      }
    }
    for (const m of [...MUHURLER, { acquisition: 'GILD', en: YALDIZ_MUHRU.en, tr: YALDIZ_MUHRU.tr }]) {
      for (const metin of [m.en, m.tr]) {
        const v = aciliyetDenetle(metin);
        if (v) bulgular.push({ kod: m.acquisition, ifade: v });
      }
    }
    expect({ aciliyetBulgulari: bulgular }).toMatchObject({ aciliyetBulgulari: [] });
  });

  it('🔴 dedektör GERÇEKTEN ısırıyor (temiz metinde susan nöbet kanıt değil)', () => {
    expect(aciliyetDenetle('Only today — last chance to be seen!')).not.toBeNull();
    expect(aciliyetDenetle('SON ŞANS: vitrin kapanıyor')).not.toBeNull();
    expect(aciliyetDenetle('Stand inside the ranked hundred.')).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§9 EN KANONİK + TR PARİTESİ', () => {
  it('🔴 damga EN kalır (tr NULL) — çeviri damganın anlamını taşımaz', () => {
    const cevrilmisDamga = MANTRALAR.filter(m => m.tr !== null);
    expect({ cevrilmisDamgalar: cevrilmisDamga.map(m => m.kod) }).toMatchObject({
      cevrilmisDamgalar: [],
    });
    expect(MANTRALAR.every(m => m.damga === true)).toBe(true);
  });

  it('🔴 oyuncuya görünen normal metnin TR paritesi ZORUNLU', () => {
    const paritesiz = SEYIRCI_METINLERI.filter(p => !p.tr || p.tr.trim().length === 0);
    expect({ tercumesizMetinler: paritesiz.map(p => p.kod) }).toMatchObject({
      tercumesizMetinler: [],
    });
    const muhurParitesiz = MUHURLER.filter(m => !m.tr || m.tr.trim().length === 0);
    expect(muhurParitesiz.map(m => m.acquisition)).toEqual([]);
  });

  it('🔴 metin kodları TEKİL (aynı kod iki metin taşıyamaz)', () => {
    const kodlar = TUM_ICERIK.map(p => p.kod);
    expect(kodlar.length).toBe(new Set(kodlar).size);
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§10 ÇAPA `username` — ham `userId` kabul EDİLMEZ', () => {
  it('🔴 şema username ister', () => {
    expect(() =>
      seyirciRequestSchema.parse({ params: { username: 'reader' } }),
    ).not.toThrow();
  });

  it('🔴 şema `userId` ile çağrıyı REDDEDER (iç anahtar uçtan girmez)', () => {
    expect(() => seyirciRequestSchema.parse({ params: { userId: 'abc' } })).toThrow();
    expect(() =>
      seyirciRequestSchema.parse({ params: { username: 'reader', userId: 'abc' } }),
    ).toThrow();
  });

  it('🔴 boş username reddedilir', () => {
    expect(() => seyirciRequestSchema.parse({ params: { username: '' } })).toThrow();
  });
});

// ════════════════════════════════════════════════════════════════════════════
describe('§11 MOUNT AUTH SINIRININ ALTINDA (PK-güvenlik-28 ile kenetli)', () => {
  const kod = koduAyikla(oku(APP_YOLU));

  it('🔴 seyirci ucu mount EDİLMİŞ (ölü rota değil)', () => {
    expect(/app\.use\(\s*['"]\/showcases['"]\s*,/.test(kod)).toBe(true);
  });

  it('🔴 mount, global `app.use(authenticator)` satırının ALTINDA', () => {
    const sinir = kod.indexOf('app.use(authenticator)');
    const mount = kod.search(/app\.use\(\s*['"]\/showcases['"]\s*,/);
    expect(sinir).toBeGreaterThan(-1);
    expect(mount).toBeGreaterThan(-1);
    expect({
      sinirVar: sinir > -1,
      mountAltinda: mount > sinir,
      neden: 'Uç kimliksiz trafiğe açılırsa vitrin başkasının envanterini kimliksiz sayılabilir hâle getirir; PK-güvenlik-28 o hâlde alan kısıtını dayatır.',
    }).toMatchObject({ mountAltinda: true });
  });

  it('🔴 rota dosyasında auth İLK satır — rota tanımından ÖNCE', () => {
    const rota = koduAyikla(
      oku(path.join(KOK, 'src/features/showcase/seyirci/seyirci.route.ts')),
    );
    const auth = rota.indexOf('router.use(authenticator)');
    const ilkRota = rota.search(/router\.(get|post|put|patch|delete)\s*\(/);
    expect(auth).toBeGreaterThan(-1);
    expect(ilkRota).toBeGreaterThan(-1);
    expect(auth).toBeLessThan(ilkRota);
  });
});
