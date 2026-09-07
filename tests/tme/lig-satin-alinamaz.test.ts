import { readFileSync, readdirSync, existsSync, statSync } from 'fs';
import { resolve, join } from 'path';
import { resolveLeague, MIND_LEAGUES } from '../../src/features/tme/tme.service';

/**
 * 🔴 LİG KADEMESİ KAZANILIR — SATIN ALINAMAZ (10.5 · 2026-09-07).
 *
 * ═══ KALEM BAYAT ÇIKTI, AMA İDDİA KORUNMUYORDU ═══════════════════════════
 * İndeks 10.5 *"lig kademesi (kazanılmış, satın alınamaz)"* bir YAPILACAK
 * gibi duruyordu; ölçüm sistemin ZATEN var olduğunu gösterdi:
 * `TmeState.league` · `peakLeague` · `leagueSlipping` · `@@index([league,
 * mindScore])` · `mindleague` sıralama tahtası.
 *
 * Ve etik iddia BUGÜN DOĞRU — ölçüldü:
 *   · `league` yazımı TEK yerde: `tme.service.ts` (TME ilerleyişi)
 *   · yazım `GREATEST("league", resolveLeague(score))` — yani KAZANILAN
 *     puandan TÜRER, dışarıdan verilemez
 *   · "league" jetonu tüm `src/`te yalnız 4 dosyada geçiyor ve üçü OKUR
 *     (feature-flag · leaderboard types/service); satın alma · abonelik ·
 *     mağaza · grant yollarının HİÇBİRİ dokunmuyor
 *   · `mindleague` tahtasının ÖDÜLÜ YOK (iOS `LeaderBoardFilterModel`:
 *     *"`streak` · `mindleague` tahtalarının ödülü YOK"*)
 *
 * ⚠ AMA HİÇBİR ŞEY BUNU GARANTİ ETMİYORDU. Yarın bir "VIP kademe hediyesi"
 * ya da bir paket `league`e yazsa hiçbir kapı kırmızı yanmaz ve oyunun en
 * sert vaadi — *zorluk satılamaz, kazanılan kazanılmıştır* — sessizce
 * çürürdü. Bu nöbet o sınıfı kapatır.
 *
 * ⚠ NE YASAK DEĞİL: ligi OKUMAK serbesttir (tahta, rozet, vitrin). Yasak olan
 * PARA yollarının ona YAZMASIDIR.
 */

const KOK = resolve(__dirname, '../..');

/** Para/hak dağıtan yollar — buradan `league` yazımı bir ETİK ihlalidir. */
const PARA_DIZINLERI = [
  'src/features/purchase',
  'src/features/subscription',
  'src/features/store',
  'src/features/vip',
  'src/features/season',
  'src/features/reward',
  'src/features/marketplace',
];

/** `league`/`peakLeague` alanına YAZAN desenler (okuma değil). */
const YAZMA_DESENI = /(peakLeague|league)\s*[:=]\s*(?!.*(?:from|import))/;

const yorumsuz = (metin: string): string =>
  metin
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    .join('\n');

/** Bir dizindeki tüm .ts dosyalarını (alt dizinler dahil) toplar. */
function tsDosyalari(dizin: string): string[] {
  const tam = resolve(KOK, dizin);
  if (!existsSync(tam)) return [];
  const out: string[] = [];
  const yuru = (d: string) => {
    for (const ad of readdirSync(d)) {
      const p = join(d, ad);
      if (statSync(p).isDirectory()) yuru(p);
      else if (ad.endsWith('.ts')) out.push(p);
    }
  };
  yuru(tam);
  return out;
}

describe('10.5 — lig KAZANILIR, satın alınamaz', () => {
  it('🔴 VAKUM: lig merdiveni gerçekten var ve puandan TÜREYEBİLİR', () => {
    // Merdiven boş olsaydı aşağıdaki "puandan türer" iddiası boş kümede
    // dolaşıp yeşil kalırdı ([[feedback_vakum_basari]]).
    expect(MIND_LEAGUES.length).toBeGreaterThan(1);
    // En düşük puan en düşük ligi, çok yüksek puan daha üstünü vermeli.
    const enDusuk = resolveLeague(0);
    const enYuksek = resolveLeague(Number.MAX_SAFE_INTEGER);
    expect(enDusuk).toBe(1);
    expect(enYuksek).toBeGreaterThan(enDusuk);
  });

  it('🔴 LİG YALNIZCA PUANDAN TÜRER — dışarıdan verilemez', () => {
    // `resolveLeague` saf: aynı puan aynı ligi verir, tek girdisi puandır.
    for (const lg of MIND_LEAGUES) {
      expect(resolveLeague(lg.floor)).toBe(lg.index);
    }
    // Ve monotoniktir: daha yüksek puan asla daha düşük lig vermez.
    let onceki = 0;
    for (const lg of MIND_LEAGUES) {
      const su = resolveLeague(lg.floor);
      expect(su).toBeGreaterThanOrEqual(onceki);
      onceki = su;
    }
  });

  it('🔴 PARA YOLLARI `league`e YAZAMAZ (etik çivisi)', () => {
    const ihlaller: string[] = [];
    let taranan = 0;

    for (const dizin of PARA_DIZINLERI) {
      for (const yol of tsDosyalari(dizin)) {
        taranan += 1;
        const kod = yorumsuz(readFileSync(yol, 'utf8'));
        for (const satir of kod.split('\n')) {
          if (YAZMA_DESENI.test(satir)) {
            ihlaller.push(`${yol.replace(KOK + '/', '')}: ${satir.trim().slice(0, 90)}`);
          }
        }
      }
    }

    // VAKUM: gerçekten bir şey taradık mı? (0 dosya → "ihlal yok" bir CEVAP
    // DEĞİL bir ARIZADIR — dizin adları değişmiş olabilir.)
    expect(taranan).toBeGreaterThan(20);
    expect(ihlaller).toEqual([]);
  });

  it('🔴 LİG YAZIMI TEK YERDE ve MONOTONİK (GREATEST)', () => {
    const kod = yorumsuz(readFileSync(resolve(KOK, 'src/features/tme/tme.service.ts'), 'utf8'));
    // Kalıcı yazım GREATEST ile yapılır: kazanılan lig geri ALINMAZ.
    expect(kod).toMatch(/"league"\s*=\s*GREATEST\("league"/);
    expect(kod).toMatch(/"peakLeague"\s*=\s*GREATEST\("peakLeague"/);
    // ⚠ BU İDDİA BİR KEZ SÜSTÜ ve mutasyon (MLG4) onu yakaladı. İlk hâli
    // *"dosyada `resolveLeague(score)` geçiyor mu"* diye soruyordu; oysa o
    // çağrı dosyada ÜÇ yerde var. Yazıma giden `lg`yi SABİTE çeviren mutasyon
    // (`const lg = 3;`) YEŞİL geçti çünkü öteki iki çağrı jetonu ayakta
    // tutuyordu — *bir jeton, üç geçiş* ([[feedback_varlik_sorgusu_kordur]]).
    //
    // Kural BAĞA çekildi: UPDATE'e giren değişkenin TANIMI türetmeli.
    expect(kod).toMatch(/const\s+lg\s*=\s*resolveLeague\(score\)\s*;/);
  });
});
