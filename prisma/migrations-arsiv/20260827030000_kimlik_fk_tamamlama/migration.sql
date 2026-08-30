-- KİMLİK FK TAMAMLAMA — hesap silinince geride kimlik KALMAZ (2026-08-27)
--
-- ═══ NEDEN ══════════════════════════════════════════════════════════════
-- `tests/user/fksiz-tablo-kapsami.test.ts` nöbeti bu turda KIRDI ve HAKLIYDI:
-- `ClashPlay.userId` bir `User` FK'sı taşımıyordu. Nöbet elle yazılmış bir
-- listeye değil ŞEMAYA bakıyor — yani kusuru ben eklediğim gün yakaladı.
--
-- ⚠ Ve nöbeti GEVŞETMEDİM. Sözleşme net: `userId` taşıyan her model ya FK
-- alır, ya silme listesine girer, ya kimliksizleştirilir. `ClashPlay` için
-- doğru cevap FK'dır — satır gerçekten bir kullanıcıya ait maç geçmişidir,
-- hesap gidince gitmeli.
--
-- ⚠ `Clash` zaten oyunculara cascade'li, `ClashPlay` de `Clash`e — yani
-- satırlar dolaylı olarak zaten temizleniyordu. Ama DOLAYLI temizlik bir
-- ŞEMA GARANTİSİ DEĞİLDİR: `Clash` bir gün `SetNull`a çevrilirse kimlik
-- sessizce geride kalır. Garanti doğrudan yazılır.
--
-- ═══ AYNI SINIFTAN İKİ EKSİK DAHA (kendi tablolarım) ════════════════════
-- `BarterItem.ownerId` ve `BarterItem.userItemId` de FK'sızdı. Nöbet onları
-- YAKALAMADI çünkü deseni birebir `userId` sütun adına bakıyor — `ownerId`
-- o desenden kaçıyor. Bu nöbetin KAPSAM AÇIĞIDIR ve ayrıca yazıldı; ama
-- kendi tablolarımı o açığa yaslamam ([[feedback_muhur_kapsami_tiptir]]).

DO $$ BEGIN
  ALTER TABLE "ClashPlay" ADD CONSTRAINT "ClashPlay_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BarterItem" ADD CONSTRAINT "BarterItem_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ⚠ `UserItem` satırları transferde SİLİNMİYOR (adet 0'a düşüyor), yani bu
-- FK mevcut akışları kırmaz. Silinirse teklifteki kalem de düşer — sahibi
-- olmayan bir kalemi masada tutmak zaten anlamsız.
DO $$ BEGIN
  ALTER TABLE "BarterItem" ADD CONSTRAINT "BarterItem_userItemId_fkey"
    FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ⚠ `Clash.winnerId` de kimlik taşıyor. "Zaten playerA ya da playerB, ikisi
-- de cascade'li" demek DOLAYLI bir garantidir ve az önce `ClashPlay` için
-- kabul etmediğim gerekçenin aynısı. Tutarlılık bir istisnadan iyidir.
DO $$ BEGIN
  ALTER TABLE "Clash" ADD CONSTRAINT "Clash_winnerId_fkey"
    FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
