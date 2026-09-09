/**
 * VERİTABANI HEDEFİ — host + db adı, KİMLİK BİLGİSİ ASLA basılmadan.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 🔴 NİYE AYRI BİR DOSYA (2026-09-09)
 *
 * `scripts/perf-taban-oku.ts` prod tabanını okurken ekrana bir PAROLA PARÇASI
 * bastı. Fonksiyonun kendi başlığı *"kimlik bilgisi ASLA basılmaz"* diyordu;
 * kod başka şey yapıyordu. Eski desen şuydu:
 *
 *     /@([^/:]+)(?::\d+)?\/([^?\s]+)/
 *
 * Parolada `@` varsa desen İLK `@`'te eşleşir ve `[^/:]+` parolanın kalanını,
 * ikinci `@`'i ve gerçek host'u TEK PARÇA olarak yutar. Yorum kodu taklit
 * etti ([[feedback_yorum_kodu_taklit_eder]]); ve sızıntı ancak GERÇEK bir
 * prod URL'siyle koşulunca göründü — yerel `postgres://…@localhost` ile
 * hiç görünmezdi.
 *
 * ⇒ Artık URL AYRIŞTIRICISI kullanılıyor: `new URL()` userinfo'yu host'tan
 *   YAPISAL olarak ayırır, desen tahmini yapmaz. Ayrıştırma düşerse yedek
 *   yol SON `@`'i alır — userinfo orada biter, parolada kaç `@` olursa olsun.
 *
 * ⚠ HİÇBİR DALDA HAM URL DÖNDÜRÜLMEZ. Bilinmeyen hâl `(bilinmiyor)`dur;
 *   "ölçemedim"i ham veriyle doldurmak sızıntının kendisidir.
 *
 * Fonksiyon SAF ve dışa açık — böylece jest'le sınanabilir. Ağa ya da
 * `process.env`e bağlı kalsaydı, sızıntı kuralı sınanamazdı.
 */

export interface DbHedefi {
  /** Yalnız host adı — kullanıcı adı/parola ASLA. */
  host: string;
  /** Yalnız veritabanı adı. */
  db: string;
  /** Hedef bu makinedeki test veritabanı mı. */
  yerel: boolean;
}

const BILINMIYOR = '(bilinmiyor)';

export function dbHedefi(ham: string): DbHedefi {
  let host = BILINMIYOR;
  let db = BILINMIYOR;

  // 🔴 `new URL()` BAŞARISI YETMEZ — HOSTNAME'İ OLMALI (mutasyon öğretti).
  // `new URL('kullanici:parola@sunucu/db')` FIRLATMAZ: `kullanici:` bir ŞEMA
  // sanılır, `hostname` BOŞ kalır ve `pathname` tüm kimlik bilgisini taşır
  // (`parola@sunucu/db`). Yani "ayrıştırma başarılı" dalı, sızıntının EN
  // KISA yoluydu. Aracın başarısı ile doğruluğu aynı şey değildir
  // ([[feedback_vakum_basari]]).
  // ⇒ Ayrıştırma ancak GERÇEK bir hostname verdiyse kabul edilir; aksi
  //   hâlde yedek yola düşülür.
  let cozuldu = false;
  try {
    const u = new URL(ham);
    if (u.hostname) {
      host = u.hostname;
      db = u.pathname.replace(/^\//, '') || BILINMIYOR;
      cozuldu = true;
    }
  } catch {
    // yedek yola düşülür
  }

  if (!cozuldu) {
    // Yedek yol: userinfo SON `@`'te biter — parolada `@` olsa bile doğru.
    const son = ham.lastIndexOf('@');
    if (son >= 0) {
      const kuyruk = ham.slice(son + 1);
      const m = /^([^/:?\s]+)(?::\d+)?\/([^?\s]*)/.exec(kuyruk);
      if (m) {
        host = m[1];
        db = (m[2] || '').split('?')[0] || BILINMIYOR;
      }
    }
  }

  return { host, db, yerel: host === 'localhost' || host === '127.0.0.1' };
}
