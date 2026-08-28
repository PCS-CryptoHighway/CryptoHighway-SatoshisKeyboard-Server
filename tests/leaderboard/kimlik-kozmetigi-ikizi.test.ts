/**
 * AYNI OYUNCU, İKİ SEKMEDE İKİ KİMLİK Mİ? (#335, 2026-08-29)
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * Kazanılmış kimlik kozmetiği (`identityBadges` · `identityTitle` · `vipTier`
 * · `vipColor` · `vipFrameMotif` · `orderCrests`) `getLfaLeaderboard`ın
 * İÇİNDE inline duruyordu. Kardeş tahtalar onu hiç görmüyordu:
 *
 *   · LFA sekmesi        → UNBROKEN + VIP çerçeve + order crest
 *   · Streak sekmesi     → aynı oyuncu ÇIPLAK
 *   · Mind League        → aynı oyuncu ÇIPLAK
 *   · Crypto Market      → aynı oyuncu ÇIPLAK
 *
 * Ve istemci HAZIRDI: iOS'ta tek satır bileşeni var
 * (`LeaderBoardListView` → `RankUserScore`) ve altı alanın ALTISINI da
 * okuyor. Göndermeyen sunucuydu ([[feedback_ios_once_gelir]]: ayrışmada
 * varsayılan suçlu backend'dir; SwiftUI eksiltilmez, backend geliştirilir).
 *
 * Kazanılmış olan, kazanıldığı yerin dışında yok sayılıyordu — ve bu tam
 * olarak [[feedback_ikiz_ekran]]'ın sınıfı: tek yerde kapatılan kusur
 * ikizinde yaşar.
 *
 * ═══ NEDEN İKİ AYRI İDDİA — VE İKİNCİSİ NEDEN VAZGEÇİLMEZ ═══════════════
 * (1) ÇAĞRI: veri taşıyan her tahta `decorateLeaderboardRows` çağırır.
 * (2) BESLEME: her tahtanın `mapRow`u `_userId` taşır.
 *
 * (2) olmadan (1) bir VAKUMDUR: helper `_userId` bulamazsa `pageUserIds`
 * boş kalır, `if` bloğuna hiç girmez ve **sessizce hiçbir şey yapmaz.**
 * Çağrı görünür, kozmetik gelmez, hiçbir şey kırmızı yanmaz — yanlışın
 * şekli doğrununkiyle aynı olur ([[feedback_vakum_basari]]).
 *
 * ═══ KAPSAM ÖLÇÜLDÜ, VARSAYILMADI ═══════════════════════════════════════
 * Dosya on tahta fonksiyonu taşıyor. Hepsine kozmetik istemek YANLIŞ ALARM
 * olurdu ([[feedback_ham_sayi_yaniltir]]: N'i önce sınıflandır):
 *   · iOS dropdown'u (`LBModule`) YEDİ sekme gösteriyor
 *   · üçü kasıtlı boş (dailychallenge/achievements/wallet — Guideline 2.1)
 *   · minerift/fightarena/mergefall dropdown'da HİÇ YOK
 *   ⇒ veri taşıyan DÖRT tahta: lfa · market · streak · mindleague
 */
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(
  process.cwd(),
  'src/features/leaderboard/leaderboard.service.ts',
);

/** Yorumları düşür — kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın. */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

/**
 * Bir tahta fonksiyonunun gövdesini adıyla çıkarır.
 * Sınır: bir SONRAKİ üst düzey `const …Leaderboard` / `function` bildirimi.
 */
function govde(kod: string, ad: string): string {
  const bas = kod.search(new RegExp(`^(?:export )?(?:const|async function|function) ${ad}\\b`, 'm'));
  if (bas < 0) return '';
  const kalan = kod.slice(bas + 1);
  const sonr = kalan.search(/^(?:export )?(?:const|async function|function) \w+/m);
  return sonr < 0 ? kod.slice(bas) : kod.slice(bas, bas + 1 + sonr);
}

/**
 * VERİ TAŞIYAN tahtalar — iOS `LBModule` dropdown'undan türetildi.
 * Kasıtlı boş üçlü (dailychallenge/achievements/wallet) ve dropdown'da
 * OLMAYAN photon tahtaları (minerift/fightarena/mergefall) kapsam DIŞI.
 */
const VERI_TASIYAN_TAHTALAR = [
  'getLfaLeaderboard',
  'getMarketLeaderboard',
  'getStreakBoardLeaderboard',
  'getTmeLeaderboard',
] as const;

const ham = fs.readFileSync(KAYNAK, 'utf-8');
const kod = koduAyikla(ham);

describe('🔴 VAKUM KORUMASI — tarayıcı gerçekten kaynağı okudu', () => {
  it('dosya ve tahta gövdeleri bulundu', () => {
    // "Hiç tahta yok" ile "regex bozuk" AYNI ŞEKLE sahiptir: boş küme her
    // iddiayı sessizce geçirirdi.
    expect(ham.length).toBeGreaterThan(5000);
    expect(kod).toContain('decorateLeaderboardRows');
    for (const t of VERI_TASIYAN_TAHTALAR) {
      expect(govde(kod, t).length).toBeGreaterThan(200);
    }
  });

  it('kasıtlı BOŞ tahta kapsam dışıdır — yanlış alarm üretilmez', () => {
    // getEmptyLeaderboard kozmetik taşımamalı ve bu bir kusur DEĞİL.
    const bos = govde(kod, 'getEmptyLeaderboard');
    expect(bos.length).toBeGreaterThan(0);
    expect(bos).not.toContain('decorateLeaderboardRows');
  });
});

describe('(1) ÇAĞRI — veri taşıyan her tahta kozmetiği çağırır', () => {
  it.each(VERI_TASIYAN_TAHTALAR)('%s → decorateLeaderboardRows', ad => {
    expect({
      tahta: ad,
      cagiriyor: govde(kod, ad).includes('decorateLeaderboardRows('),
      neden:
        'Kazanılmış kimlik yalnız kazanıldığı sekmede görünürse, aynı oyuncu ' +
        'iki sekmede iki farklı kimlikte görünür. İstemci alanları zaten okuyor.',
    }).toMatchObject({ cagiriyor: true });
  });
});

describe('(2) BESLEME — her tahta helper\'a `_userId` verir', () => {
  it.each(VERI_TASIYAN_TAHTALAR)('%s mapRow\'u _userId taşır', ad => {
    expect({
      tahta: ad,
      besliyor: /_userId:\s*row\.userId/.test(govde(kod, ad)),
      neden:
        'Helper `_userId` bulamazsa pageUserIds boş kalır, if bloğuna hiç ' +
        'girmez ve SESSİZCE hiçbir şey yapmaz. Çağrı görünür, kozmetik gelmez.',
    }).toMatchObject({ besliyor: true });
  });
});

describe('SÖZLEŞME — helper iç alanı cevaba sızdırmaz', () => {
  it('_userId yanıttan silinir', () => {
    const h = govde(kod, 'decorateLeaderboardRows');
    expect(h).toContain('delete r._userId');
  });

  it('kozmetik SIRALAMA sorgusuna karışmaz — ayrı sorgular', () => {
    // Kozmetik `orderBy`/`cursor` üretmemeli: skor ve sıra kozmetikten
    // etkilenemez ("kazanılan onur satılmaz").
    const h = govde(kod, 'decorateLeaderboardRows');
    expect(h).not.toMatch(/orderByRaw|cursorDefaults|sortCfg/);
  });
});

describe('🧪 MUTASYONLAR — metin-üstü, HER KOŞUDA tekrar eden iddia', () => {
  it('bir tahtadan ÇAĞRI silinirse nöbet KIRMIZI', () => {
    const mutant = koduAyikla(
      ham.replace(
        /(\n\s*)await decorateLeaderboardRows\(result\.data as DecoratableRow\[\]\);/,
        '$1// MUTASYON: çağrı söküldü',
      ),
    );
    expect(mutant).not.toBe(kod); // mutasyon GERÇEKTEN uygulandı mı
    const kapsayan = VERI_TASIYAN_TAHTALAR.filter(t =>
      govde(mutant, t).includes('decorateLeaderboardRows('),
    );
    expect(kapsayan.length).toBeLessThan(VERI_TASIYAN_TAHTALAR.length);
  });

  it('bir tahtanın `_userId` BESLEMESİ silinirse nöbet KIRMIZI', () => {
    const mutant = koduAyikla(ham.replace('        _userId: row.userId,\n', ''));
    expect(mutant).not.toBe(kod);
    const besleyen = VERI_TASIYAN_TAHTALAR.filter(t =>
      /_userId:\s*row\.userId/.test(govde(mutant, t)),
    );
    expect(besleyen.length).toBeLessThan(VERI_TASIYAN_TAHTALAR.length);
  });

  it('YORUMDAKİ çağrı sayılmaz — yorumun kodu taklidi', () => {
    const mutant = koduAyikla(
      ham.replace(
        /(\n\s*)await decorateLeaderboardRows\(result\.data as DecoratableRow\[\]\);/g,
        '$1// await decorateLeaderboardRows(result.data as DecoratableRow[]);',
      ),
    );
    const kapsayan = VERI_TASIYAN_TAHTALAR.filter(t =>
      govde(mutant, t).includes('decorateLeaderboardRows('),
    );
    expect(kapsayan).toEqual([]); // hiçbiri sayılmamalı
  });

  it('`delete r._userId` sökülürse SIZINTI yakalanır', () => {
    const mutant = koduAyikla(ham.replace('delete r._userId;', '// MUTASYON'));
    expect(govde(mutant, 'decorateLeaderboardRows')).not.toContain('delete r._userId');
  });
});
