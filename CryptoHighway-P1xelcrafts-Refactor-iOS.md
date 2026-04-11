# CryptoHighway - P1xelcrafts Refactor: iOS Client Engineering Rules

> [!NOTE]
> Bu döküman, P1xelcrafts Cyber-RPG oyununun mobil uygulama (iOS) tarafındaki mühendislik ve API entegrasyon kurallarını yansıtmaktadır. Tüm finansal "Order, Position, PnL" kavramları kazınmış ve yerini saf oyun mantığına (Deployment, Active Mission, PCS) bırakmıştır.

---

## 🚀 1. THE GAMEPLAY ROUTES (Endpoint Dönüşüm Tablosu)

Backend üzerinde Apple ban riskini tamamen sıfırlayan mimari sonrası iOS tarafındaki Endpoint karşılıkları şöyledir:

| Uygulama Ekranı | Eski Route | Yeni Route | Game Design Karşılığı |
| :--- | :--- | :--- | :--- |
| **Karakter Bilgisi** | `/memory cores/` | `/memory-cores/` | Oyuncunun sibernetik hafıza merkezi. |
| **Otonom Baskın** | `/orders/` | `/processing-queue/` | P1X kullanılarak hedeflenen ağa izinsiz giriş işlemleri (eskiden Emir). |
| **Aktif Görevler** | `/positions/` | `/active-intel/` | Devam eden siber savaş/görev operasyonları. |
| **Duyum & Şablon** | `/signals/` | `/intel/` | P1XID Radarı üzerinden iletilen siber istihbaratlar (Operasyon önerisi). |
| **Oyun Skoru** | `/pnl/` | `/pcs/` | Başarı durumunu gösteren P1xelCrafts Score ekranı. |
| **Oyuncu Pazarı** | `/marketplace/orders`| `/marketplace/deployments`| P2P takas alanındaki ilan listelemeleri. |

---

## 🛠️ 2. CORE MODELS (Model Temizlik Kuralları)

iOS modellerindeki (Struct/Class) kritik yasal (Legal) düzenlemeler. Eski borsa/kripto taslaklarına dair tüm structlar yok edilmeli.

### 2.1 Active Mission (Eski adıyla Position)
*İstemci artık kaldıraç (leverage) ve likidasyon (liquidation) gibi terimleri asla göremez!*
*   **`powerMultiplier (Int)`**: Kaldıracın yerini alan, karakterin taktığı klavye (Chaos Blade) aletinin "Paragon" düzeyinden gelen saf vurucu güç.
*   **`deploymentIndex (Decimal)`**: Piyasaya giriş rakamı (Apple'ın fiyattan şüphelenmemesi için string/decimal indexleme).
*   **`baseEnergy (Decimal)`**: Göreve adanan ana P1X kaynağı.
*   **`craftedP1x (Decimal)`**: Görev sırasında simülasyondaki artı veya eksi puan değişimi (PnL).
*   **`side`**: `ATTACK` (saldır=kısa=SHORT) veya `REINFORCE` (koru=yükseliş=LONG).

### 2.2 Memory Core (Yeni adıyla Memory Core)
*   **`p1xBalance` (Decimal)**: Oyuncunun sahip olduğu toplam P1X miktarı. (Eski USD yerine).
*   Cüzdan modelinden `solanaPublicKey`, `solanaProvider` gibi dış cüzdana ait tüm izler **kalıcı olarak silinmiştir**.

### 2.3 Swift Codable (JSON Decoding) Kuralları ve Crash Çözümleri
iOS tarafında `JSONDecoder` çökmesini (Decoding Error) önlemek için şu yapısal değişiklikler ŞARTTIR:
1. **WalletId -> MemoryCoreId Dönüşümü:**
   Backend'den dönen `poolBalances` dizisi içindeki yabancı anahtar artık `walletId` değil, **`memoryCoreId`** olarak gelmektedir. Eğer Swift Struct'ı içinde değişken adını `walletId` olarak bırakmak istiyorsanız, `CodingKeys` ile Mapping yapmalısınız:
   ```swift
   enum CodingKeys: String, CodingKey {
       case walletId = "memoryCoreId" // backend'den memoryCoreId gelir, sen walletId olarak okursun
       // diğer attributeler...
   }
   ```
2. **Optional "best" Objesi:**
   LFA veya Oyun skorları çekilirken eğer kullanıcının (veya liderlik tablosunun) mevcut bir rekoru yoksa backend `best: null` döndürür. Swift'te `best` objesini barındıran Struct içinde bu değişken mutlaka Optional (`?`) işaretlenmelidir.
   ```swift
   let best: BestRecordModel? 
   ```

---

## 🎮 3. WEBSOCKET ALTYAPISI VE VERİ AKIŞI

Canlı oyun oynanışı sırasında fiyat ve puanlar saniyeler içinde akar. Bu yüzden soket yapısı anlık oyun hissini güçlendirecek şekilde refactor edildi.

### Channel Mappings (Soket Odaları)
| Gözlem Alanı | Subscribe Topic (Kanal) | Tetiklenecek Animasyon |
| :--- | :--- | :--- |
| **Canlı Skor (PCS)** | `pcs` | `pcs:update` event ile kullanıcının aktif P1X ve PCS skoru slot makinesi gibi döner. |
| **Görev Güncellemesi** | `activeMissions` | `activeMissions:change` ile operasyon kapanışlarını ekrana haber verir (Görev Kapatıldı!) |

**Örnek Canlı Skor (PCS) Gelen Verisi:**
```json
{
  "type": "pnlUpdate",
  "payload": {
    "positionId": "uuid-here",
    "userId": "uid-here",
    "pcs": "344.50" 
  }
}
```
*Not: Gelen verilerin başında Dolar ($) işareti yazılması yasaktır. UI sadece PCS+ 344 şeklinde P1X oyun birimi formatında işler.*

---

## 📜 4. IAP (IN-APP PURCHASE) & STOREKIT ENTEGRASYONU

Oyunun yaşamasını ve pazar (P2P) ticaretini ateşleyen yegane madde **GOLD**'dur. P1X asla parayla satılmaz (Apple Spam koruması). 

| Apple Product ID | App Store Satış Birimi | Alınan Oyun Eşyası | Kategori |
| :--- | :--- | :--- | :--- |
| `com.cryptohighway.gold_tier_1` | Tier 1 Sandığı | 1,000 GOLD | Consumable |
| `com.cryptohighway.gold_tier2` | Tier 2 Sandığı | 5,000 GOLD | Consumable |
| `com.cryptohighway.sub_pro` | Pro Abonelik | Düzenli Streak Ödülleri | Auto-Renew. Sub. |
| `com.cryptohighway.starter_pack`| Başlangıç Paketi | Chaos Blade + Scroll | Non-Consumable |

### Yapılacak iOS Hamlesi
StoreKit kütüphanesinden oyun içi bakiye dönüştürücüsünde (TopUp işlemlerinde) "USD" birimi tamamen kaldırılmış, ürünlerin karşılığı `GOLD` sınıfına migrate edilmiştir.

> [!IMPORTANT]
> **Güvenlik Mührü:** iOS istemcisi üzerinden giden işlemler (REST API) Asla `leverage`, `stopLoss`, `entry` gibi terimler barındırmayacaktır. Tüm oyunun kararları backend'deki "Quantum Forge" kurallarından geçer. İstemci, bir satranç tahtasından farksızdır; sadece verileri ekrana taşır.
