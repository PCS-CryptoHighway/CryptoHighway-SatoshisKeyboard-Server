#!/usr/bin/env python3
"""KAZANIM İZİ TAŞIMA — mutasyon koşumu (2026-09-12 · 21.24).

Nöbet: `tests/item/kazanim-izi-tasima.test.ts` (Y1…Y10).

Her mutasyon KENDİ yasasını kırmalı; KONTROL koşusu yeşil KALMALI.

⚠ YEDEK ÖNCE DİSKE · NO-OP KANIT DEĞİL · DERLENMEYEN MUTASYON KANIT DEĞİL.
⚠ İZOLE DB (`npm run test:izole`) — prod'a giden yol YAPISAL kapalı.
"""
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

KOK = Path("/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0")
KAZANIM = KOK / "src/features/user/item/kazanim.ts"
GECIT = KOK / "src/features/memoryCore/economy.service.ts"
SEZON = KOK / "src/features/season/season.service.ts"
GOREV = KOK / "src/features/quest/quest.service.ts"
KANAL = KOK / "src/features/user/item/kanal-haritasi.ts"
NOBET = "tests/item/kazanim-izi-tasima.test.ts"
YEDEK_DIZIN = KOK / "tools/nobet/yedek"
KARNE = KOK / "tools/nobet/kazanim-izi-mutasyon-karnesi.txt"

HEDEFLER = {
    "KAZANIM": KAZANIM, "GECIT": GECIT, "SEZON": SEZON,
    "GOREV": GOREV, "KANAL": KANAL,
}

MUTASYONLAR = [
    ("M1", "GECIT",
     "      cmd.acquisition ?? 'UNKNOWN',",
     "      'UNKNOWN',",
     "KIRMIZI", "Y4 — geçit söylenen izi YUTAMAZ"),
    ("M2", "GECIT",
     "      cmd.acquisition ?? 'UNKNOWN',",
     "      cmd.acquisition as never,",
     "KIRMIZI", "Y3 — söylenmeyen iz UNKNOWN kalmalı (fail-closed)"),
    ("M3", "KAZANIM",
     "  'PURCHASED_GOLD',\n"
     "  // ── KAZANILMIŞ GRUBU ",
     "  // ── KAZANILMIŞ GRUBU ",
     "KIRMIZI", "Y2 — gruplar karışırsa merdiven yalan söyler"),
    ("M4", "SEZON",
     "      acquisition: track === TRACK_FREE ? 'EARNED_SEASON' : undefined,",
     "",
     "KIRMIZI", "Y8 — sezon çağrısı izini SÖYLEMELİ"),
    ("M5", "GOREV",
     "      acquisition: 'EARNED_QUEST',",
     "",
     "KIRMIZI", "Y8 — görev çağrısı izini SÖYLEMELİ"),
    ("M6", "KANAL",
     "    izYazar: 'EARNED_SEASON',",
     "    izYazar: 'UNKNOWN',",
     "KIRMIZI", "Y1/Y7 — kanal defteri izi kazanılmış göstermeli"),
    # ── M7 EN PAHALI MUTASYON: kazanılmışlığı SATAR ────────────────────────
    # Koşulu düzleştirmek kodu BOZMAZ, DERLENİR ve testlerin çoğu yeşil kalır —
    # tek değişen, PARAYLA açılan premium hattın da rozet basmaya başlamasıdır.
    # Sessiz kayıp burada oyuncunun değil, OYUNUN kaybıdır: "zorluk satılamaz".
    ("M7", "SEZON",
     "      acquisition: track === TRACK_FREE ? 'EARNED_SEASON' : undefined,",
     "      acquisition: 'EARNED_SEASON',",
     "KIRMIZI", "Y9 — premium hat rozet ALMAZ; koşul düzleşemez"),
    ("M8", "GOREV",
     "      acquisitionLabel: 'Günün görevi',",
     "",
     "KIRMIZI", "Y10 — etiket YORUM değil DEĞER olarak taşınmalı"),
]


def kos() -> tuple[str, str]:
    p = subprocess.run(
        ["npm", "run", "test:izole", "--", NOBET],
        cwd=str(KOK), capture_output=True, text=True,
    )
    ham = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    return ("YESIL" if p.returncode == 0 else "KIRMIZI"), ham


def ozet(ham: str) -> str:
    m = re.search(r"Tests:.*", ham)
    return m.group(0).strip() if m else "—"


def kirilanlar(ham: str) -> str:
    ad = sorted(set(re.findall(r"●\s+[^\n›]+›\s+([^\n]+)", ham)))
    return " | ".join(a.strip() for a in ad) or "—"


def main() -> int:
    YEDEK_DIZIN.mkdir(parents=True, exist_ok=True)
    yedekler = {}
    for ad, yol in HEDEFLER.items():
        y = YEDEK_DIZIN / (yol.name + ".IZ.YEDEK")
        shutil.copy2(yol, y)
        yedekler[ad] = y

    satirlar = [
        "KAZANIM İZİ TAŞIMA — mutasyon karnesi "
        + datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        f"nöbet: {NOBET}  ·  koşum: npm run test:izole (geçici DB, bitince silinir)",
        "",
    ]

    def geri_yaz():
        for ad, yol in HEDEFLER.items():
            shutil.copy2(yedekler[ad], yol)

    sonuc, ham = kos()
    satirlar.append(f"M0       {ozet(ham):<30} bekle=YESIL    sonuc={sonuc:<8} "
                    f"{'TUTTU' if sonuc == 'YESIL' else '!!! KACIRDI !!!'}")
    satirlar.append("        kural: mutasyonsuz taban yeşil olmalı")
    satirlar.append("")
    if sonuc != "YESIL":
        satirlar.append("🔴 TABAN KIRMIZI — mutasyon sınavı ANLAMSIZ, durduruldu.")
        KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        print("\n".join(satirlar))
        return 1

    tutan = 0
    for ad, hedef_ad, eski, yeni, beklenen, kural in MUTASYONLAR:
        yol = HEDEFLER[hedef_ad]
        metin = yol.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"{ad}       ÇIPA YOK ({metin.count(eski)} eşleşme) — "
                            "!!! MUTASYON UYGULANMADI !!!")
            satirlar.append(f"        kural: {kural}")
            satirlar.append("")
            continue
        yol.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
        degisti = yol.read_text(encoding="utf-8") != metin

        sonuc, ham = kos()
        hukum = "TUTTU" if sonuc == beklenen else "!!! KACIRDI !!!"
        if not degisti:
            hukum = "!!! NO-OP !!!"
        if "Test suite failed to run" in ham:
            hukum = "!!! DERLENMEDI !!!"
        if hukum == "TUTTU":
            tutan += 1
        satirlar.append(f"{ad}       {ozet(ham):<30} bekle={beklenen:<8} "
                        f"sonuc={sonuc:<8} {hukum}")
        satirlar.append(f"        kural: {kural}")
        satirlar.append(f"        dosya: {yol.name} ({'değişti' if degisti else 'NO-OP'})")
        satirlar.append(f"        kırılan: {kirilanlar(ham)}")
        satirlar.append("")
        geri_yaz()

    sonuc, ham = kos()
    hukum = "TUTTU" if sonuc == "YESIL" else "!!! GERİ YAZIM BOZUK !!!"
    satirlar.append(f"KONTROL  {ozet(ham):<30} bekle=YESIL    sonuc={sonuc:<8} {hukum}")
    satirlar.append("        kural: mutasyonlar geri alındı, ağaç temiz")
    satirlar.append("")
    satirlar.append(f"SONUÇ: {tutan}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı.")

    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if (tutan == len(MUTASYONLAR) and sonuc == "YESIL") else 1


if __name__ == "__main__":
    sys.exit(main())
