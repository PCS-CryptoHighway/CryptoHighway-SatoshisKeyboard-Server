/**
 * BLOK 361 — CÜZDAN GEÇMİŞİNİN KAPSAMI (DERSLER KARAR 115 S1, 2026-10-16) · DB'siz nöbet
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `KARAR-NOTU-CUZDAN-GECMISI-2026-10-16.md` §4: "Hareketler" = oyunun tek defterindeki
 * (EconomyMutation) para taşıyan her satır. Filtre tür listesi değil para yüklemidir; iz
 * türleri adıyla dışarıdadır. DB davranışı: `tests/sk/sk-cuzdan-hasat.test.ts` H2 · H4–H7.
 *
 *   G1 `EconomyMutationKind` TAM bölünür: her tür ya GÖRÜNÜR listesinde ya `ETKINLIK_DISI_TURLERI`nde
 *      (ikisi ayrık, ikisinin dışında tür yok, olmayan tür yok) — yeni tür eklenince kırmızı
 *   G2 iz listesi tam olarak notun yedi türü
 *   G3 ⓘ `wallet.activity` EN + TR kapsam cümlesi ve gerçek kaynaklı örnek listesi (bayt)
 *   G4 değişmeyen alanlar aynen (başlık · nasil[1] · nasil[2] · prototip)
 *   G5 yeni cümlelerde olumsuz / inkâr sözü 0 (plan §0.3 canlı dil, KARAR 52)
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { ETKINLIK_DISI_TURLERI } from '../../src/features/sk-cuzdan/cuzdan.service';

const KOK = join(__dirname, '..', '..');

/** `economy.service.ts` › `EconomyMutationKind` birleşiminin üyeleri (yorumlar ayıklanır). */
function enumTurleri(): string[] {
  const kaynak = readFileSync(join(KOK, 'src/features/memoryCore/economy.service.ts'), 'utf8');
  let govde = kaynak.split('export type EconomyMutationKind =')[1];
  govde = govde.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  govde = govde.split(';')[0];
  return [...govde.matchAll(/\|\s*'([A-Z0-9_]+)'/g)].map((m) => m[1]);
}

/** Para taşıyan, cüzdan geçmişinde görünen türler (KARAR 115). Yeni tür buraya YA DA iz listesine girer. */
const GORUNUR = [
  // CH 1.3 ödülleri ve hareketleri (KARAR 115 §1.2 — 361'den önce görünmüyordu)
  'DAILY_CHALLENGE_REWARD', 'DAILY_RETURN_REWARD', 'STREAK_DAILY_REWARD', 'QUEST_REWARD', 'GENERIC_REWARD',
  'IAP_GRANT', 'LFA_HARVEST', 'LFA_ULTIMATE_GOLD', 'AD_REWARD', 'MINIGAME_REWARD', 'SEASON_REWARD',
  'SEASON_PASS_GRANT', 'EVENT_REWARD', 'VIP_STIPEND', 'ORDER_REWARD', 'TRADE_SETTLEMENT', 'MARKET_FILL',
  'SUBSCRIPTION_STIPEND', 'ADMIN_ADJUSTMENT',
  // SK (2.0) — 361'den önce de görünüyordu
  'SK_STARTER_PACK', 'SK_ARCADE_STAKE', 'SK_ARCADE_PAYOUT', 'SK_ARCADE_REFUND', 'SK_POSITION_OPEN',
  'SK_POSITION_CLOSE', 'SK_LEGEND_CLAIM', 'SK_LEGEND_SHIELD', 'SK_VOTE_LOCK', 'SK_VOTE_RETURN', 'SK_EVENT_BUY',
  'SK_EVENT_PAYOUT', 'SK_EVENT_REFUND', 'SK_LAUNCH_FEE', 'SK_TOKEN_TRADE', 'SK_CREATOR_FEES', 'SK_MANIP_OPEN',
  'SK_MANIP_CLOSE', 'SK_INVITE_REWARD', 'SK_GIFT_SEND', 'SK_GIFT_CLAIM', 'SK_GIFT_RETURN', 'SK_LFK_REWARD',
  'SK_LFK_FORGE_COST', 'SK_FOCUS_STAKE', 'SK_FOCUS_PAYOUT', 'SK_MERGE_FALL_REWARD', 'SK_ARENA_STAKE',
  'SK_ARENA_PAYOUT', 'SK_ARENA_REFUND', 'SK_BTC_FALL_PAYOUT', 'SK_M4_COSMETIC', 'SK_STARTER_KIT', 'SK_FORGE_COST',
  'SK_PACK_OPEN', 'SK_PACK_BUYBACK', 'SK_STREAK_REWARD', 'SK_QUEST_REWARD', 'SK_TRAIN_REWARD', 'SK_TRIAL',
  'SK_H2O_TOPUP', 'SK_AD_H2O', 'SK_CUTOFF_REWARD', 'SK_COIN_KASA_BUY', 'SK_COIN_KASA_SELL',
  // KARAR 128 (Blok 421): Sefer kalibrasyonu P1X yatırımı — para taşır, görünür (istemci etiketi istemci bloğunda).
  'SEFER_KALIBRASYON',
];

const EN = JSON.parse(readFileSync(join(KOK, 'src/content/sk/info/wallet.icerik.json'), 'utf8'));
const TR = JSON.parse(readFileSync(join(KOK, 'src/content/sk/info-tr/wallet.icerik.tr.json'), 'utf8'));
const sayfa = (k: { sayfalar?: Record<string, Record<string, unknown>> } & Record<string, unknown>) =>
  ((k.sayfalar ?? k) as Record<string, Record<string, unknown>>)['wallet.activity'];

// Blok 372 (KARAR 58 b + 57; onay 63 §D-2): nasil[0] örnek listesinde reforge sözü = cüzdan etiketi «Quantum Reforge vuruşu»
// ("reforge costs" / «reforge bedelleri» → "Quantum Reforge strikes" / «Quantum Reforge vuruşları»); TR onay 72 okur.
const YENI = {
  en: {
    nedir: 'Every change the game ledger records to your balances, newest first.',
    nasil0:
      'The starter pack, Quantum Reforge strikes, pack openings and sell-backs, H2O purchases, cutoff rewards, Daily Streak, Daily Op, Highway Pass, Live Events, VIP, Convergence wins and Laser Yield each get a line.',
  },
  tr: {
    nedir: 'Oyun defterine yazılan her bakiye değişikliği, en yenisi üstte.',
    nasil0:
      'Başlangıç paketi, Quantum Reforge vuruşları, paket açılışları ve geri satışlar, H2O alımları, kesim ödülleri, Daily Streak, Günlük Operasyon, Highway Pass, Canlı Etkinlikler, VIP, Convergence galibiyetleri ve Laser Verimi birer satır alır.',
  },
};

describe('Blok 361 · cüzdan geçmişinin kapsamı (KARAR 115 S1)', () => {
  it('G1 · EconomyMutationKind tam bölünür: GÖRÜNÜR ∪ iz, ayrık, eksiksiz', () => {
    const tum = enumTurleri();
    expect(tum.length).toBeGreaterThanOrEqual(71);
    const iz = [...ETKINLIK_DISI_TURLERI] as string[];
    expect(GORUNUR.filter((k) => iz.includes(k))).toEqual([]); // ayrık
    expect(tum.filter((k) => !GORUNUR.includes(k) && !iz.includes(k))).toEqual([]); // üçüncü hâl yok
    expect([...GORUNUR, ...iz].filter((k) => !tum.includes(k))).toEqual([]); // olmayan tür yok
    expect(new Set(GORUNUR).size).toBe(GORUNUR.length);
  });

  it('G2 · iz listesi tam olarak notun yedi türü', () => {
    expect([...ETKINLIK_DISI_TURLERI].sort()).toEqual([
      'CARAVAN_OFFICIAL_PURCHASE', 'IDENTITY_RENAME', 'NAME_COLOR_PURCHASE', 'SHOWCASE_SLOT_PURCHASE',
      'STREAK_MILESTONE', 'TALLY_MARK', 'TRIAL_GRANT',
    ]);
  });

  it('G3 · ⓘ wallet.activity EN + TR kapsam cümlesi ve örnek listesi', () => {
    const en = sayfa(EN) as { nedir: string; nasil: string[] };
    const tr = sayfa(TR) as { nedir: string; nasil: string[] };
    expect([en.nedir, en.nasil[0]]).toEqual([YENI.en.nedir, YENI.en.nasil0]);
    expect([tr.nedir, tr.nasil[0]]).toEqual([YENI.tr.nedir, YENI.tr.nasil0]);
  });

  it('G4 · değişmeyen alanlar aynen', () => {
    const en = sayfa(EN) as { baslik: string; nasil: string[]; prototip: string };
    const tr = sayfa(TR) as { baslik: string; nasil: string[]; prototip: string };
    expect([en.baslik, en.nasil.length, en.nasil[1], en.nasil[2], en.prototip]).toEqual([
      'Activity', 3, 'Each line shows what changed and when.',
      "Lines come from the game's single ledger, so the same change is never counted twice.", // katalog ASCII kesme (cikar)
      'The last 30 changes, read from the game server.',
    ]);
    expect([tr.baslik, tr.nasil.length, tr.nasil[1], tr.nasil[2], tr.prototip]).toEqual([
      'Hareketler', 3, 'Her satır neyin ne zaman değiştiğini gösterir.',
      'Satırlar oyunun tek defterinden gelir; aynı değişiklik asla iki kez sayılmaz.',
      'Son 30 değişiklik, oyun sunucusundan okunur.',
    ]);
  });

  it('G5 · yeni cümlelerde olumsuz / inkâr sözü 0', () => {
    const metin = [YENI.en.nedir, YENI.en.nasil0].join(' ');
    expect(metin).not.toMatch(/\b(not|never|yet|no|isn’t|aren’t|simulated|stale)\b/i);
    const tr = [YENI.tr.nedir, YENI.tr.nasil0].join(' ');
    for (const s of ['değil', 'henüz', 'yok', 'bayat']) expect(tr.includes(s)).toBe(false);
  });
});
