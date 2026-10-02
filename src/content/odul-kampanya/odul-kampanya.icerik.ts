/**
 * ÖDÜL KAMPANYASI METNİ — Rewards kartının açıklaması (2026-10-02)
 *
 * 🔴 NİYE VAR — iOS K1–K4 bulgusu (10-02): Rewards kartı sunucudan
 *   *"Ten P1X a day for your first seven days."* okuyordu. P1X adı oyuncuya
 *   görünmez (plan §0.3 · h.34 KESİN: 100 P1X = 1 $ ⇒ "virtual $"). Metin
 *   tohumdan (`src/seed/start.ts`) `RewardCampaign.description`a, oradan
 *   `/rewards/campaigns/active` ucuna, oradan karta gidiyordu.
 *
 * KURAL:
 *   · Sayı metne GÖMÜLMEZ: `{gunluk}` kampanyanın günlük ödülünden (P1X)
 *     `sanalDolarMetni` ile, `{gun}` süresinden doldurulur — vaat ile teslim
 *     aynı satırdan okunur, uydurma yok.
 *   · Ad (`name`) çevrilmez (F3.1 [K], `content-hydrate.ts` başlığı); yalnız
 *     açıklama [Ç].
 *   · TR `durum` — `pending` iken TR isteyen oyuncu EN okur; `onayli` iken TR.
 *     Onay ayrı turda (KARAR 23, yazan onaylamaz): 2026-10-02 `sk-tr-onay`
 *     onayladı ve "{gunluk} sanal $" çift `$`ını "sanal $ olarak {gunluk}" yaptı.
 *     KARAR 52 (g) (2026-10-02) TR biçimini sabitledi: "her gün sanal {gunluk}"
 *     (tutar `$`ı bir kez taşır; ör. "her gün sanal $0,10") — kararın kendi
 *     örneği, yeni cümle değil.
 *
 * Nöbet: `tests/icerik/p1x-oyuncu-metni.test.ts`.
 */

export type KampanyaMetniDurumu = 'onayli' | 'pending';

export interface KampanyaMetni {
  en: { aciklama: string };
  tr: { durum: KampanyaMetniDurumu; aciklama: string };
}

export const KAMPANYA_METINLERI: Readonly<Record<string, KampanyaMetni>> = {
  'reward-campaign-new-user-daily': {
    en: {
      aciklama:
        '{gunluk} a day in virtual $ for your first {gun} days. Earned by coming back — '
        + 'there is nothing to buy here.',
    },
    tr: {
      durum: 'onayli',
      aciklama:
        'İlk {gun} gün boyunca her gün sanal {gunluk}. Geri gelerek kazanılır — '
        + 'burada satın alınacak bir şey yok.',
    },
  },
};
