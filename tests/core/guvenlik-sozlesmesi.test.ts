/**
 * GÜVENLİK SÖZLEŞMESİ NÖBETİ — anayasanın kapısız güvenlik kuralları
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `anayasa.json`da **83 güvenlik kuralı** "denetlenebilir" işaretli ve
 * `mevcutKapi: YOK`. Ölçüldüğünde çoğu KARŞILANMIŞ çıktı — yani sorun
 * ihlal değil, **korumasızlık**: bugün doğru olan bir şey, yarın sessizce
 * bozulabilir ve CI hiçbir şey demez.
 *
 * Bu dosya o kuralların üçünü çiviler. Üçü de tek dosyada çünkü üçü de
 * AYNI SINIFTIR: yapılandırma düzeyinde, tek satırla geri alınabilen,
 * ve bozulduğunda hiçbir ekranda görünmeyen korumalar.
 *
 *   GEREK-1264 — `ADMIN_API_SECRET` unset iken cevap generic 401 olmalı;
 *                iç konfig ifşa edilmemeli.
 *                → ihlali: "hata mesajı sunucu konfigürasyonunu söyler"
 *   GEREK-1254 — Backend Helmet kullanmalı, `x-powered-by` kapalı olmalı.
 *                → ihlali: "teknoloji parmak izi sızar, güvenlik başlıkları eksik"
 *   GEREK-1257 — Anti-cheat APS>35 sınırı korunmalı.
 *                → ihlali: "otomatik tıklayan sıralamayı ele geçirir; dürüst
 *                  oyuncu bırakır"
 *
 * ⚠ GEREK-1257 BİR MEKANİK DEĞİL, BİR KORUMADIR. LFA mekanikleri DONUK
 * ([[feedback-lfa-locked]]) — bu test eşiği DEĞİŞTİRMEZ, var olduğunu
 * çiviler. Eşiği oynatmak Reader'ın kararıdır; sessizce SİLİNMESİ değil.
 *
 * ⚠ KAPSAM KAYNAK KODUDUR. Çalışma zamanı denemesi (gerçek istek atmak)
 * env + DB + sunucu ayağa kalkması ister; bu nöbetin ölçtüğü şey
 * "sözleşme yerinde mi", "bugün çalışıyor mu" değil.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');

/** Yorumları düşür — kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın. */
function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

function oku(rel: string): string {
  return kodu_ayikla(fs.readFileSync(path.join(KOK, rel), 'utf-8'));
}

describe('GÜVENLİK SÖZLEŞMESİ — anayasa kapısız kuralları', () => {
  // 🔴 VAKUM: ayıklayıcı gövdeyi yutuyorsa bütün dosya sessizce yeşil yanar.
  it('VAKUM: yorum ayıklayıcı kodu yutmuyor', () => {
    expect(kodu_ayikla("app.use(helmet()); // eski: yok")).toContain('helmet()');
    expect(kodu_ayikla("// app.use(helmet())").trim()).toBe('');
  });

  describe('GEREK-1264 — admin secret unset iken iç konfig ifşa edilmez', () => {
    const YOLLAR = [
      'src/features/daily-challenge/daily-challenge.controller.ts',
      'src/features/analytics/kpi.admin.route.ts',
      'src/features/mission/intel-panel.route.ts',
    ];

    /** `src/` altında KODUNDA (yorum değil) ADMIN_API_SECRET okuyan her dosya. */
    function anahtarOkuyanlar(): string[] {
      const bulunan: string[] = [];
      const gez = (dizin: string) => {
        for (const ad of fs.readdirSync(path.join(KOK, dizin), { withFileTypes: true })) {
          const rel = path.posix.join(dizin, ad.name);
          if (ad.isDirectory()) gez(rel);
          else if (rel.endsWith('.ts') && oku(rel).includes('process.env.ADMIN_API_SECRET')) bulunan.push(rel);
        }
      };
      gez('src');
      return bulunan.sort();
    }

    it('liste EKSİKSİZ: anahtarı okuyan her dosya bu nöbetin kapsamında', () => {
      // 2026-09-24 orkestra denetimi: sinyal paneli (1.3 484f267e) girince
      // elle yazılı liste onu görmedi. Liste artık kodla karşılaştırılır.
      expect(anahtarOkuyanlar()).toEqual([...YOLLAR].sort());
    });

    it('her admin kapısı ADMIN_API_SECRET yokluğunda 401 döner', () => {
      for (const rel of YOLLAR) {
        const kod = oku(rel);
        expect(kod).toMatch(/ADMIN_API_SECRET/);
        expect(kod).toMatch(/HttpError\(\s*401\s*,/);
      }
    });

    it('4xx VE 5xx gövdesi ENV ADINI ya da konfig detayını SÖYLEMEZ', () => {
      // Saldırgan, ucun "admin secret beklediğini" cevaptan anlamamalı.
      // İç uyarı `logger`/`console.warn`a bırakılır — o istemciye gitmez.
      // 5xx de sorulur: 1.3 a26bd895 ayar yokken 503 + ayar adı döndürüyordu
      // ve eski regex yalnız 4xx'e baktığı için onu görmüyordu.
      for (const rel of YOLLAR) {
        const kod = oku(rel);
        for (const m of kod.matchAll(/HttpError\(\s*[45]\d\d\s*,\s*(['"`])([\s\S]*?)\1/g)) {
          const mesaj = m[2];
          expect(mesaj).not.toMatch(/ADMIN_API_SECRET|env\b|environment|unset|secret|configur/i);
        }
      }
    });

    it('unset dalı HER KAPIDA sessiz DEĞİL — uyarı bırakır ve genel 401 atar', () => {
      // Sessiz bir kapanma, yanlış yapılandırmayı görünmez kılardı: uç
      // kapalıdır ve kimse sebebini bilmez. Eskiden yalnız YOLLAR[0]
      // sorulurdu; KPI panosunun bu dalı 2026-09-24'e dek sessizdi.
      // Uyarının DOSYADA bir yerde olması yetmez: `if (!anahtar) { … }`
      // bloğunun İÇİNDE olmalı (birleşik `!a || yanlış` dalı burada düşer).
      for (const rel of YOLLAR) {
        const kod = oku(rel);
        const degisken = kod.match(/const\s+(\w+)\s*=\s*process\.env\.ADMIN_API_SECRET/)?.[1];
        expect({ rel, degisken }).toEqual({ rel, degisken: expect.any(String) });
        const blok = kod.match(new RegExp(`if\\s*\\(\\s*!${degisken}\\s*\\)\\s*\\{([\\s\\S]*?)\\}`))?.[1] ?? '';
        expect({ rel, uyari: /console\.warn|logger\.(warn|error)/.test(blok) }).toEqual({ rel, uyari: true });
        expect({ rel, genel401: /HttpError\(\s*401\s*,/.test(blok) }).toEqual({ rel, genel401: true });
      }
    });
  });

  describe('GEREK-1254 — Helmet + x-powered-by', () => {
    it('app.ts helmet kullanır ve x-powered-by kapatır', () => {
      const app = oku('src/app.ts');
      expect(app).toMatch(/import\s+helmet\s+from\s+['"]helmet['"]/);
      expect(app).toMatch(/app\.use\(\s*helmet\(/);
      expect(app).toMatch(/app\.disable\(\s*['"]x-powered-by['"]\s*\)/);
    });

    it('x-powered-by kapatma, helmet mount edilmeden ÖNCE gelir', () => {
      // Sıra bir estetik tercih değil: `disable` sonradan çağrılırsa aradaki
      // istekler başlığı taşır. Konum SEMBOLLE ölçülüyor, satır numarasıyla
      // değil ([[feedback-satir-referansi-curur]]).
      const app = oku('src/app.ts');
      const disable = app.indexOf("app.disable('x-powered-by')");
      const helmetUse = app.search(/app\.use\(\s*helmet\(/);
      expect(disable).toBeGreaterThan(-1);
      expect(helmetUse).toBeGreaterThan(-1);
      expect(disable).toBeLessThan(helmetUse);
    });
  });

  describe('GEREK-1257 — anti-cheat APS sınırı', () => {
    it('APS eşiği kodda DURUYOR ve bir dala bağlı', () => {
      const kod = oku('src/features/lfa/lfa.redis.ts');
      // Eşiğin DEĞERİ bu nöbetin konusu değil (LFA mekanikleri DONUK); konu
      // eşiğin VARLIĞI. Bu yüzden sayı serbest bırakıldı: Reader eşiği
      // değiştirirse nöbet kırılmaz, SİLİNİRSE kırılır.
      //
      // 🪞 VE TAM O AN GELDİ — AMA DESEN YİNE DE KIRILDI (2026-08-31).
      // Reader eşiği 35'ten 140'a çıkardı (4 parmak × tek-parmak tavanı) ve
      // eşik bir SABİTE taşındı (`APS_TAVANI`). Nöbetin NİYETİ doğruydu
      // ("değer serbest") ama DESENİ dardı: `\d+` bir SAYI dayatıyordu.
      // ⇒ Desen isimlendirilmiş sabiti de kabul eder. Bir eşiği sabite almak
      // onu güçlendirmektir, silmek değil
      // ([[feedback_satir_referansi_curur]]: SEMBOLLE çapala, değerle değil).
      expect(kod).toMatch(/currentAps\s*>\s*(\d+|[A-Z][A-Z0-9_]*)/);
    });

    it('eşik aşımı bir işaretlemeye bağlanır — sessizce yutulmaz', () => {
      const kod = oku('src/features/lfa/lfa.redis.ts');
      const i = kod.search(/currentAps\s*>\s*(\d+|[A-Z][A-Z0-9_]*)/);
      expect(i).toBeGreaterThan(-1);
      // Eşiğin hemen ardındaki blokta bir işaretleme/kayıt olmalı; boş bir
      // `if` gövdesi kuralı "var" gösterip hiçbir şey yapmazdı.
      const govde = kod.slice(i, i + 500);
      expect(govde).toMatch(/flag|suspic|cheat|anomal/i);
    });
  });
});
