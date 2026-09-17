/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ÇIPLAK ZİNCİR YÜZEY NÖBETİ — dokuz yasa (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `src/content/ciplak-zincir/ciplak-zincir.yuzey.ts` bildirimini çiviler.
 * İçerik yasaları (YASA-1…8) `ciplak-zincir-nobet.test.ts`te; burası yüzey +
 * hareket. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır
 * (`tools/nobet/ciplak-zincir-mutasyon.sh`).
 *
 *  YASA-9   YÜZEY LFA'NIN ÖNÜNDE      LFAGame.swift (ekipman ekranı); çapalar
 *                                     iOS'ta CANLI; tap zone'da sembol YOK
 *  YASA-10  44pt + VOICEOVER DÜĞME    hedef ≥44pt · isButton · etiket dolu
 *  YASA-11  HAREKET RDL KAPISINDAN    RDLMotion.honest · ham withAnimation YOK ·
 *                                     token süresi RDLMotion.swift'le AYNI ·
 *                                     repeatForever ⇒ onDisappear+disablesAnimations
 *  YASA-12  ÖLÇÜLMEDEN MALİYET YOK    olculdu:false ⇒ PARK-OLCUM + SNAP; dayanak
 *                                     DOSYA var; taban LFA satırı alırsa BAYAT
 *  YASA-13  BOŞ DURUM SESSİZ DEĞİL    her görünen durum metin taşır; GÜN-0
 *                                     (çantada eşya, sırt boş) ÇIPLAK okunur
 *  YASA-14  KAZANILAN ≠ SATIN ALINAN  altın YALNIZ çentik/mantra; satılan öğe 0
 *  YASA-15  YASAK SÖZLÜKLER           aciliyet · sakinleştirme · çarpan · IP · tutulmuş ad
 *  YASA-16  KANALSIZ İÇERİK YOK       her yüzey metni kapalı sözlükten kanal taşır
 *  YASA-17  REÇETE GEREKÇELİ          bağlama adımları sıralı ve sebepli
 *
 * ⚠ iOS deposu YOKSA nöbet KIRMIZI yanar — "dosya yok → geç" vakum başarısıdır.
 * ⚠ VARLIK SORGUSU KÖRDÜR: Swift/TS gövdeleri yorumları AYIKLANARAK okunur.
 * ⚠ SAF: DB yok, Redis yok, ağ yok.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_TUTULMUS_AD,
  IOS_KOK,
  YUZEY,
  DOKUNUS,
  ERISILEBILIRLIK,
  HAREKET,
  PARKLI_EFEKTLER,
  YUZEY_TOKENLARI,
  SATIN_ALINABILIR_OGE,
  YUZEY_METINLERI,
  BAGLAMA_RECETESI,
  satirDurumu,
  durumMetni,
  sicilMetni,
  erisilebilirlikEtiketi,
  hareketKarari,
  type KusanimGoruntusu,
  type CantaGoruntusu,
  type SatirDurumu,
} from '../../src/content/ciplak-zincir/ciplak-zincir.yuzey';
import { CENTIK_ANAHTARI, METINLER } from '../../src/content/ciplak-zincir/ciplak-zincir.icerik';

const KOK = path.resolve(__dirname, '../..');
const YUZEY_DOSYASI = 'src/content/ciplak-zincir/ciplak-zincir.yuzey.ts';
const RDL_MOTION = 'CryptoHighway/Extensions&Enums/RDLMotion.swift';
const PERF_TABANI = 'karne/perf-taban-2026-08-22/OLCUM.md';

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
    .map((s) => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

function yuzeyMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of YUZEY_METINLERI) cikti.push(m.en, m.tr);
  for (const t of YUZEY_TOKENLARI) cikti.push(t.gerekce);
  return cikti;
}

const BOS: KusanimGoruntusu = { kusanilanSayisi: 0, rozetPasifi: null };
const KUSANILI: KusanimGoruntusu = { kusanilanSayisi: 1, rozetPasifi: null };
const ROZETLI: KusanimGoruntusu = { kusanilanSayisi: 0, rozetPasifi: 'FIRE_MASTER' };
const CANTA_BOS: CantaGoruntusu = { kusanilabilirSahiplik: 0 };
const CANTA_DOLU: CantaGoruntusu = { kusanilabilirSahiplik: 1 };

// ═══════════════════════════════════════════════════════════════════════════
describe("YASA-9 · YÜZEY LFA'NIN ÖNÜNDE", () => {
  it('satır LFA EKİPMAN ekranına düşer, oyun alanına DEĞİL', () => {
    expect(YUZEY.dosya.endsWith('LFAGame.swift')).toBe(true);
    expect(YUZEY.dosya).not.toContain('LFAPlayView');
    expect(YUZEY.play.dosya).toBe(YUZEY.dosya);
    expect(YUZEY.komsu.dosya).toBe(YUZEY.dosya);
  });

  it('PLAY ve kuşanım kartı çapaları iOS\'ta CANLI (yorumlar ayıklanmış)', () => {
    const govde = yorumsuz(okuIOS(YUZEY.dosya));
    expect(govde).toContain(YUZEY.play.sembol);
    expect(govde).toContain(YUZEY.komsu.sembol);
  });

  it('VM sembolleri (sırt · çanta · rozet · sökme) CANLI', () => {
    expect(YUZEY.vm.length).toBe(4);
    for (const c of YUZEY.vm) {
      const govde = yorumsuz(okuIOS(c.dosya));
      expect(govde).toContain(c.sembol);
    }
    const roller = YUZEY.vm.map((c) => c.rol.split(' ')[0]);
    expect(roller).toEqual(['SIRT', 'ÇANTA', 'ROZET', 'SÖKME']);
  });

  it('🔴 TAP ZONE DOKUNULMAZ: LFAPlayView\'de yemin sembolü YOK', () => {
    expect(YUZEY.tapZone.dokunulmaz).toBe(true);
    const govde = yorumsuz(okuIOS(YUZEY.tapZone.dosya));
    expect(govde.toLowerCase()).not.toContain(YUZEY.tapZone.yasakSembol.toLowerCase());
  });

  it('çentik mevcut rekor borusundan iner — yeni uç YOK', () => {
    const govde = yorumsuz(okuIOS(YUZEY.kayitYuzeyi.boru.dosya));
    expect(govde).toContain(YUZEY.kayitYuzeyi.boru.sembol);
    expect(YUZEY.kayitYuzeyi.anahtar).toBe(CENTIK_ANAHTARI);
  });

  it('bağlanmadı ve NİYE bağlanmadığı yazılı', () => {
    expect(YUZEY.bagli).toBe(false);
    expect(YUZEY.bagliDegilSebebi.length).toBeGreaterThan(40);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-10 · 44pt + VOICEOVER DÜĞME', () => {
  it('hedef alanı 44pt altına inmez; tüm satır dokunulabilir', () => {
    expect(ERISILEBILIRLIK.minHedefPt).toBeGreaterThanOrEqual(44);
    expect(ERISILEBILIRLIK.contentShape).toBe('Rectangle');
  });

  it('tap jesti VoiceOver\'a DÜĞME der; satır tek öğe; punto sabitlenmez', () => {
    expect(ERISILEBILIRLIK.trait).toBe('isButton');
    expect(ERISILEBILIRLIK.cocuklar).toBe('combine');
    expect(ERISILEBILIRLIK.dinamikTip).toBe(true);
  });

  it('etiket "AD. durum" biçiminde dolu; GIZLI\'de öğe yok; ipucu dolu', () => {
    expect(erisilebilirlikEtiketi('CIPLAK', 'en')).toBe(
      'BARE CHAIN. Nothing equipped. I close it myself.',
    );
    expect(erisilebilirlikEtiketi('TASIYOR', 'tr')).toBe(
      'ÇIPLAK ZİNCİR. Kuşanılısın. Yukarıdan çıkar, zincir çıplak kapansın.',
    );
    expect(erisilebilirlikEtiketi('GIZLI', 'en')).toBeNull();
    const ipucu = YUZEY_METINLERI.find((m) => m.rol === 'ERISIM_IPUCU');
    expect(ipucu).toBeDefined();
    expect((ipucu?.en ?? '').trim().length).toBeGreaterThan(0);
    expect((ipucu?.tr ?? '').trim().length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-11 · HAREKET RDL KAPISINDAN', () => {
  it('yol RDLMotion.honest üzerinden; ham withAnimation(.easeInOut(duration:)) YOK', () => {
    expect(HAREKET.yol.startsWith('RDLMotion.')).toBe(true);
    expect(HAREKET.yol).toContain('honest(');
    for (const e of PARKLI_EFEKTLER) expect(e.yol.startsWith('RDLMotion.')).toBe(true);
    const govde = yorumsuz(oku(YUZEY_DOSYASI));
    expect(govde).not.toContain('withAnimation(.easeInOut(duration');
  });

  it('token süresi RDLMotion.swift ile AYNI (ayna — sayı elle yazılmaz)', () => {
    const rdl = yorumsuz(okuIOS(RDL_MOTION));
    // 🔴 2026-09-17 (21.270) — süre 21.238'de İSİMLENDİ (`duration: stateSuresi`).
    //    Ayna artık adı çözüyor; çapa token ADI, satırın yazımı değil.
    const m = rdl.match(/static let state: Animation = \.easeInOut\(duration: ([\w.]+)\)/);
    expect(m).not.toBeNull();
    const hamSure = m![1];
    const cozulen = /^[\d.]+$/.test(hamSure)
      ? Number(hamSure)
      : Number(rdl.match(new RegExp(`static let ${hamSure}:\\s*Double\\s*=\\s*([\\d.]+)`))![1]);
    const swiftMs = Math.round(cozulen * 1000);
    expect(HAREKET.token).toBe('state');
    expect(HAREKET.tokenSuresiMs).toBe(swiftMs);
    // Parklı nefes efekti de gerçek bir token'a bağlı.
    expect(rdl).toMatch(/static let breathPeriod: Double = [0-9.]+/);
  });

  it('Reduce Motion hâli BOŞLUK değil, dürüst bir hâl', () => {
    expect(HAREKET.reduceMotion.bosluk).toBe(false);
    expect(HAREKET.reduceMotion.gorunen.length).toBeGreaterThan(20);
    expect(HAREKET.travel).toBe(false);
    for (const e of PARKLI_EFEKTLER) expect(e.reduceMotion.length).toBeGreaterThan(20);
  });

  it('repeatForever olan her efekt onDisappear ile durur + disablesAnimations ile snap eder', () => {
    expect(HAREKET.repeatForever).toBe(false);
    const surekli = PARKLI_EFEKTLER.filter((e) => e.repeatForever);
    expect(surekli.length).toBeGreaterThan(0);
    for (const e of surekli) {
      expect(e.yasamDongusu).toContain('onDisappear');
      expect(e.yasamDongusu).toContain('disablesAnimations');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-12 · ÖLÇÜLMEDEN MALİYET EKLENMEZ', () => {
  it('ölçülmedi ⇒ PARK-OLCUM · ms null · canlı SNAP · 120 Hz istenmez', () => {
    expect(HAREKET.kareButcesi.olculdu).toBe(false);
    expect(HAREKET.kareButcesi.karar).toBe('PARK-OLCUM');
    expect(HAREKET.kareButcesi.ms).toBeNull();
    expect(HAREKET.canliVarsayilan).toBe('SNAP');
    expect(HAREKET.frameRatePump).toBe(false);
    expect(hareketKarari(HAREKET)).toBe('SNAP');
  });

  it('karar bir sabit değil: ölçülmüş + EKLENDI ⇒ CROSSFADE', () => {
    const olculmus = {
      ...HAREKET,
      kareButcesi: { olculdu: true, ms: 1.2, dayanak: 'x', karar: 'EKLENDI' },
    };
    expect(hareketKarari(olculmus)).toBe('CROSSFADE');
    const olculmusAmaPark = { ...olculmus, kareButcesi: { ...olculmus.kareButcesi, karar: 'PARK-OLCUM' } };
    expect(hareketKarari(olculmusAmaPark)).toBe('SNAP');
  });

  it('dayanak bir DOSYADIR ve o dosya iOS\'ta VAR', () => {
    expect(HAREKET.kareButcesi.dayanak).toContain(PERF_TABANI);
    expect(fs.existsSync(path.join(IOS_KOK, PERF_TABANI))).toBe(true);
    for (const e of PARKLI_EFEKTLER) {
      expect(e.kareButcesi.olculdu).toBe(false);
      expect(e.kareButcesi.karar).toBe('PARK-OLCUM');
      expect(e.kareButcesi.ms).toBeNull();
      expect(e.kareButcesi.dayanak).toContain('OLCUM.md');
    }
  });

  it('🔴 BAYAT DEDEKTÖRÜ: LFA Play satırına SAYI düştüğü gün "OLCULEMEDI" dayanağı yalan olur', () => {
    // OLCUM.md tablosu `| n | Sahne | Tekrar | min fps | hitch | Hüküm |`.
    // Bugün LFA Play satırları (7–9) OLCULEMEDI. Bir gün min fps hücresine sayı
    // düşerse bu test kırmızı yanar ve hareket kararı YENİDEN verilir — park
    // "sonsuza kadar" değil, "ölçüm gelene kadar"dır.
    const taban = okuIOS(PERF_TABANI);
    const lfaSatirlari = taban.split('\n').filter((s) => /^\|\s*\d+\s*\|\s*LFA/i.test(s));
    expect(lfaSatirlari.length).toBeGreaterThan(0); // satır yoksa dayanak vakumdur
    for (const s of lfaSatirlari) {
      const hucre = s.split('|').map((h) => h.trim());
      expect(hucre[4]).toBe('OLCULEMEDI'); // min fps
    }
    expect(HAREKET.kareButcesi.dayanak).toContain('OLCULEMEDI');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-13 · BOŞ DURUM SESSİZ DEĞİL + GÜN-0 GERÇEK', () => {
  it('sırt + çanta doğruluk tablosu', () => {
    expect(satirDurumu(CANTA_BOS, BOS)).toBe('GIZLI');
    expect(satirDurumu(CANTA_BOS, KUSANILI)).toBe('TASIYOR');
    expect(satirDurumu(CANTA_DOLU, KUSANILI)).toBe('TASIYOR');
    expect(satirDurumu(CANTA_BOS, ROZETLI)).toBe('TASIYOR');
  });

  it('🔴 GÜN-0: ilk-10k oyuncusu (FIRE_MASTER çantada, sırt boş) ÇIPLAK okunur', () => {
    // early-user-reward auto-equip YALNIZ KEYBOARD/crypto slot 1 — LFA sırtı boş,
    // çanta dolu. Bu satır GIZLI kalsaydı GÜN-0 iddiası yalan olurdu.
    expect(satirDurumu(CANTA_DOLU, BOS)).toBe('CIPLAK');
  });

  it('görünen her durum adlı, boş olmayan metin taşır; GIZLI çizilmez', () => {
    const gorunen: SatirDurumu[] = ['TASIYOR', 'CIPLAK'];
    for (const d of gorunen) {
      const m = durumMetni(d);
      expect(m).not.toBeNull();
      expect((m?.en ?? '').trim().length).toBeGreaterThan(0);
      expect((m?.tr ?? '').trim().length).toBeGreaterThan(0);
    }
    expect(durumMetni('GIZLI')).toBeNull();
  });

  it('Sicil satırı üç hâlde de konuşur (çentik · bekliyor · açılmadı)', () => {
    const tutuldu = METINLER.find((m) => m.kimlik === 'tutuldu')!;
    const acilmadi = METINLER.find((m) => m.kimlik === 'acilmadi')!;
    expect(sicilMetni(true, 'CIPLAK')).toEqual({ en: tutuldu.enMetin, tr: tutuldu.trMetin, token: 'brandGold' });
    expect(sicilMetni(false, 'GIZLI')).toEqual({ en: acilmadi.enMetin, tr: acilmadi.trMetin, token: 'brandMuted' });
    const bekliyor = sicilMetni(false, 'CIPLAK');
    expect(bekliyor.en).toBe('Not yet closed bare.');
    expect(bekliyor.token).toBe('brandMuted');
  });

  it('dokunuş: satır 0 · yemini tutma aynı ekran (navigasyon 0) · nota ≤1 · yalnız tap', () => {
    expect(DOKUNUS.satiriGorme).toBe(0);
    expect(DOKUNUS.yeminiTutma.navigasyon).toBe(0);
    expect(DOKUNUS.yeminiTutma.slotBasina).toBe(1);
    expect(DOKUNUS.yeminiTutma.fiil).toContain('unequipItem(slot:');
    expect(DOKUNUS.notaAcma).toBeLessThanOrEqual(1);
    expect(DOKUNUS.jestler).toEqual(['tap']);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-14 · KAZANILAN ≠ SATIN ALINAN (yüzey)', () => {
  it('bu yüzeyde satın alınabilir öğe SIFIR', () => {
    expect(SATIN_ALINABILIR_OGE).toBe(0);
  });

  it('altın YALNIZ çentik ve mantrada; satır ve bekleme NÖTR', () => {
    const altinOgeler = ['nota.mantra', 'sicil.tutuldu'];
    for (const t of YUZEY_TOKENLARI) {
      if (KAZANIM_TOKENLARI.includes(t.token)) {
        expect(altinOgeler).toContain(t.oge);
      } else {
        expect(SATIN_ALIM_TOKENLARI).toContain(t.token);
      }
    }
    for (const oge of altinOgeler) {
      const t = YUZEY_TOKENLARI.find((x) => x.oge === oge);
      expect(t).toBeDefined();
      expect(KAZANIM_TOKENLARI).toContain(t!.token);
    }
    expect(sicilMetni(true, 'GIZLI').token).toBe('brandGold');
    expect(sicilMetni(false, 'CIPLAK').token).not.toBe('brandGold');
  });

  it('yüzey metinleri altın giymez ve satış dili taşımaz', () => {
    const satis = ['buy', 'purchase', 'gold', 'price', '$', 'satın al', 'satin al', 'fiyat'];
    for (const m of YUZEY_METINLERI) {
      expect(KAZANIM_TOKENLARI).not.toContain(m.token);
      expect(m.satilir).toBe(false);
      for (const s of satis) {
        expect(m.en.toLowerCase()).not.toContain(s);
        expect(m.tr.toLowerCase()).not.toContain(s);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-15 · YASAK SÖZLÜKLER', () => {
  it('sahte aciliyet · sakinleştirme · çarpan · referans IP · tutulmuş ad YOK', () => {
    const yasaklar = [
      ...YASAK_ACILIYET,
      ...YASAK_SAKINLESTIRME,
      ...YASAK_CARPAN,
      ...YASAK_REFERANS_IP,
      ...YASAK_TUTULMUS_AD,
    ];
    for (const metin of yuzeyMetinleri()) {
      const kucuk = metin.toLowerCase();
      for (const y of yasaklar) expect(kucuk).not.toContain(y);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-16 · KANALSIZ İÇERİK YOK', () => {
  it('her yüzey metni KAPALI sözlükten bir kanal taşır', () => {
    expect(YUZEY_METINLERI.length).toBeGreaterThanOrEqual(5);
    for (const m of YUZEY_METINLERI) {
      expect(KANALLAR).toContain(m.kanal);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-17 · REÇETE GEREKÇELİ', () => {
  it('bağlama adımları sıralı, yerli ve sebepli', () => {
    expect(BAGLAMA_RECETESI.length).toBeGreaterThanOrEqual(5);
    BAGLAMA_RECETESI.forEach((a, i) => {
      expect(a.sira).toBe(i + 1);
      expect(a.nerede.trim().length).toBeGreaterThan(0);
      expect(a.sebep.trim().length).toBeGreaterThan(30);
    });
    // Montaj adımı yüzey dosyasına, sunucu adımı kapalı kümeye çapalı.
    expect(BAGLAMA_RECETESI.some((a) => a.nerede === YUZEY.dosya)).toBe(true);
    expect(BAGLAMA_RECETESI.some((a) => a.nerede.includes('user-record.service.ts'))).toBe(true);
  });
});
