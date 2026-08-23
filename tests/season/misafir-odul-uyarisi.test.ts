/**
 * GEREK-1076 — ÖDÜL UYGUNLUĞU ÖNCEDEN SÖYLENİR (2026-08-23)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Kural iki yarımdı ve yalnız biri kapalıydı:
 *
 *   ① "Dönem ödülleri misafir hesaplarını ATLAR"      → ✅ kapalıydı
 *      (`claimReward` → `assertLinkedAccount` → 403 ACCOUNT_LINK_REQUIRED)
 *   ② "...ve bu misafire ÖNCEDEN SÖYLENMELİ"          → 🔴 EKSİKTİ
 *
 * İkinci yarının eksikliği SESSİZDİ. Ölçülen hâl: misafir sezon şeridini
 * görüyor, HXP kazanıyor, kademe ilerliyor — ve **ancak claim'e bastığında**
 * duvara çarpıyordu. `getSeasonHome` yanıtında misafirliği bildiren tek bir
 * alan yoktu (`isGuest|guest|linkRequired` → 0 isabet).
 *
 * Emek harcandıktan SONRA söylemek, hiç söylememenin pahalı biçimidir:
 * oyuncunun kaybettiği şey ödül değil, o ödüle harcadığı ZAMANDIR. Ve bu
 * prod'da canlı bir yüzey — misafir girişi %100 açık.
 *
 * ⚠ İSTEMCİ BUNU TÜRETEMEZ: `linkedAt` istemci modelinde yok, olsaydı bile
 * kural iki yerde yazılmış olurdu. Karar sunucunun; istemci yalnız okur.
 * (Emsal ve aynı predikat: `mission.progress.isDailyStreakRewardEligible`.)
 */
import prisma from '../../src/core/config/db';
import { getSeasonHome } from '../../src/features/season/season.service';
import { isRewardEligible } from '../../src/features/user/account-link.guard';
import { resetDatabase } from '../utils/resetDatabase';

const EK = 'gerek1076';
const NORMAL = `${EK}-normal`;
const MISAFIR = `${EK}-misafir`;
const YARIM = `${EK}-yarim`; // bağlanmış ama doğrulanmamış (B2)

async function kullanici(
  id: string,
  opts: { isGuest?: boolean; linkedAt?: Date | null; isVerified?: boolean },
) {
  await prisma.user.create({
    data: {
      id,
      username: id,
      email: `${id}@t.local`,
      name: id,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
      isGuest: opts.isGuest ?? false,
      linkedAt: opts.linkedAt ?? null,
      isVerified: opts.isVerified ?? true,
    } as never,
  });
}

beforeAll(async () => {
  await resetDatabase();
  await kullanici(NORMAL, { isVerified: true });
  await kullanici(MISAFIR, { isGuest: true, isVerified: false });
  await kullanici(YARIM, { isGuest: false, linkedAt: new Date(), isVerified: false });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GEREK-1076 — sezon ödül uygunluğu ÖNCEDEN bildirilir', () => {
  it('🔴 VAKUM: üç kullanıcı da gerçekten kuruldu', async () => {
    // Bu dosyanın her iddiası bu üç satıra dayanıyor. Kurulum sessizce
    // düşerse `getSeasonHome` hepsi için aynı cevabı verir ve testler
    // boşluğa yeşil yanardı ([[feedback-vakum-basari]]).
    const n = await prisma.user.count({ where: { id: { in: [NORMAL, MISAFIR, YARIM] } } });
    expect(n).toBe(3);
  });

  it('SAF PREDİKAT: üç hâli de doğru ayırır (tek kaynak)', () => {
    expect(isRewardEligible({ isGuest: false, linkedAt: null, isVerified: true })).toBe(true);
    expect(isRewardEligible({ isGuest: true, linkedAt: null, isVerified: false })).toBe(false);
    // B2 — bağlanmış ama doğrulanmamış hesap misafir hükmündedir
    expect(isRewardEligible({ isGuest: false, linkedAt: new Date(), isVerified: false })).toBe(false);
    // Eski kullanıcılar (linkedAt=null) ETKİLENMEZ — regresyon kapısı
    expect(isRewardEligible({ isGuest: false, linkedAt: null, isVerified: false })).toBe(true);
    // Satır yoksa SUSAR
    expect(isRewardEligible(null)).toBe(true);
  });

  it('🔴 MİSAFİR: `rewardEligible` FALSE — şeride girmeden önce bilir', async () => {
    const home = await getSeasonHome(MISAFIR);
    expect(home.rewardEligible).toBe(false);
  });

  it('🔴 BAĞLANMIŞ AMA DOĞRULANMAMIŞ (B2): `rewardEligible` FALSE', async () => {
    const home = await getSeasonHome(YARIM);
    expect(home.rewardEligible).toBe(false);
  });

  it('NORMAL hesap: `rewardEligible` TRUE — mevcut davranış değişmedi', async () => {
    const home = await getSeasonHome(NORMAL);
    expect(home.rewardEligible).toBe(true);
  });

  it('alan sezon KAPALIYKEN de gelir — kart çizilmeden önce okunur', async () => {
    // `available:false` dallarında da dolu olmalı: istemci sezon kapalı
    // olsa bile misafirlik durumunu bilir ve yanlış vaat kurmaz.
    const home = await getSeasonHome(MISAFIR);
    expect(home).toHaveProperty('rewardEligible');
    expect(typeof home.rewardEligible).toBe('boolean');
  });
});
