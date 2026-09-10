/**
 * ═══ §12 SERVİS YASASI — kural modülde DURMAZ, uçta KOŞAR ═══════════════════
 *
 * `vitrine-seyirci.test.ts` yasaları SAF fonksiyonlarda çivilerken bir boşluk
 * bırakır ve bu depoda o boşluğun adı vardır: **kural doğru koşuyor olabilir
 * ama BESLEMESİ boşaltılmış olabilir** — hiçbir davranış testi oraya
 * ulaşmıyorsa mutasyon yeşil kalır ([[feedback_mutasyon_yesil_kalirsa]]).
 *
 * Bu nöbet servisi GERÇEKTEN koşturur: prisma taklit edilir, ama `lfaSira`,
 * kapı, süzgeç ve zarf GERÇEK koddur. Yani "uç kapıyı çağırıyor mu",
 * "kapalıyken satır çekiliyor mu", "envanter sızıyor mu" soruları ÖLÇÜLÜR.
 *
 * ⚠ Prisma taklidi bir DB testi DEĞİLDİR ve öyle sunulmaz: kanıtladığı şey
 *   SORGU ŞEKLİ ve KARAR AKIŞIDIR, canlı veri değil.
 */
import { HttpError } from '../../src/core/types/error';

const db = {
  user: { findUnique: jest.fn(), findMany: jest.fn() },
  lfaLeaderboard: { findUnique: jest.fn(), count: jest.fn() },
  userItem: { findMany: jest.fn() },
};

jest.mock('../../src/core/config/db', () => ({ __esModule: true, default: db }));

import { seyirciVitrini } from '../../src/features/showcase/seyirci/seyirci.service';

const HEDEF = {
  id: 'user_hedef_1',
  username: 'reader',
  name: 'Reader',
  avatarUrl: 'https://x.invalid/a.png',
  showcase: ['ui_1', 'ui_2'],
  showcaseSlotBonus: 0,
};

/** Vitrindeki iki satır — gerçek Prisma şekliyle (id/itemId/quantity dâhil). */
const VITRIN_SATIRLARI = [
  {
    id: 'ui_1',
    level: 4,
    acquisition: 'EARNED_RANK',
    gildedAt: new Date('2026-09-01T00:00:00Z'),
    item: { name: 'Rank Relic', imageUrl: 'https://x.invalid/r.png' },
  },
  {
    id: 'ui_2',
    level: 0,
    acquisition: 'PURCHASED_GOLD',
    gildedAt: null,
    item: { name: 'Bought Costume', imageUrl: 'https://x.invalid/b.png' },
  },
];

function kur(opts: { sira: number | null; showcase?: string[] }) {
  db.user.findUnique.mockResolvedValue({ ...HEDEF, showcase: opts.showcase ?? HEDEF.showcase });
  db.user.findMany.mockResolvedValue([]); // bot yok
  if (opts.sira === null) {
    db.lfaLeaderboard.findUnique.mockResolvedValue(null); // tahtada satır yok
  } else {
    db.lfaLeaderboard.findUnique.mockResolvedValue({
      bestScore: 4200,
      mr: 1.5,
      bestScoredAt: new Date('2026-09-09T10:00:00Z'),
    });
    // Üç dönem de aynı sırayı verir (kapı en iyisini seçer).
    db.lfaLeaderboard.count.mockResolvedValue(opts.sira - 1);
  }
  db.userItem.findMany.mockImplementation((args: { where?: Record<string, unknown> }) => {
    const w = (args?.where ?? {}) as Record<string, unknown>;
    if (w.id) return Promise.resolve(VITRIN_SATIRLARI); // vitrin satırları
    return Promise.resolve([]); // kimlik parçaları
  });
}

describe('§12 SERVİS — kapı gerçekten uçta koşuyor', () => {
  it('🔴 sıralı yüzün İÇİNDEKİ oyuncunun vitrini yabancıya AÇILIR', async () => {
    kur({ sira: 5 });
    const z = await seyirciVitrini('viewer_1', 'reader');
    expect({ state: z.state, witnessed: z.witnessed, relic: z.relics.length }).toEqual({
      state: 'WITNESSED',
      witnessed: true,
      relic: 2,
    });
    expect(z.standing).toEqual({ periodType: 'MONTHLY', rank: 5 }); // eşitlikte uzun dönem
    expect(z.viewerIsOwner).toBe(false);
  });

  it('🔴 dilimin DIŞINDAKİ oyuncunun vitrini yabancıya KAPALI', async () => {
    kur({ sira: 101 });
    const z = await seyirciVitrini('viewer_1', 'reader');
    expect({ state: z.state, relic: z.relics.length, standing: z.standing }).toEqual({
      state: 'UNWITNESSED',
      relic: 0,
      standing: null,
    });
  });

  it('🔴 KAPALIYKEN satır HİÇ ÇEKİLMEZ — "boşalt" değil, "hiç okuma"', async () => {
    kur({ sira: 101 });
    await seyirciVitrini('viewer_1', 'reader');
    expect({
      userItemSorgusu: db.userItem.findMany.mock.calls.length,
      neden: 'Zarf sonradan boşaltılıyorsa veri yine de okunmuştur; kapalı vitrin okunmamalıdır.',
    }).toMatchObject({ userItemSorgusu: 0 });
  });

  it('🔴 tahtada HİÇ satırı olmayan oyuncu (uydurma sıra yok) → kapalı', async () => {
    kur({ sira: null });
    const z = await seyirciVitrini('viewer_1', 'reader');
    expect(z.witnessed).toBe(false);
    expect(db.lfaLeaderboard.count).not.toHaveBeenCalled();
  });

  it('🔴 SAHİP kapalı vitrinini görür ama durumu DÜRÜST okur', async () => {
    kur({ sira: 101 });
    const z = await seyirciVitrini(HEDEF.id, 'reader');
    expect({ owner: z.viewerIsOwner, state: z.state, relic: z.relics.length }).toEqual({
      owner: true,
      state: 'UNWITNESSED',
      relic: 2,
    });
    expect(z.copy.body.en).toMatch(/mirror/i);
  });

  it('🔴 GÖRSEL DİL uçta da ayrışıyor: kazanılan altın, satın alınan nötr', async () => {
    kur({ sira: 1 });
    const z = await seyirciVitrini('viewer_1', 'reader');
    expect(z.relics.map(r => ({ name: r.name, tone: r.tone, seal: r.seal?.code ?? null }))).toEqual([
      { name: 'Rank Relic', tone: 'brandGold', seal: 'EARNED_RANK' },
      { name: 'Bought Costume', tone: 'brandMuted', seal: null },
    ]);
    // Yaldız AYRI kanal: satın alınmış parça yaldızlı olsaydı da çerçeve nötr kalırdı.
    expect(z.relics[0].gild?.tone).toBe('brandGold');
    expect(z.relics[1].gild).toBeNull();
  });

  it('🔴 ham anahtar / envanter miktarı uçtan ÇIKMAZ', async () => {
    kur({ sira: 1 });
    const z = await seyirciVitrini('viewer_1', 'reader');
    const govde = JSON.stringify(z);
    for (const gizli of ['ui_1', 'ui_2', HEDEF.id]) {
      expect({ gizli, sizdiMi: govde.includes(gizli) }).toEqual({ gizli, sizdiMi: false });
    }
  });

  it('🔴 vitrin sırası SAHİBİN dizdiği sıradır (harita atlamaz)', async () => {
    kur({ sira: 1, showcase: ['ui_2', 'ui_1'] });
    const z = await seyirciVitrini('viewer_1', 'reader');
    expect(z.relics.map(r => r.name)).toEqual(['Bought Costume', 'Rank Relic']);
  });

  it('🔴 olmayan oyuncu 404 — sessiz boş zarf DEĞİL', async () => {
    db.user.findUnique.mockResolvedValue(null);
    await expect(seyirciVitrini('viewer_1', 'hayalet')).rejects.toBeInstanceOf(HttpError);
    await expect(seyirciVitrini('viewer_1', 'hayalet')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('🔴 sıra sorgusu ÜÇ canlı dönemi de yoklar (tek dönemle yetinmez)', async () => {
    kur({ sira: 50 });
    await seyirciVitrini('viewer_1', 'reader');
    const donemler = db.lfaLeaderboard.findUnique.mock.calls.map(
      (c: [{ where: { userId_periodType_periodStart: { periodType: string } } }]) =>
        c[0].where.userId_periodType_periodStart.periodType,
    );
    expect([...donemler].sort()).toEqual(['DAILY', 'MONTHLY', 'WEEKLY']);
  });
});
