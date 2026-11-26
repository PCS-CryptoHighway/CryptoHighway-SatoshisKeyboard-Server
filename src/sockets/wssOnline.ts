import { WebSocketServer, WebSocket } from 'ws';
import prisma from '../core/config/db';
import { EquityBirlestirici, type EquityKaresi, type EquityTuru } from './equityBirlestir';
import logger from '../core/config/logger';
import { wsNabziKur } from './wsNabiz';
import { parse } from 'url';
import admin from '../core/config/firebase';
import { publisher, PubSubEvent, subscriber } from '../core/config/redis';
import { CLASH_CHANNEL, type ClashDurtu } from '../features/clash/clash.socket';
import { SK_WALLET_CHANNEL, type SkCuzdanDurtusu } from '../features/sk-cuzdan/cuzdan.socket';
import { handleChatSend, handleChatHistory, chatKovaTemizle } from '../features/chat/chat.socket';
import { ActiveMission, ActiveMissionCloseReason } from '@prisma/client';
import { closeActiveMission } from '../features/leverage/activeMission/activeMission.service';
import { NOTIFICATION_CHANNEL } from '../workers/notification-event.worker';
import { handleLFAAction, resendPendingDrop } from '../features/lfa/lfa.socket';
import { formatHugeNumber } from '../features/lfa/lfa.service';
import { getLFAState, initLFAState } from '../features/lfa/lfa.redis';
import { ensureDailySync } from '../features/mission/mission.progress.service';
import { dmKey, partiUyesiMi } from '../features/chat/chat.service';

/**
 * Abonelik yükünden kanal ANAHTARLARINI çözer.
 *
 * · `channels` — ham anahtar (`world` · `party:<id>`). DM için KULLANILMAZ.
 * · `dmPeers`  — karşı tarafın kimliği; anahtarı SUNUCU kurar (`dmKey`).
 *
 * ⚠ Ham `dm:` anahtarı gelirse SESSİZCE KABUL EDİLMEZ: sıralaması yanlış
 * olabilir ve o abonelik hiçbir mesaj almaz — yani "abone oldum" diyen ama
 * sessiz kalan bir kanal doğardı ([[feedback_vakum_basari]]).
 */
async function kanalListesiCoz(payload: unknown, userId: string): Promise<string[]> {
  const p = payload as { channels?: unknown; dmPeers?: unknown };
  const cikti: string[] = [];
  if (Array.isArray(p?.channels)) {
    for (const x of p.channels) {
      if (typeof x !== 'string') continue;
      if (x.startsWith('dm:')) continue; // DM ham anahtarla abone OLUNMAZ
      // 🔴 K-11 · PARTİ ABONELİĞİ ÜYELİK İSTER (2026-08-29).
      //
      // Eski hâl istemcinin yazdığı HER dizeyi kabul ediyordu. DM yolu
      // kapatılmıştı ama `party:<roomId>` açık kalmıştı: bir `roomId` öğrenen
      // saldırgan o partinin CANLI mesajlarını dinleyebiliyordu. Okuma
      // geçmişi ayrı bir kapıyla korunuyor (`listMessages`), ama CANLI akış
      // bu kapıdan geçiyor — ikisi ayrı yollardır ve ikisi de denetlenmeli.
      if (x.startsWith('party:')) {
        const roomId = x.slice('party:'.length);
        if (!roomId || !(await partiUyesiMi(userId, roomId))) {
          logger.warn('chat.subscribe.party.reddedildi', { userId, kanal: x });
          continue;
        }
      }
      cikti.push(x);
    }
  }
  if (Array.isArray(p?.dmPeers)) {
    for (const x of p.dmPeers) {
      if (typeof x === 'string' && x && x !== userId) cikti.push(dmKey(userId, x));
    }
  }
  return cikti;
}


import { wsBagliSorgusunuKur } from './wsBaglilar';
import { butceliFiyatAnlikKaresi } from './fiyatAnlik';
import { eskiIstemciUa } from '../features/marketplace/eski-istemci';
const POSITION_CHANGE_CHANNEL = 'activeMissions:change';
const PCS_UPDATE_CHANNEL = 'pcs:update';
const EQUITY_UPDATE_CHANNEL = 'equity:update';
const MARKET_PRICE_UPDATE_CHANNEL = 'market:price_update';
// 🥇 Sıralama canlı yayını — kanal adı PAYLAŞILAN sabitten gelir; iki yere
// ayrı yazmak, birini değiştirip diğerini unutmak demektir ve o gün yayın
// SESSİZCE hiçbir yere gitmez.
import { LEADERBOARD_UPDATE_CHANNEL, LEADERBOARD_WS_TOPIC } from '../features/leaderboard/leaderboard.channel';
import { SIGNAL_UPDATE_CHANNEL, sinyalKaresi } from '../features/mission/signal.channel';
import { SK_WS_KARE_TURU, SK_WS_KONUSU, SK_YAYIN_KANALI, SK_SOKET_ODA_SINIRI, skKaresiAlicisiMi, skOdaGecerliMi, type SkYonlendirme } from '../features/sk/sk.yayin'; // M3 · S4-A · M4 S5-0 odalar
import { SK_PIYASA_KANALI } from '../features/sk-piyasa/piyasa.channel'; // M3 · S4-C (birleşim)
const LIVE_EVENT_LEADERBOARD_CHANNEL = 'liveEvent:leaderboard'; // FAZ-4 canlı fanout

interface ClientInfo {
  ws: AuthedSocket;
  userId: string;
}
const clients = new Map<string, ClientInfo>();
// #420 · auth'u geçmiş, `sAdd` yapmış ama `clients`'a HENÜZ kaydolmamış (bağlantı
// await'lerinde bekleyen) soket sayısı, uid başına. Aynı uid'nin bir soketi kapanırken
// `clients.get` bekleyen öteki soketi göremez; o soket kümeye zaten eklenmiştir ve
// `sRem` onu düşürürdü. Küme üyeliği yalnız uid'nin NE kayıtlı NE bekleyen soketi
// kalmadığında silinir.
// ⚠ Süreç-yerel: tek WS süreci varsayımı (`cevrimiciKumesiniSifirla` açılışta kümeyi
// siler, `clients`/`sessionReplaced` da süreç-yerel). İkinci WS süreci eklenirse bu
// sayaç, açılış sıfırlaması ve değiştirme yolu BİRLİKTE Redis'e taşınmalıdır.
const bekleyenBaglantilar = new Map<string, number>();
function bekleyenEkle(uid: string): void {
  bekleyenBaglantilar.set(uid, (bekleyenBaglantilar.get(uid) ?? 0) + 1);
}
function bekleyenCikar(uid: string): void {
  const n = (bekleyenBaglantilar.get(uid) ?? 0) - 1;
  if (n > 0) bekleyenBaglantilar.set(uid, n);
  else bekleyenBaglantilar.delete(uid);
}
/** uid'nin bağlantı await'lerinde bekleyen (kaydolmamış) başka soketi var mı? */
function bekleyenVarMi(uid: string): boolean {
  return (bekleyenBaglantilar.get(uid) ?? 0) > 0;
}
// X165: SK_1 gözcüsü equity yayınını yalnız bağlı kullanıcıya yapar (`wsBaglilar`).
wsBagliSorgusunuKur(uid => clients.get(uid)?.ws.readyState === WebSocket.OPEN);
// X165-S2 (KARAR 153 K2 + Ek): equityUpdate kapıda tek toplam. Açık türler
// `[userId, rulesVersion, status]` indeksinden okunur.
export const equityTurSorgusu = async (userId: string): Promise<Set<EquityTuru>> => {
  const satirlar = await prisma.activeMission.findMany({
    where: { userId, status: 'OPEN' },
    select: { rulesVersion: true },
    distinct: ['rulesVersion'],
  });
  return new Set(satirlar.map(r => (r.rulesVersion === 'SK_1' ? 'SK_1' : 'CH_13')));
};
const equityBirlestirici = new EquityBirlestirici(
  equityTurSorgusu,
  (uid, payload) => {
    logger.debug(`WS sending equityUpdate to ${uid}`);
    sendToClient(uid, { type: 'equityUpdate', payload });
  },
  (uid, e) => logger.error(`WS equity tür sorgusu hatası ${uid}: ${String(e)}`),
);
const dirtyDebounceTimers = new Map<string, NodeJS.Timeout>();

const REDIS_ONLINE_SET = 'ws:online_users';
const REDIS_WATCH_PREFIX = 'ws:watch:';

interface AuthedSocket extends WebSocket {
  uid?: string;
  /** #199 · nabız: son turdan beri pong/mesaj geldi mi (`wsNabiz.ts`). */
  isAlive?: boolean;
  tokenExp?: number;
  // 🥇 `leaderboard` EKLENDİ (2026-08-31) — ve derleyici bunu ZORUNLU kıldı:
  // union'a yazmadan yayın gönderemedim. Tam da bu kümenin var oluş sebebi
  // (aşağıdaki yorum: "beş sistem kanalının yazım hatası derleme zamanında
  // yakalanır"). Sıralama artık altıncı sistem kanalı.
  subscriptions?: Set<'presence' | 'pcs' | 'activeMissions' | 'notifications' | 'liveEvents' | 'leaderboard' | typeof SK_WS_KONUSU>; // M3 · S4-A: + 'sk'
  /**
   * SOHBET KANALLARI — `subscriptions`tan AYRI ve bu kasıtlı.
   *
   * O küme sabit bir union (5 sistem kanalı, derleyici çiviliyor). Chat
   * kanalları ise DİNAMİK (`party:<roomId>` · `dm:a|b`) ve sayıları
   * oyuncuyla birlikte artar. İkisini aynı kümede tutmak, derleyicinin
   * koruduğu sabit listeyi `string`e düşürürdü — yani beş sistem kanalının
   * yazım hatası derleme zamanında yakalanmaz olurdu.
   */
  chatChannels?: Set<string>;
  /**
   * M4 · S5-0 — SK MAÇ ODALARI (`sk:match:<id>`), `chatChannels` ile aynı
   * gerekçeyle sabit `subscriptions` kümesinden AYRI: dinamik ve sayısı
   * maçla değişir. Yalnız `sk` konusuna abone sokette anlamlıdır;
   * `sk` konusundan çıkan soketin odaları da boşalır.
   */
  skRooms?: Set<string>;
  watchPositions?: Set<string>;
  /** Süresi dolmak üzere olan token için "haber ver" zamanlayıcısı. */
  authUyariTimer?: NodeJS.Timeout | null;
  /** Grace bitince yetkiyi UYGULAYAN zamanlayıcı. */
  authKapatmaTimer?: NodeJS.Timeout | null;
  /** Mesaj hız sınırı kovaları (bkz. WS MESAJ HIZ SINIRI). */
  mesajKovalari?: { kontrol: TokenKovasi; lfa: TokenKovasi };
}

// ═══════════════════════════════════════════════════════════════════════════
// WS YETKİ SÜRESİ — ZAMANLAYICI İPTALİ + KOŞULLU KAPATMA (2026-08-23)
//
// ═══ ÜÇ AYRI KUSUR VARDI ═══════════════════════════════════════════════════
//
// 1. 🔴 ESKİ ZAMANLAYICI HİÇ İPTAL EDİLMİYORDU. `setAuthExpiryTimer` handle'ı
//    hiçbir yere yazmıyordu, dolayısıyla `refreshAuth` YENİ bir zamanlayıcı
//    kurarken ESKİSİ ayakta kalıyordu. Eski zamanlayıcı eski `exp` anında
//    `reauthRequired` gönderip 15 sn sonra soketi kapatıyordu — token
//    yenilenmiş olsa bile. Firebase ID token ömrü 1 saat olduğuna göre bu,
//    HER SAAT bir zorunlu kopma demekti; iOS `reauthRequired`i alıp
//    `refreshAuth` yolluyor (RealTimeService.swift, `case "reauthRequired"`),
//    yani düzgün davranan istemci tam da düzgün davrandığı için kopuyordu.
//
// 2. 🔴 KAPATMA KOŞULSUZDU. İç zamanlayıcı yalnız `readyState === OPEN`
//    soruyor, "token HÂLÂ süresi dolmuş mu" SORMUYORDU. Yani grace penceresi
//    içinde gelen geçerli bir yenileme bile soketi kurtaramıyordu.
//
// 3. 🔴 UYGULAMA, BİLDİRİMİN `try`I İÇİNDEYDİ. `ws.send(...)` fırlatsaydı
//    kapatmayı KURAN `setTimeout` HİÇ ÇALIŞMAZDI ve süresi dolmuş token'lı
//    soket SONSUZA DEK açık kalırdı. Deponun yazılı dersi: bir `catch`in VAR
//    OLMASI doğru aralığı sardığı anlamına gelmez. Artık kapatma ÖNCE
//    kurulur, bildirim SONRA denenir — bildirim başarısız olsa da yetki
//    uygulanır.
//
// ⚠ "Bugün kimseyi ilgilendirmiyor" bir kapanma sebebi değildir: `exp`
//    okunamazsa (bugün Firebase her zaman verir) eski kod SESSİZCE hiç
//    zamanlayıcı kurmuyordu — yani süresiz oturum. Artık o hâl FAIL-CLOSED.
// ═══════════════════════════════════════════════════════════════════════════
const AUTH_SKEW_MS = 10_000; // 10sn tolerans — bu kadar kala haber verilir
const AUTH_GRACE_MS = 15_000; // yenileme için tanınan süre

/** Bir soketin bekleyen yetki zamanlayıcılarını söker. İPTAL EDİLEBİLİR OLMAK
 *  bu kalemin bütün konusudur — `close` ve `refreshAuth` ikisi de çağırır. */
function clearAuthExpiryTimers(ws: AuthedSocket) {
  if (ws.authUyariTimer) clearTimeout(ws.authUyariTimer);
  if (ws.authKapatmaTimer) clearTimeout(ws.authKapatmaTimer);
  ws.authUyariTimer = null;
  ws.authKapatmaTimer = null;
}

function setAuthExpiryTimer(ws: AuthedSocket) {
  // Yeni zamanlayıcı kurmadan ÖNCE eskisi mutlaka sökülür.
  clearAuthExpiryTimers(ws);

  // FAIL-CLOSED: süresi bilinmeyen token süresiz oturum ANLAMINA GELMEZ.
  if (typeof ws.tokenExp !== 'number' || !Number.isFinite(ws.tokenExp)) {
    logger.warn('WS auth: token exp okunamadı — bağlantı kapatılıyor');
    try {
      ws.close(4001, 'Auth expired');
    } catch {
      // Soket zaten kapanıyorsa yapacak iş yok; amaç ZATEN kapatmaktı.
    }
    return;
  }

  const wait = Math.max(0, ws.tokenExp - Date.now() - AUTH_SKEW_MS);
  ws.authUyariTimer = setTimeout(() => {
    ws.authUyariTimer = null;

    // 🔴 UYGULAMA ÖNCE KURULUR. `ws.send` fırlatsa bile yetki uygulanır.
    ws.authKapatmaTimer = setTimeout(() => {
      ws.authKapatmaTimer = null;
      if (ws.readyState !== WebSocket.OPEN) return;
      // KOŞULLU: grace içinde geçerli bir yenileme geldiyse `tokenExp` ileri
      // taşınmıştır — o soket cezalandırılmaz.
      if (typeof ws.tokenExp === 'number' && ws.tokenExp - Date.now() > AUTH_SKEW_MS) return;
      try {
        ws.close(4001, 'Auth expired');
      } catch {
        // Soket zaten kapanıyorsa yapacak iş yok; amaç ZATEN kapatmaktı.
      }
    }, AUTH_GRACE_MS);
    ws.authKapatmaTimer.unref?.();

    // istemciye haber ver, yenilemezse yukarıdaki zamanlayıcı kapatır
    try {
      ws.send(JSON.stringify({ type: 'reauthRequired' }));
    } catch {
      // Bildirim BEST-EFFORT'tur. Kapatma zamanlayıcısı YUKARIDA çoktan
      // kuruldu — bu yüzden buradaki başarısızlık yetkiyi askıya ALMAZ.
    }
  }, wait);
  ws.authUyariTimer.unref?.();
}

// ═══════════════════════════════════════════════════════════════════════════
// WS MESAJ HIZ SINIRI — bağlantı başına iki jeton kovası (2026-08-23)
//
// ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
// ENVANTER (ölçüldü): HTTP tarafında ÜÇ katman var —
//   • `networkShieldLimiter`     IP anahtarlı, 1200/dk
//   • `authenticatedUserLimiter` uid anahtarlı, 300/dk
//   • `ingestLimiter` / `uiLogDeviceLimiter` / kayıt hunisi sınırları
// WS tarafında ise `handleClientMessage` HİÇBİR sınırdan geçmiyordu. Aynı
// kullanıcı HTTP'de dakikada 300 istekle sınırlıyken, TEK bir soket üzerinden
// sınırsız `subscribe` (Redis DEL+SADD), `updateWatch` (Redis DEL+SADD),
// `refreshAuth` (her mesajda Firebase'e AĞ ÇAĞRISI) ve `manualCloseRequest`
// (her mesajda DB yazımı) ürettirebiliyordu.
//
// ═══ NEDEN JETON KOVASI, NEDEN HTTP'DEKİ SABİT PENCERE DEĞİL ═══════════════
// `express-rate-limit` SABİT PENCERE sayar. Mobilde ağ birkaç saniye takılıp
// sonra boşaldığında istemcinin biriken tap'leri TEK SEFERDE düşer; sabit
// pencere bunu "saldırı" sanar ve LFA'yı — oyunun kalbini — kırardı. Jeton
// kovası duraklama boyunca DOLAR, yani birikmiş tap patlaması bedelsiz geçer;
// buna karşılık SÜREKLİ hız yine tavanla sınırlıdır. Kovanın kendisi 12
// satırdır; en ucuz doğru sınır budur.
//
// ═══ SAYILAR UYDURULMADI — DEPODAN ÖLÇÜLDÜ ═════════════════════════════════
// KONTROL kovası (subscribe/updateWatch/unsubscribe/manualCloseRequest/
// refreshAuth/bilinmeyen):
//   • Gözlenen en kötü gerçek istemci hızı: saniyede 2-3 `sendSubscribe`
//     (RealTimeService.swift'in kendi yazılı ölçümü; o spam sonradan dedupe
//     ile kapatıldı, yani bugünkü gerçek hız çok daha düşük).
//   • Tavan 10/sn seçildi: gözlenen en kötü hâlin ~3-5 katı ve aynı
//     kullanıcının HTTP payının (`authenticatedUserLimiter`, 300/dk = 5/sn)
//     İKİ KATI. Patlama payı 30 jeton (bağlanma anındaki subscribe demeti).
//
// LFA kovası (`lfa:action` AYRI bütçe — mekaniğe temas etmemek için):
//   • `lfa.leaderboard.ts` yazılı ölçümü: *"insan max 50 yapar"* (APS).
//   • `lfa.socket.ts` anti-cheat eşiği: APS > 35 "biyolojik değil" sayılır.
//   • Tavan 100/sn = belgelenmiş insan azamisinin İKİ KATI. Hiçbir insan
//     buraya değemez; değen şey script'tir ve o zaten flag'lidir.
//   • Patlama payı 1500 jeton = sunucunun KENDİ kabul penceresi olan 30 sn
//     (`lfa.socket.ts`: `Math.abs(serverNow - clientTs) > 30000` reddi) ×
//     50 APS. Yani sunucunun zaten kabul ettiği en uzun birikme, sınıra
//     TAKILMADAN geçer.
//
// ⚠ LFA MEKANİĞİNE SIFIR TEMAS: combo/drop/tier/leaderboard/quantum/pasif
//   değerlerinin hiçbiri değişmedi. İnsan menzilinde HİÇBİR tap düşmez,
//   gecikmez, sıraya girmez — kova dolu olduğu için `jetonHarca` O(1) döner.
// ═══════════════════════════════════════════════════════════════════════════
export const WS_KONTROL_KOVA_KAPASITE = 30;
export const WS_KONTROL_KOVA_DOLUM_SN = 10;
export const WS_LFA_KOVA_KAPASITE = 1500;
export const WS_LFA_KOVA_DOLUM_SN = 100;
/** RFC 6455 uygulama aralığı; "policy violation"ın hız-sınırı karşılığı. */
export const WS_HIZ_SINIRI_KAPANIS_KODU = 4008;

export interface TokenKovasi {
  jeton: number;
  kapasite: number;
  dolumSn: number;
  sonDolum: number;
}

export function kovaAc(kapasite: number, dolumSn: number, simdi = Date.now()): TokenKovasi {
  return { jeton: kapasite, kapasite, dolumSn, sonDolum: simdi };
}

/**
 * Tek jeton harcar. `true` = mesaj geçer, `false` = sınır aşıldı.
 * Dolum SÜREYE ORANTILIDIR (sabit pencere DEĞİL) — duraklama boyunca biriken
 * jetonlar patlamayı bedelsiz karşılar.
 */
export function jetonHarca(kova: TokenKovasi, simdi = Date.now()): boolean {
  const gecenMs = Math.max(0, simdi - kova.sonDolum);
  kova.sonDolum = simdi;
  kova.jeton = Math.min(kova.kapasite, kova.jeton + (gecenMs * kova.dolumSn) / 1000);
  if (kova.jeton < 1) return false;
  kova.jeton -= 1;
  return true;
}

/**
 * Mesajı bütçeden düşer. Aşımda soketi 4008 ile KAPATIR ve `false` döner —
 * sessizce düşürmez, çünkü sessiz düşüş bu depoda "tap kayıp" algısının
 * kaynağıydı; kapanan soketi iOS görür ve yeniden bağlanır.
 */
function mesajButcesindenDus(ws: AuthedSocket, tur: string, userId: string): boolean {
  if (!ws.mesajKovalari) {
    ws.mesajKovalari = {
      kontrol: kovaAc(WS_KONTROL_KOVA_KAPASITE, WS_KONTROL_KOVA_DOLUM_SN),
      lfa: kovaAc(WS_LFA_KOVA_KAPASITE, WS_LFA_KOVA_DOLUM_SN),
    };
  }
  const lfaMi = tur === 'lfa:action';
  if (jetonHarca(lfaMi ? ws.mesajKovalari.lfa : ws.mesajKovalari.kontrol)) return true;

  logger.warn('ws.rate_limited', { userId, tur, kova: lfaMi ? 'lfa' : 'kontrol' });
  try {
    ws.close(WS_HIZ_SINIRI_KAPANIS_KODU, 'Rate limit exceeded');
  } catch {
    // Soket zaten kapanıyorsa yapacak iş yok; amaç ZATEN kapatmaktı.
  }
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════
// WS METRİK OKUMASI (2026-08-22)
//
// KUSUR: `clients` Map'i MODÜL-YEREL'di ve dışa aktarılmıyordu. `clients.size`
// zaten üç yerde okunuyor (`onlineCount` yayını, `market:price_update` erken
// çıkışı, `pcs:update` logu) ama süreç DIŞINDAN — `/health`ten, deploy
// kapısından — kaç canlı soket olduğu GÖRÜLEMİYORDU. Gözlem `pm2` + `/health`
// ile sınırlıydı ve `/health` soketlerden hiç söz etmiyordu.
//
// 🔴 NEDEN İKİ FONKSİYON, NEDEN TEK SAYI DEĞİL: `aktifBaglantiSayisi()` tek
// başına 0 döndüğünde bu İKİ AYRI GERÇEĞİ aynı şekle sokar —
//   (a) WS sunucusu ayakta, kimse bağlı değil        → SAĞLIKLI
//   (b) `initWebSocketServer` hiç koşmadı / düştü    → ARIZA
// Bu depoda en pahalı hata sınıfı tam da budur (`storefront: clean` ile
// "hiç bakmadım"ın aynı görünmesi). Kurulum bayrağı ayrı sorulur.
let wsSunucusuKuruldu = false;

/** Şu an açık olan kimliği doğrulanmış soket sayısı. 0 GEÇERLİ bir ölçümdür. */
/**
 * 20.37 — SOKET KAPANIŞINDA PAYLAŞILAN DEFTER TEMİZLİĞİ.
 *
 * `kendiSoketiydi=false` (yani bu soket YENİ bir bağlantıyla değiştirilmişti)
 * ise HİÇBİR ŞEY silinmez: silinseydi CANLI oturum çevrimiçi kümesinden düşer
 * ve `lfa-decay.worker` onu taramazdı (boşta combo decay + ateş ömrü durur).
 * @returns temizlik yapıldı mı (ölçülebilsin diye; sessiz dal yok)
 */
export async function kapanistaTemizle(
  userId: string,
  kendiSoketiydi: boolean,
  istemci: { sRem: (k: string, m: string) => Promise<unknown>; del: (k: string) => Promise<unknown> } = publisher,
): Promise<boolean> {
  if (!kendiSoketiydi) return false;
  try {
    await istemci.sRem(REDIS_ONLINE_SET, userId);
  } catch {}
  try {
    await istemci.del(`${REDIS_WATCH_PREFIX}${userId}`);
  } catch {}
  try {
    await istemci.sRem('ws:subs:pcs', userId);
  } catch {}
  return true;
}

/**
 * 20.37 — AÇILIŞTA HAYALET TEMİZLİĞİ. Ölçüldü (prod, 2026-09-06):
 * `ws:online_users` = 1 üye iken canlı WS bağlantısı = 0. Süreç yeniden
 * başlarken (deploy/çökme) soketler `close` işleyicisi koşmadan ölür ve üye
 * kümede KALIR; decay worker o hayaleti 500 ms'de bir tarar, gerçek kimseyi
 * kaçırmaz ama küme "kim çevrimiçi" sorusuna YANLIŞ cevap verir.
 * Açılışta hiçbir soket YOKTUR ⇒ küme boş olmalıdır.
 * ⚠ Tek WS süreci varsayımı AÇIK: `wsSunucusuKurulduMu()` tek kurulum çiviler;
 * ikinci bir WS süreci eklenirse bu satır yeniden tartılmalıdır.
 */
export async function cevrimiciKumesiniSifirla(
  istemci: { del: (k: string) => Promise<unknown> } = publisher,
): Promise<void> {
  try {
    await istemci.del(REDIS_ONLINE_SET);
    await istemci.del('ws:subs:pcs');
  } catch {}
}

export function aktifBaglantiSayisi(): number {
  return clients.size;
}

/** `initWebSocketServer` bu süreçte koştu mu? 0 bağlantının anlamını belirler. */
export function wsSunucusuKurulduMu(): boolean {
  return wsSunucusuKuruldu;
}

export function initWebSocketServer(wss: WebSocketServer) {
  wsSunucusuKuruldu = true;
  logger.info('WS init: starting Online/Positions server');
  // 20.37 — açılışta hiçbir soket yoktur; kümede kalan üye HAYALETTİR
  // (süreç `close` işleyicileri koşmadan ölmüştür). Ölçüldü: küme 1, canlı 0.
  void cevrimiciKumesiniSifirla();
  // 2026-05-02 — Eski 5sn snapshot broadcast `startMarketPricePush()`
  // kaldırıldı. Saliesine fanout `MARKET_PRICE_UPDATE_CHANNEL` Redis Pub/Sub
  // subscriber'ı ile yapılıyor (initializeRedisSubscriptionsForWs).
  // binance.service.ts her flush'ta (~500ms) prices yayınlar; client
  // sıfır gecikme ile alır.

  // #199 (K02): sunucu nabzı — yanıtsız (yarı açık) soket terminate edilir,
  // aşağıdaki close işleyicisi temizliği aynen yapar.
  wsNabziKur(wss);

  wss.on('connection', async (ws: AuthedSocket, req) => {
    // #413 · `close` işleyicisi aşağıda (await'lerden SONRA) kuruluyor; auth / sAdd / anlık
    // görüntü beklenirken kapanan soketin `close`u kaçar → `clients`'ta ölü kayıt + online
    // kümesinde hayalet kalırdı. Erken kapanış İLK await'ten önce yakalanır, kayıttan önce elenir.
    let erkenKapandi = false;
    ws.once('close', () => {
      erkenKapandi = true;
    });
    const { query } = parse(req.url!, true);
    const token = query.token as string;
    if (!token) {
      try {
        ws.close(1008, 'Missing token');
      } catch {}
      return;
    }
    let userId: string;
    try {
      const decoded = await admin.auth().verifyIdToken(token);
      userId = decoded.uid;
      ws.uid = userId;
      ws.tokenExp = decoded.exp! * 1000;
      setAuthExpiryTimer(ws);
      ws.subscriptions = new Set(['pcs', 'activeMissions', 'presence']);
      ws.watchPositions = new Set();
    } catch (err) {
      logger.warn('WS auth failed');
      try {
        ws.close(1008, 'Auth failed');
      } catch {}
      return;
    }

    // #420 · bu soket `sAdd`den kayıt kararına dek BEKLEYEN sayılır; `finally` son
    // await'ten hemen sonra (kararla arasında await yok) kendini çıkarır — anlık
    // görüntü fırlatsa bile sayaç sızmaz.
    bekleyenEkle(userId);
    let anlik: Awaited<ReturnType<typeof butceliFiyatAnlikKaresi>> | null;
    try {
      try {
        // `sAdd` ZATEN eklendi mi bilgisini döndürür (1 yeni · 0 zaten vardı).
        // Arkasından `sIsMember` çağırmak aynı bilgi için İKİNCİ bir Redis
        // gidiş-dönüşüydü ve sonucu yalnız debug logunda kullanılıyordu —
        // 1k eşzamanlı yeniden bağlanmada 1k boşa işlem. (2026-08-17)
        const eklendi = await publisher.sAdd(REDIS_ONLINE_SET, userId);
        logger.debug(`[WS] online set add: user=${userId} -> yeni=${eklendi}`);
      } catch {}

      // #400 · açılış anlık görüntüsü OKUMASI burada, `clients.get`in ÜSTÜNDE: get →
      // eskiyi kapat → send(anlik) → set arasında HİÇ await yok. (Denetim RET 66d9d015:
      // await get ile set arasına girince aynı uid'den iki hızlı bağlantıda ilki
      // `sessionReplaced` almıyor, açık kalıyordu.) Okuma `ANLIK_BUTCE_MS`i aşarsa kare
      // yok. 1.x istemcisine gitmez (asOf okumaz; bayatı CANLI sayardı).
      const ua = req.headers?.['user-agent'];
      anlik = eskiIstemciUa(Array.isArray(ua) ? ua[0] : ua) ? null : await butceliFiyatAnlikKaresi();
    } finally {
      bekleyenCikar(userId);
    }

    // Eski bağlantıyı kapat — aynı user'dan yeni bağlantı geldi.
    // iOS tarafında "sessionReplaced" mesajı alındığında reconnect tetiklenmemeli
    // (normal bir tab/session değişimi). close(4000) tek başına geldiğinde
    // iOS bunu network hatası sanıp reconnect loop'a giriyordu (C332→C334→C335...).
    // #413 · son await'ten sonra, get/set'ten önce (arada await yok): soket bu arada kapandıysa
    // kaydetme. Aynı kullanıcının başka canlı soketi yoksa online kümesi/izleme kayıtları da gider.
    if (erkenKapandi || ws.readyState !== WebSocket.OPEN) {
      clearAuthExpiryTimers(ws);
      // #420 · başka soket = kayıtlı OLAN ya da hâlâ bekleyen (kümeye eklemiş, kaydolmamış).
      const baskaCanli = !!clients.get(userId) || bekleyenVarMi(userId);
      logger.info(`WS closed before registration: ${userId}`);
      await kapanistaTemizle(userId, !baskaCanli);
      return;
    }

    const existing = clients.get(userId);
    if (existing && existing.ws !== ws) {
      try {
        existing.ws.send(JSON.stringify({ type: 'sessionReplaced' }));
      } catch {}
      try { existing.ws.close(4000, 'Replaced by new connection'); } catch {}
    }
    // Kare canlı fanout KAYDINDAN ÖNCE gider: kayıttan sonraki her canlı kare daha yenidir.
    if (anlik && ws.readyState === WebSocket.OPEN) {
      try { ws.send(JSON.stringify(anlik)); } catch {}
    }
    logger.info(`WS connected: ${userId}`);
    clients.set(userId, { ws, userId });

    // 2026-08-11 — Bağlantı kabulü ARTIK SERİ VERMEZ (bkz. auth.ts). Arka planda
    // yeniden bağlanmak bir oyun eylemi değildir. Kalan tek iş günlük paidTier
    // hizalaması. Fire-and-forget, connect path bloklanmaz.
    void ensureDailySync(userId);

    broadcastOnlineCount();

    // Push current LFA state on connect — so client sees real combo immediately
    pushCurrentLFAState(userId);

    ws.on('message', buf => {
      logger.debug(`WS msg from ${userId}: ${buf}B`);
      handleClientMessage(ws, userId, buf.toString());
    });

    ws.on('close', async () => {
      // Yetki zamanlayıcıları ölü sokete bağlı kalmaz: aksi hâlde her kopan
      // bağlantı, token ömrü (≈1 saat) boyunca bir `setTimeout` + soket
      // referansı taşırdı — bağlantı devri yüksekken sessiz bir bellek yükü.
      clearAuthExpiryTimers(ws);
      if (dirtyDebounceTimers.has(userId)) {
        clearTimeout(dirtyDebounceTimers.get(userId));
        dirtyDebounceTimers.delete(userId);
      }
      // Sadece kendi bağlantısıysa sil — yeni bağlantı override etmiş olabilir
      const current = clients.get(userId);
      const kendiSoketiydi = !!current && current.ws === ws;
      if (kendiSoketiydi) {
        clients.delete(userId);
        equityBirlestirici.unut(userId);
        // ⚠ Chat jeton kovası da bırakılır: sonsuz büyüyen bir Map sızıntıdır
        // ve bu deponun kayıtlı sınıfı (presence yayınının O(N²) kaydı aynı
        // dosyada). Kova kullanıcı başına tutuluyor; bağlantı gidince gider.
        chatKovaTemizle(userId);
        logger.info(`WS disconnected: ${userId}`);
      } else {
        logger.info(`WS old connection closed: ${userId} (replaced)`);
      }
      // ═══ 20.37 — KAPANAN SOKET, PAYLAŞILAN DEFTERİ SİLEMEZ ════════════
      // ⑲'un iOS'ta kapattığı yarışın SUNUCU İKİZİ. Üstteki `clients` kapısı
      // kimliği ZATEN soruyordu ("old connection closed (replaced)" diye
      // logluyor da) ama aşağıdaki üç Redis temizliği KOŞULSUZDU:
      // aynı kullanıcı ikinci bir cihazdan/yeniden bağlanınca sıra şu olur —
      //   1) YENİ soket `sAdd(online, uid)`   → kümede
      //   2) ESKİ soket close(4000) → `sRem(online, uid)` → **CANLI oturum düşer**
      // Sonuç ölçüldü: `lfa-decay.worker` kümeyi 500 ms'de bir tarıyor
      // (`sMembers('ws:online_users')`) ⇒ o oturum boyunca boşta combo decay ve
      // ateş yükü ömrü HİÇ işlemiyor. Prod: bir pencerede 61 "replaced"/153 bağlantı.
      // ⚠ LFA mekaniği DONUK: decay formülü/eşiği değişmedi; bu bir DEFTER hatası.
      // #420 · kendi soketi olsa bile aynı uid'nin bekleyen soketi kümeye eklemişse silinmez.
      await kapanistaTemizle(userId, kendiSoketiydi && !bekleyenVarMi(userId));
      broadcastOnlineCount();
    });

    ws.on('error', err => {
      logger.error(`WS error (${userId}): ${String(err)}`);
    });
  });
}

async function handleClientMessage(ws: AuthedSocket, userId: string, messageString: string) {
  // 🔴 HIZ SINIRI HER MESAJDAN ÜCRET ALIR — BOZUK GÖVDE DAHİL. Ayrıştırma
  // bilerek `try` dışına alındı: eskiden `JSON.parse` fırlattığında akış
  // doğrudan `catch`e düşüyordu; sınır oraya konsaydı bozuk-JSON seli sınırı
  // TAMAMEN atlardı (her mesaj yine bir `errorResponse` yazımı üretirdi).
  let message;
  let ayristirmaHatasi: unknown = null;
  try {
    message = JSON.parse(messageString);
  } catch (error) {
    ayristirmaHatasi = error;
  }
  const tur = typeof message?.type === 'string' ? message.type : '';
  if (!mesajButcesindenDus(ws, tur, userId)) return;

  // `null`/ilkel gövde de geçersiz biçimdir — `JSON.parse('null')` fırlatmaz
  // ama `message.payload` okunamaz; şekil ÇALIŞMA ZAMANINDA sorulur, `as` ile
  // susturulmaz.
  if (ayristirmaHatasi !== null || message === null || typeof message !== 'object') {
    logger.error(`WS parse/handler error (${userId}): ${String(ayristirmaHatasi)}`);
    sendToClient(userId, {
      type: 'errorResponse',
      payload: { message: 'Invalid message format or server error' },
    });
    return;
  }

  try {
    logger.info(`WS message from ${userId}: type=${tur}`);
    switch (tur) {
      case 'subscribe': {
        const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
        logger.info(`WS subscribe from ${userId}: topics=${JSON.stringify(topics)}`);
        for (const t of topics) {
          if (
            t === 'presence' ||
            t === 'pcs' ||
            t === 'activeMissions' ||
            t === 'notifications' ||
            t === 'liveEvents' ||
            // 🥇 SIRALAMA (2026-08-31) — VE BU SATIR OLMADAN YAYIN BOŞLUĞA
            // GİDERDİ: fanout `subscriptions.has('leaderboard')` soruyor, bu
            // allowlist ise anahtarı hiç KABUL ETMİYORDU. Hata yok, log yok,
            // yalnız hiç ulaşmayan kareler — sessiz ölüm
            // ([[feedback_vakum_basari]]).
            t === 'leaderboard' ||
            // M3 · S4-A (2026-09-28): SK canlı konusu — arcade/event/token/manip/
            // flow/cutoff/legend/vote alt türleri tek konuda (`sk.yayin.ts`).
            t === SK_WS_KONUSU
          ) {
            ws.subscriptions!.add(t);
          }
        }

        // M4 · S5-0: maç odaları (`sk:match:<id>`) — yalnız `sk` abonesine,
        // desen dışı ad sessizce DÜŞMEZ: yanıtta yalnız kabul edilenler döner.
        if (ws.subscriptions!.has(SK_WS_KONUSU) && Array.isArray(message.payload?.skRooms)) {
          ws.skRooms ??= new Set();
          for (const oda of message.payload.skRooms as unknown[]) {
            if (ws.skRooms.size >= SK_SOKET_ODA_SINIRI) break;
            if (skOdaGecerliMi(oda)) ws.skRooms.add(oda);
          }
        }

        if (topics.includes('pcs')) {
          await publisher.sAdd('ws:subs:pcs', userId);
          const subCheck = await publisher.sIsMember('ws:subs:pcs', userId);
          logger.debug(`[WS] pcs sub add: user=${userId} -> now=${subCheck}`);
        }

        const positionIds = Array.isArray(message.payload?.positionIds)
          ? message.payload.positionIds
          : [];

        if (ws.subscriptions!.has('pcs')) {
          ws.watchPositions = new Set(positionIds);
          const key = `${REDIS_WATCH_PREFIX}${userId}`;
          try {
            await publisher.del(key);
            if (positionIds.length > 0) {
              await publisher.sAdd(key, positionIds);
            }
          } catch {}
        }

        if (ws.subscriptions!.has('presence')) {
          sendToClient(userId, { type: 'onlineCount', payload: { count: clients.size } });
        }

        if (ws.subscriptions!.has('activeMissions')) {
          sendToClient(userId, { type: 'positionsReady' });
        }

        logger.debug(
          `WS subscribe ${userId}: topics=${Array.from(ws.subscriptions!).join(',')} watch=${ws.watchPositions?.size ?? 0}`,
        );
        sendToClient(userId, {
          type: 'subscribed',
          payload: { topics: Array.from(ws.subscriptions!), skRooms: Array.from(ws.skRooms ?? []) }, // M4 · S5-0: + skRooms
        });
        break;
      }

      case 'updateWatch': {
        const positionIds = Array.isArray(message.payload?.positionIds)
          ? message.payload.positionIds
          : [];
        ws.watchPositions = new Set(positionIds);
        const key = `${REDIS_WATCH_PREFIX}${userId}`;
        try {
          await publisher.del(key);
          if (positionIds.length > 0) await publisher.sAdd(key, positionIds);
        } catch {}

        logger.debug(`WS updateWatch ${userId}: count=${ws.watchPositions.size}`);
        sendToClient(userId, { type: 'watchUpdated', payload: { count: ws.watchPositions.size } });
        break;
      }

      case 'unsubscribe': {
        const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
        for (const t of topics) {
          // 🥇 `leaderboard` EKLENDİ (2026-08-31) — ve `liveEvents` HÂLÂ YOK.
          // Bu allowlist `subscribe` tarafındakiyle ayrışmış durumda: abone
          // olunabilen bir topic'ten ÇIKILAMIYORSA, ekran kapansa bile kare
          // gelmeye devam eder. Sıralama için o boşluk kapatıldı; `liveEvents`
          // AYRI ve YAZILI bir borç (bu turda kapsam dışı, sessizce
          // genişletilmedi).
          if (
            t === 'presence' ||
            t === 'pcs' ||
            t === 'activeMissions' ||
            t === 'notifications' ||
            t === 'leaderboard' ||
            t === SK_WS_KONUSU // M3 · S4-A
          ) {
            ws.subscriptions!.delete(t);
          }
        }
        // M4 · S5-0: odadan çıkış; `sk` konusundan çıkış bütün odaları boşaltır.
        if (!ws.subscriptions!.has(SK_WS_KONUSU)) {
          ws.skRooms?.clear();
        } else if (Array.isArray(message.payload?.skRooms)) {
          for (const oda of message.payload.skRooms as unknown[]) {
            if (typeof oda === 'string') ws.skRooms?.delete(oda);
          }
        }
        if (topics.includes('pcs')) {
          try {
            await publisher.sRem('ws:subs:pcs', userId);
          } catch {}
        }
        if (!ws.subscriptions!.has('pcs')) {
          ws.watchPositions = new Set();
          equityBirlestirici.unut(userId);
          try {
            await publisher.del(`${REDIS_WATCH_PREFIX}${userId}`);
          } catch {}
        }

        logger.debug(`WS unsubscribe ${userId}: topics=${topics.join(',')}`);
        sendToClient(userId, { type: 'unsubscribed', payload: { topics } });
        break;
      }

      case 'manualCloseRequest': {
        const id = message.payload?.positionId;
        if (!id) {
          logger.warn(`WS manualClose invalid payload (${userId})`);
          sendToClient(userId, {
            type: 'errorResponse',
            payload: { message: 'Invalid manualCloseRequest payload' },
          });
          break;
        }
        try {
          const result = await closeActiveMission({
            positionId: id,
            userId,
            closeReason: 'MANUAL' as ActiveMissionCloseReason,
          });
          logger.info(`WS manualClose ok: ${id} (${userId}) -> ${result ? 'closed' : 'noop'}`);
          sendToClient(userId, { type: 'manualCloseSuccess', payload: { positionId: id, result } });
        } catch (error: any) {
          logger.error(`WS manualClose fail: ${id} (${userId}) ${String(error?.message ?? error)}`);
          sendToClient(userId, {
            type: 'manualCloseError',
            payload: { positionId: id, error: error?.message || 'Failed' },
          });
        }
        break;
      }

      case 'refreshAuth': {
        const next = message.payload?.token as string;
        if (!next) {
          sendToClient(userId, { type: 'errorResponse', payload: { message: 'Missing token' } });
          break;
        }
        try {
          const dec = await admin.auth().verifyIdToken(next, true); // revocation check istersen
          if (ws.uid && ws.uid !== dec.uid) {
            ws.close(4003, 'UID mismatch');
            break;
          }
          ws.uid = dec.uid;
          ws.tokenExp = dec.exp! * 1000;
          setAuthExpiryTimer(ws);
          sendToClient(dec.uid, { type: 'authRefreshed' });
        } catch (e) {
          logger.warn('WS refreshAuth failed', e);
          ws.close(4001, 'Auth refresh failed');
        }
        break;
      }

      case 'lfa:action': {
        await handleLFAAction(userId, message.payload, sendToClient);
        break;
      }

      // ── SOHBET (M2b) — LFA hot path'ine SIFIR temas.
      // ⚠ Chat'in KENDİ jeton kovası var (`chat.socket.ts`); kontrol kovası
      // harcanmaz, çünkü chat spam'i bir istemciyi `subscribe` yapamaz hâle
      // getirmemeli.
      // 🔴 DM ANAHTARINI İSTEMCİ KURMAZ — SUNUCU TÜRETİR (2026-08-27).
      //
      // Abonelik eskiden yalnız HAM anahtar alıyordu. DM anahtarı ise
      // SIRALIDIR (`dm:a|b`, `chat.service.ts § dmKey`) — yani istemcinin o
      // sıralamayı Swift'te YENİDEN KURMASI gerekirdi.
      //
      // ⚠ VE İKİ DİLİN SIRALAMASI AYNI DEĞİL: JS `Array.sort()` UTF-16 kod
      // birimine göre sıralar, Swift'in `sorted()`ı Unicode collation
      // kullanır. Bugünkü kimlikler (alfanümerik Firebase UID) pratikte
      // aynı sonucu verir — ama "pratikte" bir garanti değildir ve ayrıştığı
      // gün kusur SESSİZDİR: iki kişi aynı sohbette birbirini göremez, her
      // biri kendi yarısını görür. Servisin kendi yorumu bunu zaten yazıyor.
      //
      // ⇒ `dmPeers` verilir, ANAHTARI SUNUCU KURAR. Kural tek yerde kalır
      // ([[feedback_muhur_kapsami_tiptir]]).
      case 'chat:subscribe': {
        const kanallar = await kanalListesiCoz(message.payload, userId);
        ws.chatChannels ??= new Set<string>();
        for (const k of kanallar.slice(0, 20)) ws.chatChannels.add(k);
        sendToClient(userId, {
          type: 'chat:subscribed',
          payload: { channels: Array.from(ws.chatChannels) },
        });
        break;
      }

      case 'chat:unsubscribe': {
        for (const k of await kanalListesiCoz(message.payload, userId)) ws.chatChannels?.delete(k);
        break;
      }

      case 'chat:send': {
        const sonuc = await handleChatSend(userId, message.payload, kanalAboneleri, sendToClient);
        sendToClient(userId, { type: 'chat:sendResult', payload: sonuc });
        break;
      }

      case 'chat:history': {
        const gecmis = await handleChatHistory(userId, message.payload);
        sendToClient(userId, { type: 'chat:history', payload: gecmis });
        break;
      }

      default: {
        logger.warn(`WS unknown msg type (${userId}): ${tur}`);
        sendToClient(userId, {
          type: 'errorResponse',
          payload: { message: `Unknown message type: ${tur}` },
        });
      }
    }
  } catch (error) {
    logger.error(`WS parse/handler error (${userId}): ${String(error)}`);
    sendToClient(userId, {
      type: 'errorResponse',
      payload: { message: 'Invalid message format or server error' },
    });
  }
}
/**
 * #466 · WS'nin Redis kanalları — kanal başına TEK abonelik (idempotent).
 *
 * `initializeRedisSubscriptionsForWs` artık Redis hazır olunca kurulur ve kurulumu
 * yarıda düşerse sonraki `ready`de YENİDEN çağrılır (`core/process/redis-hazir-kurulum`).
 * İkinci çağrı, kurulmuş kanala ikinci dinleyici eklerse telefona her kare İKİ kez
 * gider; bu küme kurulmuş kanalı atlatır, yalnız eksik kalanı kurar. Yeniden
 * bağlanmada kurulmuş kanalları node-redis kendisi yeniler.
 */
const wsAboneKanallar = new Set<string>();

async function wsKanalinaAboneOl(kanal: string, dinleyici: (mesaj: string) => void): Promise<void> {
  if (wsAboneKanallar.has(kanal)) return;
  await subscriber.subscribe(kanal, dinleyici);
  wsAboneKanallar.add(kanal);
}

/**
 * #466 · `/health` › `metrics.price.wsSubscription` — telefona fiyat giden yol canlı mı.
 *   unknown — bu süreçte WS sunucusu kurulmadı (birim testi, supertest, araç)
 *   live    — `market:price_update` aboneliği kuruldu VE subscriber şu an hazır
 *   down    — WS sunucusu var ama abonelik yok ya da subscriber kopuk
 */
export function wsFiyatAboneligiDurumu(): 'live' | 'down' | 'unknown' {
  if (!wsSunucusuKuruldu) return 'unknown';
  return wsAboneKanallar.has(MARKET_PRICE_UPDATE_CHANNEL) && subscriber.isReady === true ? 'live' : 'down';
}

/** `true` = bütün kanallar kuruldu; `false` = biri düştü (sonraki `ready`de eksikler kurulur). */
export async function initializeRedisSubscriptionsForWs(_wss: WebSocketServer): Promise<boolean> {
  logger.info('WS: subscribing Redis channels...');
  try {
    await wsKanalinaAboneOl(POSITION_CHANGE_CHANNEL, message => {
      //logger.debug('Redis activeMissions:change msg');
      try {
        const evt = JSON.parse(message) as PubSubEvent<ActiveMission>;
        if (!evt?.payload?.userId) return;

        const ci = clients.get(evt.payload.userId);
        if (!ci) return;
        // X165-S2: açık türler değişti → equity parçası düşer/eklenir (kare yollanmaz).
        void equityBirlestirici.pozisyonDegisti(evt.payload.userId);

        const { ws } = ci;
        if (ws.readyState !== WebSocket.OPEN) return;

        if (!ws.subscriptions?.has('activeMissions')) return;

        if (evt.type === 'CREATED' || evt.payload.status === 'CLOSED') {
          const uid = evt.payload.userId;

          // 2026-05-11 — CLOSED için anlık detayli event yay (iOS animation).
          // positionsDirty cache invalidation 5s throttle'lı; user "Mission
          // Failed delayli, $X.XX animasyonu çıkmıyor" şikayet etti. Detail
          // event throttle'sız, instant tetikleyecek PnLCelebrationOverlay.
          // Backward compat: eski iOS clientlar bu type'ı default'ta ignore.
          if (evt.payload.status === 'CLOSED' && evt.payload.craftedP1x != null) {
            // M1-D S1-c (not §4.7): SK_1 kapanışı imzalı karneyi (`skTrade` =
            // `ClosedTradeDTO`) taşır — terminal karnesi anında, ek istek yok.
            // Eski alanlar AYNEN kalır (1.3 istemcisi okumaya devam eder).
            const sk = (evt.payload as unknown as { skTrade?: Record<string, unknown> }).skTrade;
            sendToClient(uid, {
              type: 'positionClosedDetail',
              payload: {
                positionId: evt.payload.id,
                closeReason: evt.payload.closeReason,
                pnl: evt.payload.craftedP1x.toString(),
                baseEnergy: evt.payload.baseEnergy.toString(),
                symbol: evt.payload.symbol,
                side: evt.payload.side,
                ...(sk
                  ? {
                      rulesVersion: 'SK_1',
                      reason: sk.reason,
                      costs: sk.costs,
                      pnlNetUsd: sk.pnlNetUsd,
                      payoutUsd: sk.payoutUsd,
                      signature: sk.signature ?? null,
                      signatureKeyId: sk.signatureKeyId ?? null,
                      signatureVersion: sk.signatureVersion ?? null,
                      trade: sk,
                    }
                  : {}),
              },
            });
          }

          if (dirtyDebounceTimers.has(uid)) {
            clearTimeout(dirtyDebounceTimers.get(uid));
          }
          const timer = setTimeout(() => {
            sendToClient(uid, {
              type: 'positionsDirty',
              payload: {
                reason: evt.type === 'CREATED' ? 'CREATED' : 'CLOSED',
              },
            });
            dirtyDebounceTimers.delete(uid);
          }, 100);
          dirtyDebounceTimers.set(uid, timer);
        }
      } catch (e) {
        logger.error(`Redis activeMissions:change parse error: ${String(e)}`);
      }
    });
    // ═══ CLASH DÜRTÜ KANALI (M4e) ══════════════════════════════════════
    // ⚠ ABONELİK FİLTRESİ YOK ve bu KASITLI: dürtü yalnız maçın İKİ tarafına
    // yayınlanıyor (`clashDurtIkisi`), yani hedefleme YAYIN NOKTASINDA yapılı.
    // Burada ikinci bir `ws.subscriptions.has(...)` kapısı koysaydım, istemci
    // abone olmayı unuttuğunda olay SESSİZCE düşerdi — ve o sessizlik, "abone
    // oldum ama hiç mesaj gelmiyor" sınıfının ta kendisidir.
    await wsKanalinaAboneOl(CLASH_CHANNEL, message => {
      try {
        const evt = JSON.parse(message) as PubSubEvent<ClashDurtu>;
        const uid = evt?.payload?.userId;
        if (!uid) return;
        sendToClient(uid, { type: 'clash:changed', payload: evt.payload });
      } catch (e) {
        logger.error(`WS clash durtu parse: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${CLASH_CHANNEL}`);
    // SK (2.0) · M2 — `sk:wallet` dürtüsü (Clash kalıbı: bakiye taşımaz, istemci
    // `GET /sk/wallet`i yeniden okur; hedefleme yayın noktasında).
    await wsKanalinaAboneOl(SK_WALLET_CHANNEL, message => {
      try {
        const evt = JSON.parse(message) as PubSubEvent<SkCuzdanDurtusu>;
        if (evt?.payload?.userId) sendToClient(evt.payload.userId, { type: 'sk:wallet', payload: { reason: evt.payload.reason } });
      } catch (e) {
        logger.error(`WS sk:wallet durtu parse: ${String(e)}`);
      }
    });

    logger.info(`WS: subscribed ${POSITION_CHANGE_CHANNEL}`);

    await wsKanalinaAboneOl(PCS_UPDATE_CHANNEL, message => {
      try {
        // GÜRÜLTÜ (2026-09-10 prod ölçümü): 18 dakikada 11.654 satırın 11.292'si (%97) bu üç
        // pcs:update satırıydı; 6 HTTP satırı aralarında görünmez oldu ve 'istek yolu
        // loglanmıyor' diye YANLIŞ okundu. Her fiyat tikinde bir satır bilgi değil yüktür;
        // seviye DEBUG (prod LOG_LEVEL=info → basılmaz). Nöbet: tests/sockets/ws-log-gurultusu.test.ts
        logger.debug(`WS Redis pcs:update received, clients=${clients.size}`);
        // X165 · KARAR 153: SK_1 gözcüsü add-only `asOf` (tik anı, ISO) ve
        // `rulesVersion` ekler; payload istemciye OLDUĞU GİBİ gider (alan düşmez).
        const evt = JSON.parse(message) as PubSubEvent<{
          positionId: string;
          userId: string;
          pcs: string;
          asOf?: string;
          rulesVersion?: string;
        }>;
        if (!evt?.payload?.userId) return;

        const clientInfo = clients.get(evt.payload.userId);
        if (!clientInfo) {
          logger.debug(`WS pcs:update - no client for ${evt.payload.userId}`);
          return;
        }

        const { ws } = clientInfo;
        if (ws.readyState !== WebSocket.OPEN) {
          logger.debug(`WS pcs:update - ws not open for ${evt.payload.userId}`);
          return;
        }
        if (!ws.subscriptions?.has('pcs')) {
          logger.debug(`WS pcs:update - no pcs sub for ${evt.payload.userId}, subs=${JSON.stringify([...(ws.subscriptions ?? [])])}`);
          return;
        }
        if (
          ws.watchPositions &&
          ws.watchPositions.size > 0 &&
          !ws.watchPositions.has(evt.payload.positionId)
        ) {
          logger.debug(`WS pcs:update - position ${evt.payload.positionId} not watched`);
          return;
        }

        // X165: SK_1 yayını pozisyon başına ≤ 1/sn — tik başına info satırı gürültüdür (ws-log-gurultusu emsali).
        logger.debug(`WS sending pnlUpdate to ${evt.payload.userId}`);
        sendToClient(evt.payload.userId, { type: 'pnlUpdate', payload: evt.payload });
      } catch (e) {
        logger.error(`Redis pcs:update parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${PCS_UPDATE_CHANNEL}`);

    await wsKanalinaAboneOl(EQUITY_UPDATE_CHANNEL, message => {
      try {
        const evt = JSON.parse(message) as PubSubEvent<EquityKaresi>;
        if (!evt?.payload?.userId) return;

        const clientInfo = clients.get(evt.payload.userId);
        if (!clientInfo) return;

        const { ws } = clientInfo;
        if (ws.readyState !== WebSocket.OPEN) return;
        if (!ws.subscriptions?.has('pcs')) return; // aynı topic altında gönderiyoruz

        // X165-S2: istemciye giden her kare kullanıcının TEK toplamıdır
        // (CH_13 + SK_1); tek türde kare aynen geçer (`equityBirlestir.ts`).
        void equityBirlestirici.kare(evt.payload);
      } catch (e) {
        logger.error(`Redis equity:update parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${EQUITY_UPDATE_CHANNEL}`);

    await wsKanalinaAboneOl(NOTIFICATION_CHANNEL, message => {
      try {
        const evt = JSON.parse(message) as {
          userId: string;
          type: string;
          topic: string;
          templateKey: string;
        };
        if (!evt?.userId) return;
        const clientInfo = clients.get(evt.userId);
        if (!clientInfo) return;
        const { ws } = clientInfo;
        if (ws.readyState !== WebSocket.OPEN) return;
        if (!ws.subscriptions?.has('notifications')) return;
        sendToClient(evt.userId, {
          type: 'notificationReceived',
          payload: {
            topic: evt.topic,
            templateKey: evt.templateKey,
          },
        });
      } catch (e) {
        logger.error(`Redis notifications:new parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${NOTIFICATION_CHANNEL}`);

    // Subscribe to LFA Decay updates — push combo drops to clients in real-time.
    // fireStacks worker payload'ında geliyor; eskiden hardcoded 0 idi → her tick
    // iOS rozeti sıfırlıyordu ("FireMaster calismiyor" bug'ı). Artık doğru değer.
    await wsKanalinaAboneOl('lfa:decay_update', (msg: string) => {
      try {
        const evt = JSON.parse(msg) as { userId: string; combo: string; score?: string; fireStacks?: number };
        if (!evt?.userId) return;
        const rawCombo = evt.combo;
        const rawScore = evt.score ?? "0";
        sendToClient(evt.userId, {
          type: 'lfa:state_update',
          payload: {
            rawCombo,
            displayCombo: rawCombo,
            rawScore,
            displayScore: formatHugeNumber(rawScore),
            isOmegatsuActive: false,
            isOmegatsuTriggered: false,
            p1xEarned: "0",
            fireStacks: evt.fireStacks ?? 0,
          },
        });
      } catch (e) {
        logger.error(`Redis lfa:decay_update parse error: ${String(e)}`);
      }
    });
    logger.info('WS: subscribed lfa:decay_update');

    // Saliesine market price fanout — binance.service.ts flushPricesToRedis
    // her 500ms (Binance trade frequency'e bağlı) bu kanala publish eder.
    // Burada subscriber tüm bağlı client'lara WS frame olarak iletir; iOS
    // RealTimeService.swift `market:price_update` topic'i parse etmek üzere
    // zaten abone (line 755-760). Per-client filter yok — fiyatlar global.
    await wsKanalinaAboneOl(MARKET_PRICE_UPDATE_CHANNEL, message => {
      if (clients.size === 0) return;
      try {
        const evt = JSON.parse(message) as PubSubEvent<{ prices: Record<string, number> }>;
        if (!evt?.payload?.prices) return;
        const frame = JSON.stringify({
          type: 'market:price_update',
          payload: { prices: evt.payload.prices },
        });
        clients.forEach(({ ws }) => {
          if (ws.readyState === WebSocket.OPEN) {
            try { ws.send(frame); } catch {}
          }
        });
      } catch (e) {
        logger.error(`Redis market:price_update parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${MARKET_PRICE_UPDATE_CHANNEL}`);

    // 🔴 SİNYAL DEĞİŞTİ HABERİ — kanal 21.307'ye kadar ABONESİZDİ (2026-09-21).
    // `mission.service` sinyal yazıldığında `signal:update`e yayın yapıyordu
    // ve yorumu "Socket.IO broadcast" diyordu; ama bu depoda Socket.IO yok ve
    // o kanalı DİNLEYEN kimse yoktu. Yayın redis'e düşüp orada bitiyordu.
    // Görünen sonuç: panelden yazılan yeni sinyal, uygulaması açık duran
    // oyuncuya ulaşmıyor; oyuncu 24 saatlik önbellekteki ESKİ kartı görüyordu.
    //
    // ⚠ TOPIC KAPISI YOK — bilinçli. `liveEvents`/`leaderboard` emsallerinde
    // kare yalnız o ekrana abone olana gider; ama sinyal ANA EKRANIN kartıdır
    // ve istemcide böyle bir topic HİÇ YOK. `has('signal')` yazsaydım kapı
    // doğduğu gün ölürdü — canlı sıralamada tam olarak bu yaşandı. Kare 3
    // alanlık bir "değişti" haberidir; sinyalin kendisi istemcinin kendi
    // ucundan (dilini ve oturumunu bilerek) çekilir.
    await wsKanalinaAboneOl(SIGNAL_UPDATE_CHANNEL, message => {
      if (clients.size === 0) return;
      const frame = sinyalKaresi(message);
      if (!frame) return; // tanınmayan gövde: sessizce yutulmaz, HİÇBİR ŞEY gönderilmez
      clients.forEach(({ ws }) => {
        if (ws.readyState === WebSocket.OPEN) {
          try { ws.send(frame); } catch {}
        }
      });
    });
    logger.info(`WS: subscribed ${SIGNAL_UPDATE_CHANNEL}`);

    // FAZ-4 — Live Event leaderboard canlı fanout. `liveEvents` topic'ine
    // abone client'lara top-N snapshot yayımlanır. Yalnız kozmetik/gösterim:
    // sıralama/skor SUNUCUDA hesaplanır, client yalnız render eder.
    await wsKanalinaAboneOl(LIVE_EVENT_LEADERBOARD_CHANNEL, message => {
      if (clients.size === 0) return;
      try {
        const evt = JSON.parse(message) as PubSubEvent<{ code: string; entries: unknown[] }>;
        if (!evt?.payload?.code || !Array.isArray(evt.payload.entries)) return;
        const frame = JSON.stringify({
          type: 'liveEvent:leaderboard',
          payload: { code: evt.payload.code, entries: evt.payload.entries },
        });
        clients.forEach(({ ws }) => {
          if (ws.readyState === WebSocket.OPEN && ws.subscriptions?.has('liveEvents')) {
            try { ws.send(frame); } catch {}
          }
        });
      } catch (e) {
        logger.error(`Redis liveEvent:leaderboard parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${LIVE_EVENT_LEADERBOARD_CHANNEL}`);

    // 🥇 SIRALAMA ANINDA CANLI (2026-08-31)
    //
    // 🔴 The Reader: *"bir oyuncu bir skor elde ettiyse — realized PnL, LFA
    // skoru, günlük streak, ne yaparsa — leaderboards should INSTANTLY record
    // that, salise bile fazla."*
    //
    // Kayıt zaten anındaydı (`updateRank` → Redis, kuyruk → Postgres); eksik
    // olan HABERDİ. Bu abone o boşluğu kapatır: beş tahtanın TEK GEÇİDİ
    // (`handleLeaderboardJob`) bir skor yazdığı an burası duyar.
    //
    // ⚠ SATIR GÖNDERİLMİYOR, YALNIZ "DEĞİŞTİ" SİNYALİ. Sıralamanın kendisi
    // sunucuda hesaplanır ve istemci onu KENDİ sayfalama/filtresiyle çeker —
    // aksi hâlde her istemciye kendi filtresine uymayan bir liste giderdi ve
    // iki katmanda iki sıralama doğardı ([[feedback_muhur_kapsami_tiptir]]).
    //
    // ⚠ YALNIZ ABONE OLANA: sıralama ekranını açmamış oyuncuya kare gitmez
    // (`liveEvents` emsali). Kapalı ekran için ağ trafiği yoktur.
    await wsKanalinaAboneOl(LEADERBOARD_UPDATE_CHANNEL, message => {
      if (clients.size === 0) return;
      try {
        const evt = JSON.parse(message) as PubSubEvent<{
          kind: string;
          userId: string;
          scoredAt: string;
        }>;
        if (!evt?.payload?.kind) return;
        const frame = JSON.stringify({
          type: 'leaderboard:update',
          payload: {
            kind: evt.payload.kind,
            userId: evt.payload.userId,
            scoredAt: evt.payload.scoredAt,
          },
        });
        clients.forEach(({ ws }) => {
          if (ws.readyState === WebSocket.OPEN && ws.subscriptions?.has(LEADERBOARD_WS_TOPIC)) {
            try { ws.send(frame); } catch {}
          }
        });
      } catch (e) {
        logger.error(`Redis leaderboard:update parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${LEADERBOARD_UPDATE_CHANNEL}`);

    // M3 · S4-A (2026-09-28) — SK canlı yayını. Servisler `sk.yayin.ts` ›
    // `yayinla()` ile `sk:update` kanalına yazar; burası kareyi OLDUĞU GİBİ,
    // yalnız `sk` konusuna abone olanlara iletir. Kare gizli veri taşımaz;
    // istemci REST'ten yeniden okur. Öteki M3 dilimleri bu dosyaya dokunmaz.
    await wsKanalinaAboneOl(SK_YAYIN_KANALI, message => {
      if (clients.size === 0) return;
      try {
        const kare = JSON.parse(message) as { type?: string; payload?: { tur?: string }; yon?: SkYonlendirme };
        if (!kare?.payload?.tur) return;
        // M4 · S5-0: yönlü kare (`skDegisti`) — zarf `yon`u taşır; kareden
        // çıkarılır (alıcı listesi kimseye gitmez), yalnız alıcılara iletilir.
        const giden = kare.yon ? JSON.stringify({ type: kare.type, payload: kare.payload }) : message;
        clients.forEach(({ ws }) => {
          if (ws.readyState === WebSocket.OPEN && skKaresiAlicisiMi(ws, kare.yon)) {
            try { ws.send(giden); } catch {}
          }
        });
      } catch (e) {
        logger.error(`Redis ${SK_YAYIN_KANALI} parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${SK_YAYIN_KANALI}`);

    // M3 birleşim (S4-C): `sk:piyasa` kanalının `{tur:'sk:token'|'sk:manip', …}`
    // mesajı aynı `sk:update` karesine sarılır, yalnız `sk` abonelerine gider.
    await wsKanalinaAboneOl(SK_PIYASA_KANALI, message => {
      if (clients.size === 0) return;
      try {
        const m = JSON.parse(message) as { tur?: string };
        if (m?.tur !== 'sk:token' && m?.tur !== 'sk:manip') return;
        const kare = JSON.stringify({ type: SK_WS_KARE_TURU, payload: { ...m, at: new Date().toISOString() } });
        clients.forEach(({ ws }) => {
          if (ws.readyState === WebSocket.OPEN && ws.subscriptions?.has(SK_WS_KONUSU)) {
            try { ws.send(kare); } catch {}
          }
        });
      } catch (e) {
        logger.error(`Redis ${SK_PIYASA_KANALI} parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${SK_PIYASA_KANALI}`);
    return true;
  } catch (err) {
    logger.error(`WS: Redis subscribe fail: ${String(err)}`);
    return false;
  }
}

/**
 * Bağlanma anındaki fire ömrü denetimi — istemciye gidecek yığın sayısını döner.
 * DERSLER KARAR 108 (Blok 311): ömür döngünün İLK yığınından (`fire_last_stack_ts`)
 * 100 sn; süre dolduysa `fire_stacks`, `fire_aps_accumulator` ve damganın kendisi
 * Redis'te sıfırlanır — sonraki ilk yığın yeni pencere açar. Aynı kural:
 * `lfa.redis.ts` · decay Lua · `lfa-fire.worker.ts`. Yazım ateşle-unut (önceki
 * hâl gibi); dönen değer istemciye o an gider.
 */
export function baglantidaFireOmru(
  userId: string,
  state: { fire_stacks?: string; fire_last_stack_ts?: string },
  now: number,
  istemci: { hSet: (k: string, v: Record<string, string>) => Promise<unknown> } = publisher,
): number {
  const fireStacks = parseInt(state.fire_stacks ?? "0", 10);
  const fireLastStackTs = parseInt(state.fire_last_stack_ts ?? "0", 10);
  if (fireStacks > 0 && fireLastStackTs > 0 && (now - fireLastStackTs) >= 100_000) {
    istemci
      .hSet(`lfa:state:${userId}`, { fire_stacks: "0", fire_aps_accumulator: "0", fire_last_stack_ts: "0" })
      .catch(() => {});
    return 0;
  }
  return fireStacks;
}

async function pushCurrentLFAState(userId: string) {
  try {
    await initLFAState(userId);
    const state = await getLFAState(userId);
    if (!state) return;

    const now = Date.now();
    const omegatsuEndTs = parseInt(state.omegatsu_end_ts ?? "0", 10);
    const isOmegatsuActive = omegatsuEndTs > 0 && now <= omegatsuEndTs;

    // Fire expiry check — 100s geçtiyse stack'ler sönmüş (KARAR 108, yukarıdaki işlev)
    const fireStacks = baglantidaFireOmru(userId, state, now);

    sendToClient(userId, {
      type: 'lfa:state_update',
      payload: {
        rawCombo: state.combo,
        displayCombo: state.combo,
        rawScore: state.score,
        displayScore: formatHugeNumber(state.score),
        isOmegatsuActive,
        isOmegatsuTriggered: false,
        p1xEarned: "0",
        fireStacks,
      },
    });

    // Check for pending Omegatsu drops that failed to deliver before disconnect
    await resendPendingDrop(userId, sendToClient);
  } catch (err) {
    logger.error(`Failed to push initial LFA state for ${userId}`, err);
  }
}

// 2026-05-02 — Eski `startMarketPricePush` (5sn snapshot polling +
// broadcast) silindi. Saliesine fanout `MARKET_PRICE_UPDATE_CHANNEL`
// Redis Pub/Sub subscriber'ında — binance.service.ts her flush'ta
// (~500ms) publish eder, sıfır gecikmeyle client'a iletilir.

/**
 * 🔴 TESLİM SONUCUNU BİLDİRİR — eskiden `void` idi (2026-08-22).
 *
 * Soket kapalıysa bu fonksiyon hiçbir şey yapmadan dönüyordu ve çağıran
 * BAŞARISIZLIĞI ÖĞRENEMİYORDU. `lfa.socket.ts` tam da bunun ardından
 * "Drop delivered successfully" diyerek bekleyen drop anahtarını SİLİYORDU —
 * yani teslim edildiği DOĞRULANMADAN güvenlik ağı kaldırılıyordu.
 *
 * Ağın kendi gerekçesi kodda yazılı: *"Store pending drop in Redis before
 * sending (SURVIVES DISCONNECTS)"*. Ağ tam da kopma için kurulmuştu ve
 * kopmada işe yaramıyordu.
 *
 * Dönüş `boolean`: `true` = sokete YAZILDI, `false` = yazılamadı (kapalı ya da
 * hata). Mevcut çağıranların hiçbiri bozulmaz — dönüşü yok sayan çağrı
 * TypeScript'te geçerlidir.
 *
 * ⚠ "Yazıldı" ile "istemci gördü" AYNI ŞEY DEĞİLDİR (TCP tampon). Bu dönüş
 * yalnız `readyState !== OPEN` ve `send` istisnası hâllerini ayırt eder —
 * bugünkü sessiz no-op'tan kesinlikle daha iyi, ama uçtan uca teslim kanıtı
 * DEĞİL. Bunu bilerek yazıyoruz ki sonra "teslim garantisi var" sanılmasın.
 */
/**
 * Bir kanalı dinleyen kullanıcı kimlikleri.
 *
 * ⚠ `clients` haritasını gezer — O(N). Bugünkü ölçekte (50 kullanıcı) ucuz;
 * dünya sohbeti büyürse kanal→kullanıcı ters indeksi gerekir. Sınır YAZILI ki
 * büyüdüğünde "neden yavaşladı" sorusu aranmasın (emsal: presence yayınının
 * O(N²) kaydı, aynı dosyada).
 */
function kanalAboneleri(channel: string): string[] {
  const out: string[] = [];
  for (const [uid, info] of clients) {
    if (info.ws.chatChannels?.has(channel)) out.push(uid);
  }
  return out;
}

function sendToClient(userId: string, message: object): boolean {
  const clientInfo = clients.get(userId);
  if (!clientInfo || clientInfo.ws.readyState !== WebSocket.OPEN) return false;
  try {
    clientInfo.ws.send(JSON.stringify(message));
    return true;
  } catch (error) {
    logger.error(`WS send fail (${userId}): ${String(error)}`);
    return false;
  }
}

/**
 * 🔴 YENİDEN BAĞLANMA FIRTINASI (2026-08-17, plan §1A)
 *
 * Bu fonksiyon HER bağlanma ve HER kopmada çağrılıyor ve içinde TÜM
 * istemcileri geziyor. N istemci aynı anda yeniden bağlanırsa (ağ değişimi,
 * sunucu restart'ı, uygulama güncellemesi) maliyet **N yayın × N alıcı =
 * O(N²) mesaj** olur: 1.000 istemcide ~1.000.000 gönderim.
 *
 * Bu, ilk kohortun sunucuyu bulamamasının en olası sebebiydi ve yük testi
 * gerektirmiyordu — çarpım kodda görünüyor.
 *
 * ÇÖZÜM BİRLEŞTİRME (coalesce): patlama ne kadar büyük olursa olsun 250 ms
 * içinde TEK yayın çıkar. Sayı zamanla YAKINSAR çünkü yayın gövdesi
 * `clients.size`ı ATEŞLENDİĞİ AN okur — yani her zaman EN GÜNCEL değeri
 * gönderir, eskimiş bir sayıyı değil.
 *
 * ⚠ Gecikme bilinçli ve görünmez: presence sayacı en fazla 250 ms geç
 * güncellenir (HIG hareket bandı 100-500 ms). Doğruluk kaybı YOK.
 */
let presenceYayinTimer: NodeJS.Timeout | null = null;
const PRESENCE_COALESCE_MS = 250;

function broadcastOnlineCount() {
  if (presenceYayinTimer) return; // patlama zaten kuyrukta — ikinci yayın yok
  presenceYayinTimer = setTimeout(() => {
    presenceYayinTimer = null;
    presenceYayinYap();
  }, PRESENCE_COALESCE_MS);
  presenceYayinTimer.unref?.();
}

function presenceYayinYap() {
  const payload = JSON.stringify({ type: 'onlineCount', payload: { count: clients.size } });
  clients.forEach(({ ws, userId }) => {
    if (ws.readyState === WebSocket.OPEN && ws.subscriptions?.has('presence')) {
      try {
        ws.send(payload);
      } catch (error) {
        logger.error(`WS presence send fail (${userId}): ${String(error)}`);
      }
    }
  });
}
