# Marketplace Feature

**Konum:** `src/features/marketplace`

## 1. Genel Bakış

Marketplace modülü, kullanıcıların Spot piyasada alım-satım yapmasını sağlar. Limit ve Market emirlerini destekler.
Emir eşleştirme (Matching Engine), yüksek hacimli işlemlerde performansı korumak için asenkron bir mimari (BullMQ) üzerinde çalışır.

## 2. Konfigürasyon

Dosya: `src/features/marketplace/order/market.order.config.ts`

- **Sıralama:** `createdAt`, `price`, `id` alanlarına göre sıralama ve cursor-bazlı sayfalama desteklenir.

## 3. Endpointler

| Method   | Endpoint                    | Açıklama                                           |
| :------- | :-------------------------- | :------------------------------------------------- |
| `POST`   | `/marketplace/orders`       | Yeni Limit Emir oluşturur. (Async tetiği)          |
| `GET`    | `/marketplace/orders`       | Kullanıcının emirlerini listeler.                  |
| `DELETE` | `/marketplace/orders/:id`   | Açık bir emri iptal eder.                          |
| `POST`   | `/marketplace/market/buy`   | Hızlı (Market) Alım yapar.                         |
| `POST`   | `/marketplace/market/sell`  | Hızlı (Market) Satım yapar.                        |
| `GET`    | `/marketplace/market/quote` | İşlem öncesi tahmini fiyat/miktar sorgular.        |
| `GET`    | `/marketplace/snapshot/:id` | Emir defteri (Order Book) ve istatistikleri çeker. |

## 4. Veri Yapıları

Önemli Tip Tanımları (`market.order.types.ts`):

- `MarketOrderView`: API yanıtlarında dönen emir modeli.
- `MarketSnapshotView`: Order Book ve 24sa istatistik modeli.
- `OrderBookEntry`: Fiyat seviyesindeki toplam miktar ve emir sayısı.

## 5. Async Architecture (⚡)

Büyük hacimli emirlerin eşleşmesi sırasında HTTP timeout hatalarını önlemek için **BullMQ** kullanılır.

- **Queue Name:** `market-order-queue`
- **Dosya:** `src/features/marketplace/order/market.order.queue.ts`
- **Worker:** `src/workers/market.order.worker.ts`

### İş Akışı

1. **Trigger:** `POST /marketplace/orders` isteği geldiğinde;
   - Emir `OPEN` statüsünde veritabanına kaydedilir.
   - Bakiye/Item rezervasyonu yapılır.
   - HTTP yanıtı hemen kullanıcıya döner.
   - `marketOrderQueue` kuyruğuna `{ orderId, tradePairId }` verisi eklenir.

2. **Process:** Worker (`MarketOrderWorker`), kuyruktaki işi alır:
   - `matching.engine.ts` içindeki `matchOrder` fonksiyonunu çalıştırır.
   - Karşı emirlerle eşleşme arar.
   - Eşleşme varsa `MarketTrade` kayıtlarını oluşturur ve bakiyeleri transfer eder.
   - Emir durumunu `PARTIAL` veya `FILLED` olarak günceller.
   - Kullanıcıya Notification gönderir (Opsiyonel/Gelecek).
