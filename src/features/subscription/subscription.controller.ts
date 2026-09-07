import crypto from 'crypto';
import logger from '../../core/config/logger';
import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  getSubscriptionView,
  getUserSubscriptions,
  processAppleWebhook,
  processGoogleWebhook,
} from './subscription.service';

/**
 * Kullanıcının aktif aboneliğini getirir
 */
export const getActiveSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    // 🔴 PK-ekonomi-05 (2026-09-07): eskiden `getUserActiveSubscription`
    // çağrılıyordu ve billing-grace penceresindeki ödeyen oyuncu için NULL
    // dönüyordu ⇒ uygulama "aboneliğin yok" çiziyordu, oysa rol kapısı ona
    // hakkını vermeye devam ediyordu. İki defter, iki gerçek.
    // `data` ESKİ İSTEMCİLER İÇİN BOZULMADI (grace'te artık dolu — ve bu
    // doğrudur, hakkı sürüyor); yeni istemci `state` okuyup grace şeridini
    // gösterir: 'active' | 'inGrace' | 'none'.
    const { state, subscription } = await getSubscriptionView(req.user!.uid);
    res.status(200).json({ data: subscription, state });
  } catch (error) {
    next(error);
  }
};

/**
 * Kullanıcının tüm aboneliklerini getirir
 */
export const getUserSubscriptionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subscriptions = await getUserSubscriptions(req.user!.uid);
    res.status(200).json({ data: subscriptions });
  } catch (error) {
    next(error);
  }
};

/**
 * Apple webhook handler
 */
export const handleAppleWebhookHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await processAppleWebhook(req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * Google webhook handler
 */
/**
 * Sabit-zamanlı dize karşılaştırması. `!==` erken çıkar ve karakter karakter
 * sızdırır; paylaşılan sırlarda doğru ilkel budur.
 *
 * ⚠ `timingSafeEqual` farklı uzunlukta FIRLATIR — bu yüzden uzunluk önce
 * karşılaştırılır. Uzunluk farkının kendisi de bir sızıntıdır ama sırrı
 * karakter karakter türetmeye yetmez.
 */
const sabitZamanliEsit = (a: string, b: string): boolean => {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
};

export const handleGoogleWebhookHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    // GÜVENLİK (audit HIGH): Pub/Sub push kaynak doğrulaması YOKTU → sahte gövdeyle abonelik
    // state manipülasyonu mümkündü. Shared-secret gate (FAIL-CLOSED: secret yoksa/eşleşmezse
    // işlenmez, 200 ack ile retry önlenir). Pub/Sub push URL'sine ?token=<GOOGLE_PUBSUB_SECRET>.
    //
    // ═══ G-4 (2026-08-30) — ÜÇ AYRI KUSUR, ÜÇÜ DE BURADA ════════════════
    //
    // 🔴 (a) SESSİZ DÜŞÜŞ GÖRÜNMEZDİ. Sır tanımlı değilse ya da eşleşmezse
    //     bu dal `200 { ok: true }` döndürüyor ve **hiçbir iz bırakmıyordu**.
    //     Pub/Sub 2xx'i ACK sayar ⇒ bildirim BİR DAHA GÖNDERİLMEZ. Prod'da
    //     `GOOGLE_PUBSUB_SECRET` **tanımlı değil** (ölçüldü, salt-okur) ⇒
    //     bugün her Google bildirimi sessizce yutuluyor. Android parkta
    //     olduğu için kayıp YOK; ama Android açıldığı gün abonelik
    //     yenileme/iade olayları **görünmeden** kaybolurdu — K-7'nin birebir
    //     aynı sınıfı. ⇒ İki sebep AYRI ADLA loglanır: yapılandırma eksiği
    //     ile reddedilen çağıran aynı şey DEĞİLDİR.
    //
    // 🔴 (b) KARŞILAŞTIRMA SABİT-ZAMANLI DEĞİLDİ (`!==`). Paylaşılan bir sır
    //     için doğru ilkel `timingSafeEqual`dır; uzunluk farkı da sızıntıdır,
    //     o yüzden önce uzunluk eşitliği kontrol edilir (fonksiyon farklı
    //     uzunlukta FIRLATIR).
    //
    // ⚠ (c) SIR QUERY-STRING'DE TAŞINIYOR ⇒ access-log'a, proxy log'una ve
    //     referrer zincirine düşer. Başlık yolu (`x-pubsub-token`) ZATEN
    //     destekleniyor ve artık ÖNCE o okunuyor. Query desteği KALDIRILMADI:
    //     Pub/Sub push URL'si bugün öyle yapılandırılmış olabilir ve tek
    //     taraflı kesmek canlı bir hattı sessizce koparırdı. Geçiş, Android
    //     açılışının yanına yazılı bir adım (READER_RUNBOOK).
    const expectedToken = process.env.GOOGLE_PUBSUB_SECRET;
    const providedToken = req.get('x-pubsub-token') || (req.query.token as string) || '';

    if (!expectedToken) {
      logger.error('google.webhook.secret_unset', {
        not: 'GOOGLE_PUBSUB_SECRET tanımlı değil — TÜM Google bildirimleri işlenmeden ACK ediliyor',
      });
      res.status(200).json({ ok: true });
      return;
    }
    if (!sabitZamanliEsit(providedToken, expectedToken)) {
      logger.warn('google.webhook.token_mismatch', {
        // ⚠ Ne beklenen ne verilen sır loglanır — yalnız ŞEKİL.
        verilenUzunluk: providedToken.length,
        kaynak: req.get('x-pubsub-token') ? 'header' : req.query.token ? 'query' : 'yok',
      });
      res.status(200).json({ ok: true });
      return;
    }
    const result = await processGoogleWebhook(req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
