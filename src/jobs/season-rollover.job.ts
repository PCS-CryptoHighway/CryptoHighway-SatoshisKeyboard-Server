/**
 * FAZ-3 — Season rollover (Highway Pass). SADECE `status` yönetir; `active`
 * bayrağı admin'in dark-launch kararıdır (getActiveSeason çift kapı: status
 * ACTIVE + active true). İdempotent updateMany'ler → tekrar çalıştırma güvenli.
 *
 *  - endsAt geçmiş ACTIVE sezon → ENDED (HXP zaten sezon-scoped, sıfırlama
 *    gerekmez: yeni sezonun UserSeasonProgress'i ayrı satır).
 *  - startsAt gelmiş SCHEDULED sezon (pencere içinde) → ACTIVE.
 *
 * ═══ 🔴 HATA ARTIK YUTULMUYOR (2026-08-17) ════════════════════════════════
 * Bu iş bütün gövdeyi kendi `try/catch`ine alıp hatayı YUTUYORDU
 * (`logger.error` + sessiz dönüş). Bedeli, kataloğun TEK TEKRARLANAN GELİR
 * HATTINDA somuttu:
 *   · DB hatasında iş "koştu" görünürdü → Sezon 1 ACTIVE kalır, Sezon 2 hiç
 *     açılmaz ve HİÇBİR ALARM ÇALMAZ;
 *   · iki `updateMany` ayrı olduğu için ilki geçip ikincisi düşerse HİÇ SEZON
 *     KALMAZ (biri ENDED, diğeri SCHEDULED) → Highway Pass kararır.
 * Sezon 1 zaten bir kez sessizce kapanmıştı (61 ilerleme, 0 premium satış);
 * aynı sınıfın gözetimsiz bir cron'da tekrarı kabul edilemezdi.
 *
 * ⚠ VE ERTELEME GEREKÇEM ÖLÇÜMLE ÇÜRÜDÜ — KAYDA GEÇER: bu düzeltmeyi
 * "devirden sonraya" bırakmıştım, gerekçem *"scheduler çağrıyı `void` ile
 * atıyor, fırlatmak yakalanmamış reddedilme üretebilir"* idi. YANLIŞTI:
 * `scheduler.ts` çağrıyı ZATEN `await` + KENDİ `try/catch`i ile sarıyor
 * (`cron:season.rollover.failed`). Yani süreç riski YOKTU — ve dahası, iki
 * catch üst üste olduğu için o log satırı YAZILMIŞ AMA ULAŞILAMAZDI: sessiz
 * bir ölü kod. Fırlatmak onu CANLANDIRIR.
 *
 * DESEN SEÇİMİ (emsalle, tercihle değil): `subscription-monthly-grant.job`
 * hatayı PER-ÖĞE yakalar — doğrudur, o bir DÖNGÜ işidir ve bir abone düşse
 * diğerleri devam etmelidir. Burası döngü DEĞİL, iki atomik adım; kısmen
 * başarılı bir devir "kısmen doğru" değil, BOZUK bir durumdur ve görünmesi
 * gerekir. Bu yüzden `reward.job` deseni: FIRLAT.
 */

import prisma from '../core/config/db';
import logger from '../core/config/logger';

export async function processSeasonRollover(now: Date = new Date()): Promise<void> {
  const ended = await prisma.seasonDefinition.updateMany({
    where: { status: 'ACTIVE', endsAt: { lte: now } },
    data: { status: 'ENDED' },
  });

  const activated = await prisma.seasonDefinition.updateMany({
    where: { status: 'SCHEDULED', startsAt: { lte: now }, endsAt: { gt: now } },
    data: { status: 'ACTIVE' },
  });

  if (ended.count > 0 || activated.count > 0) {
    logger.info('season.rollover', { ended: ended.count, activated: activated.count });
  }

  // 🔴 KISMİ DEVİR ALARMI — sessiz kalmanın en pahalı hâli.
  // Bir sezon kapandı ama yerine hiçbiri açılmadıysa Highway Pass KARARIR.
  // Bu, hata olmadan da oluşabilir (ardıl sezon seed'lenmemişse) — yani
  // `throw` yetmez, DURUM da denetlenir. İş BAŞARISIZ sayılmaz (kapanış
  // gerçekten oldu ve doğruydu), ama sessiz de geçmez.
  if (ended.count > 0 && activated.count === 0) {
    const ardil = await prisma.seasonDefinition.count({
      where: { status: 'SCHEDULED', startsAt: { gt: now } },
    });
    logger.error('season.rollover.gap', {
      ended: ended.count,
      activated: 0,
      scheduledAhead: ardil,
      why:
        ardil > 0
          ? 'ardıl sezon VAR ama penceresi henüz açılmadı — boşluk süreli'
          : 'ardıl sezon YOK — Highway Pass süresiz karanlık',
    });
  }
}
