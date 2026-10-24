/**
 * App-level disclaimer & legal configuration.
 *
 * iOS/Android clients fetch this at launch via GET /app-disclaimer and display
 * (a) a first-launch modal (non-dismissible until accepted) and (b) inline
 * footer notices on any screen showing live market data with virtual money.
 *
 * Apple review hitlerini kapsayan hükümler:
 *   - 3.1.5(a) crypto: "no real trading, transfer, custody, or mining"
 *   - 3.1.1 subscription: auto-renewal + cancellation path açık
 *   - 1.4.1 misleading financial: "not financial advice" explicit
 *   - 5.3.x simulated gambling: "virtual-only" explicit
 *
 * Dinamik override için Configuration table'ında key `app_disclaimer`
 * altında aynı şekilde JSON konulur; yoksa bu statik default döner.
 *
 * @module disclaimer.config
 */

export const DISCLAIMER_CONFIG_KEY = 'app_disclaimer' as const;

/**
 * Statik default disclaimer paylaşımı. Legal-grade düzenlemeler bu dosyadan
 * yapılır; prod override için Configuration table satırı eklenebilir.
 */
export const DEFAULT_DISCLAIMERS: DisclaimerPayload = {
  // 2.0 METNİ (Reader "olur", 2026-09-25) — taslak `IOS-m1c/DURUM.md` › U,
  // orkestranın iki ders düzeltmesiyle: "Fake money" → "Virtual money" (aynı
  // şeye tek ad, SM) · "follow real exchange rules" → "the game's published
  // rules, modeled on real exchange rules … (Source Trace)" (iddia kanıttan
  // uzun olamaz: kaynak izi kaydında UYUŞMUYOR kalemler var). Üstte M0'ın kısa
  // kartı, altında 1.3'ün yasal maddelerinin HEPSİ yeni dille (eksiltme yok).
  // P1X adı görünmez (h.34: sanal $); "simulated" dili bitti (plan §0.3).
  // Jupiter maddesi (2026-09-28; 09-29 JUP referans cümlesiyle tamamlandı):
  // MAGAZA-2.0 §12.4 son iki cümlesi BİREBİR, tek madde, Binance maddesinin
  // ardında; KARAR Reader 2026-09-28 (§12.8 bulgu 1). TR bloğu aynı.
  // PAXG: Reader 2026-09-29 "Olur" (coin-kapsami nöbeti beş coini ister).
  firstLaunch: {
    title: 'Live Data · Virtual $',
    body: [
      'This is a practice environment. All positions and balances are virtual.',
      'Prices are live and update in real time, and trades and PnL follow the real market — with virtual money only. Nothing here pays out real-world value.',
      'Real prices. Virtual money. The decisions are yours.',
      '— Full notice —',
      '• All balances — virtual dollars (virtual $) and Gold — and all items are virtual. They have no real-world monetary value, cannot be exchanged for real money, cryptocurrency or any real-world asset, and cannot be transferred outside this app.',
      '• Virtual $ is never sold and is not part of any subscription or in-app purchase. You receive it only free of charge: a one-time starter amount when you connect your account with Apple or Google, rewards for playing, and rewarded ads where offered.',
      '• Gold can be earned in play or bought as virtual content. It is used only inside the game (Quantum Reforge upgrades and the player marketplace).',
      "• BTC, ETH, SOL, JUP and PAXG prices come from Binance's public market data stream, relayed live by our servers. If the connection drops, the app shows OFFLINE until the live price returns. No real trading, transfer, custody or mining takes place.",
      '• Binance is a trademark of its owner. CryptoHighway is not affiliated with, endorsed by, sponsored by or licensed by Binance. We only read its public market data.',
      '• BTC, ETH, SOL, JUP and PAXG appear only as live price references for gameplay. CryptoHighway is not affiliated with Jupiter or any other crypto project, and it does not sell, hold or transfer any crypto asset.',
      "• Trades, PnL, fees and liquidations follow the game's published rules, modeled on real exchange rules; each real-world number carries its source code (Source Trace). The discipline you practice is real; the money is not. There are no deposits, withdrawals or real orders.",
      '• The Quantum Reforge upgrade system shows the exact success probability before every attempt. Committing maximum resources (equal-level sacrifice + 5 Boost Scrolls) yields a deterministic 100% guaranteed upgrade — there is always a non-random path forward.',
      '• Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects. Virtual $ is never included. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple Account → Subscriptions.',
      '• This app is for entertainment and discipline training only. Nothing here is financial advice, an investment recommendation or a guarantee of real-world trading results.',
      '• By continuing, you confirm that you understand this is a game with no real-world monetary value and accept these terms.',
    ].join('\n\n'),
    acceptLabel: 'I Understand',
  },

  tradingFooter: {
    text: 'Live prices, virtual money — for gameplay only. No real transactions are executed. Price data via public market data feeds (e.g. Binance).',
  },

  priceTag: 'Live Data · Virtual $',
  currencySymbol: 'P1X',
  currencyName: 'P1X',
};

/**
 * TÜRKÇE PAYLOAD (2026-08-17) — F3.1'in yasası: **tüm compliance metni [Ç]**.
 *
 * ═══ NEDEN VAR: EKSİK OLAN METİN DEĞİL, TESLİM YOLUYDU ═══════════════════
 * Bu metin ZATEN vardı — ama yalnız istemcide, `DisclaimerViewModel.fallbackTR`
 * içinde gömülü. iOS'un TR dalı backend'i **tamamen yok sayıyordu**
 * (`if lang == "tr" { return fallbackTR… }`). Sonuç, dil kusuru DEĞİL bir
 * **kontrol kusuru**: hukuken zorunlu metnin UZAKTAN GÜNCELLEME YOLU Türkçe
 * için ÖLÜYDÜ. Apple bir düzeltme isterse (ya da bir hüküm yanlış çıkarsa)
 * `Configuration` satırı EN oyuncuya ulaşıyor, TR oyuncuya ULAŞMIYORDU —
 * uygulama sürümü çıkmadan düzeltilemezdi.
 *
 * Zincirin geri kalanı ZATEN canlıydı ve iki kapı ötede çalışıyordu:
 * iOS `Accept-Language` gönderiyor (`APIClient.swift:168`) · `resolveLocale`
 * global mount (`app.ts:116`) · `legal.route.ts:619` ve `landing.route.ts:39`
 * `req.locale` okuyor. Yalnız bu uç `_req` ile isteği ATIYORDU.
 *
 * Metin iOS'tan BİREBİR taşındı (yeniden çevirmek iki dilli bir compliance
 * yüzeyinde ikinci bir sapma üretirdi). Tek fark: Gold maddesinin İngilizcesi
 * TR'ye hizalandı, TR kırpılmadı — gerekçe yukarıda.
 */
export const DEFAULT_DISCLAIMERS_TR: DisclaimerPayload = {
  // 2.0 METNİ — EN ile aynı kaynak, aynı iki düzeltme (bkz. EN bloğu).
  firstLaunch: {
    title: 'Canlı veri · Sanal $',
    body: [
      'Burası bir antrenman ortamı. Tüm pozisyonlar ve bakiyeler sanaldır.',
      'Fiyatlar canlıdır ve gerçek zamanlı güncellenir; işlemler ve PnL gerçek piyasayı izler — yalnızca sanal parayla. Burada hiçbir şey gerçek dünya değeri ödemez.',
      'Gerçek fiyatlar. Sanal para. Kararlar senin.',
      '— Tam bildirim —',
      '• Tüm bakiyeler — sanal dolar (sanal $) ve Gold — ve tüm eşyalar sanaldır. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya ya da herhangi bir gerçek varlığa dönüştürülemez ve bu uygulamanın dışına aktarılamaz.',
      '• Sanal $ asla satılmaz; hiçbir aboneliğe ya da uygulama içi satın almaya dahil değildir. Yalnızca ücretsiz edinilir: Apple ya da Google ile hesabını bağladığında bir kerelik başlangıç tutarı, oynama ödülleri ve sunulduğu yerde ödüllü reklamlar.',
      '• Gold oynayarak kazanılabilir ya da sanal içerik olarak satın alınabilir. Yalnızca oyunun içinde kullanılır (Quantum Reforge yükseltmeleri ve oyuncu pazarı).',
      "• BTC, ETH, SOL, JUP ve PAXG fiyatları Binance'in herkese açık piyasa veri akışından gelir ve sunucularımızca canlı iletilir. Bağlantı koparsa uygulama canlı fiyat dönene dek ÇEVRİMDIŞI gösterir. Gerçek ticaret, transfer, saklama ya da madencilik yapılmaz.",
      '• Binance, sahibinin ticari markasıdır. CryptoHighway, Binance ile bağlantılı değildir; Binance tarafından onaylanmamış, desteklenmemiş ya da lisanslanmamıştır. Yalnızca herkese açık piyasa verisini okuruz.',
      "• BTC, ETH, SOL, JUP ve PAXG yalnızca oynanış için canlı fiyat referansı olarak görünür. CryptoHighway'in Jupiter ya da başka bir kripto projesiyle bağı yoktur; hiçbir kripto varlığı satmaz, tutmaz ya da aktarmaz.",
      '• İşlemler, PnL, ücretler ve likidasyonlar oyunun yayımlanmış kurallarını izler; kurallar gerçek borsa kurallarından alınmıştır ve gerçek dünyadan gelen her sayı kaynak kodunu taşır (Kaynak İzi). Çalıştığın disiplin gerçektir; para değildir. Para yatırma, çekme ya da gerçek emir yoktur.',
      '• Quantum Reforge yükseltme sistemi her denemeden önce kesin başarı olasılığını gösterir. Maksimum kaynak (aynı seviye feda + 5 Boost Scroll) deterministik %100 garantili yükseltme verir — her zaman rastlantısal olmayan bir yol vardır.',
      "• Abonelikler oyun içi içeriğin kilidini açar — Gold, teçhizat ve eşyalar; bir kısmı süregelen oyun içi etkiler taşır. Sanal $ asla dahil değildir. Mevcut dönem bitmeden en az 24 saat önce iptal edilmezse App Store'da gösterilen fiyat ve aralıkta otomatik yenilenir. İstediğin zaman Ayarlar → Apple Hesabı → Abonelikler'den iptal edebilirsin.",
      '• Bu uygulama yalnızca eğlence ve disiplin antrenmanı içindir. Burada gösterilen hiçbir şey finansal tavsiye, yatırım önerisi ya da gerçek dünya ticaret sonucu garantisi değildir.',
      '• Devam ederek, bunun gerçek dünya parasal değeri olmayan bir oyun olduğunu anladığını ve bu şartları kabul ettiğini onaylarsın.',
    ].join('\n\n'),
    acceptLabel: 'Anladım',
  },

  tradingFooter: {
    // "Binance ile sağlanır" TEDARİK/İŞ BİRLİĞİ gibi okunuyordu ve İngilizce
    // muadilinden ("via public market data feeds") sapıyordu. Böyle bir ilişki
    // yok: yalnız herkese açık veriyi okuyoruz. (Gerekçe iOS'tan taşındı.)
    text: 'Canlı fiyatlar, sanal para — yalnızca oynanış için. Gerçek işlem yapılmaz. Fiyat verisi kamuya açık piyasa veri akışlarından alınır (ör. Binance).',
  },

  priceTag: 'Canlı veri · Sanal $',
  currencySymbol: 'P1X',
  currencyName: 'P1X',
};

/**
 * FERAGAT PLATFORMA GÖRE (Blok 448 · onay 103 D-2 + SOR-1 kararı, 2026-10-24).
 * Statik varsayılan (iOS · RN · web aynalarının kaynağı) Apple-only abonelik
 * maddesini taşır: Apple Guideline 2.3.10 emsali (iOS `TermsOfUseSheet.swift`
 * 2026-08 kaldırma kaydı) — iOS'ta gösterilen metinde Google Play / Android
 * geçmez. Android istemcisi `?platform=android` ya da `X-Client-Platform:
 * android` gönderdiğinde madde onaylı D-2 baytıyla (Apple cümlesi + Android eşi)
 * değişir. Platform bilgisi yoksa güvenli taraf Apple-only'dir (eski istemci).
 */
export const ANDROID_ABONELIK_MADDESI: Record<'en' | 'tr', { apple: string; android: string }> = {
  en: {
    apple: '• Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects. Virtual $ is never included. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple Account → Subscriptions.',
    android: '• Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects. Virtual $ is never included. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple Account → Subscriptions. On Android, payment is charged to your Google Play account; you can cancel anytime in the Google Play Store app → Profile → Payments & subscriptions → Subscriptions.',
  },
  tr: {
    apple: "• Abonelikler oyun içi içeriğin kilidini açar — Gold, teçhizat ve eşyalar; bir kısmı süregelen oyun içi etkiler taşır. Sanal $ asla dahil değildir. Mevcut dönem bitmeden en az 24 saat önce iptal edilmezse App Store'da gösterilen fiyat ve aralıkta otomatik yenilenir. İstediğin zaman Ayarlar → Apple Hesabı → Abonelikler'den iptal edebilirsin.",
    android: "• Abonelikler oyun içi içeriğin kilidini açar — Gold, teçhizat ve eşyalar; bir kısmı süregelen oyun içi etkiler taşır. Sanal $ asla dahil değildir. Mevcut dönem bitmeden en az 24 saat önce iptal edilmezse App Store'da gösterilen fiyat ve aralıkta otomatik yenilenir. İstediğin zaman Ayarlar → Apple Hesabı → Abonelikler'den iptal edebilirsin. Android'de ödeme Google Play hesabına tahsil edilir; istediğin zaman Google Play Store uygulamasında Profil → Ödemeler ve abonelikler → Abonelikler'den iptal edebilirsin.",
  },
};

export type IstemciPlatform = 'ios' | 'android' | 'web';

/** Sorgu ya da başlıktan platform; tek ve tanınan değer dışında `undefined`. */
export function istemciPlatformu(query: unknown, headers: unknown): IstemciPlatform | undefined {
  const q = (query as Record<string, unknown> | undefined)?.platform;
  const h = (headers as Record<string, unknown> | undefined)?.['x-client-platform'];
  const ham = typeof q === 'string' ? q : typeof h === 'string' ? h : undefined;
  const v = ham?.trim().toLowerCase();
  return v === 'ios' || v === 'android' || v === 'web' ? v : undefined;
}

/** Android'de abonelik maddesini D-2 baytıyla değiştirir; başka platformda dokunmaz. */
export function platformaGore(p: DisclaimerPayload, locale: 'en' | 'tr', platform: IstemciPlatform | undefined): DisclaimerPayload {
  if (platform !== 'android') return p;
  const m = ANDROID_ABONELIK_MADDESI[locale];
  // İdempotent (onay 117 Y-3): `m.android` `m.apple` ile başlar; gövde Android
  // maddesini zaten taşıyorsa (ör. override D-2 baytıyla yazılmış) dokunulmaz.
  if (p.firstLaunch.body.includes(m.android)) return p;
  return { ...p, firstLaunch: { ...p.firstLaunch, body: p.firstLaunch.body.split(m.apple).join(m.android) } };
}

/** İstenen dilin statik varsayılanı. Bilinmeyen dil UYDURULMAZ, EN'e düşer. */
export function defaultDisclaimersFor(locale: string | undefined): DisclaimerPayload {
  return locale === 'tr' ? DEFAULT_DISCLAIMERS_TR : DEFAULT_DISCLAIMERS;
}

/** GET /app-disclaimer yanıt şeması. iOS `DisclaimerData` ile birebir. */
export interface DisclaimerPayload {
  firstLaunch: {
    title: string;
    body: string;
    acceptLabel: string;
  };
  tradingFooter: {
    text: string;
  };
  priceTag: string;
  currencySymbol: string;
  currencyName: string;
}

/**
 * DİL-FARKINDA OVERRIDE ŞEKLİ (yeni). Eski (düz) şekil de KABUL EDİLİR —
 * `Configuration` satırı yıllardır düz payload taşıyordu ve o satırı
 * kırmak, elimizdeki tek acil metin kolunu kırmak olurdu.
 */
export type DisclaimerOverride =
  | DisclaimerPayload
  | { en?: DisclaimerPayload; tr?: DisclaimerPayload };
