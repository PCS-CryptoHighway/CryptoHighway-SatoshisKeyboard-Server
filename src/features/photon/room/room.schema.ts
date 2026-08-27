import { z } from 'zod';

// --- Create Room ---
export const createRoomRequestSchema = z.object({
  body: z.object({
    photonRoomId: z.string().min(1, 'Photon Room ID is required'),
    items: z.array(z.string()),
    actorNumber: z.number().positive(),
    /**
     * ODANIN KAPISI — verilmezse `PRIVATE` (servis varsayılanı).
     * ⚠ Bu alan İKİ ŞEMADAN DA geçmeli: istek şeması onu doğrular,
     * komut şeması servise taşır. Yalnız birine eklemek alanın SESSİZCE
     * düşmesine yol açar — test tam bunu yakaladı.
     */
    visibility: z.enum(['PRIVATE', 'PUBLIC']).optional(),
    /**
     * İSTENEN KADEME — ama SEÇİM DEĞİL, TALEP. Servis onu anahtara karşı
     * ölçer ve anahtar yoksa 403 döner.
     * ⚠ Şema burada bir KAPI DEĞİL: `z.string()` bilerek — bilinmeyen bir
     * kademeyi motor reddeder (`kademeAcilabilirMi`) ve hüküm TEK YERDE
     * kalır. Şemaya enum koymak kuralı ikiye böler.
     */
    tier: z.string().optional(),
  }),
});

export const createRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  /**
   * ODANIN KAPISI — verilmezse `PRIVATE`.
   * ⚠ Açık kapı bir SEÇİM olmalı, bir unutma değil.
   */
  visibility: z.enum(['PRIVATE', 'PUBLIC']).optional(),
  /**
   * İSTENEN kademe — SEÇİM DEĞİL TALEP; servis onu ANAHTARA karşı ölçer.
   * ⚠ ÜÇÜNCÜ KEZ: bir alan İSTEK şemasına eklenip KOMUT şemasına
   * eklenmezse yolda SESSİZCE düşer (`visibility` de böyle düştü). Zincir
   * dört halka: istek şeması → controller → komut şeması → servis.
   */
  tier: z.string().optional(),
  hostId: z.string().min(1, 'Host ID is required'),
  /**
   * 🔴 HANGİ OYUNUN ODASI — ve bu alan bir REFACTOR'ün kalbi (2026-08-26).
   *
   * Bu modül `photon/minerift/room/` altındaydı ve servisin içinde
   * `where: { slug: 'minerift' }` HARDCODE duruyordu. Oysa `Room` modeli
   * ZATEN oyundan bağımsız: `gameId` bir FK ve `Game` tablosunda beş kayıt var
   * (lfa · minerift · fightarena · mergefall · crypto). Yani soyutlama vardı,
   * TEK BİR SATIR onu tek oyuna kilitliyordu.
   *
   * Slug'ı parametre yapmak, "her oyun kendi oda sistemini yazar" yolunu
   * kapatır — bu deponun kayıtlı kusuru (üçüncü oyunda üçüncü kopya doğar).
   */
  gameSlug: z.string().min(1, 'Game slug is required'),
  items: z.array(z.string()),
  actorNumber: z.number().positive(),
});

// --- Join Room ---
export const joinRoomRequestSchema = z.object({
  body: z.object({
    items: z.array(z.string()),
    actorNumber: z.number().positive(),
  }),
  params: z.object({
    id: z.string().min(1, 'Room ID is required'),
  }),
});

export const joinRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
  items: z.array(z.string()),
  actorNumber: z.number().positive(),
});

// --- Leave Room ---
export const leaveRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

// --- Cancel Room ---
export const cancelRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

export const changeHostCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  newHostUserId: z.string().min(1, 'New Host User ID is required'),
});

export const startGameCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

/**
 * 🔴 HOST ARTIK SKOR BİLDİRMEZ (2026-08-27).
 *
 * Eskiden host istemcisi `score` VE her oyuncunun `personalScore`unu
 * gönderiyordu — kendi skoru dahil — ve o değer doğrudan SIRALAMA
 * TABLOSUNA gidiyordu. Yani kötü niyetli bir host kendini zirveye
 * yazabiliyordu ve bu, oyunun kendi kanonuyla (*"sıralama satın
 * alınamaz"*, çiğ çaba) doğrudan çelişiyordu.
 *
 * ⚠ Ve kusur SESSİZDİ: sıralama yalnız bir sayı gösterir, o sayının
 * nereden geldiğini söylemez.
 *
 * ⇒ İstemcinin bildirdiği tek şey NİYETTİR: "koşu bitti". Skorun kendisi
 * sunucunun KENDİ SAYDIĞI madencilikten (`Participant.comboCount`) ve
 * KENDİ ÖLÇTÜĞÜ süreden (`runningAt` → şimdi) türetilir.
 */
export const submitScoreRequestSchema = z.object({
  body: z.object({}).optional(),
});

export const submitScoreCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

/**
 * ⚠ GÖVDE BOŞ — ve bu bir DÜZELTMENİN sonucu.
 *
 * Eskiden `tier` ve `usdMultiplier` burada, yani İSTEMCİNİN GÖVDESİNDEYDİ.
 * Artık ödülün her çarpanı ODADAN okunuyor; istemcinin bildirebileceği
 * hiçbir ödül girdisi kalmadı. Şema DURUYOR çünkü rota onu çağırıyor ve
 * ileride gövdeli bir alan gerekirse yeri burasıdır.
 */
export const mineRequestSchema = z.object({
  body: z.object({}).optional(),
});

/**
 * 🔴 İSTEMCİ ARTIK ÖDÜL ÇARPANI GÖNDERMEZ (2026-08-27).
 *
 * Eskiden `tier` · `usdMultiplier` · `dimension` buradan geliyordu — yani
 * ödülün dört çarpanından ÜÇÜNÜ istemci seçiyordu. `max(10)` bir sınır
 * değil, rasyonel her istemcinin kullandığı VARSAYILANDI.
 *
 * Artık `tier`/`dimension` ODADAN okunur ve `usdMultiplier` YOKTUR: tek
 * ayar noktası `TIER_BASE_REWARD_USD`. İstemcinin bildirdiği tek şey
 * NİYETTİR — "madencilik yaptım" — ve o niyet zaten oda üyeliğiyle sınırlı.
 */
export const mineCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

/** Davet isteği — hedef GÖVDEDEN, davet eden TOKENDAN. */
export const inviteToRoomRequestSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z.object({ toUserId: z.string().min(1, 'toUserId is required') }),
});

export const inviteToRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1),
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
});

export const declineRoomInviteRequestSchema = z.object({
  params: z.object({ inviteId: z.string().min(1) }),
});

export const declineRoomInviteCommandSchema = z.object({
  inviteId: z.string().min(1),
  userId: z.string().min(1),
});
