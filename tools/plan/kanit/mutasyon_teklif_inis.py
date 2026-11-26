#!/usr/bin/env python3
"""
TEKLİF RAYI ↔ İNİŞ PARİTESİ — mutasyon koşusu (anayasa 08-25 §P1-1, 2026-09-10)
tests/offers/teklif-rayi-inis-paritesi.test.ts · SAHTE iOS KÖKÜ ile (gerçek iOS deposuna dokunulmaz)

  MT1 · sahte iki .storekit'ten `com.cryptohighway.pack.starter099` silinir  → R2
  MT2 · sunucu şablon `purchaseTab: 'packs'` → `'subs'`                       → R1
  MT3 · sunucu şablon `packKey: 'starter_099',` silinir                       → R3
  MT4 · sahte CaravanSection fiyatı `"$0.99"` sabitine döner                  → R4
  MT5 · sunucu motor `if (!pack || !pack.active)` → `if (!pack)`              → R6
  KONTROL · sahte CaravanSection'da yorum değişir                             → yeşil
Sunucu dosyaları `.orijinal` yedekle geri alınır; SHA karşılaştırması.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

KOK = Path(__file__).resolve().parents[3]
SABLON = KOK / "scripts/seed-offer-templates.ts"
MOTOR = KOK / "src/features/offer-engine/offer-engine.service.ts"
TEST = "tests/offers/teklif-rayi-inis-paritesi.test.ts"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-teklif-inis"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {SABLON: YEDEK / "seed-offer-templates.ts.orijinal", MOTOR: YEDEK / "offer-engine.service.ts.orijinal"}

GERCEK_IOS = None
for aday in (ios_koku(),):
    if (aday / "CryptoHighway/NewComponents/Terminal/CaravanSection.swift").exists():
        GERCEK_IOS = aday
        break
if GERCEK_IOS is None:
    print("🔴 VAKUM: gerçek iOS deposu bulunamadı — sahte kök türetilemez"); sys.exit(2)

DOSYALAR = [
    "CryptoHighway/CryptoHighway.storekit",
    "CryptoHighway/CryptoHighwaySynced.storekit",
    "CryptoHighway/NewComponents/Terminal/CaravanSection.swift",
    "CryptoHighway/View/Main/Purchase/PurchaseScreen.swift",
]


def sahte_kok_kur(hedef: Path):
    for rel in DOSYALAR:
        (hedef / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(GERCEK_IOS / rel, hedef / rel)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos(ios_kok: Path):
    env = dict(os.environ, CHW_IOS_DIR=str(ios_kok))
    p = subprocess.run(["npx", "jest", TEST, "--silent"], cwd=KOK, capture_output=True, text=True, env=env)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-600:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p: Path, eski, yeni):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) >= 1, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def storekit_sil(kok: Path, sku: str):
    for rel in DOSYALAR[:2]:
        p = kok / rel
        d = json.loads(p.read_text(encoding="utf-8"))
        d["products"] = [x for x in d.get("products", []) if x.get("productID") != sku]
        p.write_text(json.dumps(d, indent=2), encoding="utf-8")


def main():
    for c, y in HEDEF.items():
        shutil.copyfile(c, y)
    ilk = {c: sha(c) for c in HEDEF}
    tmp = Path(tempfile.mkdtemp(prefix="chw-ios-sahte-"))
    sahte_kok_kur(tmp)
    rc, (f, p, t), hata = kos(tmp)
    print("M0 (sahte kök = gerçeğin kopyası)                exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        shutil.rmtree(tmp); sahte_kok_kur(tmp); geri()
        uygula()
        rc, (f, p, t), hata = kos(tmp)
        geri()
        ok = (rc != 0 and t != "0") if bekle_kirmizi else (rc == 0 and t != "0")
        print("%s %-48s exit=%s fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, f, p, t))
        if hata:
            print("      " + hata[-300:].replace("\n", "\n      "))
        sonuc.append(ok)

    cs = tmp / DOSYALAR[2]
    adim("MT1 · sahte storekit'ten starter099 silinir", lambda: storekit_sil(tmp, "com.cryptohighway.pack.starter099"))
    adim("MT2 · şablon purchaseTab 'subs'", lambda: degis(SABLON, "purchaseTab: 'packs',", "purchaseTab: 'subs',"))
    adim("MT3 · şablon packKey starter_099 silinir", lambda: degis(SABLON, "      packKey: 'starter_099',\n", ""))
    adim("MT4 · ray fiyatı \"$0.99\" sabiti", lambda: degis(
        cs, ".flatMap { pid in iapManager.products.first(where: { $0.id == pid })?.displayPrice }", '.map { _ in "$0.99" }'))
    adim("MT5 · motor pasif paketi raya sokar", lambda: degis(MOTOR, "if (!pack || !pack.active) continue;", "if (!pack) continue;"))
    adim("KONTROL · sahte ray dosyasında yorum", lambda: degis(
        cs, "    /// Server teklifini karta çevirir", "    /// Server teklifini karta çevirir (kontrol)"), bekle_kirmizi=False)

    geri()
    shutil.rmtree(tmp, ignore_errors=True)
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → sunucu dosyaları bire bir: %s" % ayni)
    return 0 if all(sonuc) and ayni else 1


# ⚠ Nöbet keşif deseni (exit çağrısı doğrudan main üstünde) TEK PARÇA yazılmaz.
if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
