import { MemoryCorePool } from '@prisma/client';

/** Tüm havuz türleri (iterasyon için). */
export const ALL_POOLS: MemoryCorePool[] = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'];

// FIX (audit LOW): kullanılmayan buildChallengeMessage kaldırıldı (sıfır referans).
