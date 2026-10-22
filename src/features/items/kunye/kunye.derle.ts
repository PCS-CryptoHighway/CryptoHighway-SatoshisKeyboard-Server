/**
 * KÜNYE DERLEYİCİ — SAF FONKSİYON, SIFIR SORGU
 * ═══════════════════════════════════════════════════════════════════════════
 * 🔴 BU DOSYA HİÇBİR ŞEY SORGULAMAZ ve bu bir tercih değil bir KARARDIR.
 *
 * Künyenin ihtiyacı olan her şey ZATEN telde:
 *   · `UserItemView`      → user.item.service.ts (origin · acquisition ·
 *                            level · quantity · availableQuantity · sourceLabel)
 *   · `RefinementPreview` → GET /refinement/preview/:userItemId (app.ts:364)
 * ⇒ Yeni uç YOK · yeni sorgu YOK · yeni tel maliyeti YOK. Künye bir GÖRÜŞTÜR,
 *   bir kaynak değil. ("Ölçülmeden maliyet eklenmez" — eklenen maliyet sıfır.)
 *
 * İkinci sonuç: nöbeti DB'siz koşar. Bu depoda test DB'si (`chw-test-tmp`)
 * ajanlar arasında PAYLAŞILIYOR ve eşzamanlı koşuda süitler 🔴→🟢→🔴 veriyor
 * (2026-09-09 ölçümü, DURUM.md). Saf modülün nöbeti o gürültüye KÖRDÜR.
 */

import {
  BOOST_CHANCE_PER_SCROLL,
  EQUAL_LEVEL_BONUS,
  MAX_BOOST_SCROLLS,
} from '../../refinement/refinement.service';
import { kazanilmisMi, kokenEtiketiGosterilir } from '../../user/item/kazanim';
import { sanalDolarMetni } from '../../sk-cekirdek/para.rules';
import { sayiMetni } from '../../sk-cekirdek/sayi.rules';
import {
  DAL_KAYDI,
  DEGER_DILI,
  ERKEN_KULLANICI_KODLARI,
  KUNYE_MANTRA,
  MERDIVEN_DILI,
  SESSIZLIK_DILI,
  ZERO_LAW_NOT_YET,
  type KanalKodu,
} from './kunye.katalog';
import type {
  Blok1NeYapar,
  Blok2Kademe,
  Blok3Deger,
  Kunye,
  KunyeGirdi,
} from './kunye.types';

// ─── Biçim ───────────────────────────────────────────────────────────────────
// Tek biçimleyici (KARAR 52 i); eski `Intl` varsayılanıyla aynı şekil: 0–3 hane.
const grupla = (n: number, dil: 'EN' | 'TR'): string =>
  sayiMetni(n, dil === 'EN' ? 'en' : 'tr', { min: 0, max: 3 });

const doldur = (sablon: string, alanlar: Record<string, string>): string =>
  sablon.replace(/\{(\w+)\}/g, (tam, ad: string) => alanlar[ad] ?? tam);

// ═══════════════════════════════════════════════════════════════════════════
// ① NE YAPAR — cümle ELLE YAZILMAZ, DALDAN TÜRETİLİR
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Yalnız üç alan okunur (Blok 313: LFA künye ucu da buradan derler — ikinci
 * doldurucu yazılmaz). `KunyeGirdi` bu tipe uyar; eski çağrılar aynen.
 */
export type Blok1Girdi = Pick<KunyeGirdi, 'itemCode' | 'level' | 'setKodu'>;

export function blok1Derle(girdi: Blok1Girdi): Blok1NeYapar {
  const dal = DAL_KAYDI[girdi.itemCode];

  // DAL YOK ⇒ STAT CÜMLESİ YOK. Uydurma yok, "yakında" yok, boş satır da yok:
  // sessizliğin SEBEBİ yazılır.
  if (!dal) {
    const sebep = girdi.setKodu ? 'KOZMETIK_SET' : 'ISLEVSIZ_DONANIM';
    return {
      hal: 'SESSIZ',
      statAnahtari: null,
      deger: null,
      cumleEN: SESSIZLIK_DILI[sebep].EN,
      cumleTR: SESSIZLIK_DILI[sebep].TR,
      dalKaniti: null,
      sessizlikSebebi: sebep,
    };
  }

  const deger = dal.oku(girdi.level);
  const kanit = { dosya: dal.dosya, sembol: dal.sembol };

  // DAL VAR AMA BU BASAMAKTA ÇIKTI YOK ⇒ UYUYAN. Zero Law: sayaç kımıldamadıysa
  // ekranda RAKAM değil KELİME durur; cümle ne YAPMADIĞINI dürüstçe söyler.
  if (!dal.etkiliMi(girdi.level)) {
    return {
      hal: 'UYUYAN',
      statAnahtari: dal.statAnahtari,
      deger,
      cumleEN: dal.uyuyanEN,
      cumleTR: dal.uyuyanTR,
      dalKaniti: kanit,
      sessizlikSebebi: null,
    };
  }

  return {
    hal: 'DOLU',
    statAnahtari: dal.statAnahtari,
    deger,
    cumleEN: doldur(dal.sablonEN, { n: grupla(deger, 'EN') }),
    cumleTR: doldur(dal.sablonTR, { n: grupla(deger, 'TR') }),
    dalKaniti: kanit,
    sessizlikSebebi: null,
  };
}

/** UYUYAN hâlde sayaç yerine basılan kelime (Zero Law). */
export const uyuyanRozet = (blok1: Blok1NeYapar): string | null =>
  blok1.hal === 'UYUYAN' ? ZERO_LAW_NOT_YET : null;

// ═══════════════════════════════════════════════════════════════════════════
// ② KADEME MERDİVENİ — kilitli satır SİLİNMEZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * %100'e giden DETERMİNİSTİK yol. Kural TEK YERDE durur: sabitler
 * `refinement.service`ten İTHAL edilir, burada yeniden yazılmaz.
 * Dönen `null` = yasal azamiyle 100'e ulaşılmıyor demektir; o durumda künye
 * "garanti var" DEMEZ ("sahte kıtlık yok" hükmünün diğer yüzü: sahte bolluk
 * da yok).
 */
export function garantiYoluHesapla(tabanSans: number): { esitKurban: boolean; boostScroll: number } | null {
  const eksik = 100 - tabanSans - EQUAL_LEVEL_BONUS;
  const gereken = Math.max(0, Math.ceil(eksik / BOOST_CHANCE_PER_SCROLL));
  if (gereken > MAX_BOOST_SCROLLS) return null;
  return { esitKurban: true, boostScroll: gereken };
}

export function blok2Derle(girdi: KunyeGirdi): Blok2Kademe {
  const p = girdi.onizleme;

  // ÖNİZLEME YOK ⇒ eşya merdivene GİRMİYOR. `buildPreview` `ITEM_BLUEPRINTS`
  // anahtarı ister ve yoksa 400 `NOT_REFINEABLE` döner. Künye o 400'ü bir
  // HATA gibi değil bir GERÇEK gibi gösterir — çünkü o eşya gerçekten
  // tırmanmıyor ve oyuncu bunu harcamadan ÖNCE bilmeli.
  if (!p) {
    return {
      merdivendeMi: false,
      tier: null,
      displayLevel: null,
      sonraki: null,
      kilitli: null,
      merdivenDisiEN: MERDIVEN_DILI.disaridaEN,
      merdivenDisiTR: MERDIVEN_DILI.disaridaTR,
    };
  }

  const garanti = garantiYoluHesapla(p.baseChance);
  const alanlarEN = {
    tier: p.nextTier,
    lvl: String(p.nextDisplayLevel),
    // P1X adı görünmez (h.34): maliyet sanal $ (÷100); her blok kendi dilinin
    // kuralıyla (KARAR 52 — TR cümlede `gold` TR, `dolar` TR: tek ayraç sistemi).
    dolar: sanalDolarMetni(p.p1xCost, 'en'),
    gold: grupla(p.goldCost, 'EN'),
    fire: String(p.refineFireRequired),
  };
  const alanlarTR = {
    tier: p.nextTier,
    lvl: String(p.nextDisplayLevel),
    dolar: sanalDolarMetni(p.p1xCost, 'tr'),
    gold: grupla(p.goldCost, 'TR'),
    fire: String(p.refineFireRequired),
  };

  return {
    merdivendeMi: true,
    tier: p.currentTier,
    displayLevel: p.currentDisplayLevel,
    sonraki: {
      tier: p.nextTier,
      displayLevel: p.nextDisplayLevel,
      p1xCost: p.p1xCost,
      goldCost: p.goldCost,
      refineMasterGereken: p.refineFireRequired,
      tabanSans: p.baseChance,
      etkinSans: p.effectiveChance,
      garantiliMi: p.isGuaranteed,
    },
    kilitli: {
      sartEN: doldur(MERDIVEN_DILI.sartEN, alanlarEN),
      sartTR: doldur(MERDIVEN_DILI.sartTR, alanlarTR),
      garantiYolu: garanti,
    },
    merdivenDisiEN: null,
    merdivenDisiTR: null,
  };
}

/** Kilitli satırın garanti cümlesi — yoksa yokluğu DÜRÜSTÇE yazılır. */
export function garantiCumlesi(
  kilitli: Blok2Kademe['kilitli'],
  dil: 'EN' | 'TR',
): string {
  if (!kilitli) return '';
  const y = kilitli.garantiYolu;
  if (!y) return dil === 'EN' ? MERDIVEN_DILI.garantiYokEN : MERDIVEN_DILI.garantiYokTR;
  return doldur(dil === 'EN' ? MERDIVEN_DILI.garantiEN : MERDIVEN_DILI.garantiTR, {
    boost: String(y.boostScroll),
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// ③ DEĞER — KAZANILAN ile SATIN ALINAN aynı görsel dili PAYLAŞMAZ
// ═══════════════════════════════════════════════════════════════════════════

export function blok3Derle(girdi: KunyeGirdi): Blok3Deger {
  // Rozet kararı ELLE VERİLMEZ: `kazanim.ts` sözlüğünün TEK kapısına sorulur.
  // İkinci bir "kazanılmış mı" listesi yazmak, kafesin iki yerde durması
  // demektir ve mutasyon o gün yeşil kalır.
  const basar = kazanilmisMi(girdi.acquisition);
  const etiketVar = kokenEtiketiGosterilir(girdi.acquisition, girdi.sourceLabel);
  const merdivende = girdi.onizleme !== null;

  return {
    kopya: {
      toplam: girdi.quantity,
      kullanilabilir: girdi.availableQuantity,
      rezerve: Math.max(0, girdi.quantity - girdi.availableQuantity),
    },
    rozet: {
      basar,
      // brandGold YALNIZ kazanılmışta. Satın alınan NÖTR kalır — aynı ekranda
      // aynı dili konuşurlarsa zorluk GİZLENMİŞ olur.
      token: basar ? 'brandGold' : 'notr',
      etiket: etiketVar ? girdi.sourceLabel : null,
    },
    kurbanRolu: merdivende ? 'KENDI_MERDIVENI' : 'YOK',
    kurbanCumlesiEN: merdivende ? DEGER_DILI.kurbanVarEN : DEGER_DILI.kurbanYokEN,
    kurbanCumlesiTR: merdivende ? DEGER_DILI.kurbanVarTR : DEGER_DILI.kurbanYokTR,
    set: girdi.setKodu ? { kod: girdi.setKodu, kozmetikMi: true } : null,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// KANALLAR — kanalsız içerik ÜRETİLMEZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kanal listesi ELLE YAZILMAZ, HAVUZDAN türetilir:
 *   · `resolveTieredDrop` ve `grantRewardItem` havuzu `consumable: false`
 *     ile kurulur ⇒ her non-consumable eşya İKİ kanal taşır.
 *   · Tüketilirler Basic havuzundan (%1,00 taban) ve rütbe 26-100'den gelir.
 *   · `EARLY_USER_REWARD_ITEMS` üç kod için ÜÇÜNCÜ kanalı açar (0. gün).
 * Elle yazılan bir liste ilk yeni eşyada sessizce ayrışırdı.
 */
export function kanallariBul(itemCode: string, consumable: boolean): KanalKodu[] {
  const kanallar: KanalKodu[] = consumable
    ? ['LFA_BASIC_DROP', 'SIRALAMA_DILIMI']
    : ['LFA_DROP', 'SIRALAMA_DILIMI'];
  if ((ERKEN_KULLANICI_KODLARI as readonly string[]).includes(itemCode)) {
    kanallar.push('ERKEN_KULLANICI');
  }
  return kanallar;
}

// ═══════════════════════════════════════════════════════════════════════════
// KÜNYE
// ═══════════════════════════════════════════════════════════════════════════

export function kunyeDerle(girdi: KunyeGirdi): Kunye {
  return {
    itemCode: girdi.itemCode,
    mantra: KUNYE_MANTRA,
    blok1: blok1Derle(girdi),
    blok2: blok2Derle(girdi),
    blok3: blok3Derle(girdi),
    kanallar: kanallariBul(girdi.itemCode, girdi.consumable),
  };
}
