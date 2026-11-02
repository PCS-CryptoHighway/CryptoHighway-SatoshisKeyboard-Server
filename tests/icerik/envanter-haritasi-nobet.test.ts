/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ENVANTER HARİTASI (THE MAP) — İÇERİK + YÜZEY NÖBETİ · on iki yasa (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `src/content/envanter-haritasi/envanter-haritasi.icerik.ts` ve
 * `…/envanter-haritasi.yuzey.ts` bildirimlerini çiviler. Mekanizma yasaları
 * (YASA-1…11) `tests/item/envanter-kanal-nobeti.test.ts`te; burası İÇERİK +
 * YÜZEY + HAREKET. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır
 * (`tools/nobet/envanter-haritasi-mutasyon.sh`).
 *
 *  YASA-12  KANALSIZ İÇERİK YOK       her parça kapalı kümeden kanal taşır; kanal
 *                                     defterde ACIK + kazanım + iz tutarlı; çağrı CANLI
 *  YASA-13  AYNA — iOS ≡ SUNUCU       Harita.strings EN/TR anahtar+değer ≡ ISKELET;
 *                                     HaritaSozlugu mantraları ≡ MANTRALAR
 *  YASA-14  KAZANILAN ≠ SATIN ALINAN  altın yalnız kazanımda; token'lar iOS'ta VAR;
 *                                     kartta altın yalnız renk kanunu dalında; ödeme SONDA
 *  YASA-15  TABLO TÜRETİLİR           gün-0 tablosu iki seed hattından; vakum kapısı;
 *                                     her satır kanallariCoz ile aynı; yolsuz doğan kalem 0
 *  YASA-16  KARANLIK KANAL YAZILMAZ   gün-0 bağlamı kapalı; tabloda bayrak/kohort kanalı yok;
 *                                     PHASE_FLAG_SEED enabled:false doğurur
 *  YASA-17  HAREKET RDL KAPISINDAN    yol RDLMotion; ham withAnimation YOK; token'lar
 *                                     RDLMotion.swift ile AYNI; repeatForever ⇒ onDisappear
 *  YASA-18  ÖLÇÜLMEDEN MALİYET YOK    olculdu:false ⇒ PARK-OLCUM + SNAP; dayanak DOSYA var;
 *                                     taban sayıları hâlâ OLCUM.md'de; sahne tabloya girerse BAYAT
 *  YASA-19  44pt + VOICEOVER DÜĞME    44 · isButton · YOK yüzey düğme değil · her yüzeye ipucu;
 *                                     kartta Button = minHeight 44 = isButton; onTapGesture yok
 *  YASA-20  BOŞ DURUM SESSİZ DEĞİL    altı boş hâl adlı + metinli; teslimat dürüst (git okur)
 *  YASA-21  YASAK SÖZLÜKLER + DÜRTÜ   aciliyet · oran/kademe · sakinleştirme · kilit · IP;
 *                                     kırmızı rozet 0; kartta "!"/kilit/Timer yok
 *  YASA-22  KOPYALANMAYACAKLAR        ≥6 kalem, her biri gerekçeli + hükümlü; satış 0
 *  YASA-23  EĞRİ KODLA AYNI           formül calculateDrop aynası; sabitler kaynakta; noktalar hesap
 *
 * ⚠ iOS deposu YOKSA nöbet KIRMIZI yanar — "dosya yok → geç" vakum başarısıdır.
 * ⚠ VARLIK SORGUSU KÖRDÜR: Swift/TS gövdeleri yorumları AYIKLANARAK okunur.
 * ⚠ SAF: DB yok, Redis yok, ağ yok. Tek dış çağrı salt-okur `git ls-tree`.
 */

import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

import {
  BIRINCIL_KANAL,
  COMBO_BONUS_CARPANI,
  EGRI_NOKTALARI_COMBO,
  EGRI_NOTU,
  GERI_SAYIM_SAYISI,
  GUN0_BAGLAMI,
  GUN0_EN_AZ_SATIR,
  IPUCU_ONEKI,
  ISKELET,
  KADEME_TAVANI_YUZDE,
  KANAL_KANITI,
  KAZANIM_TOKENLARI,
  KILIT_IKONU_SAYISI,
  KIMLIK,
  KIRMIZI_ROZET_SAYISI,
  KOPYALANMAYACAKLAR,
  LORE,
  MANTRALAR,
  ODEME_TOKENLARI,
  SATIN_ALINABILIR_OGE,
  TALEP_EDILEBILIR_KAZANIM,
  TOKEN_KAYNAKLARI,
  YASAK_ACILIYET,
  YASAK_KILIT,
  YASAK_ORAN_KADEME,
  YASAK_REFERANS_IP,
  YASAK_SAKINLESTIRME,
  YUZEY_KANALLARI,
  beklenenOmegatsu,
  dususOlasiligiYuzde,
  gun0Haritasi,
  kanalTablosu,
  kazanimEgrisi,
  konfigKatalogu,
  konfigKodEvreni,
  medyanOmegatsu,
  tumMetinler,
  varisYuzeyleri,
} from '../../src/content/envanter-haritasi/envanter-haritasi.icerik';
import {
  BOS_DURUMLAR,
  DOKUNUS,
  ERISILEBILIRLIK,
  HAREKET,
  IOS_KOK,
  PARKLI_EFEKTLER,
  RDL_TOKENLARI,
  TABAN_OZETI,
  TESLIMAT,
  YUZEY,
  YUZEY_TOKENLARI,
  erisilebilirlikEtiketi,
  hareketKarari,
  iskeletAnahtariVar,
  satirDugmeMi,
  yuzeyKanali,
} from '../../src/content/envanter-haritasi/envanter-haritasi.yuzey';
import {
  HARITA_METINLERI,
  KANAL_DEFTERI,
  ItemGercegi,
  izTutarliMi,
  kanallariCoz,
  kazanimYolu,
} from '../../src/features/user/item/kanal-haritasi';
import { bosDurumMetni } from '../../src/features/user/item/envanter-haritasi.kurulum';
import { kazanilmisMi } from '../../src/features/user/item/kazanim';
import { LFA_CONFIG } from '../../src/features/lfa/lfa.config';
import { kardesStringsdict, konumsuz } from '../../src/test-support/stringsdict';

const KOK = path.resolve(__dirname, '../..');
const RDL_MOTION = 'CryptoHighway/Extensions&Enums/RDLMotion.swift';
const COLOR_SWIFT = 'CryptoHighway/Extensions&Enums/Color.swift';
const COLORSET_DIZINI = 'CryptoHighway/Assets.xcassets/Colors';
const KART_DOSYASI = 'CryptoHighway/Components/Inventory/HaritaKarti.swift';
const METIN_DOSYASI = 'CryptoHighway/Components/Inventory/HaritaMetin.swift';
const EN_STRINGS = 'CryptoHighway/Localization/en.lproj/Harita.strings';
const TR_STRINGS = 'CryptoHighway/Localization/tr.lproj/Harita.strings';

const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

function okuIOS(goreli: string): string {
  const tam = path.join(IOS_KOK, goreli);
  if (!fs.existsSync(tam)) {
    throw new Error(`IOS_DOSYASI_YOK: ${tam} — iOS deposu yoksa çapa doğrulanamaz; bu bir geçiş değil`);
  }
  return fs.readFileSync(tam, 'utf8');
}

/** Yorumları söker — kusuru anlatan yorum kusurun metnini alıntılar. */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map(s => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** Harita sözlüğü: `.strings` satırları + kardeş `.stringsdict`in `other` biçimi (konumsuz). */
function birlesik(goreli: string): Map<string, string> {
  const t = new Map([...kardesStringsdict(path.join(IOS_KOK, goreli))].map(([k, v]) => [k, konumsuz(v)] as [string, string]));
  for (const [k, v] of stringsOku(okuIOS(goreli))) t.set(k, v);
  return t;
}

/** `"anahtar" = "değer";` satırları — Apple .strings. */
function stringsOku(kaynak: string): Map<string, string> {
  const tablo = new Map<string, string>();
  const desen = /^"([^"]+)"\s*=\s*"((?:[^"\\]|\\.)*)";/gm;
  let e: RegExpExecArray | null;
  while ((e = desen.exec(kaynak)) !== null) tablo.set(e[1], e[2]);
  return tablo;
}

function sayac(govde: string, parca: string): number {
  return govde.split(parca).length - 1;
}

/** Yer tutucular sökülür (`%@`) — iOS nöbeti Y4 ile aynı ayıklama. */
function yerTutucusuz(metin: string): string {
  return metin.replace(/%@/g, '').replace(/%d/g, '');
}

function kirliMi(metin: string, sozluk: readonly string[]): string | null {
  const kucuk = yerTutucusuz(metin).toLowerCase();
  for (const kelime of sozluk) if (kucuk.includes(kelime.toLowerCase())) return kelime;
  return null;
}

const kebab = (token: string): string => token.replace(/([A-Z])/g, h => `-${h.toLowerCase()}`);

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-12 · KANALSIZ İÇERİK YOK', () => {
  const kapali = new Set<string>(YUZEY_KANALLARI);

  it('kapalı küme yalnız ACIK + kazanım + iz tutarlı kanallardan oluşur', () => {
    expect(YUZEY_KANALLARI.length).toBeGreaterThanOrEqual(2);
    for (const id of YUZEY_KANALLARI) {
      const tanim = KANAL_DEFTERI[id];
      expect({ id, talep: tanim.talep, kazanim: kazanimYolu(tanim), tutarli: izTutarliMi(tanim) }).toEqual({
        id,
        talep: 'ACIK',
        kazanim: true,
        tutarli: true,
      });
      expect(kazanilmisMi(tanim.izYazar)).toBe(true);
    }
    expect(kapali.has(BIRINCIL_KANAL)).toBe(true);
  });

  it('her içerik parçası (mantra · lore · iskelet · boş durum · yüzey) kapalı kümeden kanal taşır', () => {
    for (const m of MANTRALAR) expect({ kimlik: m.kimlik, kanal: m.kanal, kapali: kapali.has(m.kanal) }).toEqual({ kimlik: m.kimlik, kanal: m.kanal, kapali: true });
    for (const l of LORE) expect(kapali.has(l.kanal)).toBe(true);
    for (const m of ISKELET) expect({ anahtar: m.anahtar, kapali: kapali.has(m.kanal) }).toEqual({ anahtar: m.anahtar, kapali: true });
    for (const b of BOS_DURUMLAR) expect(kapali.has(b.kanal)).toBe(true);
    expect({ yuzeyKanali: yuzeyKanali(), kapali: kapali.has(yuzeyKanali()) }).toEqual({ yuzeyKanali: yuzeyKanali(), kapali: true });
  });

  it('kanal kanıtı: iz defterle aynı, bayraksız, ÇAĞRI ve TANIM yorumsuz gövdede CANLI', () => {
    expect(KANAL_KANITI.map(k => k.kanal).sort()).toEqual([...YUZEY_KANALLARI].sort());
    for (const k of KANAL_KANITI) {
      expect(k.iz).toBe(KANAL_DEFTERI[k.kanal].izYazar);
      expect(k.bayrak).toBeNull();
      const cagri = yorumsuz(oku(k.cagriDosyasi));
      const tanim = yorumsuz(oku(k.tanimDosyasi));
      expect({ kanal: k.kanal, cagriVar: cagri.includes(k.cagriSembolu) }).toEqual({ kanal: k.kanal, cagriVar: true });
      expect({ kanal: k.kanal, tanimVar: tanim.includes(k.tanimSembolu) }).toEqual({ kanal: k.kanal, tanimVar: true });
    }
  });

  it('LFA düşüşünün etrafında bayrak YOK: src/features/lfa altında `flags.` 0 kez', () => {
    const dizin = path.join(KOK, 'src/features/lfa');
    let toplam = 0;
    for (const dosya of fs.readdirSync(dizin)) {
      if (!dosya.endsWith('.ts')) continue;
      toplam += sayac(yorumsuz(fs.readFileSync(path.join(dizin, dosya), 'utf8')), 'flags.');
    }
    expect(toplam).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-13 · AYNA — iOS ≡ SUNUCU (ikinci gerçek yok)', () => {
  // Okumalar `it` İÇİNDE yapılır: describe gövdesinde patlayan bir okuma süiti
  // "failed to run"a düşürür ve kırmızının SEBEBİ karnede görünmez.
  let en = new Map<string, string>();
  let tr = new Map<string, string>();
  const anahtarlar = ISKELET.map(m => m.anahtar);
  beforeEach(() => {
    // S-P08 d2: `.strings` ∪ kardeş `.stringsdict` `other` biçimi (iOS E8 çoğul triyajı `harita.more`yi taşıdı);
    // stringsdict konumlu yazar (`%1$@`) → tek yer tutuculu cümlede `konumsuz`. İkisinde de yoksa anahtar yine eksik.
    en = birlesik(EN_STRINGS);
    tr = birlesik(TR_STRINGS);
  });

  it('anahtar kümeleri BİREBİR: ISKELET ≡ EN ≡ TR (ne eksik ne fazla)', () => {
    expect(en.size).toBeGreaterThan(0);
    expect([...en.keys()].sort()).toEqual([...anahtarlar].sort());
    expect([...tr.keys()].sort()).toEqual([...anahtarlar].sort());
    expect(new Set(anahtarlar).size).toBe(anahtarlar.length);
  });

  it('DEĞERLER birebir: her anahtarın EN ve TR dizesi iOS tablosuyla aynı', () => {
    for (const m of ISKELET) {
      expect({ anahtar: m.anahtar, en: en.get(m.anahtar) }).toEqual({ anahtar: m.anahtar, en: m.en });
      expect({ anahtar: m.anahtar, tr: tr.get(m.anahtar) }).toEqual({ anahtar: m.anahtar, tr: m.tr });
    }
  });

  it('başlık kimlikle aynı; her dize dolu; EN ile TR birbirinin kopyası değil (ipucu adları [K] hariç)', () => {
    const baslik = ISKELET.find(m => m.anahtar === 'harita.title');
    expect(baslik?.en).toBe(KIMLIK.ad);
    expect(baslik?.tr).toBe(KIMLIK.adTR);
    for (const m of ISKELET) {
      expect(m.en.trim().length).toBeGreaterThan(0);
      expect(m.tr.trim().length).toBeGreaterThan(0);
    }
    const ayni = ISKELET.filter(m => m.en === m.tr);
    expect(ayni.map(m => m.anahtar)).toEqual([]);
  });

  it('mantralar HaritaSozlugu ile BİREBİR (doktrin damgası tek tarafa eklenemez)', () => {
    const govde = yorumsuz(okuIOS(METIN_DOSYASI));
    for (const m of MANTRALAR) {
      const desen = new RegExp(`static let ${m.kimlik} = "([^"]+)"`);
      const e = desen.exec(govde);
      expect({ kimlik: m.kimlik, ios: e ? e[1] : null }).toEqual({ kimlik: m.kimlik, ios: m.en });
      expect(m.tr).toBeNull();
      expect(m.ekranaBasilir).toBe(false);
      expect(m.en).toBe(m.en.toUpperCase());
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-14 · KAZANILAN ≠ SATIN ALINAN (token düzeyinde)', () => {
  it('kazanım token kümesi yalnız brandGold; ödeme kümesi altın taşımaz; iki küme ayrık', () => {
    expect([...KAZANIM_TOKENLARI]).toEqual(['brandGold']);
    for (const t of ODEME_TOKENLARI) expect(KAZANIM_TOKENLARI.includes(t)).toBe(false);
    expect(ODEME_TOKENLARI.length).toBeGreaterThan(0);
  });

  it('bildirilen her token iOS\'ta VAR (Color.swift · colorset · fonksiyon) — ölü ada boyanmaz', () => {
    const color = okuIOS(COLOR_SWIFT);
    for (const k of TOKEN_KAYNAKLARI) {
      let var_ = false;
      // M1-B1 (2026-09-21): iOS token'larının bir kısmı TEMAYA BAĞLANDI ve
      // şekli `static let X = Color(hex:…)`ten `static var X: Color { … }`e
      // döndü. Tek şekli tanıyan bu satır `brandCyan`ı "yok" saydı — token
      // yerindeydi, ölçü eskiydi. (Aynı körlük iOS tarafında altı nöbette
      // birden çıktı; oradaki çözüm `tools/ortak/rdl_tokenlari.py`.)
      if (k.kaynak === 'colorSwift')
        var_ = new RegExp(`static (?:let|var) ${k.token}\\b`).test(color);
      if (k.kaynak === 'fonksiyon') var_ = color.includes(`func ${k.token}(`);
      if (k.kaynak === 'colorset') var_ = fs.existsSync(path.join(IOS_KOK, COLORSET_DIZINI, `${kebab(k.token)}.colorset`));
      expect({ token: k.token, kaynak: k.kaynak, var: var_ }).toEqual({ token: k.token, kaynak: k.kaynak, var: true });
    }
    const bildirilen = new Set(TOKEN_KAYNAKLARI.map(k => k.token));
    for (const t of [...KAZANIM_TOKENLARI, ...ODEME_TOKENLARI]) expect(bildirilen.has(t)).toBe(true);
    for (const y of YUZEY_TOKENLARI) expect({ oge: y.oge, bildirilen: bildirilen.has(y.token) }).toEqual({ oge: y.oge, bildirilen: true });
  });

  it('yüzeyde altın YALNIZ kazanım öğelerinde; ödeme ve iskelet öğeleri altın giymez', () => {
    for (const y of YUZEY_TOKENLARI) {
      const altin = KAZANIM_TOKENLARI.includes(y.token);
      expect({ oge: y.oge, dil: y.dil, altin }).toEqual({ oge: y.oge, dil: y.dil, altin: y.dil === 'KAZANIM' });
    }
    expect(YUZEY_TOKENLARI.some(y => y.dil === 'KAZANIM')).toBe(true);
    expect(YUZEY_TOKENLARI.some(y => y.dil === 'ODEME')).toBe(true);
    for (const l of LORE) expect(KAZANIM_TOKENLARI.includes(l.token)).toBe(false);
    for (const m of ISKELET) expect(KAZANIM_TOKENLARI.includes(m.token)).toBe(false);
    for (const m of MANTRALAR) expect(KAZANIM_TOKENLARI.includes(m.token)).toBe(true);
  });

  it('kartta altın token yalnız renk kanununun `.brandGold` dalında geçer', () => {
    const govde = yorumsuz(okuIOS(KART_DOSYASI)).replace(/#Preview\s*\{[\s\S]*$/, '');
    const satirlar = govde.split('\n').filter(s => /Color\.brandGold|\.brandGold\.opacity|\(\.brandGold\)/.test(s));
    expect(satirlar.length).toBeGreaterThan(0);
    for (const s of satirlar) expect({ satir: s.trim(), kanunDali: s.trim().startsWith('case .brandGold:') }).toEqual({ satir: s.trim(), kanunDali: true });
    expect(govde.includes('enum HaritaRenkKanunu')).toBe(true);
  });

  it('gün-0 tablosunun her satırında ödeme SONDA: hiçbir nötr satır bir altın satırdan önce gelmez', () => {
    for (const satir of gun0Haritasi(KOK)) {
      let notrGoruldu = false;
      for (const k of satir.kanallar) {
        if (!k.kazanim) notrGoruldu = true;
        if (k.kazanim) expect({ itemCode: satir.itemCode, altinNotrdenSonra: notrGoruldu }).toEqual({ itemCode: satir.itemCode, altinNotrdenSonra: false });
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-15 · TABLO TÜRETİLİR, ELLE YAZILMAZ', () => {
  // Derivasyon `it` İÇİNDE çağrılır: kör derivasyon (MASTER_BLOGU_YOK) bir test
  // kırmızısı olarak görünmeli, süit çökmesi olarak değil (mutasyon M6 dersi).
  let katalog: ReturnType<typeof konfigKatalogu> = [];
  let tablo: ReturnType<typeof gun0Haritasi> = [];
  beforeEach(() => {
    katalog = konfigKatalogu(KOK);
    tablo = gun0Haritasi(KOK);
  });

  it('vakum kapısı: iki seed hattı da okunur, tablo en az 26 satır, kodlar tekil', () => {
    expect(katalog.some(k => k.kaynak === 'item.seed.json')).toBe(true);
    expect(katalog.some(k => k.kaynak === 'start.ts#seedMasterItems')).toBe(true);
    expect(tablo.length).toBeGreaterThanOrEqual(GUN0_EN_AZ_SATIR);
    expect(new Set(tablo.map(s => s.itemCode)).size).toBe(tablo.length);
  });

  it('her satır `kanallariCoz`un çıktısıdır — ikinci bir karar yoktur', () => {
    for (const satir of tablo) {
      const kalem = katalog.find(k => k.itemCode === satir.itemCode);
      expect(kalem).toBeDefined();
      if (!kalem) continue;
      const gercek: ItemGercegi = { itemCode: kalem.itemCode, consumable: kalem.consumable, status: kalem.status };
      expect(satir.kanalIdleri).toEqual(kanallariCoz(gercek, GUN0_BAGLAMI).map(k => k.id));
      expect(satir.kazanimSayisi + satir.odemeSayisi).toBe(satir.kanallar.length);
      expect(satir.yolsuz).toBe(satir.kanallar.length === 0);
    }
  });

  it('konfig kod evreni kataloğun ALT KÜMESİ: config bir kod biliyorsa katalog onu doğurur', () => {
    const katalogKodlari = new Set(katalog.map(k => k.itemCode));
    const eksik = [...konfigKodEvreni()].filter(kod => !katalogKodlari.has(kod));
    expect(eksik).toEqual([]);
  });

  it('bugün SESSİZCE YOLSUZ doğan kalem 0 — iki kazanım yolu her kalemde açık', () => {
    expect(tablo.filter(s => s.yolsuz).map(s => s.itemCode)).toEqual([]);
    for (const s of tablo) {
      expect({ itemCode: s.itemCode, lfa: s.kanalIdleri.includes('LFA_DROP') }).toEqual({ itemCode: s.itemCode, lfa: true });
      expect({ itemCode: s.itemCode, rank: s.kanalIdleri.includes('RANK_SLICE') }).toEqual({ itemCode: s.itemCode, rank: true });
    }
  });

  it('kanal tablosu defterle aynı boyda; karta çıkan yalnız ACIK; kohort asla', () => {
    const kt = kanalTablosu();
    expect(kt.length).toBe(Object.keys(KANAL_DEFTERI).length);
    for (const s of kt) {
      expect(s.kartaCikar).toBe(s.talep === 'ACIK');
      expect(s.renk).toBe(s.kazanim ? 'brandGold' : 'notr');
    }
    expect(kt.find(s => s.id === 'EARLY_ARRIVAL')?.kartaCikar).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-16 · KARANLIK KANAL YAZILMAZ (gün-0)', () => {
  it('gün-0 bağlamı: bayrakların hepsi kapalı, veri üyeliği boş', () => {
    const bayraklar = Object.entries(GUN0_BAGLAMI.bayraklar);
    expect(bayraklar.length).toBeGreaterThanOrEqual(3);
    for (const [ad, acik] of bayraklar) expect({ ad, acik }).toEqual({ ad, acik: false });
    expect(Object.keys(GUN0_BAGLAMI.veriUyelikleri ?? {})).toEqual([]);
  });

  it('gün-0 tablosunda bayraklı ya da kohort kanal HİÇBİR satırda yok', () => {
    const yasak = Object.values(KANAL_DEFTERI).filter(t => t.talep !== 'ACIK').map(t => t.id);
    expect(yasak.length).toBeGreaterThanOrEqual(4);
    for (const s of gun0Haritasi(KOK)) {
      for (const id of s.kanalIdleri) expect({ itemCode: s.itemCode, id, karanlik: yasak.includes(id) }).toEqual({ itemCode: s.itemCode, id, karanlik: false });
    }
  });

  it('PHASE_FLAG_SEED bayrakları `enabled: false` doğurur (feature-flag.service.ts, yorumsuz)', () => {
    const govde = yorumsuz(oku('src/features/configuration/feature-flag.service.ts'));
    for (const bayrak of Object.keys(GUN0_BAGLAMI.bayraklar).filter(b => b !== 'QUESTS_ENABLED')) {
      expect({ bayrak, seedde: govde.includes(`key: '${bayrak}'`) }).toEqual({ bayrak, seedde: true });
    }
    expect(govde.includes('enabled: false, rolloutPercent: 100')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-17 · HAREKET RDL KAPISINDAN', () => {
  let rdl = '';
  beforeEach(() => {
    rdl = okuIOS(RDL_MOTION);
  });

  it('her efekt yolu RDLMotion üzerinden; ham withAnimation(.easeInOut(duration:)) hiçbir yolda yok', () => {
    expect(PARKLI_EFEKTLER.length).toBeGreaterThanOrEqual(2);
    for (const e of PARKLI_EFEKTLER) {
      expect({ kimlik: e.kimlik, rdl: e.yol.startsWith('RDLMotion.') }).toEqual({ kimlik: e.kimlik, rdl: true });
      expect(e.yol).not.toContain('withAnimation(.easeInOut(duration');
      expect(e.yol).not.toContain('withAnimation(.easeOut(duration');
    }
    expect(HAREKET.mevcutDokunus.yol).toBe('LFAPressStyle');
  });

  it('token değerleri RDLMotion.swift ile AYNI (sayı elle yazılmaz, aynalanır)', () => {
    // 🔴 2026-09-17 (21.270) — 21.238'de süreler İSİMLENDİ; ayna adı çözer.
    const okuSure = (ad: string): number | null => {
      const e = new RegExp(`static let ${ad}: Animation = \\.(?:easeOut|easeInOut)\\(duration: ([\\w.]+)\\)`).exec(rdl);
      if (!e) return null;
      if (/^[\d.]+$/.test(e[1])) return Number(e[1]);
      const s = new RegExp(`static let ${e[1]}:\\s*Double\\s*=\\s*([\\d.]+)`).exec(rdl);
      return s ? Number(s[1]) : null;
    };
    expect(okuSure('reveal')).toBe(RDL_TOKENLARI.reveal);
    expect(okuSure('state')).toBe(RDL_TOKENLARI.state);
    expect(okuSure('tapIn')).toBe(RDL_TOKENLARI.tapIn);
    expect(okuSure('arrive')).toBe(RDL_TOKENLARI.arrive);
    const tapOut = /static let tapOut: Animation = \.spring\(response: ([0-9.]+), dampingFraction: ([0-9.]+)\)/.exec(rdl);
    expect(tapOut ? [Number(tapOut[1]), Number(tapOut[2])] : null).toEqual([RDL_TOKENLARI.tapOutResponse, RDL_TOKENLARI.tapOutDamping]);
    const stagger = /static let stagger: Double = ([0-9.]+)/.exec(rdl);
    expect(stagger ? Number(stagger[1]) : null).toBe(RDL_TOKENLARI.stagger);
    const cap = /static let staggerCap: Int = ([0-9]+)/.exec(rdl);
    expect(cap ? Number(cap[1]) : null).toBe(RDL_TOKENLARI.staggerCap);
    const honest = /return \.easeInOut\(duration: ([0-9.]+)\)/.exec(rdl);
    expect(honest ? Number(honest[1]) : null).toBe(RDL_TOKENLARI.honestKisaltma);
    for (const e of PARKLI_EFEKTLER) expect(Object.prototype.hasOwnProperty.call(RDL_TOKENLARI, e.token)).toBe(true);
  });

  it('mevcut basılı-bırak hissi LFAPressStyle\'da AYNEN yaşıyor (yeni maliyet değil)', () => {
    const govde = yorumsuz(okuIOS(HAREKET.mevcutDokunus.kaynakDosya));
    // 🔴 2026-09-17 (21.270) — ÇAPA TAZELENDİ, YASA AYNEN: "bu his YENİ bir
    //    maliyet değil, oyunda ZATEN yaşıyor". 21.238'de LFAPressStyle ham
    //    sayıyı bıraktı ve kanona bağlandı (`RDLMotion.tapIn` / `.tapOut`) —
    //    his aynı, yazımı TEK KAYNAĞA taşındı. Nöbet iki yazımı da kabul
    //    eder ama DEĞERİ bırakmaz: kanondan geliyorsa kanonun sayısı
    //    bildirilen sayıyla eşit olmak zorunda.
    const kanondan = govde.includes('RDLMotion.tapIn') && govde.includes('RDLMotion.tapOut');
    const hamYazim =
      govde.includes(`.easeOut(duration: ${HAREKET.mevcutDokunus.tapIn})`) &&
      govde.includes(
        `.spring(response: ${HAREKET.mevcutDokunus.tapOutResponse}, dampingFraction: ${HAREKET.mevcutDokunus.tapOutDamping})`,
      );
    expect({ kanondan, hamYazim, biri: kanondan || hamYazim }).toEqual({ kanondan, hamYazim, biri: true });
    if (kanondan) {
      const ham = /static let tapIn: Animation = \.easeOut\(duration: ([\w.]+)\)/.exec(rdl)![1];
      const tapIn = /^[\d.]+$/.test(ham)
        ? Number(ham)
        : Number(rdl.match(new RegExp(`static let ${ham}:\\s*Double\\s*=\\s*([\\d.]+)`))![1]);
      expect(tapIn).toBe(HAREKET.mevcutDokunus.tapIn);
      const yay = /static let tapOut: Animation = \.spring\(response: ([0-9.]+), dampingFraction: ([0-9.]+)\)/.exec(rdl)!;
      expect([Number(yay[1]), Number(yay[2])]).toEqual([
        HAREKET.mevcutDokunus.tapOutResponse,
        HAREKET.mevcutDokunus.tapOutDamping,
      ]);
    }
    expect(HAREKET.mevcutDokunus.yeniMaliyet).toBe(false);
    const kart = yorumsuz(okuIOS(KART_DOSYASI));
    expect(sayac(kart, '.buttonStyle(LFAPressStyle())')).toBeGreaterThan(0);
  });

  it('Reduce Motion hâli BOŞLUK değil; repeatForever varsa onDisappear + disablesAnimations', () => {
    expect(HAREKET.reduceMotion.bosluk).toBe(false);
    expect(HAREKET.reduceMotion.gorunen.length).toBeGreaterThan(40);
    for (const e of PARKLI_EFEKTLER) {
      expect(e.reduceMotion.length).toBeGreaterThan(20);
      if (e.repeatForever) {
        expect(e.yasamDongusu).toContain('onDisappear');
        expect(e.yasamDongusu).toContain('disablesAnimations');
      }
    }
    if (HAREKET.repeatForever) expect(HAREKET.onDisappear).toContain('onDisappear');
  });

  it('kart dosyasında bugün animasyon sembolü 0 (yorumsuz) — ham withAnimation koşulsuz yasak', () => {
    const kart = yorumsuz(okuIOS(KART_DOSYASI));
    const semboller = ['withAnimation', '.animation(', 'repeatForever', 'RDLMotion.', 'Animation.', '.transition('];
    const toplam = semboller.reduce((t, s) => t + sayac(kart, s), 0);
    expect({ toplam, bildirilen: HAREKET.kartAnimasyonSayisi }).toEqual({ toplam: HAREKET.kartAnimasyonSayisi, bildirilen: HAREKET.kartAnimasyonSayisi });
    expect(kart.includes('withAnimation(.easeInOut')).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-18 · ÖLÇÜLMEDEN MALİYET EKLENMEZ', () => {
  it('ölçülmedi ⇒ PARK-OLCUM · ms null · canlı SNAP · 120 Hz istenmez', () => {
    expect(HAREKET.kareButcesi.olculdu).toBe(false);
    expect(HAREKET.kareButcesi.ms).toBeNull();
    expect(HAREKET.kareButcesi.karar).toBe('PARK-OLCUM');
    expect(HAREKET.canliVarsayilan).toBe('SNAP');
    expect(hareketKarari(HAREKET)).toBe('SNAP');
    expect(HAREKET.frameRatePump).toBe(false);
    for (const e of PARKLI_EFEKTLER) {
      if (!e.kareButcesi.olculdu) {
        expect({ kimlik: e.kimlik, karar: e.kareButcesi.karar, ms: e.kareButcesi.ms }).toEqual({ kimlik: e.kimlik, karar: 'PARK-OLCUM', ms: null });
      }
    }
  });

  it('karar bir sabit değil: ölçülmüş + EKLENDI ⇒ RDL; ölçülmüş ama EKLENMEDI ⇒ SNAP', () => {
    expect(hareketKarari({ ...HAREKET, kareButcesi: { olculdu: true, ms: 1.2, dayanak: 'x', karar: 'EKLENDI' } })).toBe('RDL');
    expect(hareketKarari({ ...HAREKET, kareButcesi: { olculdu: true, ms: 9, dayanak: 'x', karar: 'PARK-OLCUM' } })).toBe('SNAP');
    expect(hareketKarari({ ...HAREKET, kareButcesi: { olculdu: false, ms: null, dayanak: 'x', karar: 'EKLENDI' } })).toBe('SNAP');
  });

  it('dayanak bir DOSYADIR, iOS\'ta VAR ve taban sayıları hâlâ orada (bayat dedektörü)', () => {
    const olcum = okuIOS(TABAN_OZETI.dosya);
    expect(HAREKET.kareButcesi.dayanak).toContain(TABAN_OZETI.dosya);
    for (const e of PARKLI_EFEKTLER) expect(e.kareButcesi.dayanak).toContain(TABAN_OZETI.dosya);
    expect(olcum.includes(`BUILD: ${TABAN_OZETI.build}`)).toBe(true);
    expect(olcum.includes(`**${TABAN_OZETI.minFps}**`)).toBe(true);
    expect(olcum.includes(`${TABAN_OZETI.hitchMsS} ms/s`)).toBe(true);
  });

  it('🔴 BAYAT DEDEKTÖRÜ: Envanter/Profil sahnesi ölçüm tablosuna SAYIYLA girdiği gün "tabloda YOK" yalan olur', () => {
    const olcum = okuIOS(TABAN_OZETI.dosya);
    const satirlar = olcum.split('\n').filter(s => /^\|\s*\d+\s*\|/.test(s));
    expect(satirlar.length).toBeGreaterThan(0);
    const sahneSatirlari = satirlar.filter(s => TABAN_OZETI.sahneDeseni.test(s));
    const olculmus = sahneSatirlari.filter(s => !s.includes('OLCULEMEDI'));
    expect({ sahneTablodaVar: olculmus.length > 0 }).toEqual({ sahneTablodaVar: TABAN_OZETI.sahneTablodaVar });
  });

  it('kartta `ÖLÇÜM BORCU` literali duruyor — borç kapanmadan animasyon giremez', () => {
    expect(okuIOS(KART_DOSYASI).includes(HAREKET.olcumBorcuLiterali)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-19 · 44pt + VOICEOVER DÜĞME', () => {
  it('hedef alanı 44pt altına inmez, normalize edilmez; tüm satır dokunulabilir', () => {
    expect(ERISILEBILIRLIK.minHedefPt).toBeGreaterThanOrEqual(44);
    expect(ERISILEBILIRLIK.normalizeEdilmez).toBe(true);
    expect(ERISILEBILIRLIK.contentShape).toBe('Rectangle');
    expect(ERISILEBILIRLIK.cocuklar).toBe('combine');
  });

  it('tap jesti VoiceOver\'a DÜĞME der; YOK yüzey düğme DEĞİL; jest yalnız tap', () => {
    expect(ERISILEBILIRLIK.trait).toBe('isButton');
    expect(ERISILEBILIRLIK.yokYuzeyDugmeDegil).toBe(true);
    expect(satirDugmeMi('LFA')).toBe(true);
    expect(satirDugmeMi('YOK')).toBe(false);
    expect([...DOKUNUS.jestler]).toEqual(['tap']);
    expect(DOKUNUS.haritayaUlasma + DOKUNUS.kartaUlasma + DOKUNUS.kanalSatiri).toBe(DOKUNUS.toplamVarisaKadar);
    expect(DOKUNUS.toplamVarisaKadar).toBeLessThanOrEqual(3);
  });

  it('her varış yüzeyi için ipucu anahtarı iskelette VAR (YOK dâhil) — defterden türetilir', () => {
    expect(ERISILEBILIRLIK.ipucuOneki).toBe(IPUCU_ONEKI);
    const yuzeyler = varisYuzeyleri();
    expect(yuzeyler.length).toBeGreaterThanOrEqual(9);
    for (const y of yuzeyler) expect({ yuzey: y, ipucu: iskeletAnahtariVar(`${IPUCU_ONEKI}${y}`) }).toEqual({ yuzey: y, ipucu: true });
    expect(erisilebilirlikEtiketi('LFA Drop', 'Every Omegatsu you close rolls once.')).toBe('LFA DROP. Every Omegatsu you close rolls once.');
  });

  it('kartta Button sayısı = minHeight 44 sayısı = isButton sayısı; onTapGesture yok; 44 normalize edilmez', () => {
    const kart = yorumsuz(okuIOS(KART_DOSYASI)).replace(/#Preview\s*\{[\s\S]*$/, '');
    const dugme = sayac(kart, 'Button {');
    expect(dugme).toBeGreaterThan(0);
    expect({ dugme, minHeight44: sayac(kart, '.frame(minHeight: 44') }).toEqual({ dugme, minHeight44: dugme });
    expect({ dugme, isButton: sayac(kart, '.accessibilityAddTraits(.isButton)') }).toEqual({ dugme, isButton: dugme });
    expect(sayac(kart, 'onTapGesture')).toBe(0);
    expect(sayac(kart, 'minHeight: normalize')).toBe(0);
    expect(kart.includes('kanal.varis.acikMi')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-20 · BOŞ DURUM SESSİZ DEĞİL + TESLİMAT DÜRÜST', () => {
  it('altı boş hâl adlı, her biri dolu metin taşır (iskeletten ya da sunucudan)', () => {
    expect(BOS_DURUMLAR.length).toBeGreaterThanOrEqual(6);
    for (const b of BOS_DURUMLAR) {
      expect(b.ne.length).toBeGreaterThan(20);
      expect(b.anahtarlar.length).toBeGreaterThan(0);
      for (const a of b.anahtarlar) {
        if (b.kaynak === 'ISKELET') {
          const m = ISKELET.find(x => x.anahtar === a);
          expect({ kimlik: b.kimlik, anahtar: a, var: m !== undefined && m.en.length > 0 && m.tr.length > 0 }).toEqual({ kimlik: b.kimlik, anahtar: a, var: true });
        } else {
          // `as` ile daraltılmaz — anahtar sözlükte gerçekten var mı, ENTRIES ile bakılır.
          const grup = Object.entries(HARITA_METINLERI).find(([anahtar]) => anahtar === a)?.[1];
          expect({ kimlik: b.kimlik, anahtar: a, var: grup !== undefined }).toEqual({ kimlik: b.kimlik, anahtar: a, var: true });
          expect(grup?.en.satir.length ?? 0).toBeGreaterThan(0);
          expect(grup?.tr.satir.length ?? 0).toBeGreaterThan(0);
        }
      }
    }
    expect(bosDurumMetni('YOLSUZ', 'en')).not.toBeNull();
    expect(bosDurumMetni('YALNIZ_ODEME', 'tr')).not.toBeNull();
    expect(bosDurumMetni('KOKENSIZ', 'en')).not.toBeNull();
    expect(bosDurumMetni('YOK', 'en')).toBeNull();
  });

  it('her-mevki-elde ve düşüş hâlleri KAPI taşır; gün-0 sayacı kelime konuşur', () => {
    expect(BOS_DURUMLAR.find(b => b.kimlik === 'hepsiElde')?.kapi).toContain('pushQuantumForge');
    expect(BOS_DURUMLAR.find(b => b.kimlik === 'dusus')?.kapi).toContain('zorla: true');
    const gun0 = ISKELET.find(m => m.anahtar === 'harita.count.none');
    expect(gun0?.en).toContain('NONE HELD YET');
    expect(/\d/.test(yerTutucusuz(gun0?.en ?? '9'))).toBe(false);
  });

  it('yüzey çapaları iOS diskinde CANLI (yorumlar ayıklanmış); tap zone temiz; servis mevcut uç', () => {
    const tumu = [...YUZEY.baglanti, ...YUZEY.kart, ...YUZEY.hesap, ...YUZEY.model, ...YUZEY.metin, YUZEY.servis];
    for (const c of tumu) {
      const govde = yorumsuz(okuIOS(c.dosya));
      expect({ dosya: c.dosya, sembol: c.sembol, var: govde.includes(c.sembol) }).toEqual({ dosya: c.dosya, sembol: c.sembol, var: true });
    }
    expect(YUZEY.dosya.endsWith('Inventory.swift')).toBe(true);
    expect(YUZEY.tapZone.dokunulmaz).toBe(true);
    const tapZone = yorumsuz(okuIOS(YUZEY.tapZone.dosya));
    expect(tapZone.toLowerCase().includes(YUZEY.tapZone.yasakSembol.toLowerCase())).toBe(false);
  });

  it('🔴 TESLİMAT: "HEAD\'de yok" iddiası git\'ten OKUNUR — dosya HEAD\'e girdiği gün bildirim bayatlar', () => {
    const cikti = execFileSync('git', ['-C', IOS_KOK, 'ls-tree', '-r', 'HEAD', '--name-only'], { encoding: 'utf8' });
    const headde = cikti.split('\n').includes(YUZEY.kart[0].dosya);
    expect({ headde }).toEqual({ headde: TESLIMAT.iOSHead });
    expect(TESLIMAT.diskte).toBe(true);
    if (!TESLIMAT.iOSHead) expect(TESLIMAT.telefonda).toBe(false);
    expect(TESLIMAT.sebep.length).toBeGreaterThan(60);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-21 · YASAK SÖZLÜKLER + DÜRTÜ YOK', () => {
  const sozlukler: Array<[string, readonly string[]]> = [
    ['aciliyet', YASAK_ACILIYET],
    ['oran/kademe', YASAK_ORAN_KADEME],
    ['sakinleştirme', YASAK_SAKINLESTIRME],
    ['kilit', YASAK_KILIT],
    ['referans IP', YASAK_REFERANS_IP],
  ];

  it('bütün oyuncu metinleri (sunucu + iOS tabloları) beş sözlüğün beşinden temiz', () => {
    const metinler = [
      ...tumMetinler(),
      ...stringsOku(okuIOS(EN_STRINGS)).values(),
      ...stringsOku(okuIOS(TR_STRINGS)).values(),
    ];
    expect(metinler.length).toBeGreaterThan(60);
    for (const metin of metinler) {
      for (const [ad, sozluk] of sozlukler) {
        expect({ ad, metin, kirli: kirliMi(metin, sozluk) }).toEqual({ ad, metin, kirli: null });
      }
    }
  });

  it('kırmızı rozet 0 · talep edilebilir kazanım 0 · kilit 0 · geri sayım 0', () => {
    expect(KIRMIZI_ROZET_SAYISI).toBe(0);
    expect(TALEP_EDILEBILIR_KAZANIM).toBe(0);
    expect(KILIT_IKONU_SAYISI).toBe(0);
    expect(GERI_SAYIM_SAYISI).toBe(0);
  });

  it('kartta dürtü izi yok: "!" · badge · kilit · Timer · countdown · Color.red', () => {
    const kart = yorumsuz(okuIOS(KART_DOSYASI)).replace(/#Preview\s*\{[\s\S]*$/, '');
    for (const iz of ['exclamationmark', '.badge(', 'systemName: "lock', 'Timer', 'countdown', 'Color.red', '.red)']) {
      expect({ iz, sayi: sayac(kart, iz) }).toEqual({ iz, sayi: 0 });
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-22 · KOPYALANMAYACAKLAR GEREKÇELİ + SATIŞ YOK', () => {
  it('en az altı kalem; her biri ne + neden (≥40) + hüküm taşır; kimlikler tekil', () => {
    expect(KOPYALANMAYACAKLAR.length).toBeGreaterThanOrEqual(6);
    expect(new Set(KOPYALANMAYACAKLAR.map(k => k.kimlik)).size).toBe(KOPYALANMAYACAKLAR.length);
    for (const k of KOPYALANMAYACAKLAR) {
      expect({ kimlik: k.kimlik, ne: k.ne.length > 10, neden: k.neden.length >= 40, hukum: k.hukum.length > 5 }).toEqual({ kimlik: k.kimlik, ne: true, neden: true, hukum: true });
    }
    for (const gerekli of ['shopAyniListede', 'kirmiziRozetBaskisi', 'oranKademeIddiasi', 'kilitIkonu']) {
      expect(KOPYALANMAYACAKLAR.some(k => k.kimlik === gerekli)).toBe(true);
    }
  });

  it('bu yüzeyde satın alınabilir öğe SIFIR; harita satılmaz; 0. günden görünür', () => {
    expect(SATIN_ALINABILIR_OGE).toBe(0);
    expect(KIMLIK.satilir).toBe(false);
    expect(KIMLIK.gun0Gorunur).toBe(true);
    expect(KIMLIK.tur).toBe('YUZEY');
    for (const m of ISKELET) expect(m.satilir).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-23 · KAZANIM EĞRİSİ KODLA AYNI (yorumla değil)', () => {
  it('formül sabitleri lfa.waterfall.ts kaynağında aynen duruyor', () => {
    const govde = yorumsuz(oku('src/features/lfa/lfa.waterfall.ts'));
    expect(govde.includes(`Math.min(base * cappedCombo * ${COMBO_BONUS_CARPANI} + base, ${KADEME_TAVANI_YUZDE})`)).toBe(true);
    expect(govde.includes('Math.random() * 100')).toBe(true);
  });

  it('combo 0: toplam taban = kademelerin toplamı (yüzde puanı; 1.00 = %1, yorum ne derse desin)', () => {
    const toplam = Object.values(LFA_CONFIG.BASE_DROP_RATES).reduce((t, r) => t + r, 0);
    expect(dususOlasiligiYuzde(0)).toBeCloseTo(toplam, 10);
    expect(dususOlasiligiYuzde(0)).toBeLessThan(2);
    expect(beklenenOmegatsu(0)).toBeCloseTo(100 / toplam, 6);
    expect(medyanOmegatsu(0)).toBe(Math.ceil(Math.log(0.5) / Math.log(1 - toplam / 100)));
  });

  it('≥990.000 combo: temel kademe tek başına doyar, ilk Omegatsu\'da kesin', () => {
    expect(dususOlasiligiYuzde(990_000)).toBe(100);
    expect(beklenenOmegatsu(990_000)).toBe(1);
    expect(medyanOmegatsu(990_000)).toBe(1);
    expect(dususOlasiligiYuzde(-5)).toBe(dususOlasiligiYuzde(0));
  });

  it('eğri noktaları hesaptır; eğri tekdüze artar; EMİN/EMİN DEĞİL ayrımı yazılı', () => {
    const egri = kazanimEgrisi();
    expect(egri.map(n => n.harcananCombo)).toEqual([...EGRI_NOKTALARI_COMBO]);
    for (let i = 1; i < egri.length; i += 1) {
      expect(egri[i].olasilikYuzde).toBeGreaterThanOrEqual(egri[i - 1].olasilikYuzde);
      expect(egri[i].beklenen).toBeLessThanOrEqual(egri[i - 1].beklenen);
    }
    expect(EGRI_NOTU.eminim.length).toBeGreaterThan(20);
    expect(EGRI_NOTU.eminDegilim).toContain('Reader');
  });
});
