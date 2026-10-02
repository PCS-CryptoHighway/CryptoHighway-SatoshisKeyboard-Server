/**
 * KESİM VEKTÖRLERİ — prototip `tests/cutoff.test.ts` + `tests/craft.test.ts`
 * sunucu kural dosyasına karşı (M3 · S3-A, 2026-09-28) + boards ⓘ doğruluğu.
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ; yalnız saf `kesim.rules.ts` ve katalog okur.
 * Her vektör prototipteki satırına iz taşır (`sk-prototype/tests/…:satır`).
 *
 * Taşınanlar (11): cutoff.test.ts "cutoff record" 3 · "keeper shield" 2 ·
 * "Arcade lane" 1 · craft.test.ts "lane rewards" 3 · "competition windows" 2.
 * + sk-craft-kulvar (2026-10-02): craft.test.ts "Craft boards" oyuncusunun
 * ölçüsü (:52-60) `craftOlculeri` ile — bot nüfusu değil, yalnız oyuncu satırı;
 * `account` sunucu ölçüsüyle (Σ net / Σ teminat; prototipin `startBalance`i
 * ölçülemedi — yazılı sapma).
 * TAŞINMAYANLAR (6, yazılı sınır): cutoff.test.ts "presenter top 3 override" 3
 * (`presenterTopRanks` oyuncuyu ilk 3'e YERLEŞTİRİR — sıra uydurmak; K4 kalıbı,
 * plan §0.3 "her şey gerçek") · craft.test.ts "Craft boards" 3 (`craftBoards` /
 * `periodBoard` tohumdan sahte oyuncu üretir; taşınmadı — gerçek craft kaynağı
 * M2 S2-b ile `LaneSource('craft')` olarak takılır, M3 §10 #2).
 *
 * Prototipin `txSignature.length > 80` iddiası (uydurma Solana imzası) burada
 * `digest` = sha256 (64 hex) iddiasına dönüştü; gerçek imza servis katmanında
 * (`sk-kesim.test.ts` K12).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { DEMO, KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config';
import { sha256Hex } from '../../src/features/sk-cekirdek/sha256.rules';
import { LANE_POOL_KEYS, laneReward, rentInKeys, teamSplit } from '../../src/features/sk-ilerleme/rewards.rules';
import {
  bekleyenPencereler,
  buildCutoffRecord,
  craftOlculeri,
  closesMonth,
  closesWeek,
  goldTamSayi,
  h2oCenti,
  nextCutoffAt,
  odenenPay,
  siralamaYap,
  utcMidnight,
  type CraftBoards,
  type LaneBoard,
} from '../../src/features/sk-kesim/kesim.rules';

function lane(rank: number | null, reward: number): LaneBoard {
  return { you: rank ? { rank, value: 4.2 } : null, yourReward: reward };
}

const craft: CraftBoards = {
  tradeAvg: lane(1, laneReward(1)),
  account: lane(150, 0),
  team: { you: { rank: 2, name: 'Night Shift', score: 3 }, yourShare: 0.25, yourReward: laneReward(2) * 0.25 },
};

const base = { id: 'c1', cutoffAt: 86_400_000, windowStart: 0, scheduled: true, craft, play: { rank: 10, value: 3 }, weekly: null, monthly: null, solUsd: 150, craftTrades: 3 };

describe('cutoff record (sk-prototype/tests/cutoff.test.ts:29-53)', () => {
  it('adds every paid lane and takes the token account rent from the first KEYS reward (:30-39)', () => {
    const r = buildCutoffRecord({ ...base, firstKeysPaid: false });
    const gross = Math.round(laneReward(1) * KEY_PER_KEYS) + Math.round(laneReward(2) * 0.25 * KEY_PER_KEYS);
    expect(r.grossKey).toBe(gross);
    expect(r.rentKey).toBe(Math.round(rentInKeys(150, 1) * KEY_PER_KEYS));
    expect(r.totalKey).toBe(gross - r.rentKey);
    expect(r.h2o).toBeGreaterThan(0);
    expect(r.gold).toBeGreaterThan(0);
    // prototip: txSignature.length > 80 (uydurma) → burada gerçek özet
    expect(r.digest).toBe(sha256Hex(`c1:${r.totalKey}:${r.h2o}:${r.gold}`));
    expect(r.digest).toHaveLength(64);
    expect(r).not.toHaveProperty('txSignature');
    expect(r).not.toHaveProperty('confirmMs');
  });

  it('charges no rent once the KEYS account exists (:41-45)', () => {
    const r = buildCutoffRecord({ ...base, firstKeysPaid: true });
    expect(r.rentKey).toBe(0);
    expect(r.totalKey).toBe(r.grossKey);
  });

  it('pays nothing and says so when the player has no paid rank (:47-52)', () => {
    const r = buildCutoffRecord({ ...base, firstKeysPaid: false, craft: null, play: { rank: null, value: null } });
    expect(r.totalKey).toBe(0);
    expect(r.rentKey).toBe(0);
    expect(r.summary).toContain('No rank');
  });
});

describe('keeper shield at the cutoff (cutoff.test.ts:98-113)', () => {
  it('takes 1 KEYS out of the reward before it is sent (:99-104)', () => {
    const plain = buildCutoffRecord({ ...base, firstKeysPaid: true });
    const kept = buildCutoffRecord({ ...base, firstKeysPaid: true, keeper: true });
    expect(kept.keeper).toBe('protected');
    expect(kept.protectionKey).toBe(100_000_000);
    expect(kept.totalKey).toBe(plain.totalKey - 100_000_000);
  });

  it('leaves the keeper without a shield when no Craft reward landed (:106-112)', () => {
    const none: CraftBoards = { ...craft, tradeAvg: lane(500, 0), team: { ...craft.team, you: null, yourShare: 0, yourReward: 0 } };
    const r = buildCutoffRecord({ ...base, craft: none, firstKeysPaid: true, keeper: true });
    expect(r.grossKey).toBe(0);
    expect(r.keeper).toBe('vulnerable');
    expect(r.protectionKey).toBe(0);
  });
});

describe('Arcade lane at the cutoff (cutoff.test.ts:115-123)', () => {
  it('pays H2O and gold on the Arcade board curve (:116-122)', () => {
    const r = buildCutoffRecord({ ...base, firstKeysPaid: true, arcade: { rank: 3 } });
    const line = r.lines.find((l) => l.lane === 'arcade');
    expect(line?.key).toBe(0);
    expect(line?.h2o).toBeGreaterThan(0);
    expect(line?.gold).toBeGreaterThan(0);
    expect(line?.h2o).toBe(Math.round(laneReward(3, DEMO.rewards.arcadeH2OPool) * 100) / 100);
    expect(buildCutoffRecord({ ...base, firstKeysPaid: true }).lines.some((l) => l.lane === 'arcade')).toBe(false);
  });
});

describe('lane rewards (sk-prototype/tests/craft.test.ts:6-26)', () => {
  it('pays 625 KEYS across the top 100 on the 1/rank curve (:7-16)', () => {
    let total = 0;
    for (let r = 1; r <= 100; r++) total += laneReward(r);
    expect(total).toBeCloseTo(LANE_POOL_KEYS, 9);
    expect(laneReward(1)).toBeCloseTo(120.49, 1);
    expect(laneReward(2)).toBeCloseTo(60.25, 1);
    expect(laneReward(10)).toBeCloseTo(12.05, 1);
    expect(laneReward(100)).toBeCloseTo(1.2, 1);
    expect(laneReward(101)).toBe(0);
  });

  it('splits a team reward by contribution and gives negatives nothing (:18-21)', () => {
    expect(teamSplit([3, 1, -2, 0, 1])).toEqual([0.6, 0.2, 0, 0, 0.2]);
    expect(teamSplit([-1, -2])).toEqual([0, 0]);
  });

  it('prices the first-reward token account rent in KEYS (:23-25)', () => {
    expect(rentInKeys(150, 1)).toBeCloseTo(0.305892, 6);
  });
});

describe('competition windows (craft.test.ts:28-39)', () => {
  it('closes the day at the next 00:00 UTC (:29-31)', () => {
    expect(nextCutoffAt(Date.parse('2026-09-15T13:00:00Z'))).toBe(Date.parse('2026-09-16T00:00:00Z'));
  });

  it('closes weeks on Monday and months on the 1st (:33-38)', () => {
    expect(closesWeek(Date.parse('2026-09-21T00:00:00Z'))).toBe(true);
    expect(closesWeek(Date.parse('2026-09-22T00:00:00Z'))).toBe(false);
    expect(closesMonth(Date.parse('2026-10-01T00:00:00Z'))).toBe(true);
  });
});

describe('sunucu yardımcıları (kesim.rules — prototipte yok)', () => {
  it('siralamaYap: skor azalan, eşitlikte userId artan, sıra boşluksuz', () => {
    expect(siralamaYap([{ userId: 'b', score: 5 }, { userId: 'a', score: 5 }, { userId: 'c', score: 9 }]))
      .toEqual([{ userId: 'c', score: 9, rank: 1 }, { userId: 'a', score: 5, rank: 2 }, { userId: 'b', score: 5, rank: 3 }]);
    expect(siralamaYap([])).toEqual([]);
  });

  it('bekleyenPencereler: bitmiş günler sırayla; kayıt yoksa boş; bugün dâhil değil', () => {
    const d0 = Date.parse('2026-09-10T00:00:00Z');
    expect(bekleyenPencereler(null, null, d0 + 5 * 86_400_000)).toEqual([]);
    expect(bekleyenPencereler(null, d0 + 3_600_000, d0 + 3 * 86_400_000 + 60_000)).toEqual([d0, d0 + 86_400_000, d0 + 2 * 86_400_000]);
    expect(bekleyenPencereler(d0 + 2 * 86_400_000, d0, d0 + 3 * 86_400_000)).toEqual([d0 + 2 * 86_400_000]);
    expect(bekleyenPencereler(d0, null, d0 + 3_600_000)).toEqual([]);
    expect(utcMidnight(d0 + 5 * 3_600_000)).toBe(d0);
  });

  it('gold tam sayı, H2O centi, ödenen pay', () => {
    expect(goldTamSayi(96.39)).toBe(96);
    expect(goldTamSayi(48.5)).toBe(49);
    expect(h2oCenti(192.78)).toBe(19278);
    expect(odenenPay(192.78, 1_000)).toBeCloseTo(0.19278, 9);
    expect(odenenPay(0, 0)).toBe(0);
  });
});

// ── boards ⓘ — bugünün koduna uyar (dogruluk.mjs `boards.*`) ─────────────────
// ── Craft (Ranked) ölçüsü — sk-craft-kulvar 2026-10-02 ──────────────────────
describe('Craft ölçüsü (sk-prototype/tests/craft.test.ts:52-60 oyuncusu; kesim ↔ /sk/terminal/lanes tek kural)', () => {
  // pnlPct 8 % (margin 500 → payout 540) ve 2 % (margin 500 → payout 510); prototip tradeAvg 5 ✓.
  const oyuncu = [
    { userId: 'amber', marginUsd: 500, payoutUsd: 540 },
    { userId: 'amber', marginUsd: 500, payoutUsd: 510 },
  ];

  it('tradeAvg = Σ pnlPct / n = 5 (craft.test.ts:57); trades = 2', () => {
    const [o] = craftOlculeri(oyuncu);
    expect(o).toMatchObject({ userId: 'amber', trades: 2 });
    expect(o!.tradeAvg).toBeCloseTo(5, 9);
  });

  it('account = Σ net / Σ teminat × 100 = 5 — prototipin net/startBalance = 0,5 (:58) TAŞINMADI: bakiye anlık görüntüsü yok, ölçülemedi', () => {
    const [o] = craftOlculeri(oyuncu);
    expect(o!.account).toBeCloseTo(5, 9); // 50 / 1000 × 100
    expect(o!.account).not.toBeCloseTo(0.5, 9); // prototip startBalance 10.000 ölçüsü değil (yazılı sapma)
  });

  it('tek işlemde tradeAvg = account; teminatı 0 satır iki ölçüye de girmez; çıktı userId artan; sıra girdiden bağımsız', () => {
    expect(craftOlculeri([{ userId: 'x', marginUsd: 100, payoutUsd: 120 }])[0]).toMatchObject({ tradeAvg: 20, account: 20, trades: 1 });
    expect(craftOlculeri([{ userId: 'x', marginUsd: 0, payoutUsd: 5 }, { userId: 'x', marginUsd: 100, payoutUsd: 120 }])[0]).toMatchObject({ tradeAvg: 20, account: 20, trades: 1 });
    expect(craftOlculeri([{ userId: 'x', marginUsd: 0, payoutUsd: 5 }])).toEqual([]);
    const a = craftOlculeri([{ userId: 'b', marginUsd: 10, payoutUsd: 11 }, { userId: 'a', marginUsd: 10, payoutUsd: 9 }, { userId: 'b', marginUsd: 30, payoutUsd: 30 }]);
    expect(a.map((o) => o.userId)).toEqual(['a', 'b']);
    expect(a[1]).toMatchObject({ trades: 2 });
    expect(a[1]!.tradeAvg).toBeCloseTo(5, 9); // (10 + 0) / 2
    expect(a[1]!.account).toBeCloseTo(2.5, 9); // 1 / 40 × 100
    expect(craftOlculeri([{ userId: 'b', marginUsd: 30, payoutUsd: 30 }, { userId: 'b', marginUsd: 10, payoutUsd: 11 }])[0]).toEqual(a[1]);
  });

  it('siralamaYap Craft skorlarında: skor azalan, eşitlikte userId artan, sıra boşluksuz', () => {
    const s = siralamaYap(craftOlculeri([{ userId: 'z', marginUsd: 10, payoutUsd: 12 }, { userId: 'a', marginUsd: 10, payoutUsd: 12 }, { userId: 'm', marginUsd: 10, payoutUsd: 13 }]).map((o) => ({ userId: o.userId, score: o.tradeAvg })));
    expect(s.map((r) => [r.userId, r.rank])).toEqual([['m', 1], ['a', 2], ['z', 3]]);
  });
});

describe('boards ⓘ', () => {
  type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string };
  const oku = (klasor: string, dosya: string): Record<string, Sayfa> =>
    (JSON.parse(readFileSync(join(__dirname, '../../src/content/sk', klasor, dosya), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;
  const EN = oku('info', 'boards.icerik.json');
  const TR = oku('info-tr', 'boards.icerik.tr.json');

  it('boards.play: bugünkü iki board ödenir, havuzlar koddan, kalan basılmaz; öteki dört tahta ödenmez', () => {
    const p = EN['boards.play']!.prototip!;
    expect(p).toContain(`cryptomarket ${DEMO.rewards.playH2OPool.toLocaleString('en-US')} H2O and ${DEMO.rewards.playGoldPool} gold`);
    expect(p).toContain(`Arcade ${DEMO.rewards.arcadeH2OPool} H2O and ${DEMO.rewards.arcadeGoldPool} gold`);
    expect(p).toMatch(/not minted/);
    // S5-ⓘ (2026-10-02): bu dört tahta sunucuda sıralıyor (M3/M4), kesim kaynağı bağlı değil → ödenmez.
    expect(p).toMatch(/The manipulation mode, LFA, Merge Fall and PvP Arena boards rank today’s players but aren’t paid yet/);
    expect(EN['boards.play']!.nasil![0]).toMatch(/H2O and gold, paid at the 00:00 UTC cutoff\. Design, not in the game yet: cosmetic/);
    expect(TR['boards.play']!.prototip).toMatch(/1\.000 H2O ve 500 gold, Arcade 400 H2O ve 250 gold; .*basılmaz/);
    expect(TR['boards.play']!.nasil![0]).toMatch(/Tasarım, henüz oyunda değil: rozet/);
  });

  it('boards.periods: günlük sunucuda; haftalık/aylık/tüm zamanlar tasarım işaretli (EN+TR)', () => {
    expect(EN['boards.periods']!.nasil![0]).toMatch(/00:00 UTC cutoff; a missed cutoff is caught up in order/);
    for (const i of [1, 2, 3]) expect(EN['boards.periods']!.nasil![i]).toMatch(/^Design, not in the game yet:/);
    for (const i of [1, 2, 3]) expect(TR['boards.periods']!.nasil![i]).toMatch(/^Tasarım, henüz oyunda değil:/);
    expect(EN['boards.periods']!.prototip).toContain(`weekly (${DEMO.rewards.weeklyPool.toLocaleString('en-US')} KEYS per lane) and monthly (${DEMO.rewards.monthlyPool.toLocaleString('en-US')})`);
  });

  it('boards.unrewarded ve boards.records: kurulmamış → nedir tasarım işaretli; kendi kaydı imzalı', () => {
    for (const k of ['boards.unrewarded', 'boards.records']) {
      expect(EN[k]!.nedir.startsWith('Design, not in the game yet:')).toBe(true);
      expect(TR[k]!.nedir.startsWith('Tasarım, henüz oyunda değil:')).toBe(true);
    }
    expect(EN['boards.records']!.prototip).toMatch(/signed by the game server \(Ed25519\)/);
    expect(TR['boards.records']!.prototip).toMatch(/Ed25519/);
    // Yasak iddialar (erisilen-bilgi-dogrulugu E1 ile aynı)
    for (const k of Object.keys(EN)) {
      const metin = [EN[k]!.nedir, ...(EN[k]!.nasil ?? []), EN[k]!.prototip ?? ''].join('\n');
      expect(metin).not.toMatch(/\b(this|your) browser\b|\bprototype\b|\bWeb Worker\b|in-game crowd/i);
    }
  });
});
