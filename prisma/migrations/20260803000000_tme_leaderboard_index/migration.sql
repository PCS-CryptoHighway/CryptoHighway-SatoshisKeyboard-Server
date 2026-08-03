-- TRUE MIND (TME) FAZ 1a-ii — MIND LEAGUE keyset indeksi.
--
-- `GET /leaderboards?title=streak` sıralaması `mindScore DESC, userId ASC`tir
-- (ikinci kademe benzersiz → keyset satır atlamaz/tekrarlamaz). KARIŞIK yönlü
-- bir sıralama tek-yönlü bir indeksten okunamaz: eski
-- `("mindScore", "userId")` indeksi yerine yönü yazılmış hâli konur.
-- İsim AYNI kalır (Prisma indeks adını alanlardan türetir).
--
-- Additive + idempotent; veri dokunulmaz. Canlı davranış değişimi: SIFIR.

DROP INDEX IF EXISTS "TmeState_mindScore_userId_idx";
CREATE INDEX IF NOT EXISTS "TmeState_mindScore_userId_idx"
  ON "TmeState"("mindScore" DESC, "userId" ASC);
