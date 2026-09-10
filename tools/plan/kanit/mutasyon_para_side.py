#!/usr/bin/env python3
"""
GERÇEK-PARA KALINTISI + SIDE ÇAĞRI YERİ — mutasyon koşusu (2026-09-10)
  tests/purchase/gercek-para-kalintisi.test.ts · tests/side/side.publish-call-sites.test.ts

  MP1 · topup seed'e currency USD döner                          → K1
  MP2 · purchase.route'a `router.post('/withdraw'` eklenir        → K2
  MP3 · deployment.service CANCELED yayınından remapSideForClient kalkar → S1
  MP4 · activeMission.service CLOSED yayınından remapSideForClient kalkar → S1
  KONTROL · deployment.service'te yorum değişir                    → yeşil
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
TOPUP = KOK / "src/seed/topup.seed.json"
PROUTE = KOK / "src/features/purchase/purchase.route.ts"
DSVC = KOK / "src/features/leverage/deployment/deployment.service.ts"
ASVC = KOK / "src/features/leverage/activeMission/activeMission.service.ts"
TESTS = ["tests/purchase/gercek-para-kalintisi.test.ts", "tests/side/side.publish-call-sites.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-para-side"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (TOPUP, PROUTE, DSVC, ASVC)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(["npx", "jest", *TESTS, "--silent"], cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-600:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p, eski, yeni):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) >= 1, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def main():
    for c, y in HEDEF.items():
        shutil.copyfile(c, y)
    ilk = {c: sha(c) for c in HEDEF}
    rc, (f, p, t), hata = kos()
    print("M0 (temiz)                                     exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, p, t), hata = kos(); geri()
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-52s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MP1 · topup-001 currency USD", lambda: degis(TOPUP, '"id": "topup-001",\n    "currency": "GOLD",', '"id": "topup-001",\n    "currency": "USD",'))
    adim("MP2 · purchase.route /withdraw", lambda: degis(PROUTE, "const router = Router();", "const router = Router();\nrouter.post('/withdraw', (_req, res) => res.status(410).end());"))
    adim("MP3 · CANCELED yayını ham", lambda: degis(DSVC, "          type: 'CANCELED',\n          payload: remapSideForClient(updated),", "          type: 'CANCELED',\n          payload: updated,"))
    adim("MP4 · CLOSED yayını ham", lambda: degis(ASVC, "            type: 'CLOSED',\n            payload: remapSideForClient(position),", "            type: 'CLOSED',\n            payload: position,"))
    adim("KONTROL · yorum değişir", lambda: degis(DSVC, "// `getCurrentPrice` ARTIK ÇAĞRILMIYOR", "// `getCurrentPrice` ARTIK CAGRILMIYOR (kontrol)"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · dört dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
