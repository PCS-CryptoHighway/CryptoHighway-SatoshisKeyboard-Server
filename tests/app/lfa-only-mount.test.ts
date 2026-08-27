/**
 * LFA_ONLY_LAUNCH MOUNT NÖBETİ (2026-08-22)
 *
 * ═══ KUSUR NEYDİ ═════════════════════════════════════════════════════════
 * `LFA_ONLY_LAUNCH` gate'i KODDA doğru kuruluydu ama İDDİASINI kimse
 * sınamıyordu. Depoda gate'e dokunan iki test dosyası vardı ve ikisi de
 * yalnızca `/photon`u ölçüyordu:
 *
 *   · tests/reward/cift-odeme-sinifi.test.ts — `it('GATE ARKASI İSTİSNALAR
 *     HÂLÂ GATE ARKASINDA…')` → SADECE `app.use('/photon'`.
 *   · tests/photon/photon.room.test.ts       → gate'i kendi kurulumu için okur.
 *
 * Yani `/offers` · `/trades` · `/v3/exchange` · `/v3/prompts` mount'ları
 * gate'in DIŞINA çıksa hiçbir nöbet kırmızı yanmıyordu. Bu dördü kozmetik
 * değil: `/offers` + `/trades` P2P para yolu (ONCHAIN_IN → App Store ban
 * riski), `/v3/exchange` P1X'le item alım-satımı, `/v3/prompts` "LLM var"
 * izlenimi veren stub + agresif 'ATTACK' terminolojisi.
 *
 * ═══ NÖBETİN İŞİ — İKİ YÖNLÜ ═════════════════════════════════════════════
 *  A) İLERİ  — beklenen BEŞ mount'un her biri `if (!LFA_ONLY_LAUNCH)`
 *              bloğunun İÇİNDE mi? (biri kaçarsa kırmızı)
 *  B) GERİ    — gate bloklarının içindeki mount kümesi TAM OLARAK o beş mi?
 *              (gate'e habersiz yeni bir uç girerse kırmızı — çünkü gate
 *              `LFA_ONLY_LAUNCH=false` ile açıldığında o uç da canlıya çıkar
 *              ve kimse bunu bilerek onaylamamış olur)
 *
 * ═══ NEDEN YAPISAL, NEDEN `indexOf('if (!LFA_ONLY_LAUNCH)')` DEĞİL ═══════
 * Emsalin yorumu bu tuzağı zaten kaydetmiş: dosyada BİRDEN FAZLA gate bloğu
 * var, `indexOf` İLK eşleşmeyi bulur ve yanlış bloğu ölçer. Kural mount'tan
 * GERİYE parantez dengeleyerek KENDİ bloğunu bulmak zorunda.
 *
 * ═══ MUTASYON KANITI DOSYANIN İÇİNDE ═════════════════════════════════════
 * `src/app.ts` bu turda BAŞKA BİR DALGA tarafından yazılıyor (mount satırları
 * ölçüm sırasında 10 satır kaydı) — dosyayı elle bozup geri koymak o dalganın
 * yazdığını ezerdi. Bu yüzden mutasyon KALICI ve DOSYANIN İÇİNDE: gerçek
 * kaynaktan `/offers` mount'u gate bloğunun DIŞINA taşınmış sentetik bir
 * kopya üretilir ve dedektörün onu YAKALADIĞI iddia edilir. Böylece "kusur
 * DURURKEN kırmızı yanar" her koşuda yeniden kanıtlanır, tek seferlik bir
 * el hareketiyle değil.
 */
import fs from 'fs';
import path from 'path';

const APP_TS = path.join(process.cwd(), 'src/app.ts');

/**
 * Gate ARKASINDA olması ZORUNLU uçlar. Bu liste bilerek elle yazılmıştır:
 * kaynaktan türetilseydi nöbet kendi kurulumunu ölçerdi (kaynak ne derse
 * "doğru" olurdu). Buraya bir uç eklemek/çıkarmak BİLİNÇLİ bir karardır.
 */
const GATE_ARKASI_MOUNTLAR = [
  "app.use('/offers'",
  "app.use('/trades'",
  "app.use('/v3/exchange'",
  "app.use('/v3/prompts'",
] as const;

/** Gate arkasındaki uçların KANONİK yol kümesi (B yönü — geri kontrol). */
const GATE_ARKASI_YOLLAR = ['/offers', '/trades', '/v3/exchange', '/v3/prompts'];

/**
 * 🔴 `/photon` BU LİSTEDEN ÇIKARILDI (2026-08-27) — VE BU BİR GEVŞETME DEĞİL.
 *
 * Listenin kendi kuralı: *"buraya bir uç eklemek/çıkarmak BİLİNÇLİ bir
 * karardır"*. Karar ve gerekçesi:
 *
 * `LFA_ONLY_LAUNCH` bu dosyanın kendi yorumuna göre P2P ban riski için var
 * (`/offers` + `/trades` ONCHAIN_IN · `/v3/exchange` P1X alım-satımı ·
 * `/v3/prompts` "LLM var" izlenimi). `/photon` bunların HİÇBİRİ değil —
 * mini-oyun. İkisi tek düğmedeyken Reader mini-oyunu açmak istese
 * **gerçek-kripto yolunu da açmak zorundaydı**. Ayırmak DARALTMADIR.
 *
 * ⚠ VE KAPI ZAYIFLAMADI, YER DEĞİŞTİRDİ: aşağıdaki test `/photon`un artık
 * kendi bayrağıyla (`PHOTON_ENABLED`, kapalı doğar ⇒ 404) kapılı olduğunu
 * iddia ediyor. Bu iddia olmadan "env kapısından çıkarma" sessizce
 * "kapısız bırakma"ya dönüşebilirdi.
 */
const PHOTON_KAPI_KANIT = {
  mount: "app.use('/photon', photonRouter);",
  rota: 'src/features/photon/photon.route.ts',
} as const;

/**
 * Yorumları söker. Emsal: tests/reward/cift-odeme-sinifi.test.ts `kodu_ayikla`.
 * (Kopya bilinçli — emsal onu dışa açmıyor ve bir test yardımcısını dışa açmak
 * için üretim-dışı bir modül doğurmaya değmez.)
 */
const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

/**
 * `indeks` konumunu SARAN bloğun açılış `{`ini bulur — geriye doğru parantez
 * dengeleyerek. Konum top-level ise (hiçbir blok sarmıyorsa) -1 döner.
 */
function sarangBlokAcilisi(kod: string, indeks: number): number {
  let derinlik = 0;
  for (let k = indeks; k >= 0; k--) {
    const c = kod[k];
    if (c === '}') derinlik++;
    else if (c === '{') {
      if (derinlik === 0) return k;
      derinlik--;
    }
  }
  return -1;
}

/** `acilis` konumundaki `{`in eşleşen `}`ine kadar olan gövdeyi döndürür. */
function blokGovdesi(kod: string, acilis: number): string {
  let d = 0;
  for (let j = acilis; j < kod.length; j++) {
    if (kod[j] === '{') d++;
    else if (kod[j] === '}') {
      d--;
      if (d === 0) return kod.slice(acilis, j + 1);
    }
  }
  return '';
}

type MountHukmu =
  | { bulundu: false }
  | { bulundu: true; blokVar: false }
  | { bulundu: true; blokVar: true; kosul: string };

/** Bir mount'un KENDİ bloğunun açılışından hemen önceki koşul metnini verir. */
function mountHukmu(kod: string, mount: string): MountHukmu {
  const yer = kod.indexOf(mount);
  if (yer < 0) return { bulundu: false };
  const acilis = sarangBlokAcilisi(kod, yer);
  if (acilis < 0) return { bulundu: true, blokVar: false };
  return { bulundu: true, blokVar: true, kosul: kod.slice(Math.max(0, acilis - 60), acilis) };
}

/** Tüm `if (!LFA_ONLY_LAUNCH) { … }` bloklarının içindeki mount yolları. */
function gateArkasiYollar(kod: string): string[] {
  const yollar = new Set<string>();
  for (const m of kod.matchAll(/if \(!LFA_ONLY_LAUNCH\)\s*\{/g)) {
    const acilis = kod.indexOf('{', (m.index ?? 0) + m[0].length - 1);
    if (acilis < 0) continue;
    for (const u of blokGovdesi(kod, acilis).matchAll(/app\.use\(\s*'([^']+)'/g)) {
      if (u[1]) yollar.add(u[1]);
    }
  }
  return [...yollar].sort();
}

/**
 * MUTASYON — gerçek kaynaktan `/offers` mount'unu gate bloğundan çıkarıp
 * dosyanın SONUNA (top-level) taşır. Kusurun canlı hâli budur: satır hâlâ
 * var, hâlâ derleniyor, ama artık gate'e tabi değil.
 */
function mutasyon_offersGateDisina(kod: string): string {
  const satirlar = kod.split('\n');
  const i = satirlar.findIndex(l => l.includes("app.use('/offers'"));
  if (i < 0) throw new Error('MUTASYON KURULAMADI: /offers mount satırı yok');
  const [tasinan] = satirlar.splice(i, 1);
  return `${satirlar.join('\n')}\n${(tasinan ?? '').trim()}\n`;
}

describe('LFA_ONLY_LAUNCH — gated uçlar gerçekten gate arkasında', () => {
  const ham = fs.readFileSync(APP_TS, 'utf-8');
  const kod = kodu_ayikla(ham);

  it('🔴 VAKUM: app.ts okundu ve gate GÜVENLİ VARSAYILANLA duruyor', () => {
    // Boş/kısa okuma her yapısal kuralı sessizce geçirir.
    expect(ham.length).toBeGreaterThan(3000);
    expect(kod).toContain('app.use(authenticator)');
    // Güvenli varsayılan: env TANIMSIZ ya da çöp değerdeyse gate AÇIK kalmalı.
    // `=== 'true'` biçimine kayarsa env'i unutmak P2P'yi canlıya çıkarır.
    expect(kod).toMatch(/const LFA_ONLY_LAUNCH = process\.env\.LFA_ONLY_LAUNCH !== 'false'/);
    // Yorum ayıklayıcı gerçekten çalışıyor mu (kendi aracına da vakum).
    expect(kodu_ayikla("// app.use('/offers'").trim()).toBe('');
  });

  it('🔴 VAKUM: beklenen BEŞ mount kaynakta gerçekten bulundu', () => {
    // `indexOf` bulamayınca -1 döner; sayılmayan küme boş kalır ve
    // "hepsi gate arkasında" iddiası HİÇBİR ŞEY ölçmeden yeşil kalırdı.
    const bulunan = GATE_ARKASI_MOUNTLAR.filter(m => kod.includes(m));
    expect(bulunan.length).toBe(GATE_ARKASI_MOUNTLAR.length);
  });

  it.each(GATE_ARKASI_MOUNTLAR)('İLERİ — %s `if (!LFA_ONLY_LAUNCH)` bloğunun İÇİNDE', mount => {
    const h = mountHukmu(kod, mount);
    expect(h.bulundu).toBe(true);
    expect(
      h.bulundu && h.blokVar
        ? h.kosul
        : `${mount} HİÇBİR BLOĞUN İÇİNDE DEĞİL — top-level mount edilmiş, gate'e tabi değil`,
    ).toMatch(/if \(!LFA_ONLY_LAUNCH\)\s*$/);
  });

  it('GERİ — gate bloklarındaki mount kümesi TAM OLARAK beklenen beş uç', () => {
    // Gate'e habersiz giren yeni bir uç da bulgudur: `LFA_ONLY_LAUNCH=false`
    // açıldığı gün o uç da canlıya çıkar ve kimse bilerek onaylamamış olur.
    expect(gateArkasiYollar(kod)).toEqual(GATE_ARKASI_YOLLAR);
  });

  describe('MUTASYON KANITI — dedektör kusur DURURKEN kırmızı yanıyor', () => {
    const bozuk = mutasyon_offersGateDisina(kod);

    it('mutasyon gerçekten kuruldu (satır hâlâ var, ama artık blok dışında)', () => {
      // 🔴 VAKUM: mutasyon "satırı SİLMEK" olsaydı kural yine kırılırdı ama
      // kanıt sahte olurdu — kusur "gate dışına ÇIKMAK", "yok olmak" değil.
      expect(bozuk).toContain("app.use('/offers'");
      expect(bozuk.length).toBeGreaterThan(kod.length - 200);
    });

    it('İLERİ kural mutasyonu YAKALIYOR', () => {
      const h = mountHukmu(bozuk, "app.use('/offers'");
      expect(h.bulundu).toBe(true);
      // Gerçek kaynakta bu `true` idi; mutasyonda mount'u saran blok YOK.
      expect(h.bulundu && h.blokVar).toBe(false);
    });

    it('GERİ kural mutasyonu YAKALIYOR', () => {
      expect(gateArkasiYollar(bozuk)).not.toEqual(GATE_ARKASI_YOLLAR);
      expect(gateArkasiYollar(bozuk)).not.toContain('/offers');
    });
  });
});

describe('photon kendi bayrağıyla kapılı (LFA_ONLY_LAUNCH’tan AYRI)', () => {
  const app = kodu_ayikla(fs.readFileSync(APP_TS, 'utf8'));
  const rota = kodu_ayikla(
    fs.readFileSync(path.join(process.cwd(), PHOTON_KAPI_KANIT.rota), 'utf8'),
  );

  it('🔴 /photon KOŞULSUZ mount — ama env gate bloklarının DIŞINDA', () => {
    expect(app).toContain(PHOTON_KAPI_KANIT.mount);
    // Gate bloklarının içinde OLMAMALI (yoksa iki kapı, biri gizli).
    const bloklar = (app.match(/if \(!LFA_ONLY_LAUNCH\) \{[\s\S]*?\n\}/g) ?? []).join('\n');
    expect(bloklar).not.toContain("app.use('/photon'");
  });

  it('🔴 VE KAPISIZ DEĞİL: router bayrak kapısını HER alt yoldan önce koşar', () => {
    expect(rota).toContain('router.use(photonBayragi)');
    const kapi = rota.indexOf('router.use(photonBayragi)');
    for (const yol of ["'/key'", "'/minerift'", "'/fightarena'", "'/mergefall'"]) {
      expect(rota.indexOf(yol)).toBeGreaterThan(kapi);
    }
    // Kapalıyken 404 — 403 olmaz (varlığı ifşa eder).
    expect(rota).toContain("404, 'Photon not available'");
    expect(rota).not.toContain("403, 'Photon not available'");
  });
});
