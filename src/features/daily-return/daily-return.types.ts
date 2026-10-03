/**
 * FAZ-2 — Daily Return DTO'ları.
 * Server hesaplar, iOS dumb-render eder: slot state'leri ('claimed' |
 * 'next' | 'upcoming') dahil hiçbir takvim mantığı istemcide yaşamaz.
 */

export interface DailyReturnItemGrantDto {
  itemCode: string;
  quantity: number;
  level: number;
}

export interface DailyTrackSlotDto {
  day: number;
  gold: number;
  items: DailyReturnItemGrantDto[];
  milestone: boolean;
  state: 'claimed' | 'next' | 'upcoming';
}

export interface DailyHomeDto {
  available: boolean;
  serverNow: string;
  today?: {
    dateKey: string;
    cycleDay: number;
    claimable: boolean;
    claimed: boolean;
    nextClaimAt: string | null;
    /**
     * KARAR 53 (d) — bugünün ödülü bu hesapta TOPLANABİLİR mi (Classic ödül
     * yüklemi, `claimDaily` kapısıyla aynı kaynak). `claimable` takvim
     * gerçeğidir (bugün alınmadı); bu alan kapı gerçeğidir.
     */
    rewardEligible: boolean;
  };
  streak?: { current: number; longest: number };
  /** 28 satır — takvim istemciye TAM görünür (loot box yok). */
  track?: DailyTrackSlotDto[];
}

export interface DailyClaimResultDto {
  claimed: boolean;
  alreadyClaimed: boolean;
  day: number;
  milestone: boolean;
  reward: { gold: number; items: DailyReturnItemGrantDto[] };
  streak: { current: number; longest: number };
  nextCycleDay: number;
  nextClaimAt: string;
  serverNow: string;
}
