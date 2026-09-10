#!/usr/bin/env python3
"""
KÜFÜR FİLTRESİ (TR + ayraç) ve CONSUMPTION_REQUEST DİSPATCH — mutasyon koşusu (2026-09-10)
tests/user/kullanici-adi-ugc-kapisi.test.ts · tests/subscription/consumption.test.ts

  MU1 · profane.ts ayraç normalizasyonu sökülür (`replace(/[_.]/g, ' ')` → ad aynen) → MC kırmızı
  MU2 · profane.ts Türkçe listeden 'amk' silinir                                    → MC kırmızı
  MU3 · subscription.service.ts CONSUMPTION_REQUEST gövdesi log+break'e döner       → dispatch çivisi kırmızı
  KONTROL · profane.ts'te yorum değişir                                             → yeşil
Sunucu dosyaları `.orijinal` yedekle geri alınır; SHA karşılaştırması. Testler `npm run test:izole` ile koşar.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
PROF = KOK / "src/utils/profane.ts"
SUBS = KOK / "src/features/subscription/subscription.service.ts"
TESTLER = ["tests/user/kullanici-adi-ugc-kapisi.test.ts", "tests/subscription/consumption.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-ugc-consumption"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {PROF: YEDEK / "profane.ts.orijinal", SUBS: YEDEK / "subscription.service.ts.orijinal"}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(["npm", "run", "test:izole", "--", *TESTLER], cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-500:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p: Path, eski, yeni):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) >= 1, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def main():
    for c, y in HEDEF.items():
        shutil.copyfile(c, y)
    ilk = {c: sha(c) for c in HEDEF}
    rc, (f, ps, t), hata = kos()
    print("M0 (temiz)                                     exit=%s  fail=%s pass=%s total=%s" % (rc, f, ps, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, ps, t), hata = kos()
        geri()
        ok = (rc != 0 and t != "0") if bekle_kirmizi else (rc == 0 and t != "0")
        print("%s %-46s exit=%s fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, f, ps, t))
        if hata:
            print("      " + hata[-300:].replace("\n", "\n      "))
        sonuc.append(ok)

    adim("MU1 · ayraç normalizasyonu sökülür", lambda: degis(
        PROF, "const normalized = username.replace(/[_.]/g, ' ');", "const normalized = username;"))
    adim("MU2 · Türkçe listeden 'amk' silinir", lambda: degis(PROF, "  'amk',\n", ""))
    adim("MU3 · CONSUMPTION_REQUEST gövdesi log+break", lambda: degis(
        SUBS, "          const outcome = await respondToConsumptionRequest(\n            originalTransactionId,\n            transactionInfo.transactionId,\n          );",
        "          const outcome = 'logged_only';"))
    adim("KONTROL · profane.ts yorumu", lambda: degis(PROF, "// İngilizce taban sözlük.", "// İngilizce taban sözlük. (kontrol)"), bekle_kirmizi=False)

    geri()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → sunucu dosyaları bire bir: %s" % ayni)
    return 0 if all(sonuc) and ayni else 1


# ⚠ Nöbet keşif deseni (exit çağrısı doğrudan main üstünde) TEK PARÇA yazılmaz.
if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
