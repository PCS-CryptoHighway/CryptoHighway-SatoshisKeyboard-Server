#!/usr/bin/env python3
"""ÇIPLAK ZİNCİR ÇENTİĞİ — mutasyon koşumu (2026-09-12 · 21.17).

Nöbet: `tests/lfa/ciplak-zincir.test.ts` (Y1…Y8 + vakum).

Her mutasyon KENDİ yasasını kırmalı; KONTROL koşusu yeşil KALMALI.

⚠ YEDEK ÖNCE DİSKE: `finally` öldürülen süreçte KOŞMAZ. Dosyalar mutasyondan
  önce diske kopyalanır, her koşudan sonra geri yazılır.
⚠ NO-OP MUTASYON KANIT DEĞİLDİR: her yamadan sonra dosyanın GERÇEKTEN
  değiştiği ölçülür; değişmediyse karne "NO-OP" der ve hüküm düşer.
⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR: "Test suite failed to run" görülürse
  karne "DERLENMEDI" der — kırmızı ama yanlış sebepten.
⚠ İZOLE DB: koşum `npm run test:izole` ile yapılır (CLAUDE.md güvenlik çiti);
  betik kendi geçici kutusunu açar ve bitince siler.
"""
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

KOK = Path("/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0")
TANIK = KOK / "src/features/lfa/lfa.ciplak-zincir.ts"
SERVIS = KOK / "src/features/lfa/lfa.service.ts"
SOKET = KOK / "src/features/lfa/lfa.socket.ts"
DEFTER = KOK / "src/features/user/user-record.service.ts"
NOBET = "tests/lfa/ciplak-zincir.test.ts"
YEDEK_DIZIN = KOK / "tools/nobet/yedek"
KARNE = KOK / "tools/nobet/ciplak-zincir-centik-mutasyon-karnesi.txt"

HEDEFLER = {"TANIK": TANIK, "SERVIS": SERVIS, "SOKET": SOKET, "DEFTER": DEFTER}

# ad, hedef, eski, yeni, beklenen, kırılması beklenen yasa
MUTASYONLAR = [
    ("M1", "TANIK",
     "{ sonCombo: combo, temiz: ciplak, sonGoruldu: simdi }",
     "{ sonCombo: combo, temiz: true, sonGoruldu: simdi }",
     "KIRMIZI", "Y2 — kuşanılı açılan zincir hak etmemeli"),
    ("M2", "TANIK",
     "onceki.temiz = onceki.temiz && ciplak;",
     "onceki.temiz = onceki.temiz;",
     "KIRMIZI", "Y3 — ortada kuşanan zincir kirlenmeli"),
    # 🔴 M3'ÜN YÖNÜ TERSİNE DÖNDÜ (2026-09-12): ilk yazımda kod `<=` idi ve
    #    mutasyon (`<`) YEŞİL KALDI. Üç sebepten biriydi ve İDDİA YANLIŞTI —
    #    doğru karşılaştırma `<`. Kod düzeltildi; mutasyon artık GEVŞETMEYİ
    #    (`<=`) deniyor ve yeni yasa Y4b onu yakalıyor.
    ("M3", "TANIK",
     "if (!onceki || combo < onceki.sonCombo) {",
     "if (!onceki || combo <= onceki.sonCombo) {",
     "KIRMIZI", "Y4b — eşitlikte zincir SÜRER, kir silinmez"),
    ("M4", "TANIK",
     "return tanikliklar.get(userId)?.temiz === true;",
     "return tanikliklar.get(userId)?.temiz !== false;",
     "KIRMIZI", "Y5 — tanıklık yoksa çentik yok"),
    ("M5", "SERVIS",
     "effects.ciplak = equipped.length === 0 && !badge?.selectedPassive;",
     "effects.ciplak = true;",
     "KIRMIZI", "Y8 — kuşanım gerçeği sorgudan doğmalı"),
    ("M6", "SOKET",
     "zinciriTanikla(userId, response.rawCombo, await kusanimCiplakMi(userId));",
     "void response.rawCombo;",
     "KIRMIZI", "Y8 — tanık tap yolunda çağrılmalı"),
    ("M7", "SOKET",
     "await yuksekSuIsaretiYaz(userId, 'vow.bareChain', '1', 'server');",
     "await Promise.resolve();",
     "KIRMIZI", "Y8 — çentik gerçekten yazılmalı"),
    ("M8", "DEFTER",
     "export const SUNUCU_MUHURLU: readonly RekorAnahtari[] = ['vow.bareChain'] as const;",
     "export const SUNUCU_MUHURLU: readonly RekorAnahtari[] = [] as const;",
     "KIRMIZI", "Y9 — yemin beyan edilemez"),
]


def kos() -> tuple[str, str]:
    """Nöbeti izole DB'de koşar; (sonuc, ham çıktı) döner."""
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
        y = YEDEK_DIZIN / (yol.name + ".YEDEK")
        shutil.copy2(yol, y)          # ⚠ ÖNCE DİSKE
        yedekler[ad] = y

    satirlar = [
        f"ÇIPLAK ZİNCİR ÇENTİĞİ — mutasyon karnesi "
        f"{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}",
        f"nöbet: {NOBET}  ·  koşum: npm run test:izole (geçici DB, bitince silinir)",
        "",
    ]

    def geri_yaz():
        for ad, yol in HEDEFLER.items():
            shutil.copy2(yedekler[ad], yol)

    # ── M0: mutasyonsuz taban ───────────────────────────────────────────────
    sonuc, ham = kos()
    satirlar.append(f"M0       {ozet(ham):<28} bekle=YESIL    sonuc={sonuc:<8} "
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
                            f"!!! MUTASYON UYGULANMADI !!!")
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
        satirlar.append(f"{ad}       {ozet(ham):<28} bekle={beklenen:<8} "
                        f"sonuc={sonuc:<8} {hukum}")
        satirlar.append(f"        kural: {kural}")
        satirlar.append(f"        dosya: {yol.name} ({'değişti' if degisti else 'NO-OP'})")
        satirlar.append(f"        kırılan: {kirilanlar(ham)}")
        satirlar.append("")
        geri_yaz()

    # ── KONTROL: geri yazım gerçekten geri yazdı mı ─────────────────────────
    sonuc, ham = kos()
    hukum = "TUTTU" if sonuc == "YESIL" else "!!! GERİ YAZIM BOZUK !!!"
    satirlar.append(f"KONTROL  {ozet(ham):<28} bekle=YESIL    sonuc={sonuc:<8} {hukum}")
    satirlar.append("        kural: mutasyonlar geri alındı, ağaç temiz")
    satirlar.append("")
    satirlar.append(f"SONUÇ: {tutan}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı.")

    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if (tutan == len(MUTASYONLAR) and sonuc == "YESIL") else 1


if __name__ == "__main__":
    sys.exit(main())
