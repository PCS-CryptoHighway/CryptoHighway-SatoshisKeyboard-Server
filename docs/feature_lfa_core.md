# LFA Core - iOS & Backend Entegrasyon Dokümanı

LFA Core, klasik HTTP/REST API mimarisini kullanmayan, tamamen anlık ve "0 gecikmeli" (zero-latency) bir **WebSocket** çekirdeğidir. Milyarlarca haneye kadar çıkan "BigInt" sınırsız matematiğinin iOS cihazlarının işlemcisini eritmemesi için **tüm hesaplamalar ve Metinsel Görselleştirmeler (K, M, B, T, Dc...) doğrudan Backend'de çözülüp hazır halde iOS'a yollanır.**

---

## 1. Bağlantı (Connection)
iOS tarafında WebSocket tünelinin açılması kuralı:
`wss://<API_URL>/?token=<FirebaseIdToken>`

Bağlantı sağlandıktan sonra aşağıdaki şemalar aktif olur.

---

## 2. Girdiler (iOS -> Backend)
iOS cihazı, hiçbir zaman "Ben şu kadar damage vurdum, şu kadar eksiğim var" demez. Sadece kullanıcının parmak eylemlerini ham (Raw) halinde bize postalar. 

Kanala gönderilmesi gereken `JSON` paketi:

```json
{
  "type": "lfa:action",
  "payload": {
    "action": "Normal" 
    // Girdi Tipleri:
    // "Normal" -> Tek Dokunuş (+1 APS)
    // "Dash" -> Kaydırma (+3 APS)
    // "Ultimate" -> Normal > Left kaydırma (Boss'u tetikleme zili)
    // "Omegatsu" -> Ultimate açıldıktan sonra Boss'a giriş (3.7 saniyelik mühür)
  }
}
```

---

## 3. Çıktılar (Backend -> iOS)
Sunucu saniyede kaç bin paket alırsa alsın arkadaki izole Redis motorunda işler ve sonucu iPhone işlemcisini rahatlatacak olan "Podyum Formatına" getirip direkt gerisin geri gönderir. 

Backend'den Sokete Gelecek Yanıt (`onMessage` ile dinlenir):

```json
{
  "type": "lfa:state_update",
  "payload": {
    "displayCombo": "14.5K",  // iPhone'un UI Text componentine doğrudan basılacak Değişken! (K, M, B.. Dc'ye kadar backend hesaplar)
    "displayScore": "1k",     // Liderlik tablosu görsel puanı
    "rawCombo": "14500",      // Asıl arka plan devasa matematik kanıtı
    "rawScore": "1000",       // Biyolojik girdi puanı
    "peakAps": 12             // O andaki peak APS ritmi
  }
}
```

---

## 4. Bilinmesi Gereken Kesintisiz Kurallar
* **Decay (Çürüme):** Firebase'e post atıldığında 1.9 saniye boyunca hiçbir girdi (*action*) basılmazsa, Backend arka planda kendiliğinden `-1` Combo düşer ve UI tarafına otomatik bir Socket güncellemesi fırlatır.
* **Drop Şelalesi (Waterfall):** Oyuncu Ultimate ve Omegatsu tuşlarına basınca, 3.7 saniye girdiği faza kilitlenir. 3.7 saniye bittiği mikrosaniyede Boss ölür, backend Waterfall zarını atar, oyuncu Drop kazanır ve iOS bunu `notifications` topic'i üzerinden pub/sub olarak Push bildirimi şeklinde yakalayabilir.
* **Anti-Cheat (Makro Dedektörü):** Backend 7/24 parmak frekansını denetler, ritimsiz saatlerce 15-15 basan veya saniyede 35 basan robotları anında sunucudan flag'leyip engeller. İnsan doğasına aykırı tıklamalar doğrudan yok sayılır!
