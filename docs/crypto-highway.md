# CryptoHighway

## Kapsamlı Proje Dokümanı

**Versiyon:** 2.0  
**Son Güncelleme:** 06.01.2026

> [!NOTE]
> Bu doküman, backend implementasyonu esas alınarak güncellenmiştir. Tüm özellikler gerçek kod tabanı ile doğrulanmıştır.

---

## İÇİNDEKİLER

- [BÖLÜM 1: PROJENİN TEMELLERİ VE VİZYONU](#bölüm-1-projenin-temelleri-ve-vizyonu)
- [BÖLÜM 2: OYUNCU YOLCULUĞU VE ARAYÜZ](#bölüm-2-oyuncu-yolculuğu-ve-arayüz)
- [BÖLÜM 3: OYUN MODU (PLAY MODE) MEKANİKLERİ](#bölüm-3-oyun-modu-play-mode-mekanikleri)
- [BÖLÜM 4: TİCARET SİSTEMLERİ](#bölüm-4-ticaret-sistemleri)
- [BÖLÜM 5: EKONOMİ VE REKABET SİSTEMİ](#bölüm-5-ekonomi-ve-rekabet-sistemi)
- [BÖLÜM 6: BİLDİRİM VE ÖDÜL SİSTEMLERİ](#bölüm-6-bildirim-ve-ödül-sistemleri)
- [BÖLÜM 7: GÜVENLİK VE POLİTİKALAR](#bölüm-7-güvenlik-ve-politikalar)
- [BÖLÜM 8: TEKNİK ALTYAPI](#bölüm-8-teknik-altyapi)

---

## BÖLÜM 1: PROJENİN TEMELLERİ VE VİZYONU

### 1.1. Projenin Ana Amacı ve Hedefi

CryptoHighway'in temel amacı, mobil oyun dünyası ile kripto para ekosistemini birleştiren hibrit bir platform yaratmaktır. Proje, kullanıcılara iki temel deneyim sunmayı hedefler:

**Eğlence ve Simülasyon:** Oyun Modu (Play Mode) aracılığıyla, kripto piyasalarına ilgi duyan ancak finansal risk almak istemeyen kullanıcılara, gerçek dünya verileriyle beslenen, tamamen sanal ve risksiz bir oyun alanı sunmak.

**Gerçek Değer Üretimi:** Üretim Modu (Craft Mode) aracılığıyla, yetenekli ve stratejik oyuncuların oyun içinde harcadıkları zaman ve başarılarını, blockchain teknolojisi kullanarak gerçek dünya değerine dönüştürebilmelerini sağlamak.

### 1.2. Hedef Kitle

- **Mobil Oyuncular:** Rekabetçi, stratejiye dayalı ve ilerleme hissi veren mobil oyunları aktif olarak oynayan kullanıcılar.
- **Kripto Meraklıları:** Kripto para borsalarını takip eden, yatırım yapan veya bu dünyaya ilgi duyan bireyler.
- **Teknoloji Adaptörleri:** Yeni teknolojilere, özellikle Web3 ve blockchain tabanlı projelere açık, 18-35 yaş aralığındaki yenilikçi kitle.

### 1.3. Temel Özellikler (USP)

| Özellik                 | Açıklama                                                |
| ----------------------- | ------------------------------------------------------- |
| Hibrit İki Modlu Yapı   | Oyun Modu risksiz giriş, Üretim Modu kazanç potansiyeli |
| Gerçek Zamanlı Veri     | Binance API entegrasyonu ile anlık piyasa verileri      |
| Erişilebilir P2E Modeli | Yetenek ve strateji tabanlı kazanç sistemi              |
| Çoklu Oyun Deneyimi     | MineRift, FightArena, Mergefall, LFA, Market            |

---

## BÖLÜM 2: OYUNCU YOLCULUĞU VE ARAYÜZ

### 2.1. İlk Kullanıcı Deneyimi (FTUE)

#### Giriş ve Kayıt

Uygulama açıldığında kullanıcıya giriş seçenekleri sunulur:

- Google ile Devam Et
- Apple ile Devam Et
- E-posta ile Kayıt Ol
- Numara ile Kayıt Ol

**Misafir Modu:** Kayıt olmadan menüleri gezebilir ancak etkileşimli işlemler için kayıt gereklidir.

#### Hoş Geldin Ödülü

> [!IMPORTANT]
> Başlangıç bakiyesi: **3.000 USD** (backend konfigürasyonu)

Kayıt tamamlandığında kullanıcıya başlangıç USD bakiyesi yüklenir ve 30 günlük günlük ödül kampanyasına dahil edilir.

### 2.2. Ana Arayüz: Silkroad (Lobi & Pazar Yeri)

Oyunun ana ekranı ve oyuncular arası ticaret merkezi.

**Üst Bilgi Barı:**

- Sinyal Göstergesi (⚡): Günlük sinyal sayfasına yönlendirir
- Aktif Oyuncu Sayacı: Liderlik tablolarına yönlendirir
- Cüzdan Bakiyeleri: USD ve PCS bakiye özeti
- Profil Butonu: Profil ve ayarlara erişim

**Ana Alan:**

- **Caravan (Sistem Mağazası):** Sistem tarafından sunulan paketler ve eşyalar
- **Merchant (Oyuncu Pazarı):** Oyuncuların USD karşılığında sattığı eşyalar

**Alt Navigasyon:**

- "Game" Butonu: Oyun seçimi ekranı
- "Market" Butonu: Borsa simülasyonu
- Mod Değiştirme (Orta): Oyun/Üretim Modu geçişi

### 2.3. Profil ve Cüzdan Yönetimi

#### Cüzdan Yapısı

```
Wallet {
  usdBalance   : Decimal  // Oyun içi USD
  pcsBalance   : Decimal  // Premium para birimi
  usdReserved  : Decimal  // İşlemlerde rezerve edilen USD
  pcsReserved  : Decimal  // İşlemlerde rezerve edilen PCS
  solanaPublicKey : String?  // Bağlı Solana cüzdanı
  solanaLinkStatus : NONE | PENDING | VERIFIED | REVOKED
}
```

#### Solana Cüzdan Bağlama

1. Challenge mesajı oluşturulur (5 dakika geçerli)
2. Kullanıcı cüzdanıyla imzalar
3. İmza doğrulanır ve cüzdan bağlanır

**Desteklenen Cüzdanlar:**

- Phantom
- Solflare
- Slope
- Diğer Solana uyumlu cüzdanlar

### 2.4. Abonelik Sistemi

Premium özellikler için abonelik planları mevcuttur.

**Özellikler:**

- Apple/Google entegrasyonu
- Rol tabanlı özellik açma
- Otomatik yenileme desteği
- Webhook ile durum takibi

**Abonelik Durumları:**
| Durum | Açıklama |
|-------|----------|
| ACTIVE | Aktif abonelik |
| PAST_DUE | Ödeme gecikmiş |
| CANCELED | İptal edilmiş |
| EXPIRED | Süresi dolmuş |
| GRACE_PERIOD | Tolerans süresi |

---

## BÖLÜM 3: OYUN MODU (PLAY MODE) MEKANİKLERİ

### 3.1. MineRift: Uzay Madenciliği

**Özet:** Fütüristik uzay madencisi robotunu kontrol ederek asteroid kuşağında maden kırma ve USD kazanma.

**Temel Mekanikler:**

- Tıklama tabanlı maden kırma
- Boss savaşı sistemi (skor = boss kesim süresi milisaniye cinsinden)
- Ekipman sistemi (Chip, Kazma, Kontrol Cihazı)
- Parti (takım) modu desteği

**Photon Entegrasyonu:**

- Gerçek zamanlı çok oyunculu odalar
- Room durumları: ACTIVE → RUNNING → SCORED → FINISHED
- Participant takibi ve skor kaydetme

**Liderboard Kriterleri:**

- `bestScoreMs`: En iyi boss kesim süresi (düşük = iyi)
- `playCount`: Toplam oynama sayısı

### 3.2. Market: Borsa Simülasyonu

**Özet:** Gerçek zamanlı Binance verileriyle çalışan kripto simülasyonu.

**İşlem Tipleri:**
| Tip | Açıklama |
|-----|----------|
| LONG | Fiyat artışından kar |
| SHORT | Fiyat düşüşünden kar |

**Order Türleri:**

- MARKET: Anlık piyasa fiyatından işlem
- LIMIT: Belirlenen fiyattan bekleyen emir

**Position Özellikleri:**

```
Position {
  symbol        : String   // BTCUSDT, ETHUSDT vb.
  side          : LONG | SHORT
  leverage      : Int      // 1x - 1000x
  entryPrice    : Decimal
  marginUsd     : Decimal  // Yatırılan USD
  sizeUsd       : Decimal  // Pozisyon büyüklüğü
  pnlUsd        : Decimal  // Kar/Zarar
  mode          : MARKET | CRYPTO_MARKET
  source        : MARKETPLACE | SIGNAL
}
```

**Pozisyon Kapanış Sebepleri:**

- `TAKE_PROFIT`: Kar al noktasına ulaşıldı
- `STOP_LOSS`: Zarar durdur noktasına ulaşıldı
- `LIQUIDATION`: Likidite edildi
- `MANUAL`: Manuel kapatıldı

### 3.3. FightArena: Fiyat Tahmin Turnuvası

**Özet:** Çok turlu eleme formatında "son ayakta kalan kazanır" oyunu.

**Arena Yapısı:**

- Sembol bazlı arenalar (BTC, ETH vb.)
- 6 oyuncu slot kapasitesi
- Gerçek zamanlı fiyat tahmini

**Participant Durumları:**
| Durum | Açıklama |
|-------|----------|
| JOINED | Arenaya katıldı |
| READY | Hazır |
| ELIMINATED | Elendi |
| QUIT | Çıktı |
| WINNER | Kazandı |

**Leaderboard Kriterleri:**

- `wins`: Kazanılan maç sayısı
- `losses`: Kaybedilen maç sayısı
- `winRate`: Kazanma oranı (%)

### 3.4. Mergefall: Token Birleştirme

**Özet:** "Suika Game" tarzı birleştirme bulmacası.

**Mekanikler:**

- Düşen token'ları birleştirme
- Skor biriktirme
- Oyun sonu = token'lar üst çizgiyi geçtiğinde

**Leaderboard Kriterleri:**

- `bestScore`: En yüksek skor
- `playCount`: Oynama sayısı

### 3.5. LFA: Live Fight Arena

> [!NOTE]
> Bu modül dökümanda yeni olarak eklendi.

**Özet:** Gerçek zamanlı skor tabanlı rekabet modu.

**Özellikler:**

- Anlık skor ve MR (Match Rating) hesaplama
- Seans bazlı skor girişleri
- Performans takibi

**Leaderboard Kriterleri:**

- `bestScore`: En yüksek skor
- `mr`: Match Rating (performans oranı)
- `playCount`: Oynama sayısı

---

## BÖLÜM 4: TİCARET SİSTEMLERİ

### 4.1. Silkroad: Oyuncu Pazarı (V1)

Klasik ilan tabanlı pazar yeri.

**StoreItem Yapısı:**

```
StoreItem {
  currency    : USD | PCS
  price       : Decimal
  quantity    : Int
  status      : ACTIVE | SOLD | CANCELLED
}
```

**Teklif Sistemi (Bid):**

- Alıcılar fiyat teklifi verebilir
- Durumlar: PLACED → PENDING → ACCEPTED/REJECTED

### 4.2. Marketplace V2: Order Book Sistemi

> [!NOTE]
> Yeni eklenen gelişmiş ticaret sistemi.

Eşya ticareti için borsa tarzı emir defteri.

**TradePair (Ticaret Çifti):**

```
TradePair {
  baseItemId     : String      // Alınıp satılan eşya
  quoteAsset     : USD | ITEM  // Karşılık varlık
  minQuantity    : Int         // Minimum miktar
  lastPrice      : Decimal     // Son işlem fiyatı
  volume24h      : Decimal     // 24 saat hacmi
  priceChange24h : Decimal     // % değişim
}
```

**Order (Emir) Tipleri:**
| Tip | Açıklama |
|-----|----------|
| LIMIT | Belirlenen fiyattan bekler |
| MARKET | Anlık en iyi fiyattan eşleşir |

**Emir Durumları:**

- `OPEN`: Aktif
- `PARTIAL`: Kısmen eşleşmiş
- `FILLED`: Tamamen eşleşmiş
- `CANCELLED`: İptal edilmiş

**Trade (İşlem) Kaydı:**
Her eşleşme sonrası alıcı, satıcı, fiyat ve miktar bilgisi kaydedilir.

### 4.3. P2P Trading: Oyuncular Arası Takas

Oyuncular arası doğrudan takas sistemi.

**Desteklenen Varlık Çiftleri:**
| Base Asset | Quote Asset | Flow |
|------------|-------------|------|
| PCS | USD | OFFCHAIN |
| USD | PCS | OFFCHAIN |
| PCS | USDT | ONCHAIN_IN |
| USD | USDT | ONCHAIN_IN |

**P2P Offer (Teklif):**

```
P2POffer {
  baseAsset    : PCS | USD
  quoteAsset   : USD | PCS | USDT
  unitPrice    : Decimal
  totalQty     : Decimal
  remainingQty : Decimal
  status       : OPEN | PAUSED | FILLED | CANCELLED
  flow         : OFFCHAIN | ONCHAIN_IN
}
```

**On-Chain İşlem Akışı:**

1. Teklif oluşturulur
2. USDT ile takas için escrow beklenir
3. Transaction ID ile doğrulama
4. Varlıklar transfer edilir

> [!WARNING]
> USDT işlemleri Solana ağında gerçekleşir ve geri alınamaz.

---

## BÖLÜM 5: EKONOMİ VE REKABET SİSTEMİ

### 5.1. Para Birimleri

#### Mevcut Para Birimleri

| Para Birimi | Tür      | Kazanım                                      | Kullanım                      |
| ----------- | -------- | -------------------------------------------- | ----------------------------- |
| **USD**     | Oyun içi | MineRift, Market, FightArena, Mergefall, LFA | Ekipman, pazar alımları       |
| **PCS**     | Premium  | Leaderboard ödülleri, IAP                    | P2P takas, premium özellikler |

> [!IMPORTANT]
> **Planlanıyor:** USDT ve P1X token bakiyeleri henüz wallet sistemine entegre edilmemiştir. Şu an sadece P2P trade flow'da kullanılmaktadır.

#### Ekonomi Akışı

```mermaid
flowchart LR
    subgraph Oyun Modu
        MR[MineRift] --> USD
        FA[FightArena] --> USD
        MF[Mergefall] --> USD
        LF[LFA] --> USD
        MK[Market PnL] --> USD
    end

    subgraph Leaderboard
        USD --> LB[Sıralama]
        LB --> PCS
    end

    subgraph Ticaret
        USD --> SR[Silkroad/Marketplace]
        PCS --> P2P[P2P Trading]
        P2P --> USDT
    end
```

### 5.2. Liderlik Tabloları

Her oyun modülü için ayrı leaderboard sistemi.

**Periyot Tipleri:**
| Periyot | Sıfırlanma |
|---------|------------|
| DAILY | Her gün 00:00 UTC |
| WEEKLY | Her Pazartesi 00:00 UTC |
| MONTHLY | Her ayın 1'i 00:00 UTC |
| ALL_TIME | Sıfırlanmaz |

**Modül Bazlı Sıralama Kriterleri:**

| Modül      | Birincil Kriter     | İkincil Kriter |
| ---------- | ------------------- | -------------- |
| MineRift   | bestScoreMs (düşük) | playCount      |
| FightArena | winRate (yüksek)    | matches        |
| Mergefall  | bestScore (yüksek)  | playCount      |
| LFA        | bestScore (yüksek)  | mr             |
| Market     | avgPnlPercent       | positionsCount |
| Wallet     | usdBalance          | -              |

### 5.3. Sinyal Sistemi

Otomatik portföy oluşturma ve yönetimi.

**Signal Yapısı:**

```
Signal {
  currentMarket         : String   // Piyasa durumu
  marketTrend           : String   // Trend yönü
  trendValue            : Float    // Trend gücü
  mediumTermProbability : String   // Orta vadeli olasılık
  longTermProbability   : String   // Uzun vadeli olasılık
  assets                : SignalAsset[]  // Varlık dağılımı
}
```

**Sinyal Uygulama Akışı:**

1. Mevcut tüm pozisyonlar kapatılır
2. Kullanılabilir bakiyenin %95'i hesaplanır
3. Her asset için oranına göre LONG pozisyon açılır
4. Kaynak: `SIGNAL` olarak işaretlenir

---

## BÖLÜM 6: BİLDİRİM VE ÖDÜL SİSTEMLERİ

### 6.1. Push Notification Sistemi

Kapsamlı bildirim altyapısı.

**Bileşenler:**
| Bileşen | Açıklama |
|---------|----------|
| DeviceToken | Cihaz push token'ları |
| NotificationTemplate | Bildirim şablonları |
| TemplateVariant | Dil bazlı varyantlar |
| NotificationCampaign | Toplu bildirim kampanyaları |
| NotificationDelivery | Teslim kayıtları |

**Bildirim Konuları (Topics):**

- `SYSTEM`: Sistem bildirimleri
- `MARKETPLACE`: Pazar yeri bildirimleri
- `TRADE`: İşlem bildirimleri
- `MARKETING`: Pazarlama bildirimleri
- `SOCIAL`: Sosyal bildirimler

**Kampanya Tipleri:**

- `ONE_OFF`: Tek seferlik
- `SCHEDULED`: Planlanmış
- `RECURRING`: Tekrarlayan (cron destekli)

**Kullanıcı Tercihleri:**

```
UserNotificationPreference {
  pushEnabled   : Boolean
  allowedTopics : NotificationTopic[]
  quietStartMin : Int?  // Sessiz mod başlangıç
  quietEndMin   : Int?  // Sessiz mod bitiş
}
```

### 6.2. Günlük Ödül Kampanyası

Yeni oyuncular için 30 günlük görev ve ödül programı.

**Kampanya Yapısı:**

```
RewardCampaign {
  type         : NEW_USER_DAILY
  durationDays : 30
  dailyTasks   : RewardDailyTask[]
}
```

**Görev Tipleri:**
| Görev Tipi | Açıklama | Tetikleyici Event |
|------------|----------|-------------------|
| LOGIN_ONCE | Günlük giriş | USER_LOGIN |
| APPLY_SIGNAL_ONCE | Sinyal uygula | SIGNAL_APPLIED |
| CREATE_ORDER_AT_LEAST_N | N adet işlem aç | ORDER_CREATED |

**Ödül Akışı:**

1. Kullanıcı kaydolduğunda kampanyaya dahil edilir
2. Her gün yeni bir görev aktif olur
3. Görev tamamlandığında otomatik claim
4. USD bakiyeye yatırılır
5. Push bildirimi gönderilir

**Progress Takibi:**

```
UserRewardProgress {
  dayIndex        : Int
  date            : DateTime
  taskCompleted   : Boolean
  claimedAt       : DateTime?
  claimedAmountUsd: Decimal
}
```

### 6.3. Erken Kullanıcı Ödülleri

Pre-registration ve erken dönem kullanıcılarına özel ödüller.

**Segment Tipleri:**

- `PREREG`: Ön kayıt yapanlar
- `GENERAL`: Genel erken kullanıcılar

---

## BÖLÜM 7: GÜVENLİK VE POLİTİKALAR

### 7.1. Zero Tolerance Refund Politikası

> [!CAUTION]
> Kötüye kullanımı önlemek için sıfır tolerans politikası uygulanmaktadır.

**İşleyiş:**

1. Google Play/Apple'dan refund bildirimi (VOIDED_PURCHASE) alınır
2. İlgili purchase kaydı bulunur
3. **Bakiye kontrolü YAPILMADAN** geri alınır:
   - TOPUP: `depositFunds` ile verilen miktar çekilir
   - ITEM: Eşya miktarı azaltılır
4. Sonuç negatifse hesap askıya alınır

**Refund Kaydı:**

```
Refund {
  type                 : TOPUP | ITEM
  reason               : GOOGLE_VOIDED | APPLE_REFUND | CHARGEBACK | ADMIN_MANUAL
  resultedInSuspension : Boolean
  balanceAfterRefund   : Decimal?
}
```

**Askıya Alınan Hesaplar:**

- `isSuspended = true` olarak işaretlenir
- Tüm API istekleri 403 Forbidden döner
- Destek ekibiyle iletişim gerekir

### 7.2. Kimlik Doğrulama

**Firebase Authentication:**

- Token doğrulama
- SecurityContext oluşturma
- Rol bazlı yetkilendirme

**Cüzdan Doğrulama:**

- Solana imza doğrulama
- Challenge-response mekanizması
- 5 dakikalık geçerlilik süresi

### 7.3. Satın Alma Doğrulama

**Desteklenen Platformlar:**
| Platform | Doğrulama | Consume |
|----------|-----------|---------|
| Google Play | ✅ | ✅ |
| Apple App Store | ✅ | ✅ |

**Satın Alma Tipleri:**

- `TOPUP`: Bakiye yükleme (USD, GOLD)
- `ITEM`: Eşya satın alma (Caravan üzerinden)

**Satın Alma Durumları:**
| Durum | Açıklama |
|-------|----------|
| PENDING | Beklemede |
| COMPLETED | Tamamlandı |
| FAILED | Başarısız |
| REFUNDED | İade edildi |
| CANCELED | İptal edildi |

---

## BÖLÜM 8: TEKNİK ALTYAPI

### 8.1. Teknoloji Stack'i

**Backend:**
| Teknoloji | Kullanım |
|-----------|----------|
| Node.js | Runtime |
| Express.js | Web framework |
| TypeScript | Dil |
| Prisma | ORM |
| PostgreSQL | Veritabanı |
| Redis | Cache |
| BullMQ | Queue |
| PM2 | Process manager |

**Harici Servisler:**
| Servis | Kullanım |
|--------|----------|
| Firebase | Auth, Push notifications |
| Binance API | Gerçek zamanlı fiyat verileri |
| Photon | Multiplayer oyun altyapısı |
| Solana RPC | Blockchain işlemleri |

### 8.2. API Yapısı

**Endpoint Kategorileri:**

- `/auth` - Kimlik doğrulama
- `/users` - Kullanıcı yönetimi
- `/wallet` - Cüzdan işlemleri
- `/items` - Eşya yönetimi
- `/store` - Mağaza işlemleri
- `/marketplace` - Marketplace V2
- `/leverage` - Market işlemleri
- `/photon` - Oyun modülleri
- `/leaderboard` - Liderlik tabloları
- `/signal` - Sinyal işlemleri
- `/notifications` - Bildirimler
- `/p2p` - P2P trading
- `/rewards` - Ödül sistemi
- `/purchases` - Satın almalar
- `/subscriptions` - Abonelikler

### 8.3. Veritabanı Modelleri (Özet)

**Ana Modeller:**

```
User              - Kullanıcı hesabı
Wallet            - Cüzdan ve bakiyeler
Item              - Oyun eşyaları
UserItem          - Kullanıcı envanteri
Game              - Oyun modülleri
Category          - Eşya kategorileri
```

**Ticaret Modelleri:**

```
StoreItem         - Silkroad ilanları
StoreItemBid      - Teklif sistemi
TradePair         - Marketplace V2 çiftleri
MarketOrder       - Marketplace V2 emirleri
MarketTrade       - Marketplace V2 işlemleri
P2POffer          - P2P teklifleri
P2PTrade          - P2P işlemleri
```

**Oyun Modelleri:**

```
Room              - MineRift odaları
Participant       - Oda katılımcıları
FightArena        - Arena seansları
FightArenaParticipant
Mergefall         - Mergefall seansları
```

**Leaderboard Modelleri:**

```
MineriftLeaderboard
FightArenaLeaderboard
MergefallLeaderboard
MarketLeaderboard
LfaLeaderboard
```

### 8.4. Queue ve Worker'lar

**BullMQ Kuyrukları:**

- `reward-events`: Ödül event işleme
- `notification-events`: Bildirim gönderme

**Worker Görevleri:**

- Asenkron ödül işleme
- Toplu bildirim gönderimi
- Leaderboard güncelleme

### 8.5. Ortam Değişkenleri

```env
DATABASE_URL          # PostgreSQL bağlantısı
REDIS_URL             # Redis bağlantısı
FIREBASE_*            # Firebase konfigürasyonu
BINANCE_*             # Binance API (Websocket)
SOLANA_RPC_URL        # Solana RPC endpoint
PHOTON_*              # Photon konfigürasyonu
```

---

## Ek: Değişiklik Geçmişi

| Versiyon | Tarih      | Değişiklikler              |
| -------- | ---------- | -------------------------- |
| 1.0      | 14.10.2025 | İlk sürüm                  |
| 2.0      | 06.01.2026 | Backend ile senkronizasyon |

**2.0 Değişiklikleri:**

- LFA modülü eklendi
- Marketplace V2 eklendi
- Notification sistemi belgelendi
- Daily Reward Campaign eklendi
- Refund politikası eklendi
- Para birimleri düzeltildi (USDT/P1X → planlanıyor)
- Leaderboard ALL_TIME periyodu eklendi
- Teknik altyapı gerçek stack ile güncellendi
