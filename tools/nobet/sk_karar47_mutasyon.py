"""KARAR 47 · HARCANAN KOPYANIN KEYS'İ OY AĞIRLIĞINDA YOK · MUTASYON SINAVI (2026-10-02)

DERSLER KARAR 47 (`KARAR-NOTU-ACIK-2026-10-02.md` §3.5): `forgeKeyUnits`
malzeme olarak harcanan kopyayı (`CONSUMED`) saymaz; KEYS hayatta kalana
taşınmaz. Her mutasyon KENDİ testini kırmalıdır.

  M1  CONSUMED süzgeci sökülür                  → KARAR 47 b      → Q5
  M2  kaybedilmiş efsane süzgeci sökülür         → KARAR 28        → Q2

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  python3 tools/nobet/sk_karar47_mutasyon.py
Karne:  tools/nobet/sk-karar47-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test` okunur
        (değer okunmaz). Kendi test DB'si/Redis'i için DATABASE_URL ·
        REDIS_URL ÖNCEDEN export edilir; dotenv var olanı ezmez.
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KAYNAKLAR = KOK / "src/features/sk-efsane/efsane.kaynaklar.ts"
DOSYALAR = (KAYNAKLAR,)
SUITLER = ["tests/sk/efsane-kaynaklar.test.ts"]
KARNE = Path(__file__).resolve().parent / "sk-karar47-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 300
ENV = KOK / ".env.test" if (KOK / ".env.test").exists() else KOK.parent / "Server/.env.test"


def kos() -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npx", "dotenv", "-e", str(ENV), "--", "node", "./node_modules/jest/bin/jest.js",
         *SUITLER, "--forceExit", "--runInBand"],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        # Asılmanın en sık sebebi mutasyonun DERLENMEMESİ: zaman aşımı bir
        # KIRMIZI değil, bir KÖRLÜKTÜR.
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines() if l.strip().startswith("● ") and "›" in l]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("M1 · CONSUMED süzgeci sökülür", KAYNAKLAR,
     "        status: { not: SkKeyboardStatus.CONSUMED },\n", "", "Q5 ·"),
    ("M2 · kaybedilmiş efsane süzgeci sökülür", KAYNAKLAR,
     "        NOT: { legend: true, status: SkKeyboardStatus.EMBER },\n      },",
     "      },", "Q2 ·"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KAYNAKLAR,
     "    // malzeme olarak harcanan kopya (CONSUMED) sayılmaz (KARAR 47).",
     "    // [kontrol mutasyonu]", None),
]


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos()
        satirlar.append(f"M0 · dokunulmamış ağaç → {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            eskiler = eski if isinstance(eski, tuple) else (eski,)
            yeniler = yeni if isinstance(yeni, tuple) else (yeni,)
            tutmayan = [e for e in eskiler if metin.count(e) != 1]
            if tutmayan:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({len(tutmayan)} çapa) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            for e, y in zip(eskiler, yeniler):
                metin = metin.replace(e, y, 1)
            dosya.write_text(metin, encoding="utf-8")
            durum, ozet, kirilanlar = kos()
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(beklenen in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "KARAR 47 · HARCANAN KOPYA OY AĞIRLIĞINDA YOK · MUTASYON KARNESİ (2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
