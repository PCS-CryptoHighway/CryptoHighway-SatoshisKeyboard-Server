-- 20.34 — TELEMETRİ TEKRAR GÖNDERİMİ (2026-09-06)
--
-- Ölçüldü (prod, 21.660 funnel satırı): 84 satır BİREBİR ÖZDEŞ bir ikizin
-- kopyasıydı (`lfa_session_end` 21 · `auth_step` 42 · `lfa_session_start` 8 …).
-- Props'un `mem_free`/`mem_used` alanları bile aynıydı ⇒ iki AYRI emit değil,
-- AYNI gövdenin İKİ KEZ GÖNDERİLMESİ: istemci kuyruğu `error != nil` / 5xx
-- gördüğünde satırı kuyrukta bırakıyor, ama sunucu onu ZATEN yazmış olabilir
-- (at-least-once). Aralıklar bunu doğruluyor: 48 tanesi 0 sn, 30 tanesi ≤35 sn
-- (istemcinin 30 sn geri çekilmesi), 6 tanesi çok sonra (kuyruk ertesi gün boşaldı).
--
-- ÇÖZÜM SAYMA DEĞİL YAPIDIR: istemci her olaya bir `eid` (UUID) koyar; bu KISMİ
-- UNIQUE index ikinci yazımı VERİTABANI seviyesinde imkânsız kılar. Okuyucuların
-- "eid'e göre tekille" diye HATIRLAMASI gerekmez.
-- ⚠ KISMİ: `eid` taşımayan eski satırlar (ve eski istemciler) etkilenmez.

CREATE UNIQUE INDEX IF NOT EXISTS "UiErrorLog_eid_tekil"
  ON "UiErrorLog" ((meta->>'eid'))
  WHERE meta->>'eid' IS NOT NULL;
