/**
 * SÜREÇ EMNİYET AĞI — yakalanmayan reddi SUNUCUYU ÖLDÜREMEZ (2026-08-27)
 *
 * ═══ 🔴 ÖLÇÜLEN AÇIK ════════════════════════════════════════════════════
 * `src/`de `unhandledRejection`/`uncaughtException` yakalayıcısı **YOKTU**
 * (ölçüldü: 0 isabet) ve prod **Node 20** koşuyor. Node 15'ten beri varsayılan
 * `--unhandled-rejections=throw`: yakalanmayan tek bir reddi **süreci
 * SONLANDIRIR**.
 *
 * Ve bu depoda **61 ateşle-unut çağrı** var (`void tickTme(...)`,
 * `void sendNotificationEvent({...})`, `void ziyaretciGunOzeti(...)` …).
 * Dördü tek tek ölçüldü ve kendi `try/catch`leri VAR — ama 61'in hepsi için
 * garanti yok ve yeni biri her gün eklenebilir.
 *
 * ⇒ Sonuç bugünkü hâliyle: bir ARKA PLAN telemetri yazımının anlık hatası
 * canlı süreci düşürür; pm2 yeniden başlatır, ama o an açık olan **bütün
 * WebSocket bağlantıları kopar** ve uçuştaki istekler kaybolur. Fiyat akışı,
 * LFA oturumları, sohbet — hepsi. Bu bir SESSİZ KAYIPTIR: kimse "telemetri
 * yüzünden düştük" demez, yalnız `restart_time` bir artar.
 *
 * ═══ NEDEN YUTMAK DEĞİL, TUTMAK ═════════════════════════════════════════
 * ⚠ Bu bir maskeleme DEĞİLDİR ve öyle olmamalı ([[feedback_vakum_basari]]):
 * yakalanan her şey **tam gerekçesi ve yığın iziyle** `logger.error`a yazılır.
 * Susturulan tek şey ÖLÜM; olay görünür kalır.
 *
 * ⚠ VE `uncaughtException` FARKLI MUAMELE GÖRÜR: bir söz reddi genelde
 * yerel bir işin başarısızlığıdır (telemetri, bildirim) — süreç sağlıklıdır.
 * Yakalanmamış bir SENKRON istisna ise sürecin durumunu belirsiz bırakır;
 * orada doğru davranış loglayıp DÜZGÜNCE ÇIKMAKTIR ki pm2 temiz bir süreçle
 * yeniden başlatsın. İkisini aynı saymak, ya sunucuyu gereksiz öldürür ya
 * bozuk bir süreci ayakta tutar.
 */
import logger from '../config/logger';

/** Test edilebilirlik için enjekte edilebilir kapılar. */
export interface EmniyetKapilari {
  on: (olay: string, dinleyici: (...args: unknown[]) => void) => void;
  cik: (kod: number) => void;
  hata: (mesaj: string, meta: Record<string, unknown>) => void;
}

const varsayilanKapilar: EmniyetKapilari = {
  on: (olay, dinleyici) => process.on(olay as 'unhandledRejection', dinleyici),
  cik: kod => process.exit(kod),
  hata: (mesaj, meta) => logger.error(mesaj, meta),
};

/** Hata nesnesini loglanabilir hâle getirir — `String(err)` yığını YUTAR. */
export function hataOzeti(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return { ad: err.name, mesaj: err.message, yigin: err.stack };
  }
  return { ad: typeof err, mesaj: String(err) };
}

export function emniyetAginiKur(kapilar: EmniyetKapilari = varsayilanKapilar): void {
  kapilar.on('unhandledRejection', (...args: unknown[]) => {
    // ⚠ SÜREÇ ÖLMEZ: bir arka plan işinin reddi canlı bağlantıları düşüremez.
    kapilar.hata('process.unhandledRejection', {
      ...hataOzeti(args[0]),
      not: 'Süreç AYAKTA tutuldu — arka plan reddi canlı bağlantıları düşüremez.',
    });
  });

  kapilar.on('uncaughtException', (...args: unknown[]) => {
    // ⚠ BURADA ÇIKILIR: senkron istisna sürecin durumunu BELİRSİZ bırakır.
    // Bozuk bir süreci ayakta tutmak, düşmesinden kötüdür — pm2 temiz bir
    // süreçle yeniden başlatır.
    kapilar.hata('process.uncaughtException', {
      ...hataOzeti(args[0]),
      not: 'Süreç DÜZGÜNCE kapatılıyor — durum belirsiz.',
    });
    kapilar.cik(1);
  });
}
