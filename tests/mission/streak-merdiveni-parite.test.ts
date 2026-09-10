/**
 * THE ROAD — MERDİVEN PARİTESİ, İKİ DEPO (F04 §0.4 · indeks:4.5, 2026-09-10)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * 2026-08-11 ölçümü: oyunda BEŞ ayrı streak merdiveni dolaşıyordu
 * ([7,30,100,316,640,1000] ×2 · [2,3,6,11,26,76] · [0,316,640,1000] ·
 * [7,30,90,365,730,1280]). iOS tarafı `StreakTier.milestones`te TEKİLLEŞTİ
 * ve iki nöbetle mühürlendi (streak_merdiveni_guard · streak_rozet_merdiveni_guard).
 * Sunucu tarafı BUGÜN doğdu: `STREAK_MILESTONE_DEFS` (seed) — ve bu, aynı
 * merdivenin İKİNCİ kopyasıdır. İki kopya birbirine BAKMAZSA sunucu 7. günü
 * mühürlerken ekran 7'yi "kilitli" çizebilir; ya da sunucu `StreakBadgeT9`
 * derken diskte öyle bir rozet olmaz ve seremoni BOŞ kare basar.
 *
 * Emsal: `tests/faz3/hxp-rate-parity.test.ts` (aynı hata sınıfı, aynı çapraz-depo
 * disiplini). iOS deposu yoksa test ATLANIR **ama atladığını SÖYLER**.
 *
 * ═══ YASALAR ═════════════════════════════════════════════════════════════
 *  P1 Sunucu basamak günleri == iOS `StreakTier.milestones` (sıra dahil).
 *  P2 iOS `forStreak` eşikleri (`case a..<b`) sunucu günleriyle birebir —
 *     yoksa rozet kademesi basamaktan ayrışır.
 *  P3 Her sunucu `markAsset` iOS asset kataloğunda GERÇEK bir imageset —
 *     seremoni yalnız diskte olan rozeti gösterebilir (§8.14 yeni sanat yok).
 *  P4 1 ile 7 arasında basamak YOK (§1.4) ve 316/640/1000 basamak DEĞİL (§1.5).
 *  P5 iOS `road.*` sözlüğü EN+TR lock-step (seremoni/kırılma satırları).
 *  VAKUM: çapa bulunamazsa GÜRÜLTÜLÜ hata — sessiz "0 sorun" yok.
 */
import fs from 'fs';
import path from 'path';
import { iosRepoKoku } from '../../src/test-support/ios-repo';
import { STREAK_MILESTONE_DEFS } from '../../src/seed/streak-milestones.seed';

const IOS_DIR = iosRepoKoku();
const BADGE = IOS_DIR ? path.join(IOS_DIR, 'CryptoHighway/NewComponents/Common/StreakBadge.swift') : null;
const ASSETS = IOS_DIR ? path.join(IOS_DIR, 'CryptoHighway/Assets.xcassets') : null;
const TABLO = (dil: string) =>
  IOS_DIR ? path.join(IOS_DIR, `CryptoHighway/Localization/${dil}.lproj/Localizable.strings`) : null;

function yorumsuz(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function iosMerdiven(src: string): number[] {
  const m = /static\s+let\s+milestones\s*:\s*\[Int\]\s*=\s*\[([^\]]*)\]/.exec(yorumsuz(src));
  if (!m) throw new Error('[road-parite] ÇAPA YOK: iOS `StreakTier.milestones` bulunamadı — çapayı güncelle, testi atlatma');
  const gunler = m[1].split(',').map(s => Number(s.replace(/_/g, '').trim())).filter(n => Number.isFinite(n));
  if (gunler.length === 0) throw new Error('[road-parite] VAKUM: iOS `milestones` BOŞ — boş kümede her iddia doğrudur');
  return gunler;
}

function iosEsikler(src: string): number[] {
  const govde = /static\s+func\s+forStreak\([\s\S]*?\n\s*\}\n/.exec(yorumsuz(src));
  if (!govde) throw new Error('[road-parite] ÇAPA YOK: iOS `StreakTier.forStreak` bulunamadı');
  const esik = new Set<number>();
  for (const m of govde[0].matchAll(/case\s+(\d+)\s*\.\.<\s*(\d+)/g)) {
    esik.add(Number(m[1]));
    esik.add(Number(m[2]));
  }
  if (esik.size === 0) throw new Error('[road-parite] VAKUM: `forStreak` içinde `a..<b` aralığı yok');
  return [...esik].sort((a, b) => a - b);
}

function tablo(p: string): Map<string, string> {
  const t = new Map<string, string>();
  for (const satir of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = /^\s*"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/.exec(satir);
    if (m) t.set(m[1], m[2]);
  }
  return t;
}

const sunucuGunler = STREAK_MILESTONE_DEFS.map(d => d.day);

describe('THE ROAD — merdiven paritesi (sunucu seed ↔ iOS StreakTier)', () => {
  const iosVar = !!(BADGE && fs.existsSync(BADGE));
  if (!iosVar) {
    it('⚠ iOS deposu bulunamadı — çapraz-depo yarısı ATLANDI (bu bir "0 sorun" DEĞİLDİR)', () => {
      // eslint-disable-next-line no-console
      console.warn('[road-parite] iOS deposu yok (CHW_IOS_DIR ya da üst dizinde CryptoHighwayIOS). Parite ÖLÇÜLMEDİ.');
      expect(sunucuGunler.length).toBeGreaterThan(0);
    });
    return;
  }
  const badge = fs.readFileSync(BADGE as string, 'utf8');

  it('P1 sunucu basamak günleri == iOS StreakTier.milestones (sıra dahil)', () => {
    expect(sunucuGunler).toEqual(iosMerdiven(badge));
  });

  it('P2 iOS forStreak eşikleri sunucu günleriyle birebir', () => {
    const esik = iosEsikler(badge);
    for (const g of sunucuGunler) expect(esik).toContain(g);
    // Sunucuda olmayan bir eşik iOS'ta kademe sınırı olamaz (0-6 giriş dalı `..<7` = 7'yi taşır).
    for (const e of esik) expect(sunucuGunler).toContain(e);
  });

  it('P3 her markAsset iOS asset kataloğunda gerçek bir imageset', () => {
    for (const d of STREAK_MILESTONE_DEFS) {
      const yol = path.join(ASSETS as string, `${d.markAsset}.imageset`);
      expect({ day: d.day, markAsset: d.markAsset, var: fs.existsSync(yol) }).toEqual({ day: d.day, markAsset: d.markAsset, var: true });
    }
  });

  it('P4 1↔7 arasında basamak yok; 316/640/1000 basamak değil', () => {
    expect(Math.min(...sunucuGunler)).toBe(7);
    for (const yasak of [316, 640, 1000]) expect(sunucuGunler).not.toContain(yasak);
    // signalLevel eşikleri sunucuda AYRI yaşar; merdivene sızmaz.
    const srv = yorumsuz(fs.readFileSync(path.resolve(process.cwd(), 'src/seed/streak-milestones.seed.ts'), 'utf8'));
    expect(srv).not.toMatch(/\b(316|640|1000)\b/);
  });

  it('P5 iOS road.* sözlüğü EN+TR lock-step (biçim jetonları dahil)', () => {
    const en = tablo(TABLO('en') as string);
    const tr = tablo(TABLO('tr') as string);
    const roadEn = [...en.keys()].filter(k => k.startsWith('road.'));
    expect(roadEn.length).toBeGreaterThanOrEqual(8);
    const jeton = (s: string) => (s.match(/%(?:\d+\$)?[@d]/g) ?? []).sort();
    for (const k of roadEn) {
      expect({ k, tr: tr.get(k) ?? null }).toEqual({ k, tr: expect.any(String) });
      expect({ k, jeton: jeton(tr.get(k) ?? '') }).toEqual({ k, jeton: jeton(en.get(k) ?? '') });
    }
    for (const k of tr.keys()) if (k.startsWith('road.')) expect(en.has(k)).toBe(true);
  });
});
