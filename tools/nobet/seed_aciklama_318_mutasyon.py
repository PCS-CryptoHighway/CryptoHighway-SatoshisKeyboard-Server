"""SEED EŞYA AÇIKLAMASI ↔ MOTOR + TR KIVRIK KESME · MUTASYON SINAVI
(Blok 318, 2026-10-15 · onay 37 §I b · onay 38 D-2 · DERSLER KARAR 109 + KARAR 91 ve KARAR 110 b orkestra ekleri)
Yasak söz geri gelirse, bir kaynak tek cümleden ayrılırsa, cümledeki sayı motordan ayrılırsa, motor
hasar okumaya başlarsa, künye sözü kayarsa ya da TR değerine kıvrık ’ dönerse nöbet bunu SÖYLEMELİ.
Her mutasyon KENDİ testini kırmalıdır (kırılan testin adı denetlenir).
  M1  start.ts APS "combo" → "damage"                    → S1
  M2  migrate-items APS "Limit" geri                      → S1
  M3  TR tohum ATACK «hasar»                              → S1
  M4  master-items OMEGATSU tek kaynakta 2x               → S2
  M5  grant-multiplier "The Controller." öneki düşer      → S2
  M6  item.seed.json PRISM eski "1.5x" cümlesi            → S2
  M7  kod APS çarpanı ×2                                  → S3a
  M8  kod APS penceresi 2 sn                              → S3a
  M9  kod Omegatsu tabanı max(2, L)                       → S3b
  M10 kod Omegatsu çarpanı faz dışında da                 → S3b
  M11 kod ATACK ölçeği 2                                  → S3c
  M12 TR tohum ATACK +2 kombo                             → S3c
  M13 kod PRISM faz tabanı 12                             → S3d
  M14 kod PRISM seviye ×2                                 → S3d
  M15 kod eylem `damage` alanını okur                     → S4
  M16 start.ts APS kıvrık kesme                           → S5
  M17 künye ATACK sözü kayar ("Each strike")              → S5
  M18 Gün Defteri trSaat kıvrık ’ geri                    → K1 (gün defteri)
  M19 Sefer bosDurumTr kıvrık ’ geri                      → K1 (sefer)
  M20 Gün Defteri trMetin zincirin 2. parçasında ’        → K1 (gün defteri)
  M21 hukuki istisna ölü girdi                            → K2
  M22 Çıplak zincir TR «drop yok» geri                    → D1 (çıplak zincir)
  M23 Gün Defteri TR «DROPLAR» (büyük harf + ek)          → D1 (gün defteri)
  M24 etkilenmeyenlerTr 'drop'a döner                     → D3
  M25 Çıplak zincir «ganimet» (kalıp dışı söz)            → D2
  M26 Gün Defteri EN enSaat kıvrık ’ geri                 → K1 (gün defteri, EN)
  M27 Sefer EN değerine kıvrık ’                          → K1 (sefer, EN)
  M28 TR APS +%50                                         → S6
  M29 TR FIRE «köz» (KARAR 107)                           → S6
  M30 TR FIRE tick 0,2 sn                                 → S6
  M31 TR OMEGATSU en az 2x                                → S6
  M32 TR FIRE noktalı ondalık 0.1                         → S6
  M33 capFull.hxp TR «score» geri (KARAR 57)              → D2
  M34 onaylı Sefer bosDurumTr baytı değişir               → O1 #11 (onay 42 çapası)
  M35 onaylı HAFTA trSaat baytı değişir                   → O1 #9
  M36 onaylı ITEM_TR.ATACK noktalama değişir              → O1 #4
  — Blok 329 (KARAR 111, `tests/kunye/okuyucusuz-esya-329.test.ts`) —
  M37 item.seed.json LENS eski "+1 APS" iddiası            → L2
  M38 TR OVERDRIVE «%5 … kritik» geri                     → L2
  M39 polish LENS rakamsız ama başka cümle                 → L3
  M40 OVERDRIVE metadata çarpanı değişir (veri aynen)      → L4
  M41 motor LENS'i tanır (applyItemEffect dalı)            → L1
  M42 src metadata türünü okur (CRITICAL_HIT)              → L5
  M43 ITM lore'una rakam girer                             → L2
  K4 KONTROL ITM lore'u rakamsız değişir — yeşil kalmalı
KONTROL: K1 start.ts yorumu değişir · K2 başka eşyanın (ULTIMATE) açıklaması değişir ·
         K3 tasarım notu alanında (parkSebebi) ’ — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/seed_aciklama_318_mutasyon.py
Ortam:  her koşu `scripts/test-izole.sh` (kendi `chw-test-izole-<pid>_test` DB'si, koşu sonunda düşer);
        `.env.test` OKUNMAZ, DB adresi betiğin süreç ortamında kalır. 6379 ASLA.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
SEED_T = "tests/kunye/seed-aciklama-318.test.ts"
KIVRIK_T = "tests/icerik/kivrik-kesme-318.test.ts"
DUSUS_T = "tests/icerik/tr-dusus-318.test.ts"
ONAY_T = "tests/icerik/onay-42-318.test.ts"
LORE_T = "tests/kunye/okuyucusuz-esya-329.test.ts"
POLISH = F("scripts/polish-item-content.ts")
CIPLAK = F("src/content/ciplak-zincir/ciplak-zincir.yuzey.ts")
START = F("src/seed/start.ts")
MIGRATE = F("src/scripts/migrate-items.ts")
MASTER = F("src/seed/master-items.seed.ts")
GRANT = F("src/seed/grant-multiplier.seed.ts")
JSON_SEED = F("src/seed/item.seed.json")
TR_TOHUM = F("src/seed/content-translation.seed.ts")
SERVIS = F("src/features/lfa/lfa.service.ts")
REDIS = F("src/features/lfa/lfa.redis.ts")
BLUEPRINT = F("src/features/items/item.blueprint.ts")
KUNYE = F("src/features/items/kunye/kunye.katalog.ts")
GUN = F("src/content/gun-defteri/gun-defteri.icerik.ts")
SEFER = F("src/features/sefer/sefer.icerik.ts")
KIVRIK_TEST = F(KIVRIK_T)

APS = "Each APS adds +100% to a strike's combo. The APS ceiling equals item level."

# (ad, dosya, eski, yeni, hedef test, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 start.ts APS damage", START, "s combo. The APS ceiling", "s damage. The APS ceiling", SEED_T, r"S1 —"),
    ("M2 migrate-items Limit", MIGRATE, f'desc: "{APS}"',
     "desc: \"Each APS adds +100% to a strike's combo. Limit equals item level.\"", SEED_T, r"S1 —"),
    ("M3 TR tohum hasar", TR_TOHUM, "+1 kombo taşır.'", "+1 hasar taşır.'", SEED_T, r"S1 —"),
    ("M4 master-items OMEGATSU 2x", MASTER, "by item level, minimum 1x.'", "by item level, minimum 2x.'", SEED_T, r"S2 —"),
    ("M5 grant öneki düşer", GRANT, "description: 'The Controller. Every strike", "description: 'Every strike", SEED_T, r"S2 —"),
    ("M6 item.seed.json PRISM 1.5x", JSON_SEED, '"description": "Omegatsu phase base rises from 10x by +1x per item level."',
     '"description": "Increases laser efficiency by 1.5x."', SEED_T, r"S2 —"),
    ("M7 kod APS çarpanı ×2", SERVIS, "appliedCombo += (appliedCombo * cpsMasterBonus);",
     "appliedCombo += (appliedCombo * cpsMasterBonus * 2);", SEED_T, r"S3a"),
    ("M8 kod APS penceresi 2 sn", SERVIS, "const recentAps = apsHistory.filter(ts => ts > now - 1000).length;",
     "const recentAps = apsHistory.filter(ts => ts > now - 2000).length;", SEED_T, r"S3a"),
    ("M9 kod Omegatsu tabanı 2", REDIS, "BigInt(Math.max(1, omegatsuItemMul))", "BigInt(Math.max(2, omegatsuItemMul))", SEED_T, r"S3b"),
    ("M10 kod Omegatsu faz dışında", REDIS, "const comboMultiplier = isOmegatsuActive && ",
     "const comboMultiplier = true && ", SEED_T, r"S3b"),
    ("M11 kod ATACK ölçeği 2", BLUEPRINT, "baseStats: { comboDamageBonus: 0 },\n    standardScaling: 1.0,",
     "baseStats: { comboDamageBonus: 0 },\n    standardScaling: 2.0,", SEED_T, r"S3c"),
    ("M12 TR ATACK +2", TR_TOHUM, "başına +1 kombo taşır.", "başına +2 kombo taşır.", SEED_T, r"S3c"),
    ("M13 kod PRISM tabanı 12", REDIS, "const phaseBaseMul = 10n +", "const phaseBaseMul = 12n +", SEED_T, r"S3d"),
    ("M14 kod PRISM seviye ×2", SERVIS, "effects.phaseMultiplierBonus += level;",
     "effects.phaseMultiplierBonus += level * 2;", SEED_T, r"S3d"),
    ("M15 kod damage okur", SERVIS, "let appliedCombo = baseStats.combo;",
     "let appliedCombo = baseStats.combo + baseStats.damage;", SEED_T, r"S4 —"),
    ("M16 start.ts APS kıvrık", START, "a strike\\'s combo", "a strike\u2019s combo", SEED_T, r"S5 —"),
    ("M17 künye ATACK sözü kayar", KUNYE, "sablonEN: 'Every strike carries +{n} combo.',",
     "sablonEN: 'Each strike carries +{n} combo.',", SEED_T, r"S5 —"),
    ("M18 Gün Defteri trSaat ’", GUN, "trSaat: \"00:00 UTC'de döner.\",", "trSaat: '00:00 UTC’de döner.',",
     KIVRIK_T, r"K1 \+ K3 — src/content/gun-defteri"),
    ("M19 Sefer bosDurumTr ’", SEFER, "alır: LFA'da düşen", "alır: LFA’da düşen", KIVRIK_T, r"K1 \+ K3 — src/features/sefer"),
    ("M20 Gün Defteri zincir 2. parça ’", GUN, "o gün 00:00 UTC'de açılıyor.", "o gün 00:00 UTC’de açılıyor.",
     KIVRIK_T, r"K1 \+ K3 — src/content/gun-defteri"),
    ("M21 ölü hukuki istisna", KIVRIK_TEST,
     "const HUKUKI_ISTISNA: Record<string, Array<[string, string]>> = {};",
     "const HUKUKI_ISTISNA: Record<string, Array<[string, string]>> = {\n  'src/features/sefer/sefer.icerik.ts': [['bosDurumTr', 'yok']],\n};",
     KIVRIK_T, r"K2 —"),
    ("M22 çıplak zincir drop geri", CIPLAK, "düşüş yok, sıra yok", "drop yok, sıra yok", DUSUS_T,
     r"D1 \+ D4 — src/content/ciplak-zincir"),
    ("M23 gün defteri DROPLAR", GUN, "Sanal $ ve düşüş etkilenmiyor", "Sanal $ ve DROPLAR etkilenmiyor", DUSUS_T,
     r"D1 \+ D4 — src/content/gun-defteri"),
    ("M24 etkilenmeyenlerTr drop", GUN, "etkilenmeyenlerTr: ['skor', '$', 'düşüş']",
     "etkilenmeyenlerTr: ['skor', '$', 'drop']", DUSUS_T, r"D3 —"),
    ("M25 çıplak zincir ganimet", CIPLAK, "düşüş yok, sıra yok", "ganimet yok, sıra yok", DUSUS_T, r"D2 —"),
    ("M26 EN enSaat ’", GUN, "enSaat: \"Turns at the season's end date.", "enSaat: \"Turns at the season\u2019s end date.",
     KIVRIK_T, r"K1 \+ K3 — src/content/gun-defteri"),
    ("M27 Sefer EN ’", SEFER, "'Bought gear does not go out. Only what you won.'", "'Bought gear doesn\u2019t go out. Only what you won.'",
     KIVRIK_T, r"K1 \+ K3 — src/features/sefer"),
    ("M28 TR APS +%50", TR_TOHUM, "kombosuna +%100 ekler. APS tavanı", "kombosuna +%50 ekler. APS tavanı", SEED_T, r"S6 —"),
    ("M29 TR FIRE köz", TR_TOHUM, "Her 10 APS bir fire yığını ekler.", "Her 10 APS bir köz ekler.", SEED_T, r"S6 —"),
    ("M30 TR FIRE 0,2 sn", TR_TOHUM, "0,1 sn'de bir +1 kombo", "0,2 sn'de bir +1 kombo", SEED_T, r"S6 —"),
    ("M31 TR OMEGATSU en az 2x", TR_TOHUM, "kadar katlanır, en az 1x.", "kadar katlanır, en az 2x.", SEED_T, r"S6 —"),
    ("M32 TR FIRE noktalı ondalık", TR_TOHUM, "0,1 sn'de bir +1 kombo", "0.1 sn'de bir +1 kombo", SEED_T, r"S6 —"),
    ("M33 capFull.hxp score geri", GUN, "devam ediyor: skor, Sanal", "devam ediyor: score, Sanal", DUSUS_T, r"D2 —"),
    ("M34 onaylı sefer baytı", SEFER, "Gönderecek teçhizat yok. Yol yalnız", "Gönderecek teçhizat yok! Yol yalnız", ONAY_T, r"O1 — #11"),  # Onay 293 (çapa f546f1fc'de de bayattı: «parça»)
    ("M35 onaylı HAFTA trSaat", GUN, "trSaat: \"Pazartesi 00:00 UTC'de döner.\"", "trSaat: \"Pazartesi günü 00:00 UTC'de döner.\"",
     ONAY_T, r"O1 — #9"),
    ("M36 onaylı ATACK TR", TR_TOHUM, "başına +1 kombo taşır.'", "başına +1 kombo taşır!'", ONAY_T, r"O1 — #4"),
    ("M37 LENS eski iddia", JSON_SEED, '"description": "Sees the wave before it names itself."',
     '"description": "Every 10 manual combos grant a +1 APS bonus."', LORE_T, r"L2 —"),
    ("M38 TR OVERDRIVE kritik", TR_TOHUM, "CRITICAL_OVERDRIVE: 'Kırmızı çizginin ötesinde daha sakin bir akıl yaşar.'",
     "CRITICAL_OVERDRIVE: '%5 ihtimalle 10x kritik vuruş!'", LORE_T, r"L2 —"),
    ("M39 polish LENS başka cümle", POLISH, "MOMENTUM_LENS: 'Sees the wave before it names itself.'",
     "MOMENTUM_LENS: 'Sees the wave before it speaks.'", LORE_T, r"L3 —"),
    ("M40 OVERDRIVE metadata", JSON_SEED, '"multiplier": 10', '"multiplier": 20', LORE_T, r"L4 —"),
    ("M41 motor LENS dalı", SERVIS, "    if (itemCode === 'PRISM_REFRACTOR') {",
     "    if (itemCode === 'MOMENTUM_LENS') { effects.phaseMultiplierBonus += 0; }\n    if (itemCode === 'PRISM_REFRACTOR') {", LORE_T, r"L1 —"),
    ("M42 src CRITICAL_HIT okur", SERVIS, "function applyItemEffect(", "const _M = 'CRITICAL_HIT'; void _M;\nfunction applyItemEffect(", LORE_T, r"L5 —"),
    ("M43 ITM lore rakam", JSON_SEED, '"Crushes everything in its path."', '"Crushes 3 things in its path."', LORE_T, r"L2 —"),
    ("K4 KONTROL ITM lore rakamsız", JSON_SEED, '"Crushes everything in its path."', '"Crushes all in its path."', LORE_T, None),
    ("K1 KONTROL start.ts yorumu", START, "  // T0-7 (2026-08-08): ULTIMATE_MASTER ve iki refinement scroll'u buraya",
     "  // T0-7 (2026-08-08) — ULTIMATE_MASTER ve iki refinement scroll'u buraya", SEED_T, None),
    ("K2 KONTROL ULTIMATE açıklaması", START, "Gold bonus on every Ultimate.'", "Gold bonus on each Ultimate.'", SEED_T, None),
    ("K3 KONTROL tasarım notu ’", GUN, "'\"38/50\" sayısını 0’dan", "'\"38/50\" sayısını 0’ından", KIVRIK_T, None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(hedef: str) -> tuple[int, str]:
    r = subprocess.run(
        ["bash", "scripts/test-izole.sh", hedef, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(), stdin=subprocess.DEVNULL,
    )
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith(("✕", "●"))]


def calis() -> int:
    url = os.environ.get("REDIS_URL", "")
    if not url or url.rstrip("/").endswith(":6379"):
        print("⚪ REDIS_URL yok ya da 6379 — kendi kalıcılıksız Redis'inle koş (6379 ASLA)")
        return 2
    for h in (SEED_T, KIVRIK_T, DUSUS_T, ONAY_T, LORE_T):
        rc, c = kos(h)
        if rc != 0:
            print(f"🔴 taban kırmızı ({h}) — mutasyon anlamsız\n{c[-800:]}")
            return 1
    kotu = 0
    for ad, yol, eski, yeni, hedef, desen in MUTASYONLAR:
        ham = yol.read_text(encoding="utf-8")
        once = sha(yol)
        if ham.count(eski) != 1:
            print(f"⚪ {ad}: çapa {ham.count(eski)} kez — mutasyon kurulamadı")
            kotu += 1
            continue
        try:
            yol.write_text(ham.replace(eski, yeni), encoding="utf-8")
            rc, cikti = kos(hedef)
        finally:
            yol.write_text(ham, encoding="utf-8")
        assert sha(yol) == once, f"geri konmadı: {yol}"
        if desen is None:
            ok = rc == 0
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad}", flush=True)
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}", flush=True)
        kotu += 0 if ok else 1
    rc1, _ = kos(SEED_T)
    rc2, _ = kos(KIVRIK_T)
    rc3, _ = kos(DUSUS_T)
    rc4, _ = kos(ONAY_T)
    rc5, _ = kos(LORE_T)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == rc2 == rc3 == rc4 == rc5 == 0 else '🔴'}")
    return 1 if kotu or rc1 or rc2 or rc3 or rc4 or rc5 else 0


if __name__ == "__main__":
    sys.exit(calis())
