/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SET MERDİVENİ NÖBETİ — on dört yasa (21.6 · 2026-09-11 · 3. tur)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/set-merdiveni/set-merdiveni.icerik.ts` bildirimini
 * çivileler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır
 * (`tools/nobet/set-merdiveni-mutasyon.sh`).
 *
 *  YASA-0  VAKUM YOK                  sayılar sıfır değil, çapa dosyaları yerinde
 *  YASA-1  KANALSIZ İÇERİK YOK        her parça kapalı sözlükten SIRALAMA taşır
 *                                     VE kanal repoda CANLI: tanım + çağrı +
 *                                     koşulsuz başlatma + tahtaya giriş + defter
 *                                     satırı + eşya veren son sıra + prod kanıtı
 *  YASA-2  ÖLÜ KANAL VAAT EDİLMEZ     LFA_DROP yok; ölümü de ÖLÇÜLÜR (dışlama
 *                                     kalkarsa bildirim bayatlar → kırmızı);
 *                                     oyuncu metni "düşer/fall/combo" demez
 *  YASA-3  KAZANILAN ≠ SATIN ALINAN   altın + glif yalnız KANITLI 5/5; kanıtsız
 *                                     5/5 hat aksanı, glifsiz; kanıt sunucudan
 *  YASA-4  BASAMAK SATILMAZ           hiçbir basamak SKU/paket/jeton; kervan
 *                                     PARÇA satar, kazanım yolu DEĞİL
 *  YASA-5  MERDİVEN GÖRÜNÜR VE ŞARTLI eşikler artan · türev · kilitli çizilir ·
 *                                     parça tablosu tohumla birebir
 *  YASA-6  EĞRİ ÖLÇÜMDEN              analitik + Monte Carlo yeniden hesaplanır;
 *                                     gün cinsinden; eski combo eğrisi ATILDI
 *  YASA-7  SAHTE ACİLİYET · ZAR · SAKİNLEŞTİRME YOK
 *  YASA-8  ÖLÇÜLMEMİŞ HAREKET GİRMEZ  RDLMotion yolu · PARK-OLCUM ⇒ ms=null +
 *                                     sebep + reçete · repeatForever yok
 *  YASA-9  LFA DONUK                  dokunulan dosya listesinde LFA yok; jest yok
 *  YASA-10 UX SÖZLEŞMESİ              yüzey · dokunuş · boş durum · 44pt · VoiceOver
 *  YASA-11 DİL                        EN kanonik · TR paritesi · [K] çevrilmez
 *  YASA-12 REFERANS IP YOK
 *  YASA-13 AYNA (iOS)                 CANLI anahtarlar tabloyla birebir;
 *                                     DEGISTI/YENI bekleyen blokta birebir
 *  YASA-14 SEVK BORCU MANDALI         canlı tablo ölü cümleyi taşıyorsa borç AÇIK,
 *                                     taşımıyorsa KAPANDI — iki yönlü
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): YASA-1
 *   "sembol dosyada geçiyor mu" DEMEZ; TANIM rolünü ayrı, ÇAĞRI rolünü ayrı
 *   sayar ve yorum satırlarını AYIKLAR ([[feedback_yorum_kodu_taklit_eder]]).
 * ⚠ Çapraz depo: sunucu testi iOS ağacına BAĞIMLI olamaz (CI'da yok). Yan yana
 *   duruyorsa birebir ölçülür; durmuyorsa dal ATLANDIĞI GÖRÜNÜR (sessiz vakum değil).
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  SISTEM,
  KANALLAR,
  KULLANILAN_KANAL,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  KANAL_KANITI,
  OLU_KANAL,
  ODEME_KANALI,
  HATLAR,
  HAT_PARCA_SAYISI,
  RELIK_ONEKLERI,
  BASAMAKLAR,
  RENK_KURALI,
  KAZANIM_EGRISI,
  kuponBeklentisi,
  METINLER,
  MANTRA,
  HAREKET,
  UX,
  YASAK_ACILIYET,
  YASAK_ZAR,
  YASAK_SAKINLESTIRME,
  YASAK_GUC_DESENLERI,
  YASAK_REFERANS_IP,
  ALMADIKLARIMIZ,
  SEVK_BORCU,
  KUSANMA_KANALI,
  KUSANMA_OLU_IDDIA,
  DOKUNULAN_DOSYALAR,
  LFA_TEMASI,
  oyuncuMetinleri,
  metin,
  type KazanimKanali,
} from '../../src/content/set-merdiveni/set-merdiveni.icerik';
import { KANAL_DEFTERI, lfaDropUyeligi, havuzUyeligi } from '../../src/features/user/item/kanal-haritasi';
import { kazanilmisMi } from '../../src/features/user/item/kazanim';
import { MUHUR_DAMGASI } from '../../src/features/user/item/kazanim-muhru';
import { DOKTRIN_RELIK_ONEKLERI } from '../../src/features/lfa/relik-onekleri';

const KOK = path.resolve(__dirname, '../..');

const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

/** Yorumları söker — kusuru ANLATAN yorum kusurun metnini ALINTILAR. */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((s) => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/**
 * iOS ağacı. Sıra pre-push kancasıyla aynı: CHW_IOS_KOK → CRYPTOHIGHWAY_IOS_KOK
 * → CHW_IOS_DIR → depo kökünün kardeşi (`IOS` · `CryptoHighwayIOS`).
 * ⚠ 10-08 ölçüldü: eski sürüm ortamı okumuyor ve iki seviye yukarı bakıyordu →
 * bu düzende iOS dalları (YASA-5/8/13/14) HER koşuda sessizce atlanıyordu.
 * Ortam bir kök VERDİYSE ve orada ağaç yoksa atlama değil KIRMIZI: verilen kök
 * ölçülmeden yeşil denmez.
 */
function iosKok(): string | null {
  const verilen = process.env.CHW_IOS_KOK || process.env.CRYPTOHIGHWAY_IOS_KOK || process.env.CHW_IOS_DIR;
  if (verilen) {
    const tam = path.resolve(KOK, verilen);
    if (!fs.existsSync(path.join(tam, 'CryptoHighway'))) {
      throw new Error(`iOS kökü verildi ama ağaç yok: ${tam}`);
    }
    return tam;
  }
  const adaylar = [path.resolve(KOK, '..', 'IOS'), path.resolve(KOK, '..', 'CryptoHighwayIOS')];
  return adaylar.find((a) => fs.existsSync(path.join(a, 'CryptoHighway'))) ?? null;
}

/** `.strings` kayıtları — AYRIŞTIRILARAK (alt dize araması değil). */
function stringsKayitlari(icerik: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const satir of icerik.split('\n')) {
    const e = satir.match(/^\s*"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/);
    if (e) m.set(e[1], e[2].replace(/\\"/g, '"'));
  }
  return m;
}

/** Sözlük taraması (küçük harf, alt dize). Döndürür: "yasak ⟵ metin". */
function sozlukIsabetleri(metinler: readonly string[], sozluk: readonly string[]): string[] {
  const isabet: string[] = [];
  for (const m of metinler) {
    const k = m.toLowerCase();
    for (const y of sozluk) if (k.includes(y.toLowerCase())) isabet.push(`${y} ⟵ "${m}"`);
  }
  return isabet;
}

/** Sözcük sınırlı tarama (EN \b, TR sözcük başı — Türkçe ek alır). */
function sozcukIsabetleri(metinler: readonly string[], sozluk: readonly string[]): string[] {
  const isabet: string[] = [];
  for (const m of metinler) {
    for (const y of sozluk) {
      const re = new RegExp(`(^|[^\\p{L}])${y}(?![\\p{L}])`, 'iu');
      if (re.test(m)) isabet.push(`${y} ⟵ "${m}"`);
    }
  }
  return isabet;
}

/** Deterministik PRNG — Monte Carlo her koşuda aynı sayıyı verir. */
function mulberry32(tohum: number): () => number {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** HERHANGİ bir hatta `hedef` farklı parçaya ulaşana kadar beklenen çekiliş. */
function herhangiHatMC(havuz: number, hatSayisi: number, hatParca: number, hedef: number, kosum: number): number {
  const rnd = mulberry32(20260911);
  let toplam = 0;
  for (let r = 0; r < kosum; r++) {
    const gorulen: Set<number>[] = Array.from({ length: hatSayisi }, () => new Set<number>());
    let d = 0;
    for (;;) {
      d++;
      const x = Math.floor(rnd() * havuz);
      if (x < hatSayisi * hatParca) {
        const h = Math.floor(x / hatParca);
        gorulen[h].add(x % hatParca);
        if (gorulen[h].size >= hedef) break;
      }
    }
    toplam += d;
  }
  return toplam / kosum;
}

const PLACEHOLDER = /%(?:\d+\$)?[@dDiuUxXoOfFeEgGcCsSpaA%]/g;

// ═══════════════════════════════════════════════════════════════════════════
describe('SET MERDİVENİ NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-0 — VAKUM YOK', () => {
    it('sayılar sıfır değil; sistem kimliği yerinde', () => {
      expect(SISTEM.icAd).toBe('set-merdiveni');
      expect(METINLER.length).toBeGreaterThanOrEqual(10);
      expect(HATLAR.length).toBe(3);
      expect(BASAMAKLAR.length).toBe(3);
      expect(ALMADIKLARIMIZ.length).toBeGreaterThanOrEqual(3);
    });

    it('çapa dosyaları diskte', () => {
      for (const d of [
        KANAL_KANITI.dosya,
        KANAL_KANITI.baslatma.dosya,
        KANAL_KANITI.tahtayaGiris.dosya,
        OLU_KANAL.kanit.dosya,
        OLU_KANAL.kanit.onekModulu,
        ...ODEME_KANALI.kanit.tohumlar,
        ODEME_KANALI.kanit.satis,
        RENK_KURALI.kanitKaynagi.sunucuDosya,
      ]) {
        expect(`${d}:${fs.existsSync(path.join(KOK, d))}`).toBe(`${d}:true`);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her içerik parçası kapalı sözlükten SIRALAMA kanalını taşır', () => {
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      expect(sozluk.has(KULLANILAN_KANAL)).toBe(true);
      const sapan = METINLER.filter((m) => !sozluk.has(m.kanal) || m.kanal !== KULLANILAN_KANAL);
      expect(sapan.map((m) => `${m.kimlik}:${m.kanal}`)).toEqual([]);
      expect(KANAL_KANITI.kanal).toBe(KULLANILAN_KANAL);
    });

    it('kanal repoda CANLI — TANIM rolü ölçülür', () => {
      const kaynak = yorumsuz(oku(KANAL_KANITI.dosya));
      expect(kaynak).toMatch(new RegExp(`async\\s+function\\s+${KANAL_KANITI.tanimSembolu}\\s*\\(`));
    });

    it('kanalın en az bir ÇAĞRISI var (varlık ≠ rol)', () => {
      const govde = yorumsuz(oku(KANAL_KANITI.cagriDosyasi));
      const cagri = (govde.match(new RegExp(`${KANAL_KANITI.cagriSembolu}\\s*\\(\\s*userId\\s*,\\s*tier\\s*\\)`, 'g')) ?? []).length;
      expect(cagri).toBeGreaterThanOrEqual(1);
    });

    it('işçi KOŞULSUZ başlatılıyor (bayrak yok, if yok)', () => {
      const satirlar = yorumsuz(oku(KANAL_KANITI.baslatma.dosya)).split('\n');
      const i = satirlar.findIndex((l) => new RegExp(`^\\s*${KANAL_KANITI.baslatma.sembol}\\(\\);\\s*$`).test(l));
      expect(i).toBeGreaterThanOrEqual(0);
      const oncekiler = satirlar.slice(Math.max(0, i - 3), i).map((l) => l.trim()).filter(Boolean);
      expect(oncekiler.some((l) => /^(if\b|\}\s*else)/.test(l))).toBe(false);
      expect(KANAL_KANITI.bayrak).toBeNull();
    });

    it('oyuncu tahtaya her flagsiz LFA oturumu sonunda giriyor', () => {
      const govde = yorumsuz(oku(KANAL_KANITI.tahtayaGiris.dosya));
      const [sinif, metod] = KANAL_KANITI.tahtayaGiris.sembol.split('.');
      expect(govde).toMatch(new RegExp(`${sinif}\\.${metod}\\(\\s*userId\\s*,`));
    });

    it('kanal defteri satırı: ACIK · kazanım yolu · bayraksız · iz EARNED_*', () => {
      const satir = KANAL_DEFTERI[KANAL_KANITI.defterId as keyof typeof KANAL_DEFTERI];
      expect(satir).toBeDefined();
      expect(satir.talep).toBe('ACIK');
      expect(satir.kazanimYolu).toBe(true);
      expect(satir.bayrak).toBeNull();
      expect(satir.izYazar).toBe(KANAL_KANITI.izYazar);
      expect(kazanilmisMi(KANAL_KANITI.izYazar)).toBe(true);
      // teslim eden kod GERÇEKTEN bu izi yazıyor
      const govde = yorumsuz(oku(KANAL_KANITI.dosya));
      expect(govde).toMatch(new RegExp(`acquisition:\\s*'${KANAL_KANITI.izYazar}'`));
    });

    it('eşya veren son sıra ödül tablosundan okunur (26+ yalnız sarf)', () => {
      const govde = yorumsuz(oku(KANAL_KANITI.dosya));
      const normal = govde.match(/rankEnd:\s*(\d+),\s*tierName:\s*"Normal",\s*level:\s*0,\s*consumableOnly:\s*false/);
      expect(normal).not.toBeNull();
      expect(Number(normal![1])).toBe(KANAL_KANITI.odulTablosu.esyaVerenSonSira);
      expect(govde).toMatch(/rankStart:\s*26,\s*rankEnd:\s*100,\s*tierName:\s*"Basic",\s*level:\s*0,\s*consumableOnly:\s*true/);
      for (const cron of KANAL_KANITI.cronlar) expect(govde.includes(`'${cron}'`)).toBe(true);
    });

    it('kanal cümlesi oyuncuya TABLOYU söyler (EN "board" · TR "tablo", KARAR 59 n) ve prod kanıtı yazılı', () => {
      const k = metin('identity.ladder.channel');
      expect(k).toBeDefined();
      expect(k!.enMetin.toLowerCase()).toContain('board');
      expect(k!.trMetin.toLowerCase()).toContain('tablo');
      expect(KANAL_KANITI.prodKullanimKaniti).toMatch(/verildi/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-2 — ÖLÜ KANAL VAAT EDİLMEZ', () => {
    it('bildirim LFA_DROP taşımaz', () => {
      expect(KULLANILAN_KANAL).not.toBe(OLU_KANAL.kanal);
      expect(METINLER.filter((m) => m.kanal === OLU_KANAL.kanal).map((m) => m.kimlik)).toEqual([]);
    });

    it('ölüm ÖLÇÜLÜR: LFA havuzu relikleri DIŞLIYOR (dışlama kalkarsa bildirim bayatlar)', () => {
      const govde = yorumsuz(oku(OLU_KANAL.kanit.dosya));
      const havuz = govde.match(new RegExp(`async\\s+function\\s+${OLU_KANAL.kanit.havuzSembolu}\\s*\\(\\)[\\s\\S]*?\\n\\}`));
      expect(havuz).not.toBeNull();
      expect(havuz![0]).toMatch(new RegExp(`NOT:\\s*${OLU_KANAL.kanit.dislamaSembolu}`));
      expect(govde).toMatch(new RegExp(`const\\s+${OLU_KANAL.kanit.dislamaSembolu}\\s*=\\s*${OLU_KANAL.kanit.onekSembolu}\\.map\\(`));
      for (const h of HATLAR) expect(DOKTRIN_RELIK_ONEKLERI.includes(h.onek as never)).toBe(true);
      expect(RELIK_ONEKLERI).toEqual(DOKTRIN_RELIK_ONEKLERI);
    });

    it('harita reliğe LFA_DROP değil KADEMELİ (sıralama) havuzu diyor — rol sorgusu', () => {
      const relik = { itemCode: HATLAR[2].parcalar[0].kod, consumable: false, status: 'ACTIVE' };
      expect(lfaDropUyeligi(relik)).toBe('RELIK');
      expect(havuzUyeligi(relik)).toBe('KADEMELI');
    });

    it('oyuncu metni ölü kanalın DİLİNİ taşımaz (düşer / fall / combo / Omegatsu)', () => {
      expect(sozcukIsabetleri(oyuncuMetinleri(), OLU_KANAL.yasakSozluk)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-3 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t))).toEqual([]);
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
    });

    it('kanıtlı 5/5: brandGold + mühür glifi + damga (renk TEK kanal değil)', () => {
      expect(KAZANIM_TOKENLARI.includes(RENK_KURALI.kanitli.token)).toBe(true);
      expect(RENK_KURALI.kanitli.glif).toBeTruthy();
      expect(RENK_KURALI.kanitli.damga).toBe(MUHUR_DAMGASI);
      expect(RENK_KURALI.sekilKanaliZorunlu).toBe(true);
    });

    it('kanıtsız 5/5 ve kilitli basamak ALTIN GİYEMEZ, glif taşımaz', () => {
      expect(KAZANIM_TOKENLARI.includes(RENK_KURALI.kanitsiz.token)).toBe(false);
      expect(RENK_KURALI.kanitsiz.glif).toBeNull();
      expect(SATIN_ALIM_TOKENLARI.includes(RENK_KURALI.kilitli.token)).toBe(true);
      expect(RENK_KURALI.kilitli.opaklik).toBeLessThan(1);
      expect(KAZANIM_TOKENLARI.includes(RENK_KURALI.altBasamak.token)).toBe(false);
      for (const b of BASAMAKLAR) expect(SATIN_ALIM_TOKENLARI.includes(b.kilitliToken)).toBe(true);
    });

    it('altın TEK metinde ve o metin KANITLI 5/5 etkisi; kanıtsız metin SATIN_ALIM dilinde', () => {
      const altin = METINLER.filter((m) => KAZANIM_TOKENLARI.includes(m.token));
      expect(altin.map((m) => m.anahtar)).toEqual(['identity.ladder.effect.named']);
      expect(altin[0].gorselDil).toBe('KAZANIM');
      const kanitsiz = metin('identity.ladder.effect.named.unproven');
      expect(kanitsiz).toBeDefined();
      expect(kanitsiz!.gorselDil).toBe('SATIN_ALIM');
      expect(KAZANIM_TOKENLARI.includes(kanitsiz!.token)).toBe(false);
      // satın alınan dilindeki hiçbir metin altın taşımaz
      expect(METINLER.filter((m) => m.gorselDil === 'SATIN_ALIM' && KAZANIM_TOKENLARI.includes(m.token))).toEqual([]);
    });

    it('kanıtın kaynağı SUNUCU: identityTitleEarned yazılıyor ve unvanHesapla BEŞİN BEŞİNİ istiyor', () => {
      const govde = yorumsuz(oku(RENK_KURALI.kanitKaynagi.sunucuDosya));
      expect(govde).toMatch(new RegExp(`\\.${RENK_KURALI.kanitKaynagi.sunucuAlan}\\s*=\\s*hesap\\.earned`));
      expect(govde).toMatch(new RegExp(`export\\s+function\\s+${RENK_KURALI.kanitKaynagi.sunucuKural}\\s*\\(`));
      expect(govde).toMatch(/every\(\s*c\s*=>\s*kazanilan\?\.has\(c\)/);
    });

    it('kervan ÖDEME yoludur: kazanım yolu DEĞİL, izi rozet basmaz, defterle aynı', () => {
      const satir = KANAL_DEFTERI[ODEME_KANALI.defterId as keyof typeof KANAL_DEFTERI];
      expect(satir).toBeDefined();
      expect(ODEME_KANALI.kazanimYolu).toBe(false);
      expect(satir.kazanimYolu).toBe(ODEME_KANALI.kazanimYolu);
      expect(satir.izYazar).toBe(ODEME_KANALI.izYazar);
      expect(kazanilmisMi(ODEME_KANALI.izYazar)).toBe(false);
      expect(ODEME_KANALI.gorselDil).toBe('SATIN_ALIM');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-4 — BASAMAK SATILMAZ', () => {
    it('hiçbir basamak SKU / paket / jeton / hızlandırıcıya bağlı değil', () => {
      expect(BASAMAKLAR.filter((b) => b.satis !== 'YOK').map((b) => `${b.kimlik}:${b.satis}`)).toEqual([]);
    });

    it('kervan PARÇA satar, BASAMAK değil — ve o karar ESKİ + MÜHÜRLÜ', () => {
      expect(ODEME_KANALI.kapsam).toBe('PARCA');
      expect(ODEME_KANALI.muhur).toMatch(/2026-08-11/);
      expect(ODEME_KANALI.kanit.fiyatlarGold.reduce((a, b) => a + b, 0)).toBe(ODEME_KANALI.kanit.hatToplamiGold);
    });

    it('oyuncu metninde fiyat deseni ve satış sözcüğü yok (belirteçler önce sökülür)', () => {
      const FIYAT = /(\d[\d.,]*\s*(?:gold|usd|p1x|₺|\$))|(\$\s*\d)/i;
      const kacak = oyuncuMetinleri()
        .map((m) => m.replace(PLACEHOLDER, ''))
        .filter((m) => FIYAT.test(m) || /\bsku\b|\bbundle\b|\bpaketi?\b/i.test(m));
      expect(kacak).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-5 — MERDİVEN GÖRÜNÜR VE ŞARTLI', () => {
    it('eşikler KESİN artan · ilk 2 · son parça sayısı (TÜREV) · 3/5 tek kaynaktan', () => {
      const esikler = BASAMAKLAR.map((b) => b.esik.deger);
      for (let i = 1; i < esikler.length; i++) expect(esikler[i]).toBeGreaterThan(esikler[i - 1]);
      expect(esikler[0]).toBe(2);
      const son = BASAMAKLAR[BASAMAKLAR.length - 1];
      expect(son.esik.deger).toBe(HAT_PARCA_SAYISI);
      expect(son.esik.tur).toBe('TUREV');
      expect(son.esik.kaynak).toMatch(/codes\.count/);
      const durus = BASAMAKLAR.find((b) => b.kimlik === 'durus')!;
      expect(durus.esik.tur).toBe('TUREV');
      expect(durus.esik.kaynak).toBe('IdentityAppearanceSlot.acikEsik');
      const ios = iosKok();
      if (ios) {
        const slot = fs.readFileSync(path.join(ios, 'CryptoHighway/Components/Identity/IdentityAppearanceSlot.swift'), 'utf8');
        const m = yorumsuz(slot).match(/static let acikEsik = (\d+)/);
        expect(m).not.toBeNull();
        expect(Number(m![1])).toBe(durus.esik.deger);
      } else {
        console.warn('YASA-5 iOS dalı atlandı — CryptoHighwayIOS ağacı yan yana değil');
      }
    });

    it('kilitli basamak ÇİZİLİR ve şartını YAZAR', () => {
      expect(BASAMAKLAR.every((b) => b.gorunur)).toBe(true);
      for (const a of ['identity.ladder.remain.one', 'identity.ladder.remain.many']) {
        const m = metin(a);
        expect(m).toBeDefined();
        expect(m!.enMetin).toContain('%1$d/%2$d');
        expect(m!.trMetin).toContain('%1$d/%2$d');
      }
      for (const b of BASAMAKLAR) {
        expect(metin(b.adAnahtari)).toBeDefined();
        expect(metin(b.etkiAnahtari)).toBeDefined();
      }
    });

    it('yalnız son basamak KANIT KURALINA bağlı; alt basamaklar hat aksanı', () => {
      expect(BASAMAKLAR.map((b) => `${b.kimlik}:${b.acikRenk}`)).toEqual([
        'cevap:HAT_AKSANI',
        'durus:HAT_AKSANI',
        'ad:KANIT_KURALI',
      ]);
    });

    it('parça tablosu sunucu tohumuyla BİREBİR (kod · ad · Gold) — elle yazılmadı', () => {
      for (const h of HATLAR) {
        expect(h.parcalar.length).toBe(HAT_PARCA_SAYISI);
        for (const p of h.parcalar) expect(p.kod.startsWith(h.onek)).toBe(true);
        const tohum = ODEME_KANALI.kanit.tohumlar.find((t) => t.includes(`seed-${h.id}-line`));
        expect(tohum).toBeDefined();
        const kaynak = oku(tohum!);
        const satirlar = [...kaynak.matchAll(/itemCode:\s*'([A-Z_]+)',\s*name:\s*'([^']+)',\s*priceGold:\s*(\d+)/g)]
          .map((m) => ({ kod: m[1], adEN: m[2], kervanGold: Number(m[3]) }));
        expect(satirlar.length).toBe(HAT_PARCA_SAYISI);
        expect([...h.parcalar].map((p) => ({ ...p })).sort((a, b) => a.kod.localeCompare(b.kod)))
          .toEqual(satirlar.sort((a, b) => a.kod.localeCompare(b.kod)));
        expect(h.doktrinSatiri.endsWith('— The Reader')).toBe(true);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-6 — EĞRİ ÖLÇÜMDEN', () => {
    it('ölçüm alanları dolu; relik toplamı hat tablosundan çıkar', () => {
      expect(KAZANIM_EGRISI.olcum.havuz).toBeGreaterThan(0);
      expect(KAZANIM_EGRISI.olcum.kaynak).toMatch(/DURUM\.md/);
      expect(KAZANIM_EGRISI.olcum.relikToplam).toBe(HATLAR.reduce((a, h) => a + h.parcalar.length, 0));
      expect(KAZANIM_EGRISI.olcum.hatSayisi).toBe(HATLAR.length);
      expect(KAZANIM_EGRISI.olcum.hatParca).toBe(HAT_PARCA_SAYISI);
      expect(KAZANIM_EGRISI.cekilis.toplamGunde).toBeCloseTo(1 + 1 / 7 + 1 / 30, 10);
      expect(KAZANIM_EGRISI.birim).toBe('GUN');
    });

    it('BELİRLİ hat: analitik kupon toplayıcı yeniden hesaplanır (bildirilen sayı türetilmiş olmalı)', () => {
      const { havuz, hatParca } = KAZANIM_EGRISI.olcum;
      const g = KAZANIM_EGRISI.cekilis.toplamGunde;
      for (const e of KAZANIM_EGRISI.belirliHat) {
        let bagimsiz = 0;
        for (let i = 0; i < e.parca; i++) bagimsiz += havuz / (hatParca - i);
        expect(Math.abs(e.cekilis - bagimsiz)).toBeLessThanOrEqual(0.1);
        expect(Math.abs(e.cekilis - kuponBeklentisi(havuz, hatParca, e.parca))).toBeLessThanOrEqual(0.1);
        expect(e.gun).toBe(Math.round(e.cekilis / g));
        expect(e.yalnizGunluk).toBe(Math.round(e.cekilis));
      }
      expect(KAZANIM_EGRISI.belirliHat.map((e) => e.basamak)).toEqual(BASAMAKLAR.map((b) => b.kimlik));
      expect(KAZANIM_EGRISI.belirliHat.map((e) => e.parca)).toEqual(BASAMAKLAR.map((b) => b.esik.deger));
    });

    it('HERHANGİ hat: Monte Carlo (20.000 koşum, tohumlu) bildirilen sayıyı ±%5 içinde tutar', () => {
      const { havuz, hatSayisi, hatParca } = KAZANIM_EGRISI.olcum;
      const g = KAZANIM_EGRISI.cekilis.toplamGunde;
      for (const e of KAZANIM_EGRISI.herhangiHat) {
        const mc = herhangiHatMC(havuz, hatSayisi, hatParca, e.parca, 20000);
        expect(Math.abs(mc - e.cekilis) / e.cekilis).toBeLessThanOrEqual(0.05);
        expect(e.gun).toBe(Math.round(e.cekilis / g));
      }
    });

    it('eski combo/Omegatsu eğrisi ATILDI; oyuncu metni o birimi taşımaz', () => {
      expect(KAZANIM_EGRISI.eskiEgri.durum).toBe('ATILDI');
      expect(sozcukIsabetleri(oyuncuMetinleri(), ['omegatsu', 'combo'])).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-7 — SAHTE ACİLİYET · ZAR · SAKİNLEŞTİRME YOK', () => {
    it('geri sayım / son şans / kapanışa sayaç yok', () => {
      expect(sozlukIsabetleri(oyuncuMetinleri(), YASAK_ACILIYET)).toEqual([]);
      expect(UX.sahteAciliyet).toMatch(/YOK/);
    });
    it('zar dili yok', () => {
      expect(sozlukIsabetleri(oyuncuMetinleri(), YASAK_ZAR)).toEqual([]);
    });
    it('sakinleştirme dili yok', () => {
      expect(sozlukIsabetleri(oyuncuMetinleri(), YASAK_SAKINLESTIRME)).toEqual([]);
    });
    it('güç vaadi yok (tam sözcük)', () => {
      const kacak = oyuncuMetinleri().filter((m) => YASAK_GUC_DESENLERI.some((re) => re.test(m)));
      expect(kacak).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-8 — ÖLÇÜLMEMİŞ HAREKET GİRMEZ', () => {
    it('hareket RDLMotion üzerinden; ham withAnimation(.easeInOut…) YOK', () => {
      expect(HAREKET.yol.startsWith('RDLMotion.')).toBe(true);
      expect(HAREKET.yol).not.toMatch(/withAnimation\s*\(\s*\.ease/);
      expect(HAREKET.tetik).not.toMatch(/withAnimation\s*\(\s*\.ease/);
      expect(HAREKET.yol).toContain('travel: false');
      const ios = iosKok();
      if (ios) {
        const rdl = yorumsuz(fs.readFileSync(path.join(ios, 'CryptoHighway/Extensions&Enums/RDLMotion.swift'), 'utf8'));
        // 🔴 2026-09-17 (21.270) — 21.238'de süreler İSİMLENDİ; ayna adı çözer.
        const m = rdl.match(new RegExp(`static let ${HAREKET.token}: Animation = \\.easeOut\\(duration: ([\\w.]+)\\)`));
        expect(m).not.toBeNull();
        const hamSure = m![1];
        const cozulen = /^[\d.]+$/.test(hamSure)
          ? Number(hamSure)
          : Number(rdl.match(new RegExp(`static let ${hamSure}:\\s*Double\\s*=\\s*([\\d.]+)`))![1]);
        expect(Math.round(cozulen * 1000)).toBe(HAREKET.sureMs);
        expect(rdl).toMatch(/static func honest\(_ animation: Animation\?, travel: Bool/);
      } else {
        console.warn('YASA-8 iOS dalı atlandı — CryptoHighwayIOS ağacı yan yana değil');
        expect(HAREKET.sureMs).toBe(220);
      }
    });

    it('PARK-OLCUM ⇒ ms=null + sebep + reçete + KIRMIZI taban; CANLI ⇒ ölçülmüş ms ≤ 8,33', () => {
      if (HAREKET.durum === 'CANLI') {
        expect(typeof HAREKET.kareButcesiMs).toBe('number');
        expect(HAREKET.kareButcesiMs as number).toBeLessThanOrEqual(8.33);
        expect(HAREKET.olcumKaniti).toBeTruthy();
        expect(HAREKET.kareButcesiDayanak).not.toMatch(/ÖLÇÜLMEDİ/);
      } else {
        expect(HAREKET.kareButcesiMs).toBeNull();
        expect(HAREKET.parkSebebi.length).toBeGreaterThan(20);
        expect(HAREKET.olcumRecetesi.length).toBeGreaterThan(20);
        expect(['KIRMIZI', 'YOK']).toContain(HAREKET.tabanKaniti.hukum);
        expect(HAREKET.tabanKaniti.minFps).toBeLessThan(HAREKET.tabanKaniti.kapiFps);
      }
    });

    it('yaşam döngüsü: tek atış, repeatForever yok, Reduce Motion hâli dürüst (boş değil)', () => {
      expect(HAREKET.yasamDongusu.repeatForever).toBe(false);
      expect(HAREKET.yasamDongusu.durur.length).toBeGreaterThan(10);
      expect(HAREKET.reduceMotion.length).toBeGreaterThan(20);
      expect(HAREKET.reduceMotion).not.toMatch(/boşluk\s*$/i);
      expect(HAREKET.yeniKutlama).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-9 — LFA DONUK', () => {
    it('dokunulan dosya listesinde LFA yok; hepsi diskte', () => {
      expect(LFA_TEMASI).toBe('YOK');
      expect(DOKUNULAN_DOSYALAR.filter((d) => /src\/features\/lfa\//.test(d) || /LFA/.test(d))).toEqual([]);
      for (const d of DOKUNULAN_DOSYALAR) expect(`${d}:${fs.existsSync(path.join(KOK, d))}`).toBe(`${d}:true`);
    });
    it('tap zone\'a gesture YOK', () => {
      expect(UX.jest).toBe('YOK');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-10 — UX SÖZLEŞMESİ', () => {
    it('yüzey ve varış yolu yazılı; Dōjō içinde 0 dokunuş', () => {
      expect(UX.yuzey).toMatch(/DojoHomeView/);
      expect(UX.varisYolu.length).toBeGreaterThanOrEqual(1);
      expect(UX.dokunus.dojoIcinde).toBe(0);
      expect(UX.dokunus.profildenDojoya).toBeGreaterThanOrEqual(1);
    });

    it('dokunma hedefi yoksa DÜĞME denmez; varsa ≥44pt + DÜĞME rolü', () => {
      expect(UX.dokunmaHedefi.asgariPt).toBe(44);
      if (UX.dokunmaHedefi.var) {
        expect(UX.dokunmaHedefi.pt as number).toBeGreaterThanOrEqual(44);
        expect(UX.dokunmaHedefi.rol).toBe('DÜĞME');
        expect(UX.erisilebilirlik.dugme).toBe(true);
      } else {
        expect(UX.dokunmaHedefi.pt).toBeNull();
        expect(UX.erisilebilirlik.dugme).toBe(false);
      }
    });

    it('boş durum: şart + kanal + "hiçbir basamak satılmaz" + lore ikinci satır', () => {
      const bos = metin(UX.bosDurum.anahtar);
      expect(bos).toBeDefined();
      expect(bos!.enMetin.toLowerCase()).toContain('board');
      expect(bos!.enMetin.toLowerCase()).toMatch(/no step here is sold/);
      expect(bos!.trMetin.toLowerCase()).toMatch(/hiçbir basamak satılmaz/);
      expect(bos!.trMetin.toLowerCase()).toContain('tablo');
      expect(metin(UX.bosDurum.ikinciSatir)).toBeDefined();
    });

    it('VoiceOver tek cümle; damga yalnız kanıtlıda okunur', () => {
      expect(UX.erisilebilirlik.voiceOver).toMatch(/TEK öğe/);
      expect(UX.erisilebilirlik.damga).toContain(MUHUR_DAMGASI);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-11 — DİL: EN kanonik · TR paritesi · [K] çevrilmez', () => {
    it('her oyuncu metni EN + TR taşır', () => {
      const eksik = METINLER.filter((m) => !m.enMetin.trim() || !m.trMetin.trim());
      expect(eksik.map((m) => m.kimlik)).toEqual([]);
    });
    it('mantra [K]: imzalı, çevrilmez', () => {
      expect(MANTRA.sinif).toBe('K');
      expect(MANTRA.cevrilir).toBe(false);
      expect(MANTRA.metin.endsWith('— The Reader')).toBe(true);
      expect(MANTRA.swiftSembol).toBe('IdentityLadder.mantra');
    });
    it('anahtarlar tekil ve identity.ladder.* önekli', () => {
      const anahtarlar = METINLER.map((m) => m.anahtar);
      expect(new Set(anahtarlar).size).toBe(anahtarlar.length);
      expect(anahtarlar.every((a) => a.startsWith('identity.ladder.'))).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-12 — REFERANS IP YOK', () => {
    it('oyuncu metni, basamak sözleşmesi ve hat adları referansın özel adlarını taşımaz', () => {
      const havuz = [
        ...oyuncuMetinleri(),
        ...BASAMAKLAR.map((b) => b.acar),
        ...HATLAR.flatMap((h) => [h.adEN, h.unvanEN, ...h.parcalar.map((p) => p.adEN)]),
      ];
      expect(sozcukIsabetleri(havuz, YASAK_REFERANS_IP)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-13 — AYNA (iOS)', () => {
    it('CANLI anahtarlar iOS tablosuyla BİREBİR; DEGISTI/YENI bekleyen blokta BİREBİR; şerit CANLI anahtarları okur', () => {
      const canli = METINLER.filter((m) => m.iosDurum === 'CANLI');
      const degisti = METINLER.filter((m) => m.iosDurum === 'DEGISTI');
      const yeni = METINLER.filter((m) => m.iosDurum === 'YENI');
      expect(canli.length).toBeGreaterThanOrEqual(6);
      const ios = iosKok();
      if (!ios) {
        console.warn('YASA-13 atlandı — CryptoHighwayIOS ağacı yan yana değil; sayılar çivili');
        expect(degisti.length + yeni.length).toBeGreaterThanOrEqual(3);
        return;
      }
      const en = stringsKayitlari(fs.readFileSync(path.join(ios, 'CryptoHighway/Localization/en.lproj/Localizable.strings'), 'utf8'));
      const tr = stringsKayitlari(fs.readFileSync(path.join(ios, 'CryptoHighway/Localization/tr.lproj/Localizable.strings'), 'utf8'));
      for (const m of canli) {
        expect(`${m.anahtar}=${en.get(m.anahtar)}`).toBe(`${m.anahtar}=${m.enMetin}`);
        expect(`${m.anahtar}=${tr.get(m.anahtar)}`).toBe(`${m.anahtar}=${m.trMetin}`);
      }
      const bekleyenKok = path.join(ios, 'ContentPacks/set-merdiveni/rank-slice');
      const bYolEn = path.join(bekleyenKok, 'SetLadder.en.strings.pending');
      const bYolTr = path.join(bekleyenKok, 'SetLadder.tr.strings.pending');
      const bekleyenVar = fs.existsSync(bYolEn) || fs.existsSync(bYolTr);
      if (SEVK_BORCU.durum === 'KAPANDI') {
        // Borç kapalı ⇒ bekleyen blok EMEKLİ. Mandal iki yönlü: dosya duruyorsa
        // 'SILINECEK', silindiyse 'SILINDI' (istisna kendiliğinden kapanır).
        expect(`bekleyen:${SEVK_BORCU.bekleyenBlokDurum}`).toBe(bekleyenVar ? 'bekleyen:SILINECEK' : 'bekleyen:SILINDI');
        expect(degisti.length + yeni.length).toBe(0);
        if (bekleyenVar) {
          // Emekli blok ikinci bir gerçek taşıyamaz: her satırı canlıyla BAYT BAYT aynı.
          for (const [yol, canliTablo, alan] of [
            [bYolEn, en, 'enMetin'],
            [bYolTr, tr, 'trMetin'],
          ] as const) {
            const blok = stringsKayitlari(fs.readFileSync(yol, 'utf8'));
            for (const [anahtar, deger] of blok) {
              const sunucu = metin(anahtar);
              expect(`${anahtar}:sunucuda=${Boolean(sunucu)}`).toBe(`${anahtar}:sunucuda=true`);
              expect(`${anahtar}=${deger}`).toBe(`${anahtar}=${sunucu![alan]}`);
              expect(`${anahtar}=${canliTablo.get(anahtar)}`).toBe(`${anahtar}=${deger}`);
            }
          }
        }
      } else {
        const bEn = stringsKayitlari(fs.readFileSync(bYolEn, 'utf8'));
        const bTr = stringsKayitlari(fs.readFileSync(bYolTr, 'utf8'));
        for (const m of [...degisti, ...yeni]) {
          expect(`${m.anahtar}=${bEn.get(m.anahtar)}`).toBe(`${m.anahtar}=${m.enMetin}`);
          expect(`${m.anahtar}=${bTr.get(m.anahtar)}`).toBe(`${m.anahtar}=${m.trMetin}`);
        }
        // bekleyen blok CANLI'yı YENİDEN yazmaz (çift kaynak doğmaz)
        for (const m of canli) expect(bEn.has(m.anahtar)).toBe(false);
      }
      const serit = yorumsuz(fs.readFileSync(path.join(ios, 'CryptoHighway/Components/Identity/IdentityLadderRail.swift'), 'utf8'));
      for (const m of canli) expect(`${m.anahtar}:${serit.includes(`"${m.anahtar}"`)}`).toBe(`${m.anahtar}:true`);
      expect(serit).toContain(MANTRA.metin);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-14 — SEVK BORCU MANDALI (iki yönlü)', () => {
    it('canlı tablo ölü cümleyi taşıyorsa borç AÇIK; taşımıyorsa KAPANDI', () => {
      const ios = iosKok();
      if (!ios) {
        console.warn('YASA-14 atlandı — CryptoHighwayIOS ağacı yan yana değil');
        expect(['ACIK', 'KAPANDI']).toContain(SEVK_BORCU.durum);
        return;
      }
      const en = fs.readFileSync(path.join(ios, 'CryptoHighway/Localization/en.lproj/Localizable.strings'), 'utf8');
      const tr = fs.readFileSync(path.join(ios, 'CryptoHighway/Localization/tr.lproj/Localizable.strings'), 'utf8');
      const canliYalan = en.includes(SEVK_BORCU.oluCumleEN) || tr.includes(SEVK_BORCU.oluCumleTR);
      expect(`borç:${SEVK_BORCU.durum}`).toBe(canliYalan ? 'borç:ACIK' : 'borç:KAPANDI');
      if (canliYalan) {
        // borç açıkken bekleyen blok ve sevk notu DİSKTE olmak zorunda
        for (const p of ['SetLadder.en.strings.pending', 'SetLadder.tr.strings.pending', 'SEVK-NOTU.md']) {
          const tam = path.join(ios, 'ContentPacks/set-merdiveni/rank-slice', p);
          expect(`${p}:${fs.existsSync(tam)}`).toBe(`${p}:true`);
        }
        expect(METINLER.filter((m) => m.iosDurum === 'DEGISTI').length).toBeGreaterThanOrEqual(1);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-15 — KUŞANMA KANALI (Dōjō › WEAR YOUR STATE)', () => {
    it('kanal satırı ölü kanalı söylemez; tabloyu ve kervanı söyler (EN board · TR tablo, KARAR 59 n)', () => {
      const k = KUSANMA_KANALI;
      expect(k.anahtar).toBe('dojo.worn.channel');
      expect(k.kanal).toBe(KULLANILAN_KANAL);
      expect(k.enMetin).toMatch(/\bBOARD\b/);
      expect(k.trMetin).toMatch(/TABLO/);
      expect(k.enMetin).toContain(ODEME_KANALI.kanit.vendor);
      expect(k.trMetin).toContain(ODEME_KANALI.kanit.vendor);
      for (const m of [k.enMetin, k.trMetin]) {
        expect(m).not.toContain(KUSANMA_OLU_IDDIA.en);
        expect(m).not.toContain(KUSANMA_OLU_IDDIA.tr);
        // sıra sayısı yazılmaz (ödül tablosu değişince yalan söylerdi)
        expect(m).not.toMatch(/\d/);
      }
      expect(sozcukIsabetleri([k.enMetin, k.trMetin], OLU_KANAL.yasakSozluk)).toEqual([]);
      // aciliyet / zar / güç / referans sözlükleri bu satırı oyuncuMetinleri() üzerinden görür
      expect(oyuncuMetinleri()).toEqual(expect.arrayContaining([k.enMetin, k.trMetin]));
    });

    it('iOS mandalı iki yönlü: canlı satır ölü iddiayı taşıyorsa DEGISTI; Server metnine eşitse CANLI', () => {
      const ios = iosKok();
      if (!ios) {
        console.warn('YASA-15 atlandı — CryptoHighwayIOS ağacı yan yana değil');
        expect(['CANLI', 'DEGISTI']).toContain(KUSANMA_KANALI.iosDurum);
        return;
      }
      const en = stringsKayitlari(fs.readFileSync(path.join(ios, 'CryptoHighway/Localization/en.lproj/Localizable.strings'), 'utf8'));
      const tr = stringsKayitlari(fs.readFileSync(path.join(ios, 'CryptoHighway/Localization/tr.lproj/Localizable.strings'), 'utf8'));
      const cEn = en.get(KUSANMA_KANALI.anahtar);
      const cTr = tr.get(KUSANMA_KANALI.anahtar);
      expect(`canli:${cEn !== undefined && cTr !== undefined}`).toBe('canli:true');
      const ayni = cEn === KUSANMA_KANALI.enMetin && cTr === KUSANMA_KANALI.trMetin;
      const oluIddia = cEn!.includes(KUSANMA_OLU_IDDIA.en) || cTr!.includes(KUSANMA_OLU_IDDIA.tr);
      if (ayni) {
        expect(`dojo:${KUSANMA_KANALI.iosDurum}`).toBe('dojo:CANLI');
      } else {
        // aynı değilse borç açık OLMAK zorunda ve canlı satır gerçekten ölü iddiayı taşımalı
        // (üçüncü bir metin ne Server ne borçtur — sessiz kayma)
        expect(`dojo:${KUSANMA_KANALI.iosDurum}:oluIddia=${oluIddia}`).toBe('dojo:DEGISTI:oluIddia=true');
      }
      const serit = yorumsuz(fs.readFileSync(path.join(ios, 'CryptoHighway/NewComponents/Common/WornStateRail.swift'), 'utf8'));
      expect(serit).toContain(`"${KUSANMA_KANALI.anahtar}"`);
    });
  });
});
