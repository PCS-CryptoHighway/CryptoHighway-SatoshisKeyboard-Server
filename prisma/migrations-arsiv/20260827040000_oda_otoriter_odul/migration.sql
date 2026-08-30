-- ODA ÖDÜLÜ SUNUCU-OTORİTER OLUR (M5 ön koşulu, 2026-08-27)
--
-- ═══ ÖLÇÜLEN KUSUR ══════════════════════════════════════════════════════
-- `mine` ödülü şöyle hesaplıyordu:
--     base[tier] × aktifOyuncu × usdMultiplier × dimensionÇarpanı
-- ve DÖRT ÇARPANIN ÜÇÜNÜ İSTEMCİ GÖNDERİYORDU (`tier` · `usdMultiplier` ·
-- `dimension`). Yalnız oyuncu sayısı sunucudandı.
--
-- ⇒ Rasyonel HER istemci en yükseğini gönderir (TIER_3 · 10 · 2). Yani
-- "kademe" ve "boyut" bir MEKANİK DEĞİL, istemcinin seçtiği bir sayıydı;
-- `max(10)` kapağı da bir sınır değil, herkesin kullandığı VARSAYILANDI.
--
-- ═══ ÇÖZÜM: DEĞERLER ODANIN KENDİSİNDE YAŞAR ════════════════════════════
-- `tier` ve `dimension` oda KURULURKEN bir kez yazılır ve `mine` onları
-- ODADAN okur. İstemcinin her çağrıda yeniden bildirmesi anlamsızdır —
-- bir odanın kademesi maç ortasında değişmez.
--
-- ⚠ VARSAYILANLAR MEVCUT SATIRLARI KIRMAZ: `TIER_1` + `1`, yani bugünkü
-- şema varsayılanlarıyla aynı davranış. Göç sessiz bir ekonomi hareketi
-- ÜRETMEZ ([[feedback_olcek_sessiz_yuvarlar]]).

ALTER TABLE "Room" ADD COLUMN IF NOT EXISTS "tier" TEXT NOT NULL DEFAULT 'TIER_1';
ALTER TABLE "Room" ADD COLUMN IF NOT EXISTS "dimension" INTEGER NOT NULL DEFAULT 1;
