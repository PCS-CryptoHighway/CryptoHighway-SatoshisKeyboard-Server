-- [52] — İKİ GOLD SINK: VİTRİN SLOTU + İSİM RENGİ (Reader kararı 2026-08-23)
--
-- Reader'ın kararı: vitrin slotu +1 = 1.000 Gold · isim rengi = 500 Gold.
-- İkisi de GOLD ile alınır, USD SKU YOKTUR — doktrin hatlarıyla aynı sınıf
-- (oyunun en büyük Gold sink'i) ve "kazanım kural, satış istisna" yasasıyla
-- uyumlu.
--
-- NEDEN İKİ AYRI KOLON, NEDEN JSON DEĞİL:
--   · `showcaseSlotBonus` bir SAYIDIR ve tavanı vardır (kod: taban 3 + en
--     fazla 3). JSON'a gömülseydi kısıt kodda kalır, veri tarafı sessizce
--     her değeri kabul ederdi.
--   · `nameColor` bir PALET ANAHTARIDIR, serbest hex DEĞİL. Serbest hex üç
--     şeyi birden kırardı: RDL tutarlılığı, okunabilirlik (koyu zeminde
--     siyah isim) ve kötüye kullanım (arka planla aynı rengi seçip görünmez
--     olmak). Doğrulama kodda (`isNameColorKey`); kolon yalnız taşır.
--
-- GERİYE DÖNÜK ETKİ YOK: bonus 0 ile doğar (mevcut herkes bugünkü 3 slotta
-- kalır), renk NULL ile doğar (varsayılan görünüm değişmez).
ALTER TABLE "User" ADD COLUMN "showcaseSlotBonus" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "nameColor" TEXT;
