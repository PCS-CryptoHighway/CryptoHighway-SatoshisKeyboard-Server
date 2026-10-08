#!/usr/bin/env python3
"""ÖDÜLSÜZ TAHTA KAPISI — MUTASYON SINAVI (2026-10-08 · Blok 51 · KARAR 74)

Soru: `tests/reward/odulsuz-tahta-kapisi.test.ts` (+ `tests/tme/tme.leaderboard.test.ts`
çivisi) ısırıyor mu? Her mutasyon eski sessiz hatayı geri getirir:
admin `streak`/`mindleague` için ödül tanımlar, kimseye ödenmez, defter yalan söyler.

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  python3 tools/nobet/odulsuz_tahta_mutasyon.py
Karne:  tools/nobet/odulsuz-tahta-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/leaderboard/reward/leaderboard.reward.service.ts"
KONTROLCU = KOK / "src/features/leaderboard/reward/leaderboard.reward.controller.ts"
KAPI = KOK / "src/features/leaderboard/reward/odul-tahtasi.ts"
CONFIG = KOK / "src/features/leaderboard/leaderboard.config.ts"
SUITLER = ["tests/reward/odulsuz-tahta-kapisi.test.ts", "tests/tme/tme.leaderboard.test.ts"]
KARNE = KOK / "tools/nobet/odulsuz-tahta-mutasyon-karnesi.txt"


def kos() -> tuple[str, str]:
    # Önce derle: derlenmeyen mutasyon askıda kalır (bellek 2026-10-0x).
    d = subprocess.run(["npx", "tsc", "--noEmit", "-p", "tsconfig.json"], cwd=KOK, capture_output=True, text=True)
    if d.returncode != 0:
        return "DERLENMEDİ", (d.stdout + d.stderr)[-300:].replace("\n", " ")
    r = subprocess.run(["npm", "run", "-s", "test:izole", "--", *SUITLER], cwd=KOK, capture_output=True, text=True)
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "KOŞMADI", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, yasa, dosya, eski, yeni)
MUTASYONLAR = [
    (
        "M1 · Kapı 1 kalkar — ödülsüz tahtaya tanım açılır",
        "KAPI-1 · tanım 400",
        SERVIS,
        "    odulTahtasiDogrula(data.leaderboardId, 'config');\n",
        "",
    ),
    (
        "M2 · switch `default` yine `[]` döner — 'tahta boş' yalanı geri gelir",
        "SON-KAPI · bilinmeyen tahta hatadır",
        SERVIS,
        "      throw new Error(`BOARD_NOT_REWARDABLE:${leaderboardId}`);",
        "      return [];",
    ),
    (
        "M3 · ACTIVE_LEADERBOARDS'a 'streak' eklenir — ödülsüz tasarım bozulur",
        "TEK-KAYNAK · streak/mindleague ödülsüz",
        CONFIG,
        "export const ACTIVE_LEADERBOARDS = ['minerift', 'fightarena', 'mergefall', 'market', 'lfa'];",
        "export const ACTIVE_LEADERBOARDS = ['minerift', 'fightarena', 'mergefall', 'market', 'lfa', 'streak'];",
    ),
    (
        "M4 · Kapı 3 kalkar — önizleme yanlış tanımı 'ödül var' diye gösterir",
        "KAPI-3 · vaat yok",
        KONTROLCU,
        "    if (!config || !config.isActive || odulsuzTahtadaTanim) {",
        "    if (!config || !config.isActive) {",
    ),
    (
        "M5 · ODUL_TAHTALARI kopya liste olur (ACTIVE'den türemez)",
        "TEK-KAYNAK · kopya liste yok",
        KAPI,
        "export const ODUL_TAHTALARI: ReadonlySet<string> = new Set(ACTIVE_LEADERBOARDS);",
        "export const ODUL_TAHTALARI: ReadonlySet<string> = new Set(['lfa', 'market']);",
    ),
    (
        "M6 · Kapı 2 kalkar — ham tanım dağıtıma girer, defter 'leaderboard_empty' yazar",
        "KAPI-2 · defter yalan söylemez",
        SERVIS,
        "  if (!odulTahtasiMi(leaderboardId)) {\n    odulsuzTahtaOlc(leaderboardId, 'distribute');\n    return { status: 'SKIPPED_NOT_REWARDABLE' };\n  }\n",
        "",
    ),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir",
    KAPI,
    "/** Hangi kapıdan reddedildi — ölçüm anahtarı. */",
    "/** Hangi kapıdan reddedildi — ölçüm anahtarı (kontrol mutasyonu). */",
)


def main() -> None:
    dosyalar = {p: p.read_text(encoding="utf-8") for p in {SERVIS, KONTROLCU, KAPI, CONFIG}}
    yedekler = {}
    for p, ham in dosyalar.items():
        y = p.with_suffix(p.suffix + ".MUT.YEDEK")
        shutil.copy2(p, y)
        yedekler[p] = y
    karne: list[str] = []
    try:
        for ad, yasa, dosya, eski, yeni in MUTASYONLAR:
            ham = dosyalar[dosya]
            if ham.count(eski) != 1:
                karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez) · yasa {yasa}")
                print(karne[-1], flush=True)
                continue
            dosya.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            dosya.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "KIRMIZI" else "❌"
            karne.append(f"{isaret} {ad} [{yasa}] → {hukum} · {kanit}")
            print(karne[-1], flush=True)

        ad, dosya, eski, yeni = KONTROL
        ham = dosyalar[dosya]
        if ham.count(eski) != 1:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez)")
        else:
            dosya.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            dosya.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "YEŞİL" else "❌"
            karne.append(f"{isaret} {ad} → {hukum} · {kanit}")
        print(karne[-1], flush=True)
    finally:
        for p, y in yedekler.items():
            shutil.copy2(y, p)
            y.unlink()
            assert p.read_text(encoding="utf-8") == dosyalar[p], f"GERİ ALINAMADI: {p}"

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"\nKARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print(ozet)
    KARNE.write_text(
        "ÖDÜLSÜZ TAHTA KAPISI — MUTASYON KARNESİ (2026-10-08 · Blok 51 · KARAR 74)\n"
        f"Hedefler: {SERVIS.name} · {KONTROLCU.name} · {KAPI.name} · {CONFIG.name} · Süitler: {' '.join(SUITLER)}\n"
        "Her mutasyon eski sessiz hatayı geri getirir: tanım açılır, ödenmez, defter yalan söyler.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
