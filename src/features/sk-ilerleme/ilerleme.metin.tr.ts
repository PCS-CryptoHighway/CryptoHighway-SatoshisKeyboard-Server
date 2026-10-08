/**
 * İlerleme metinleri — TR (M2 · S2-d, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * EN metnin TEK kaynağı kural dosyalarıdır (`growth.rules` `QUESTS`,
 * `trial.rules` `TRIAL_PATH`); burada yalnız TR karşılıkları durur, kimlik
 * başına. Sunucu `req.locale` TR ise bunu, değilse EN'i gönderir; TR'si
 * olmayan kimlik EN'e düşer (sayfa hiçbir dilde kaybolmaz) — ama
 * `tests/sk/growth.test.ts` her kimliğin TR'sini ve sayı eşliğini ister.
 *
 * Terimler TR kataloğunun onaylı sözlüğüyle (`content/sk/info-tr`): trial =
 * deneme · embers = köz · keeper = koruyucu · Quantum Reforge / Ranked /
 * Scroll / PnL özel ad, çevrilmez. T18: oyuncuya "forge" denmez.
 */

import terminalTr from '../../content/sk/i18n/tr/terminal.json';

export type Dil = 'en' | 'tr';

export interface Metin {
  title: string;
  body: string;
}

export const GOREV_TR: Record<string, Metin> = {
  'close-10': { title: 'İlk 10 pozisyonunu kapat', body: 'Her piyasa, her mod. Her kapanış kendi maliyet satırını gösterir.' },
  'three-green-days': { title: 'Art arda üç kârlı gün', body: 'Arka arkaya üç UTC gününde net PnL sıfırın üstünde.' },
  'first-forge': { title: 'İlk Quantum Reforge’un', body: 'Örste tek vuruş; başarılı olsun olmasın.' },
  'first-pack': { title: 'Bir paket aç', body: 'Açık oranlar; açıldığı anda %85 geri alım.' },
  'craft-taste': { title: 'Bir Ranked işlemi kapat', body: 'Ranked modunda kapanmış tek bir işlem.' },
  'streak-3': { title: "Daily Streak'i 3 gün koru", body: 'Günde bir kez oyna, her mod sayılır. Kazanmak gerekmez.' },
};

export const YOL_TR: Record<string, Metin> = {
  arcade: { title: 'Arcade sonucu', body: 'Küçük taraf kazanırsa jackpot’u o alır.' },
  forge: { title: 'İlk Quantum Reforge’un', body: 'Hediye Boost Scroll, Standard +0 → +1’i kesinleştirir.' },
  pack: { title: 'Bir paket aç', body: 'Açık oranlar. Açıldığı anda %85’ten geri sat.' },
  terminal: { title: 'Deneme Paragon ile işlem yap', body: 'Zarar durdur ve kâr al, 5x’e kadar.' },
  'merge-fall': { title: 'Kısa bir Merge Fall', body: 'Düşen tuş kapakları birleşir. İlk kozmetik düşüşü.' },
  ancient: { title: 'Deneme Ancient açılır', body: 'Aşınmış koyu metal, sabit bir ışık, 25x’e kadar.' },
  duel: { title: 'PvP düellosu', body: 'Bire bir, üç dakika, ELO ortada.' },
  lfa: { title: 'LFK', body: 'Tuş kapaklarında yanan hedefler, ardından bir odak seansı.' },
  craft: { title: 'Ranked’den bir tat', body: 'Ekran sessizleşir. Deneme klavyeleri burada sayılmaz.' },
  legendary: { title: 'Deneme Legendary açılır', body: 'Parlayan kazınmış kod satırları, 50x’e kadar.' },
  manipulation: { title: 'Manipülasyon modu', body: 'Sanal bir token lansmanı, bir balina pompası, bir rug.' },
  royale: { title: 'Battle royale lobisi', body: 'Yirmi oyuncu, her dakika en düşük PnL elenir.' },
  boards: { title: 'Kesime geri sayım', body: 'Şu an zirvede kim.' },
  legend: { title: 'Satoshi’s Keyboard', body: '7 No’lu koruyucu bugün savunmasız olabilir. Sonra konsey ve salon.' },
  end: { title: 'Deneme biter', body: 'Deneme klavyeleri köze dönüşür ve Quantum Reforge’a akar.' },
};

/**
 * İlk hafta (`growth.rules` `FIRST_WEEK`, `/sk/path` `week`; sk-streak-gunler).
 * Kimlik `week-<gün>`; gövde yok. "Leaderboard" = liderlik tablosu (board = tablo, KARAR 59 n / 64 a).
 */
export const HAFTA_TR: Record<string, Metin> = {
  'week-1': { title: 'İlk pozisyon', body: '' },
  'week-2': { title: 'Quantum Reforge', body: '' },
  'week-3': { title: 'Ranked', body: '' },
  'week-4': { title: 'Liderlik tablosu ödülü', body: '' },
};

/**
 * `POST /sk/streak/claim` 409 cümleleri — TR (birlesim-6, 2026-10-08). `code`
 * değişmez (istemci onunla sınıflar); yalnız `message` TR olur. Cümleler iOS
 * `SKIlerleme.strings` `ilerleme.hata.*` TR'siyle bir (aynı rol, tek metin);
 * ödül duvarı (`ACCOUNT_REQUIRED`, KARAR 36/53) i18n `terminal.hata.hesapBagla`.
 */
export const SERI_HATA_TR: Record<string, string> = {
  CLAIM_DAY_CLOSED: 'O gün bitti. Yarının hakkı sıfırlanınca açılır.',
  NOT_PLAYED_TODAY: 'Önce bugün bir kez oyna.',
  ALREADY_CLAIMED: 'Bugün zaten alındı.',
  ACCOUNT_REQUIRED: terminalTr['hata.hesapBagla'],
};

/** Kimliğin metni: TR istenip varsa TR, yoksa EN (kural dosyasındaki). */
export function metin(dil: Dil, tablo: Record<string, Metin>, id: string, en: Metin): Metin {
  return dil === 'tr' ? (tablo[id] ?? en) : en;
}

export function dilOf(locale: string | undefined): Dil {
  return locale === 'tr' ? 'tr' : 'en';
}
