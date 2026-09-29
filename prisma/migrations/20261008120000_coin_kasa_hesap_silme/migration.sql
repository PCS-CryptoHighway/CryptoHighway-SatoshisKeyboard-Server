-- KARAR 27(a) Kasa defteri × hesap silme (2026-09-29, dal sk-tam-suit).
--
-- `CoinKasaIslemi` FK'sız bir `userId` taşır ve "donmuş defter" tetikleyicisi her
-- UPDATE/DELETE'i reddeder. Sonuç ölçüldü (tests/user/fksiz-tablo-kapsami):
-- hesap silinince satırlar oyuncunun kimliğiyle KALIYORDU — Gizlilik Politikası
-- §5 "kişisel verileriniz kalıcı olarak silinir" bu tablo için karşılıksızdı.
-- Kimliksizleştirme yok (userId NOT NULL, UPDATE donuk); EconomyMutation emsali:
-- sanal para defteri hesapla gider.
--
-- Dar istisna: DELETE yalnız hesap silme transaction'ı `sk.hesap_silme_userid`
-- ayarını (SET LOCAL eşdeğeri, transaction bitince düşer) O satırın sahibine
-- eşitlediyse geçer. UPDATE her koşulda donuk; başka kullanıcının satırı ve
-- ayarsız her DELETE eskisi gibi COIN_KASA_LEDGER_FROZEN.
-- Silme `NEW IS NULL` ile tanınır: satır tetikleyicisinde silmede NEW NULL'dır
-- (PostgreSQL ≥ 11); güncellemede NEW dolu bir satırdır (id NOT NULL).
CREATE OR REPLACE FUNCTION coin_kasa_defteri_dondur() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW IS NULL
     AND current_setting('sk.hesap_silme_userid', true) IS NOT NULL
     AND current_setting('sk.hesap_silme_userid', true) = OLD."userId" THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'COIN_KASA_LEDGER_FROZEN',
    DETAIL = 'CoinKasaIslemi rows are append-only';
END;
$$;
