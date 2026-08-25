/**
 * ÖDÜL KAMPANYALARI — OYUNCU UCU (2026-08-25)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * iOS `RewardViewModel.fetchCampaigns()` `GET /rewards/campaigns` çağırıyordu
 * ve o yol `requirePermission('reward/campaign/READ', ['ADMIN'])` taşıyordu
 * ⇒ **normal oyuncu her seferinde 403**; Rewards ekranı hiç dolmuyordu.
 *
 * Kusurun sınıfı bu deponun en pahalısı: hiçbir test kırılmadı, hiçbir log
 * kırmızı yanmadı. "Ekran çalışmıyor" ile "bugün içerik yok" **aynı şekle**
 * sahipti ([[feedback_vakum_basari]]).
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * 1. Oyuncu ucu YALNIZ aktif kampanyaları döndürür (pasifler sızmaz).
 * 2. Yanıt iOS `RewardCampaign`in ZORUNLU alanlarını taşır — Swift
 *    `JSONDecoder` eksik anahtarda TÜM yanıtı reddeder, yani bir alan
 *    eksikliği ekranı yine boşaltır.
 * 3. 🔴 **YOL SIRASI** — `/active`, `/:id`den ÖNCE tanımlı olmalı. Sıra
 *    bozulursa Express `active`i bir id sanar, istek ADMIN kapısına düşer
 *    ve kusur AYNI ŞEKİLDE geri gelir. Bu, düzeltmenin en kırılgan yeri;
 *    onu bir yorum değil bir TEST korur.
 */
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';

/** iOS `RewardCampaign`in opsiyonel OLMAYAN alanları. */
const IOS_ZORUNLU = ['id', 'name', 'type', 'isActive'] as const;

// ⚠ NORMAL oyuncu — admin DEĞİL. Kusurun kendisi tam olarak buydu:
// admin'le test edilseydi 403 hiç görülmezdi.
let token = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  token = user.idToken;
}, 120000);

describe('ödül kampanyaları → oyuncu ucu', () => {
  it('🔴 OYUNCU 403 ALMAZ — uç erişilebilir', async () => {
    const res = await request(app)
      .get('/rewards/campaigns/active')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).not.toBe(403);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('🔴 YOL SIRASI: `/active` bir id olarak yorumlanmıyor', async () => {
    // `/:id` ADMIN kapılı; sıra bozulursa bu istek 403 döner.
    const res = await request(app)
      .get('/rewards/campaigns/active')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('🔴 YALNIZ AKTİF: pasif kampanya sızmaz', async () => {
    const pasif = await prisma.rewardCampaign.create({
      data: { name: 'TEST PASİF', type: 'NEW_USER_DAILY', isActive: false },
    });
    const res = await request(app)
      .get('/rewards/campaigns/active')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const kodlar = (res.body.data as any[]).map(c => c.id);
    expect(kodlar).not.toContain(pasif.id);
    expect((res.body.data as any[]).every(c => c.isActive === true)).toBe(true);
  });

  it('🔴 iOS SÖZLEŞMESİ: zorunlu alanların hepsi var', async () => {
    await prisma.rewardCampaign.create({
      data: { name: 'TEST AKTİF', type: 'NEW_USER_DAILY', isActive: true },
    });
    const res = await request(app)
      .get('/rewards/campaigns/active')
      .set('Authorization', `Bearer ${token}`);
    const liste = res.body.data as any[];
    expect(liste.length).toBeGreaterThan(0);
    for (const c of liste) {
      for (const alan of IOS_ZORUNLU) {
        // Bir alan eksikse Swift TÜM yanıtı reddeder ⇒ ekran yine boşalır.
        expect(c).toHaveProperty(alan);
        expect(c[alan]).not.toBeNull();
      }
    }
  });
});
