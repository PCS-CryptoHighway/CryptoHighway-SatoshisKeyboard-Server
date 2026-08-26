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

export const mineRequestSchema = z.object({
  body: z.object({
    tier: z.enum(['TIER_1', 'TIER_2', 'TIER_3']),
    // FAZ-0: unbounded P1X mint kapatıldı (audit: sınırsız usdMultiplier)
    usdMultiplier: z.number().positive().max(10).default(1),
    dimension: z.union([z.literal(1), z.literal(2)]).default(1),
  }),
});

export const mineCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  tier: z.enum(['TIER_1', 'TIER_2', 'TIER_3']),
  userId: z.string().min(1, 'User ID is required'),
  // FAZ-0: unbounded P1X mint kapatıldı (audit: sınırsız usdMultiplier)
    usdMultiplier: z.number().positive().max(10).default(1),
  dimension: z.union([z.literal(1), z.literal(2)]).default(1),
});
