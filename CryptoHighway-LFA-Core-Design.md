# LFA (Lethal Frequency Analysis) Oyun Çekirdeği (Core Mechanics)

> [!NOTE]
> Bu döküman, oyuna hiçbir eşya (+0 Item dahi) etki etmediğinde, tamamiyle "çıplak" (Itemless) bir oyuncunun yaşayacağı LFA oyun deneyiminin pixel-pixel matematiksel omurgasıdır.
> **Hedef:** Önce Saf Oyunu (Barebones) kurgulamak, bu sağlam zemin üzerine eşyaların (Item) sisteme etkisini enjekte etmektir. Lütfen eksik gördüğün veya hayalindeki kuralları doğrudan bu dosyayı değiştirerek düzenle.

---

## 1. OYUNUN TEMEL AKIŞI VE AMACI (Base Session)

### 1.1 Seans Tipi ve Süresi (Duration)
* **Konsept:** LFA bir sonsuz koşu (endless survival) mu, yoksa belirli bir süre limiti olan (örn. 5 dakika, 25 dakika) bitişli bir seans mıdır?
* **Mevcut Durum:** Backend sadece gönderilen bitiş skorunu işliyor, süre ağırlıklı olarak Frontend'in (iOS) insiyatifinde.
* **GELİŞTİRME TALEBİ:** [Lütfen buraya seansın ne kadar süreceğini ve bitiş koşulunu (Can bitmesi mi, Süre dolması mı?) yazın]

### 1.2 Tıklama / Combo Üretimi (Base Tap)
* **Konsept:** Oyun içi ekrana yapılan her "Başarılı" frekans dokunuşunun Combo (Puan) değeri nedir?
* **Mevcut Durum:** Eşya yoksa maksimum sınır yoktur, oyuncu bileği ne kadar hızlıysa (örneğin 5 CPS) o kadar hızlı 1 Tık = 1 Puan biriktirir.
* **GELİŞTİRME TALEBİ:** [Çıplak bir oyuncunun saniyede atabileceği maksimum dokunuş sınırı olmalı mı? Yoksa insan hızına mı bırakılmalı?]

### 1.3 Dezavantajlar ve Hatalar (Decay & Penalty)
* **Konsept:** Oyuncu ekrana dokunmayı bıraktığında, ritmi kaçırdığında veya yanlış yere dokunduğunda (Miss) Combo serisi bozulur mu?
* **Mevcut Durum:** Şu an arka planda bir ceza sistemi bulunmuyor. Saf "Skor Gönderme" üzerine kurulu.
* **GELİŞTİRME TALEBİ:** [Örn: Oyuncu hata yaparsa biriken Combolarının %X'i silinmeli mi, veya oyun direkt Game Over mı olmalı?]

---

## 2. OYUN-İÇİ ETKİLEŞİM VE RAMP-UP (Eşyasız Dinamikler)

Bir oyuncunun elinde eşya olmasa bile, saf oyunun kendi içinde oyuncuyu zorlayan veya anlık ödüllendiren dinamikleri olmalıdır.

### 2.1 Doğal Zorluk Artışı (Ramp-up)
* Combo sayısı arttıkça ekrandaki hedeflerin çıkış hızı küçülmeli veya hızlanmalı mıdır? 

### 2.2 Doğal Streak Bonusu (Naked Moment)
* Hiç eklentisi olmayan çıplak bir oyuncu, 500 Combo'yu **hiç hata yapmadan** geçerse oyun ona geçici bir süre "Doğal 2x Hızı" (Fever Mode) vermeli mi? Yoksa tüm özel güçler eşyalara (Item) mı saklanmalı?
* **GELİŞTİRME TALEBİ:** [Fever Mode gibi oyun içi doğal bir yetenek olacak mı?]

---

## 3. EKONOMİ VE BACKEND DÖNGÜSÜ (P1X Üretimi)

LFA bittikten sonra kazanılan Puanın veritabanında paraya (P1X) çevrilme matematiği.

### 3.1 P1X Dönüşüm Oranı (Base Conversion Rate)
* Oyuncu seansı 3000 Combo ile bitirdiğinde bunun Backend'deki karşılığı ne olmalı?
* **Mevcut Durum:** Eşyasız halde `1 Combo = 1 P1X` kazandırıyor. Bu durum çıplak oyuncuların bile çok hızlı para kasmasına sebep olabilir.
* **GELİŞTİRME TALEBİ:** [Örn: Çıplak oyuncular LFA'den çok az kazansın diye baz dönüşüm oranı 10 Combo = 1 P1X yapılsın mı? Sadece Eşyası (Item) olanlar büyük paralar kaldırabilsin?]

### 3.2 Liderlik Baskısı (Leaderboard & MR)
* Eşyasız oyuncular MR (Mental Resonance - Oyuncu Puanı) kazanımında Liderlik Tablosunda yer alabilir mi, yoksa ciddi e-sporcular sınıfına girebilmek için mutlaka eşya kuşanmak zorunlu mu?

---

> [!IMPORTANT]
> **REFACTOR SÜRECİ İÇİN GÖREV:**
> Lütfen bu dosyayı açarak **[GELİŞTİRME TALEBİ]** kısımlarını kendi pixel-pixel hayalindeki sisteme göre doldur.
> Sen bu kısımları netleştirdikten sonra, ben LFA Backend kontrolcülerini (Controller / Service) %100 bu kurallara göre kısıtlayacağım. Ardından eşyaların (+0, +10 Paragon vs.) bu saf düzeneğini nasıl manipüle edeceğini (Çarpanlarını) sisteme enjekte edeceğiz.
