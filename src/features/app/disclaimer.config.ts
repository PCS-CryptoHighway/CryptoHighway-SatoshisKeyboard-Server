/**
 * App-level disclaimer & legal configuration.
 *
 * iOS/Android clients fetch this at launch via GET /app-disclaimer and display
 * (a) a first-launch modal (non-dismissible until accepted) and (b) inline
 * footer notices on any screen showing simulated market data.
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
  firstLaunch: {
    title: 'Welcome to CryptoHighway',
    body: [
      'CryptoHighway is a simulated sci-fi world. Its heart is Laser Focus Again (LFA), a focus-training game. Before you continue, please review these important notices:',
      // N-01 (2026-08-11): "virtual USD used in simulated trade pairs" ibaresi
      // SÖKÜLDÜ. Oyuncunun tuttuğu iki para birimi vardır — P1X ve Gold.
      // Simüle çiftlerin USD ile fiyatlanması bir PARA BİRİMİ değil, piyasa
      // verisinin birimidir ve zaten aşağıdaki kripto maddesi kapsıyor.
      // Üçüncü bir "USD" saymak, uygulamanın dolar tuttuğu izlenimi veriyordu.
      '• All in-game currencies (P1X and Gold) and items are entirely virtual. They have no real-world monetary value, cannot be exchanged for real money, cryptocurrency, or any real-world asset, and cannot be transferred outside this app.',
      // P1X KANONİK KUYRUĞU (2026-08-17): "through gameplay" → **"in play"**.
      // §4.5-ADIM 5 bulgu #4 dört varyantı tek forma bağlamış: *"serbest prefix
      // + kuyruk DAİMA 'earned in play.'"*. iOS yedeği kanonik formu taşıyordu,
      // sunucu aykırıydı — yani EN oyuncu AĞ DURUMUNA GÖRE farklı compliance
      // cümlesi okuyordu (fetch başarılı → aykırı metin, fetch düştü → kanonik).
      '• P1X is the primary in-game reward currency and is earned ONLY in play (LFA combo loops, Omegatsu rewards). P1X is NEVER sold and is NOT included in any subscription or in-app purchase.',
      // 🔴 DİLLER ARASI İÇERİK SAPMASI KAPANDI (2026-08-17). Türkçe metin
      // (iOS `fallbackTR`) bu maddede *"Quantum Forge yükseltme sistemi VE
      // OYUNCU PAZARINDA kullanılır"* diyordu; İngilizcesi yalnız Forge'u
      // sayıyordu. Yani hukuken işleyen bir metin, iki dilde ürünü FARKLI
      // anlatıyordu. Doğru olan TR'ydi — Gold oyuncu pazarında (marketplace /
      // caravan) gerçekten kullanılıyor → EN **yukarı** hizalandı, TR
      // kırpılmadı. Eksik olanı eklemek, doğru olanı silmekten iyidir.
      '• Gold is a secondary in-game currency that can be earned through gameplay or purchased as virtual content. It is used inside the game for the Quantum Forge upgrade system and the player marketplace.',
      '• Cryptocurrency names and price data (such as BTC, ETH, SOL) are sourced from the Binance public WebSocket API and shown only as aesthetic context for simulated gameplay. Price data is provided via public market data feeds (e.g. Binance) — no real trading, transfer, custody, or mining takes place in this app.',
      '• Binance is a trademark of its owner. CryptoHighway is not affiliated with, endorsed by, sponsored by, or licensed by Binance. We only read their publicly available market data.',
      '• Prices update live and in real time, and the simulated trading mechanics mirror those of a real exchange — so the focus, decision-making and skills you practice here are authentic. Everything remains a simulation played with virtual currency: there is no real money, no real trades, and no deposits or withdrawals.',
      '• The Quantum Forge upgrade system shows the exact success probability before every attempt. Committing maximum resources (equal-level sacrifice + 5 Boost Scrolls) yields a deterministic 100% guaranteed upgrade — there is always a non-random path forward.',
      '• Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects. P1X is never included. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple Account → Subscriptions.',
      '• This app is intended for entertainment and focus-training purposes only. Nothing shown here constitutes financial advice, an investment recommendation, or a guarantee of real-world trading performance.',
      '• By continuing, you confirm that you understand this is a game with no real-world monetary value and accept these terms.',
    ].join('\n\n'),
    acceptLabel: 'I Understand',
  },

  tradingFooter: {
    text: 'Simulated prices for gameplay only. No real transactions are executed. Price data via public market data feeds (e.g. Binance).',
  },

  priceTag: 'Simulated',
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
  firstLaunch: {
    title: "CryptoHighway'e Hoş Geldin",
    body: [
      "CryptoHighway, simüle edilmiş bir bilim-kurgu dünyasıdır. Kalbi, bir odak-antrenman oyunu olan Laser Focus Again (LFA)'dir. Devam etmeden önce lütfen bu önemli bildirimleri incele:",
      '• Oyun içi tüm para birimleri (P1X ve Gold) ve eşyalar tamamen sanaldır. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez ve bu uygulamanın dışına aktarılamaz.',
      '• P1X birincil oyun-içi ödül para birimidir ve YALNIZCA oyunda (LFA combo döngüleri, Omegatsu ödülleri) kazanılır. P1X asla satılmaz ve hiçbir abonelik veya uygulama-içi satın almaya dahil değildir.',
      '• Gold ikincil bir oyun-içi para birimidir; oynanışla kazanılabilir veya sanal içerik olarak satın alınabilir. Quantum Forge yükseltme sistemi ve oyuncu pazarında kullanılır.',
      "• Kripto para isimleri ve fiyat verileri (BTC, ETH, SOL gibi) Binance herkese açık WebSocket API'sinden alınır ve yalnızca simüle oynanış için estetik bağlam olarak gösterilir. Fiyat verisi kamuya açık piyasa veri akışlarından sağlanır (ör. Binance) — bu uygulamada gerçek ticaret, transfer, saklama veya madencilik GERÇEKLEŞMEZ.",
      '• Binance, sahibinin ticari markasıdır. CryptoHighway, Binance ile bağlantılı, Binance tarafından onaylanmış, desteklenmiş veya lisanslanmış DEĞİLDİR. Yalnızca kamuya açık piyasa verisini okuruz.',
      '• Fiyatlar canlı ve gerçek zamanlı güncellenir; simüle ticaret mekanikleri gerçek bir borsanınkilerle aynı çalışır — yani burada geliştirdiğin odak, karar verme ve beceriler otantiktir. Yine de her şey sanal para ile oynanan bir simülasyondur: gerçek para, gerçek işlem, para yatırma veya çekme yoktur.',
      '• Quantum Forge yükseltme sistemi her denemeden önce kesin başarı olasılığını gösterir. Maksimum kaynak (eşit-seviye kurban + 5 Boost Scroll) deterministik %100 garantili yükseltme verir — her zaman rastlantısal olmayan bir yol vardır.',
      "• Abonelikler oyun-içi içeriğin kilidini açar — Gold, ekipman ve eşyalar; bir kısmı süregelen oyun-içi etkiler taşır. P1X asla dahil değildir. Mevcut dönem bitmeden en az 24 saat önce iptal edilmezse App Store'da gösterilen fiyat ve aralıkta otomatik yenilenir. İstediğin zaman Ayarlar → Apple Hesabı → Abonelikler'den iptal edebilirsin.",
      '• Bu uygulama yalnızca eğlence ve odak-antrenman amaçlıdır. Burada gösterilen hiçbir şey finansal tavsiye, yatırım önerisi veya gerçek dünya ticaret performansı garantisi değildir.',
      '• Devam ederek, bunun gerçek dünya parasal değeri olmayan bir oyun olduğunu anladığını ve bu şartları kabul ettiğini onaylarsın.',
    ].join('\n\n'),
    acceptLabel: 'Anladım',
  },

  tradingFooter: {
    // "Binance ile sağlanır" TEDARİK/İŞ BİRLİĞİ gibi okunuyordu ve İngilizce
    // muadilinden ("via public market data feeds") sapıyordu. Böyle bir ilişki
    // yok: yalnız herkese açık veriyi okuyoruz. (Gerekçe iOS'tan taşındı.)
    text: 'Fiyatlar yalnızca oynanış için simüledir. Gerçek işlem yapılmaz. Fiyat verisi kamuya açık piyasa veri akışlarından alınır (ör. Binance).',
  },

  priceTag: 'Simüle',
  currencySymbol: 'P1X',
  currencyName: 'P1X',
};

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
