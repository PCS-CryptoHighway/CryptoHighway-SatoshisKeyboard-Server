# implementation_doctrine_characters.md — KARAKTER HATTI UYGULAMA PLANI + KONTROL LİSTESİ

> FAZ 0.1 (Ş-9: *uygulamadan ÖNCE commit*). Kaynak: `docs/skill-doktrin-karakterleri-2026-08-11.md`.
> Bu dosya bir karar taşımaz; kararlar kaynakta ve `READER_RUNBOOK.md`'de yaşar. Burası **sıra + durum + kanıt** defteridir.
> Durum sütunu 2026-09-10 ÖLÇÜMÜDÜR (varsayım değil); her ✓ bir kanıt satırı taşır.

## Reader'ın onayladığı sıra ([65], 2026-08-23)

```
P0 → P1 → R1, R3, R4 → R2 → FAZ 0 → FAZ 1 → [READER ONAYI] → 1.8 portreler → FAZ 2 → FAZ 3 → FAZ 4 → [ÇÜRÜTME EŞİĞİ] → FAZ 5 → [S3] → FAZ 6
```

Kararlar: **[66]** KEEPER · RUSHER · BREAKER (2026-08-23) · **[199]** "The Reader" unvan olarak KALIR · **[65]** sıra onaylı.
Açık karar: **[R2]** doktrin relikleri LFA drop havuzundan çıksın mı? → `READER_RUNBOOK.md 0j`.

## ÖNCÜL — durum (2026-09-10)

| Adım | İş | Durum | Kanıt |
|---|---|---|---|
| P0 | K1 Highway Pass sözleşme onarımı (kazanılan tier sezon sonrası claim) | ✅ inmiş | `src/features/season/season.service.ts:123-209` arşiv dalı + ekran arşiv modu |
| P1 | Prod gerçeği sorgusu (tek koşu, salt-okur) | ✅ KOŞTU | `tools/plan/kanit/prod-p1-doktrin-2026-09-10.txt`: havuz 39 · doktrin 15 · gameId null 0 · 119 kullanıcı / 88 misafir · 11 relik sahibi |
| R1 | Rank ödülü çift-grant onarımı | ✅ inmiş | `leaderboard.reward.service.ts:378-400` retryOnlyUserIds + upsert · testler `tests/reward/leaderboard-reward-retry.test.ts` · `dagitim-sahiplenmesi.test.ts` · `tests/lfa/lfa-leaderboard-reward.test.ts` |
| R2 | Drop havuzu kimlik sızıntısı + otomatik GOLD pair'i | 🅿 **READER (0j)** | `lfa.drop.ts resolveTieredDrop` — ACTIVE+consumable=false tüm eşya; prod 39/15 |
| R3 | Doktrin seed `gameId` null riski | ✅ ölçüldü | seed `fireMaster?.gameId ?? null` hoşgörülü; prod null 0 — latent, gerçekleşmemiş |
| R4 | Canon cümlesi AŞAMA 1 | ✅ inmiş | EN "Wear a doctrine and the whole world answers…" 2 · TR "Bir doktrin kuşan…" 2 |

## FAZ 0 — KÂĞIT (bugün)

| Adım | İş | Durum | Kanıt |
|---|---|---|---|
| 0.1 | Bu dosya, uygulamadan ÖNCE commit | ✅ | bu commit |
| 0.2 | Skor invaryant testi | ✅ sınıfça | `tests/lfa/skor-satin-alinamaz.test.ts` (20.11): aynı vuruş → aynı skor, her avantaj açık/kapalı; `updateRank(userId, score, aps)` başka girdi almaz. Regalia alanı doğduğunda (FAZ 2) bit-bit zset testi eklenir |
| 0.3 | Korkuluk metni (§6) runbook'a | ✅ | `LAUNCH_FLAGS_RUNBOOK.md` son blok |
| 0.4 | İsim kanonu denetimi (R-7) + sözlük mührü | ✅ | EN/TR/seed'de "hacker" 0; `glossary_naming.md` → CHARACTER · COSTUME · RELIC · LOADOUT · DOCTRINE · ORDER + KEEPER/RUSHER/BREAKER [K] |

## FAZ 1 — NUMUNE (front-end only, Ş-3) · R2 + FAZ 0 sonrası · **[READER ONAYI] kapısı**

| Adım | İş | Dosya | Sınır |
|---|---|---|---|
| 1.1 | Karakter loadout sheet — hardcoded KEEPER + BUSHIDO, sıfır backend | `CryptoHighway/View/Character/CharacterLoadoutView.swift` | ≤400 satır · `CH_CHARACTERS_ENABLED` compile-flag arkasında karanlık doğar (1.4) |
| 1.2 | Portre + köken damgası (`RANK 1 · LFA · 2026-08`) | `.../Character/CharacterPortraitView.swift` | ≤300 |
| 1.3 | Kostüm şeridi (3 mevcut palet: bushido · tempest · tetsu) | `.../Character/CostumeStripView.swift` | ≤300 · yeni varlık YOK (Ş-16) |
| 1.5 | EN+TR aynı commit: `character.keeper.name` · `character.element.kr` · `costume.bushido.name` · `character.origin.rank` · `character.guest.gate` | `en/tr.lproj` | lock-step (Ş-15) |
| 1.6 | 120Hz beyanı + ölçüm (Ş-17) | numune PR açıklaması | iPhone Air, hitch ms/s |
| 1.7 | `referans/24 §6` formatında teslim | bu dosya | 4 eşik seti + her ekranın tetikleyen öğesi |
| 1.8 | Portreler (3 base SVG, `gen-bushido-tiers.py` grameri) | ContentPacks | **yalnız 1.7 ONAYLANDIYSA** |

## FAZ 2-4 — ŞEMA · TESLİM RAYI · YÜZEYLER (onay sonrası; migration = "sınırın öte yakası", §5)

`Regalia` · `UserRegalia` · `UserLoadout` (sıfır sayısal kolon, CHECK `CHARACTER → EARNED`, `regalia-no-numeric` CI korkuluğu) →
`grantReward` REGALIA dalı → rank ödülü (yalnız aylık, yalnız LFA) · etkinlik ödülü · `EFFORT_METRICS` allowlist · Order türetmesi →
leaderboard seyirci yüzeyi · misafir kapısı ("coming soon" YASAK) · storefront-guard `'regalia'` · Order/kostüm kararı (§8-4) · Restore Purchases.
Bugün prisma'da Regalia YOK (ölçüldü); `indeks:6.19/6.21` kökeni başka kalemlerle kapanmıştı — bu dosya o sınırı yazar.

## Korkuluklar (§6 — yapısal, kod incelemesiyle DEĞİL)

K-1 sıfır sayısal kolon (CI tarar) · K-2 `kind='CHARACTER' → acquisition='EARNED'` DB CHECK · K-3 Regalia `Item` DEĞİLDİR (drop/pazar/yaldız dışı) ·
K-4 `applyItemEffect` 5-kod listesi BÜYÜMEZ (mutasyon testi) · K-5 grant tekilliği (`@@unique([userId, regaliaId])` + upsert).

## Bitiş tanımı (her adım)
kod + nöbet/test + lokal kanıt + ayrı dal · mutasyon-kanıtlı kapı · EN+TR aynı commit · iOS ise build + TestFlight + telefon.
