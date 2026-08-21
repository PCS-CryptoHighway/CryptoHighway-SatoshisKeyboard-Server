import { Request, Response } from 'express';
import {
  checkActiveMissionWorker,
  checkDb,
  checkFirebaseAdmin,
  checkLiquidationWatcher,
  checkMailTransport,
  checkRedis,
  checkSeasonChain,
} from './health.servise';
import { getStorefrontAudit } from '../purchase/storefront-guard';
import { checkAppleReadiness } from './health.servise';

export async function health(_req: Request, res: Response) {
  const [db, firebase, redis, activeMissionWorker, liquidationWatcher, mail, season] =
    await Promise.all([
      checkDb(),
      checkFirebaseAdmin(),
      checkRedis(),
      checkActiveMissionWorker(),
      checkLiquidationWatcher(),
      checkMailTransport(),
      checkSeasonChain(),
    ]);

  // Apple hazırlığı SENKRON (yalnız dosya/env okur) — Promise.all'a girmez.
  const apple = checkAppleReadiness();

  // Core dependencies must all be ok. Worker liveness is reported but at
  // least ONE liquidation path (worker OR watcher) must be alive — otherwise
  // margin-exhausted positions would not auto-close.
  const coreOk = db.ok && firebase.ok && redis.ok;
  const liquidationOk = activeMissionWorker.ok || liquidationWatcher.ok;
  const allOk = coreOk && liquidationOk;
  // PARA YOLU KALKANI (T0-4): vitrin ihlali durumu 'degraded'e düşürür ama
  // HTTP 200 KALIR — bozuk bir paket API'yi "down" gösteremez (deploy health
  // kapısı ve LB probe'ları 200'e bakar); ihlal ayrıntısı gövdededir.
  // 🔴 "CLEAN" İLE "HİÇ BAKMADIM" AYRIMI (2026-08-17, sezon devrine 48 saat kala).
  //
  // Buradaki ifade `getStorefrontAudit()?.violations.length ?? 0` idi ve
  // `current === null` (denetim HİÇ KOŞMAMIŞ) durumunda **0** dönüyordu →
  // `/health` "clean" diyordu. Yani kalkan boot'ta düşse ya da henüz koşmamış
  // olsa bile vitrin "temiz" raporlanıyordu.
  //
  // Bu, bu oturumda defalarca yakalanan sınıfın kendisi: İDDİASINI
  // DOĞRULAMAYAN KAPI. Ve en kötü anda ısırırdı — sezon devri gecesi
  // `/health` "clean" derken kalkan aslında hiç bakmamış olabilirdi.
  //
  // Artık ÜÇ hâl ayrı: `clean` (koştu, ihlal yok) · `violations` (koştu,
  // ihlal var) · `unknown` (HİÇ KOŞMADI). `unknown` da `degraded` sayılır —
  // bilinmeyeni "temiz" saymak bu sistemde en pahalı hatadır; aynı ders
  // `bot.identity.ts`te de yazılı ("hata durumunda BOŞ KÜME DÖNMEZ ... boş
  // küme 'bot yok' demektir ve ödül yolları botları insan sayar").
  // HTTP 200 KALIR: LB probe'ları ve deploy kapısı 200'e bakar.
  // ═══ POSTA YOLU (2026-08-19) — HTTP 200 KALIR, ama `status` DÜŞER ═══
  //
  // Neden `coreOk`a KATILMIYOR: posta çöktüğünde API'nin kendisi sağlıklıdır
  // (oyun oynanır, işlem yapılır) ve `deploy.sh` `curl -sf` ile 200'e bakar —
  // 503 döndürmek her deploy'u rollback'e sokardı. Ama `status: degraded`
  // OLMAK ZORUNDA: bu yol öldüğünde HİÇ KİMSE OYUNA KAYDOLAMAZ
  // (`auth.controller` aynı transporter'ı kullanıyor) ve bu 2026-08-19'da
  // TAM OLARAK YAŞANDI — sessizce, günlerce, hiçbir kapı sormadan.
  //
  // `unknown` de `degraded` sayılır: bilinmeyeni temiz saymak bu depoda en
  // pahalı hata (`storefront` aynı dersle üç hâle ayrılmıştı).
  const mailOk = mail.status === 'ok';
  // Sezon zinciri de `mail` ile AYNI sözleşmeye tabi: HTTP 200 kalır (API
  // sağlıklı, oyun oynanır) ama `status` DÜŞER — çünkü zincir koptuğunda
  // Highway Pass, kataloğun TEK tekrarlanan gelir hattı, kararır ve bu
  // 2026-07'de bir kez SESSİZCE yaşandı. `unknown` da degraded sayılır.
  // `planned` de SAĞLIKLI sayılır: sistemde bir kusur yok, eksik olan bir
  // SEED ve devre daha ufuk kadar var. Bulgu `season` bloğunda GÖRÜNÜR
  // kalır — üst `status`u kırmızıya boyamaz. (2026-08-20)
  const seasonOk = season.status === 'ok' || season.status === 'planned';
  const audit = getStorefrontAudit();
  const storefrontViolations = audit?.violations.length ?? 0;
  const storefrontRan = audit !== null;
  // Apple hazırlığı `mail`/`season` ile AYNI sözleşmede: HTTP 200 kalır,
  // `status` düşer. Rollback bir env değişkenini onarmaz — görünür kılmak
  // doğru davranıştır (health-verdict'in VERİ/ALTYAPI ayrımı).
  const appleOk = apple.ok;
  const status = allOk
    ? (storefrontViolations > 0 || !storefrontRan || !mailOk || !seasonOk || !appleOk ? 'degraded' : 'ok')
    : coreOk ? 'degraded' : 'error';

  res.status(allOk ? 200 : 503).json({
    status,
    db: db.status,
    firebase: firebase.status,
    redis: redis.status,
    workers: {
      activeMission: activeMissionWorker.status,
      liquidationWatcher: liquidationWatcher.status,
    },
    storefront: !storefrontRan
      ? { status: 'unknown', why: 'denetim henüz koşmadı ya da düştü' }
      : storefrontViolations > 0
        ? { status: 'violations', count: storefrontViolations }
        // `ranAt` KANITTIR: "clean" diyen bir yanıtın NE ZAMAN ölçüldüğü
        // görünmezse, bayat bir sonuç taze sanılır. Devir gecesi bu fark eder.
        : { status: 'clean', ranAt: audit!.ranAt.toISOString() },
    // `code` ayrı basılır: EAUTH (kimlik geçersiz) ile ECONNECTION (ağ)
    // apayrı müdahale ister; "error" demek nöbeti yarım bırakırdı.
    mail: mail.status === 'ok'
      ? { status: 'ok', ranAt: mail.ranAt }
      : mail.status === 'unknown'
        ? { status: 'unknown', why: 'denetim henüz koşmadı — bir sonraki çağrıda taze olur' }
        : { status: 'error', code: mail.code, ranAt: mail.ranAt },
    // `first` ayrı basılır: "issues: 3" müdahale ettirmez, NE olduğunu
    // söylemek ettirir (mail probundaki `code` ile aynı gerekçe).
    season: season.status === 'ok'
      ? { status: 'ok', ranAt: season.ranAt }
      : season.status === 'unknown'
        ? { status: 'unknown', why: 'denetim henüz koşmadı — bir sonraki çağrıda taze olur' }
        // `planned` GÖRÜNÜR kalır — yalnız üst `status`u degraded YAPMAZ.
        // Gizlemek ile önceliklendirmek farklı şeylerdir.
        : { status: season.status, count: season.count, first: season.first, ranAt: season.ranAt },
    // `eksikler` ADIYLA basılır: "issues" demek müdahale ettirmez, NEYİN
    // eksik olduğunu söylemek ettirir (mail `code`u ve season `first`i ile
    // aynı gerekçe). Bu ayak İLK ÖDEYEN MÜŞTERİDEN ÖNCE cevap versin diye var.
    apple: apple.status === 'ok'
      ? { status: 'ok', env: apple.env, ranAt: apple.ranAt }
      : apple.status === 'unknown'
        ? { status: 'unknown', why: 'hazırlık okunamadı' }
        // `sandbox` GÖRÜNÜR kalır — üst `status`u degraded YAPMAZ (bugün
        // kusur yok) ama "ok" diye de okunmaz. Yayın günü tek bakışta
        // görülmesi gereken şey budur.
        : apple.status === 'sandbox'
          ? { status: 'sandbox', env: apple.env, not: apple.not, ranAt: apple.ranAt }
          : { status: 'issues', env: apple.env, eksikler: apple.eksikler, ranAt: apple.ranAt },
    timestamp: new Date().toISOString(),
  });
}
