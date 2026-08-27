import { z } from 'zod';

// --- Create Room ---
export const createRoomRequestSchema = z.object({
  body: z.object({
    photonRoomId: z.string().min(1, 'Photon Room ID is required'),
    items: z.array(z.string()),
    actorNumber: z.number().positive(),
  }),
});

export const createRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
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

export const submitScoreRequestSchema = z.object({
  body: z.object({
    score: z.number().positive(),
    players: z
      .array(
        z.object({
          userId: z.string().min(1, 'User ID is required'),
          personalScore: z.number().nonnegative(),
        }),
      )
      .min(1, 'At least one player score is required'),
  }),
});

export const submitScoreCommandSchema = z.object({
  score: z.number().positive(),
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
  players: z
    .array(
      z.object({
        userId: z.string().min(1, 'User ID is required'),
        personalScore: z.number().nonnegative(),
      }),
    )
    .min(1, 'At least one player score is required'),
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
