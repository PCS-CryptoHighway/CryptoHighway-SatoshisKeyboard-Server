#!/usr/bin/env python3
"""
var_mi.py — "BU DOSYA VAR MI" sorusu MUTLAK köklerden sorulur (2026-09-07).

═══ NİYE VAR — BUGÜN 620 SATIRLIK BİR NÖBETİ YOK ETTİM ═════════════════════
PK-compliance-30'u açarken üç ölçüm koştum:
    ls scripts/ | grep -i asc
    find . -name "asc-*" -not -path "./node_modules/*"
    git log --oneline --diff-filter=D -- 'scripts/asc-*'
Üçü de "YOK" dedi. Hükmü yazdım (*"hiç var olmamışlar"*), commit ettim, ve
`scripts/asc-metadata-drift.ts` ile `tests/app/asc-metadata-drift.test.ts`
dosyalarının **ÜZERİNE YAZDIM**.

İkisi de VARDI. 2026-08-22'de inmişlerdi (338081c) ve asıl test **36 test**
taşıyordu — benim yazdığım 11'di, ve asıl olan daha iyiydi.

🔴 KÖK SEBEP: üç komutu da iOS deposu dizinindeyken
koştum, oysa sunucu worktree'sinde olduğumu sanıyordum. `cd` bir önceki
çağrıdan kalmıştı. iOS deposunun da bir `scripts/` klasörü var ve içinde tek
bir `asc-*` dosyası var — yani çıktı **makul göründü**. Sunucuda 26 tane var.

⚠ Yıkımın izi bir SAYIDAYDI ve okuyamadım: süit 3306'dan 3281'e düştü,
tam **−25 = 36 asıl test − 11 benimki**. Sayıyı gördüm, "kararsızlık" sandım,
üç koşu daha yaptım. Sayı gerçeği söylüyordu.

⇒ DERS MEKANİZMAYA ÇEVRİLDİ: `feedback_yokluk_iddiasi` "YOK demek KAPSAM +
YÖNTEM kanıtı ister" diyor. Bu araç yöntemi ELDEN ALIR — göreli yol yok,
`cd` durumu yok, dört depo kökü de MUTLAK yoldan taranır ve hangi kökte
bulunduğu basılır.

Kullanım:
    python3 tools/plan/var_mi.py asc-metadata-drift.ts
    python3 tools/plan/var_mi.py "asc-*.ts" --desen
Çıkış: bulunduysa 0 (ve nerede), hiçbir kökte yoksa 1.
"""
import argparse
import fnmatch
import sys
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

EV = Path.home()
# Altı kök — MUTLAK. Bu liste boşalırsa aşağıdaki döngü hiç dönmez ve araç
# "yok" der; vakum kapısı onu yakalar.
# ⚠ Kapsam sayısı MESAJLARDA elle yazılmaz, `len(KOKLER)`ten türer:
# liste 4'ten 6'ya çıkınca üç mesaj hâlâ "4 kök" diyordu — altı
# tararken dört iddia etmek, bu aracın düzelttiği kusurun aynısıdır.
#
# 🔴 LİSTE DÖRTTÜ VE ARACIN KENDİSİ YANLIŞ BİR YOKLUK ÜRETTİ (2026-09-09):
# `var_mi.py 10-pazarlama-oyuncu-bulma-plani.md` → *"HİÇBİR KÖKTE YOK — bu
# bir YOKLUK İDDİASIDIR ve artık KAPSAM kanıtı taşıyor (4 kök…)"*. Belge
# VARDI: `~/Documents/CryptoHighwayRaporlari/2026-08-27/` altında. Yani
# yanlış cevap, KANIT ROZETİYLE birlikte veriliyordu — sessiz bir "yok"tan
# daha tehlikelidir, çünkü sorgulanmaz.
#
# Eksik iki kök, bu motorun EN ÇOK okuduğu iki yerdi:
#   · `~/.claude/plans`                 — planların ve indeksin evi
#   · `~/Documents/CryptoHighwayRaporlari` — numaralı kaynak raporları
#     (indeksin 22 faz kaynağının 3'ü burada yaşıyor)
# Bir kapsam listesi, kapsamını KENDİ ölçmez; genişlemesi ancak yanılınca
# fark edilir ([[feedback_yokluk_iddiasi]] 3. şekil: yanlış KÖK).
KOKLER = [
    EV / "Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0",
    ios_koku(),
    ios_kardes("gorsel"),
    ios_kardes("anatomi"),
    EV / ".claude/plans",
    EV / "Documents/CryptoHighwayRaporlari",
]
ATLA = {"node_modules", ".git", "build", "DerivedData", "dist", ".next",
        "Pods", "reports", "coverage"}


def tara(kok: Path, desen: str):
    bulundu = []
    if not kok.exists():
        return bulundu, False
    for p in kok.rglob("*"):
        if any(a in p.parts for a in ATLA):
            continue
        if p.is_file() and fnmatch.fnmatch(p.name, desen):
            bulundu.append(p)
    return bulundu, True


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("ad", help="dosya adı ya da glob deseni")
    ap.add_argument("--desen", action="store_true",
                    help="ad zaten bir glob (yoksa tam ad aranır)")
    a = ap.parse_args()

    # 🔴 VAKUM — kök listesi boşalırsa araç HER ŞEYE "yok" der ve o cevap
    # tam olarak bugünkü kusurun kendisidir.
    if len(KOKLER) != 6:
        print(f"🔴 VAKUM: kök listesi {len(KOKLER)}/6 — bu araç ÖLÇMÜYOR")
        return 1
    var_kok = [k for k in KOKLER if k.exists()]
    if not var_kok:
        print(f"🔴 VAKUM: {len(KOKLER)} kökün HİÇBİRİ diskte yok — yol haritası bozuk")
        return 1

    desen = a.ad if a.desen else a.ad
    toplam = 0
    print(f"═══ '{desen}' — {len(var_kok)}/{len(KOKLER)} kökte MUTLAK yoldan arandı ═══")
    for kok in KOKLER:
        bulundu, erisildi = tara(kok, desen)
        if not erisildi:
            print(f"  ⚪ {kok.name:<28} KÖK DİSKTE YOK (aranmadı)")
            continue
        toplam += len(bulundu)
        if bulundu:
            print(f"  ✅ {kok.name:<28} {len(bulundu)} eşleşme")
            for p in sorted(bulundu)[:8]:
                print(f"       {p.relative_to(kok)}")
            if len(bulundu) > 8:
                print(f"       … +{len(bulundu) - 8}")
        else:
            print(f"  ·  {kok.name:<28} yok")

    if toplam == 0:
        print(f"\n🔴 HİÇBİR KÖKTE YOK — bu bir YOKLUK İDDİASIDIR ve artık")
        print(f"   KAPSAM kanıtı taşıyor ({len(KOKLER)} kök, mutlak yol, cd'den bağımsız).")
        return 1
    print(f"\n✅ VAR — {toplam} eşleşme. 'Yok' demeden önce bu araç koşulur.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
