import fs from 'fs';
import path from 'path';
import prisma from '../../core/config/db';
import admin from '../../core/config/firebase';
import logger from '../../core/config/logger';
import { sirYolu } from '../../core/config/sir-klasoru';
import redisClient from '../../core/config/redis';
import { ACTIVE_MISSION_WORKER_HEARTBEAT_KEY } from '../../workers/activeMission.worker';
import { LIQUIDATION_WATCHER_HEARTBEAT_KEY } from '../leverage/activeMission/liquidation.watcher';
import { SK_ARENA_HEARTBEAT_KEY } from '../../workers/sk-arena.worker'; // M4 · S5-c
import transporter from '../../core/config/transporter';
import { seasonChainFindings } from '../season/season-chain.service';

const HEARTBEAT_STALE_MS = 15_000;

async function checkHeartbeat(key: string) {
  try {
    const raw = await redisClient.get(key);
    if (!raw) return { ok: false, status: 'missing' as const };
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return { ok: false, status: 'missing' as const };
    const age = Date.now() - ts;
    if (age > HEARTBEAT_STALE_MS) {
      return { ok: false, status: 'stale' as const, ageMs: age };
    }
    return { ok: true, status: 'alive' as const, ageMs: age };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error' as const };
  }
}

export const checkActiveMissionWorker = () =>
  checkHeartbeat(ACTIVE_MISSION_WORKER_HEARTBEAT_KEY);
export const checkLiquidationWatcher = () =>
  checkHeartbeat(LIQUIDATION_WATCHER_HEARTBEAT_KEY);
/** M4 · S5-c: arena worker nabzı (`health:heartbeat:skArena`); raporlanır, üst `status`u boyamaz. */
export const checkSkArenaWorker = () => checkHeartbeat(SK_ARENA_HEARTBEAT_KEY);

export async function checkDb() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, status: 'ok' };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error', error };
  }
}

/**
 * X418: uçuşta TEK prob. `/health` artık denetimi süreyle keser
 * (`sinirli-kontrol.ts`) ama alttaki `listUsers` sürer (firebase-admin 25 sn ×
 * 4 yeniden deneme); her çağrı yenisini açsaydı asılı istekler birikirdi.
 * Süren prob varken gelen çağrı aynı sözü bekler.
 */
let firebaseUcusta: Promise<{ ok: boolean; status: string; error?: unknown }> | null = null;

export function checkFirebaseAdmin() {
  if (!firebaseUcusta) {
    firebaseUcusta = (async () => {
      try {
        await admin.auth().listUsers(1);
        return { ok: true, status: 'ok' };
      } catch (error) {
        logger.error(error as Error);
        return { ok: false, status: 'error', error };
      }
    })().finally(() => {
      firebaseUcusta = null;
    });
  }
  return firebaseUcusta;
}

/**
 * ═══ POSTA YOLU NÖBETİ (2026-08-19) — bugün SESSİZCE ÖLDÜĞÜ İÇİN VAR ═══
 *
 * OLAN: Gmail SMTP kimlik bilgisi geçersizleşti (`535-5.7.8 BadCredentials`,
 * `EAUTH`). Sonuç yalnız ön-kayıt değil — `auth.controller` AYNI transporter'ı
 * kullanıyor ve hata GİRİŞ seviyesinde (mesaj başına değil), yani **oyuna
 * kaydolmak isteyen hiç kimse doğrulama kodunu alamıyordu.** Hunideki en sıcak
 * adım ölmüştü ve HİÇBİR KAPI SORMUYORDU: `/health` db · firebase · redis ·
 * worker · vitrin denetliyordu, posta yolunu denetlemiyordu.
 *
 * Ders (bu depoda üçüncü kez): bir sistemin en sıcak adımını denetlemeyen
 * kapı, o adımın sessizce ölmesine izin verir.
 *
 * ── TASARIM KISITLARI ─────────────────────────────────────────────────────
 * · `verify()` SMTP'ye GERÇEK bir bağlantı + AUTH yapar. Her `/health`
 *   çağrısında koşarsa sağlayıcıyı döver ve hız-sınırı yer → **TTL'li önbellek**
 *   (5 dk). LB probe'ları dakikada onlarca kez vurabilir.
 * · İlk çağrıda sonuç henüz YOKSA `unknown` döner — **"ok" DEMEZ**.
 *   Bilinmeyeni temiz saymak bu depoda en pahalı hatadır (`/health` bir kez
 *   "hiç bakmadım"ı "clean" sanmıştı).
 * · Denetim ASENKRON tazelenir: istek yolu SMTP el sıkışmasını BEKLEMEZ,
 *   `/health` gecikmesi artmaz.
 */
type PostaDurum = { ok: boolean; status: 'ok' | 'error' | 'unknown'; code?: string; ranAt?: string };
let postaSon: PostaDurum | null = null;
let postaTazelemeZamani = 0;
let postaTazeleniyor = false;
const POSTA_TTL_MS = 5 * 60 * 1000;

/**
 * PROBUN KENDİ ZAMAN SINIRI — mandal SONSUZA DEK kilitlenemez (2026-08-27).
 *
 * 🔴 ÖLÇÜLEN KUSUR: `postaTazeleniyor` zaman sınırsız bir mandaldı. Havuzlu
 * transporter'ın (`pool: true`, `maxConnections: 3`) üç bağlantısı da meşgul
 * ya da bozuksa `verify()` boşta bir bağlantı için SONSUZA DEK bekler —
 * `finally` hiç koşmaz, mandal açık kalmaz, ve `checkMailTransport` her
 * çağrıda ANINDA eski hükmü döndürür.
 *
 * Prod'da tam bu yaşandı: boot anında tek bir geçici throttle (`EAUTH`)
 * hükmü dondurdu ve `/health` DAKİKALARCA aynı `ranAt` ile `degraded` dedi —
 * oysa aynı anda TAZE bir bağlantı 3/3 OK veriyordu. Yani sağlık sinyali
 * YANLIŞ BİR HÂLDE DONMUŞTU ve okuyanı olmayan bir parola arayışına
 * gönderirdi ([[feedback_vakum_basari]] ailesi: araç koştu, sayı üretti, ve
 * sayı bayat bir gerçeğe dayanıyordu).
 *
 * ⚠ `connectionTimeout`/`greetingTimeout` bunu KAPSAMAZ: onlar bağlantı ve
 * selamlama içindir, HAVUZDA SIRA BEKLEMEK için değil.
 */
const POSTA_PROB_TIMEOUT_MS = 10_000;

/**
 * Doğrulayıcı ENJEKTE EDİLEBİLİR — `transporter.verify` prototipte yaşıyor ve
 * doğrudan casuslanamıyor. Gerçek nesneye dokunmadan ölçmek, aynı zamanda
 * testin YANLIŞLIKLA canlı SMTP'ye bağlanmasını da engeller.
 */
let postaDogrulayici: () => Promise<unknown> = () => transporter.verify();

async function postaTazele(): Promise<void> {
  if (postaTazeleniyor) return;
  postaTazeleniyor = true;
  try {
    // ⚠ YARIŞ: `verify()` asılı kalsa bile `finally` koşar ve mandal açılır.
    await Promise.race([
      postaDogrulayici(),
      new Promise((_, red) =>
        setTimeout(
          () => red(Object.assign(new Error('mail probe timeout'), { code: 'PROBE_TIMEOUT' })),
          POSTA_PROB_TIMEOUT_MS,
        ).unref?.(),
      ),
    ]);
    postaSon = { ok: true, status: 'ok', ranAt: new Date().toISOString() };
  } catch (error: any) {
    // `code` KRİTİK: EAUTH (kimlik) ile ECONNECTION (ağ) apayrı arızalar ve
    // apayrı müdahale ister. "error" demek yetmez, HANGİ hata söylenir.
    postaSon = {
      ok: false,
      status: 'error',
      code: error?.code ?? 'UNKNOWN',
      ranAt: new Date().toISOString(),
    };
    logger.error('health.mail.failed', { code: error?.code, message: error?.message });
  } finally {
    postaTazelemeZamani = Date.now();
    postaTazeleniyor = false;
  }
}

export async function checkMailTransport(): Promise<PostaDurum> {
  if (Date.now() - postaTazelemeZamani > POSTA_TTL_MS) {
    // İSTEK YOLUNU BEKLETMEZ — sonuç bir sonraki çağrıda taze olur.
    void postaTazele();
  }
  return postaSon ?? { ok: true, status: 'unknown' };
}

/** Test kapısı — nöbetin üç hâlini kurmak için. */
export function __setMailStatusForTest(v: PostaDurum | null, zaman = Date.now()): void {
  postaSon = v;
  postaTazelemeZamani = zaman;
  // MANDAL DA SIFIRLANIR — savunma amaçlı.
  // ⚠ ÖLÇÜLEMEDİ VE BU YAZILI: zaman sınırı eklendikten sonra mandal her
  // koşuda zaten açılıyor, yani bu satırı sökmek davranışı DEĞİŞTİRMİYOR
  // ([[feedback_mutasyon_yesil_kalirsa]]). Kalıyor çünkü ucuz ve bir gün
  // zaman sınırı değişirse tek savunma o olur — ama ölçülmediği bilinsin.
  postaTazeleniyor = false;
}

/** Test kapısı — mandalın kendisi ölçülebilsin. */
export function __mailProbeBusyForTest(): boolean {
  return postaTazeleniyor;
}

/** Test kapısı — asılı bir prob simüle edilir. */
export async function __runMailProbeForTest(dogrulayici?: () => Promise<unknown>): Promise<void> {
  const onceki = postaDogrulayici;
  if (dogrulayici) postaDogrulayici = dogrulayici;
  try {
    await postaTazele();
  } finally {
    postaDogrulayici = onceki;
  }
}

/**
 * ═══ SEZON ZİNCİRİ PROBU (2026-08-19) ═══
 *
 * NEDEN: Highway Pass kataloğun TEK tekrarlanan gelir hattı ve Sezon 1 bir
 * kez SESSİZCE 0 premium satışla kapandı. Zincir denetimi yazıldı ama onu
 * KİMSE KOŞMUYORDU — bir nöbet ancak bir kapı onu çağırıyorsa nöbettir.
 * Devir gecesi (21:13Z) bir şey ters giderse `/health` ANINDA söyleyecek.
 *
 * TASARIM — posta probuyla AYNI sözleşme, aynı gerekçelerle:
 *  · TTL'li (10 dk): beş DB sorgusu her `/health` çağrısında koşamaz; LB
 *    probe'ları dakikada onlarca kez vurur.
 *  · ASENKRON tazeleme: istek yolu sorguları BEKLEMEZ.
 *  · Sonuç yoksa `unknown` — "ok" DEMEZ. Bilinmeyeni temiz saymak bu
 *    depoda en pahalı hata (`storefront` aynı dersle üç hâle ayrılmıştı).
 *  · TTL posta probundan (5 dk) UZUN: sezon durumu dakikalar içinde
 *    değişmez, ama devir anında 10 dk içinde görünür olur.
 */
type SezonDurum = {
  ok: boolean;
  /**
   * `planned` (2026-08-20): bulgu VAR ama bugünün olayı DEĞİL — devre ufuk
   * kadar süre var. `ok: true` taşır, yani `/health` özetini degraded YAPMAZ;
   * bulgu yine de `season` bloğunda başlığıyla GÖRÜNÜR.
   */
  status: 'ok' | 'issues' | 'unknown' | 'planned';
  count?: number;
  first?: string;
  ranAt?: string;
};
let sezonSon: SezonDurum | null = null;
let sezonZaman = 0;
let sezonKosuyor = false;
const SEZON_TTL_MS = 10 * 60 * 1000;

async function sezonTazele(): Promise<void> {
  if (sezonKosuyor) return;
  sezonKosuyor = true;
  try {
    const bulgular = await seasonChainFindings(new Date(), true);
    sezonSon =
      bulgular.length === 0
        ? { ok: true, status: 'ok', ranAt: new Date().toISOString() }
        : (() => {
            // ── AĞIR ↔ PLANLAMA AYRIMI (2026-08-20) ────────────────────
            // Bulgu ASLA gizlenmez; ama `/health` özetini yalnız AĞIR olan
            // kırmızıya boyar. Sebep aynı turda yaşandı: ardıl-sezon bulgusu
            // devre 29 gün varken de canlı kesintiyle aynı şiddetteydi ve
            // `/health` bir AY boyunca `degraded` kalacaktı — kalıcı degraded
            // bir sinyali gürültüye çevirir ve bir sonraki GERÇEK ihlal onun
            // içinde kaybolur.
            const agirlar = bulgular.filter(b => b.agir);
            const varsayilan = {
              count: bulgular.length,
              // İLK bulgunun başlığı basılır: "issues: 3" demek müdahale
              // ettirmez, NE olduğunu söylemek ettirir.
              first: (agirlar[0] ?? bulgular[0]).baslik,
              ranAt: new Date().toISOString(),
            };
            return agirlar.length > 0
              ? { ok: false, status: 'issues' as const, ...varsayilan }
              // `planned`: iş VAR ve görünür, ama bugünün olayı DEĞİL.
              // `ok: true` — çünkü sistem sağlıklı; eksik olan bir SEED.
              : { ok: true, status: 'planned' as const, ...varsayilan };
          })();
    // Log yalnız AĞIR bulguda `error` seviyesinde — `planned` bir uyarıdır,
    // hata değil; error kanalını doldurursa gerçek hatalar görünmez olur.
    if (sezonSon && !sezonSon.ok) {
      logger.error('health.season.issues', { count: bulgular.length, bulgular });
    } else if (sezonSon?.status === 'planned') {
      logger.warn('health.season.planned', { count: bulgular.length, first: sezonSon.first });
    }
  } catch (error: any) {
    sezonSon = { ok: false, status: 'issues', count: -1, first: `denetim düştü: ${error?.message}`, ranAt: new Date().toISOString() };
    logger.error('health.season.failed', { message: error?.message });
  } finally {
    sezonZaman = Date.now();
    sezonKosuyor = false;
  }
}

export async function checkSeasonChain(): Promise<SezonDurum> {
  if (Date.now() - sezonZaman > SEZON_TTL_MS) {
    void sezonTazele();
  }
  return sezonSon ?? { ok: true, status: 'unknown' };
}

/** Test kapısı — üç hâli kurmak için. */
export function __setSeasonStatusForTest(v: SezonDurum | null, zaman = Date.now()): void {
  sezonSon = v;
  sezonZaman = zaman;
}

export async function checkRedis() {
  try {
    const ok = (await redisClient.ping()) === 'PONG';
    return { ok, status: ok };
  } catch (error) {
    logger.error(error);
    return { ok: false, status: 'error', error };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
/**
 * 🔴 APPLE DOĞRULAMA HAZIRLIĞI — İLK MÜŞTERİ, İLK KOŞU OLMAMALI (2026-08-22)
 *
 * ÖLÇÜLDÜ: prod loglarında `apple-jws` satırı **0**, Apple webhook izi **0**
 * (9.238 satır tarandı, vakum doğrulandı). Yani makbuz/bildirim doğrulama
 * yolu bu örnekte HİÇ KOŞMAMIŞ — `getVerifier()` tembel (`if (verifierInstance)
 * return`), ilk gerçek satın almada kurulacak.
 *
 * Sonuç: yapılandırma yanlışsa bunu öğreneceğimiz an, İLK ÖDEYEN MÜŞTERİNİN
 * olayının düştüğü andır. Ve planın tekrarladığı kural: *"ilk kohort BİR KEZ
 * gelir."*
 *
 * Somut kırılganlık: `APPLE_APP_ID` env değişkeni tüm depoda YALNIZ İKİ yerde
 * geçiyor — ikisi de `apple.jws-verifier.ts`in kendi içinde. Hiçbir kontrol
 * listesinde, deploy adımında ya da sağlık ucunda YOK. Yokluğu yalnız bir
 * `logger.warn` üretiyor; o da kimsenin okumadığı bir satır. Production'da
 * eksikse App Store Server Notification doğrulaması düşer → abonelik
 * yenileme/iade/grace olayları İŞLENMEZ (ödeyen oyuncunun hakkı sessizce
 * güncellenmez).
 *
 * Bu kontrol o koşulu ÖNCEDEN görünür kılar. `mail`/`season` ile AYNI
 * sözleşme: HTTP 200 KALIR (API sağlıklı, oyun oynanır) ama `status` DÜŞER.
 * Deploy'u kırmaz — çünkü rollback eksik bir env değişkenini ONARMAZ; doğru
 * davranış GÖRÜNÜR KILMAKTIR (health-verdict'in VERİ/ALTYAPI ayrımı).
 *
 * ⚠ Doğrulayıcı BURADA KURULMAZ: kurmak yan etkidir (tembel singleton'ı
 * ısıtır) ve bir sağlık ucunun işi değildir. Yalnız ÖN KOŞULLAR okunur.
 */
type AppleDurum = {
  ok: boolean;
  status: 'ok' | 'issues' | 'unknown' | 'sandbox';
  env?: 'production' | 'sandbox';
  not?: string;
  eksikler?: string[];
  ranAt?: string;
};

/** `<SECRETS_DIR>/apple-root-ca` — çağrı anında (worktree `SECRETS_DIR` ile). */
const appleRootCaKlasoru = (): string => sirYolu('apple-root-ca');
const APPLE_ROOT_CA_FILES = ['AppleRootCA-G3.cer', 'AppleRootCA-G2.cer'] as const;

export function checkAppleReadiness(): AppleDurum {
  try {
    const sandbox = process.env.APPLE_IAP === 'sandbox';
    const env = sandbox ? ('sandbox' as const) : ('production' as const);
    const eksikler: string[] = [];

    // 1) Kök sertifika — en az biri olmalı, yoksa doğrulayıcı KURULAMAZ.
    const certVar = APPLE_ROOT_CA_FILES.some(f =>
      fs.existsSync(path.join(appleRootCaKlasoru(), f)),
    );
    if (!certVar) eksikler.push('apple-root-ca (AppleRootCA-G3/G2 .cer)');

    // 2) `APPLE_APP_ID` — production doğrulayıcısı onu ZORUNLU tutar.
    //
    // 🔴 ARTIK HER AYARDA SORULUR (2026-09-15 · iki ortamlı doğrulama, 21.267).
    // Eskiden yalnız production ayarında soruluyordu ve sandbox'ta eksikliği
    // bulgu değildi — sandbox ayarında production doğrulayıcısı hiç
    // kurulmuyordu. Artık kuruluyor: sandbox ayarında App Store'dan gelen
    // (production) satın almayı ÖTEKİ ortam olarak o doğruluyor
    // (`apple.jws-verifier.ts § ikiOrtamla`). Oyun mağazada; bu değer eksikse
    // ayar ne olursa olsun gerçek satın almalar düşer. Yanlış alarm değil,
    // sessiz kaybın kendisi.
    //
    // 🔴 VARLIK YETMEZ, ŞEKİL DE DENETLENİR (G-3, 2026-08-30). Eski satır
    // yalnız `!process.env.APPLE_APP_ID` bakıyordu; **bozuk bir değer
    // truthy'dir** ⇒ prob "tamam" derdi. Oysa `parseInt('abc')` → `NaN`,
    // Apple kütüphanesinin `=== undefined` korumasından GEÇER ve sonra HER
    // bildirimi `INVALID_APP_IDENTIFIER` ile reddettirir. Yani prob, kontrol
    // ettiğini sandığı şeyi kontrol etmiyordu ([[feedback_vakum_basari]]).
    const appleAppIdHam = (process.env.APPLE_APP_ID ?? '').trim();
    if (!appleAppIdHam) eksikler.push('APPLE_APP_ID');
    else if (!/^\d+$/.test(appleAppIdHam)) {
      eksikler.push('APPLE_APP_ID (sayısal değil — NaN her bildirimi reddettirir)');
    }

    // 🔴 SANDBOX "OK" DEĞİLDİR, "HENÜZ CANLI DEĞİL"DİR (2026-08-22).
    //
    // İlk deploy'da bu ayak `{status:'ok', env:'sandbox'}` döndü ve o BUGÜN
    // İÇİN DOĞRU: TestFlight satın almaları sandbox'tır. Ama iki kelime yan
    // yana okununca "hazır" gibi görünüyor — oysa App Store'a çıkıldığı gün
    // `APPLE_IAP` production'a çevrilmezse İLK GERÇEK MÜŞTERİNİN makbuzu
    // doğrulanamaz. Ve o günü hatırlatan hiçbir şey yoktu.
    //
    // Bu yüzden sandbox `ok` DEĞİL `sandbox` durumuyla basılır: `/health`
    // özetini degraded YAPMAZ (bugün bir kusur yok) ama "ok" diye de
    // OKUNMAZ. Gizlemek ile önceliklendirmek farklı şeylerdir — `season`ın
    // `planned` hâliyle birebir aynı sözleşme.
    //
    // ⚠ 2026-09-15 — oyun mağazada ve doğrulama iki ortamlı: sandbox ayarı
    // gerçek satın almayı artık DÜŞÜRMEZ, yalnız her alımı bir Apple çağrısı
    // uzatır (önce sandbox ucu 404, sonra production ucu). Hâl yine `sandbox`
    // basılır, çünkü doğru ayar hâlâ production; `not` bunu söyler.
    const durum = eksikler.length ? ('issues' as const) : sandbox ? ('sandbox' as const) : ('ok' as const);
    return {
      ok: eksikler.length === 0,
      status: durum,
      env,
      ...(sandbox
        ? {
            not:
              'Ayar sandbox: App Store satın almaları önce sandbox ucunda aranır, 404 sonrası ' +
              'production ucunda doğrulanır (her alımda +1 Apple çağrısı) — App Store yayınında ' +
              'APPLE_IAP production olmalı',
          }
        : {}),
      ...(eksikler.length ? { eksikler } : {}),
      ranAt: new Date().toISOString(),
    };
  } catch (error) {
    logger.error(error);
    // "Bakamadım" ile "temiz" AYNI ŞEY DEĞİLDİR — bilinmeyen `ok:false`tur.
    return { ok: false, status: 'unknown' };
  }
}
