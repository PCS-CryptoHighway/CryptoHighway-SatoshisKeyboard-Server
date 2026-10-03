-- Efsane #8 · taht kaybında açık pozisyon (2026-10-02, Server DURUM açık istisnalar #8)
-- YALNIZ EKLEME (`schema_add_only`): enum değeri. Veri göçü yok.

-- Kaybedilen Satoshi's Keyboard'da açık duran SK_1 pozisyonu kayıp anının
-- tikiyle kapanır (DERSLER KARAR 28: prototip `loseThrone` kuralı).
ALTER TYPE "ActiveMissionCloseReason" ADD VALUE IF NOT EXISTS 'LEGEND_LOST';
