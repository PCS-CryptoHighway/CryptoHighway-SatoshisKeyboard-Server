#!/usr/bin/env python3
"""
HXP PARİTE TESTİ (yeniden yazım, 2026-09-10) — mutasyon koşusu · iOS ağacına DOKUNMAZ (sahte kök, CHW_IOS_DIR)

  MP1 · iOS görünümüne elle yazılı `xp: 30, dailyCap: 30` çifti geri döner   → "KURAL TEK YERDE" kırmızı
  MP2 · `case "LFA_DROP":` sunum sözlüğünden silinir                          → "SUNUM satırı" kırmızı
  MP3 · `dailyQuota` okuması silinir (tablo silinmiş, yerine hiçbir şey yok)  → vakum kırmızı
  KONTROL · yorum değişir                                                     → yeşil
"""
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
IOS_VIEW = ios_koku() / "CryptoHighway/View/Main/HighwayPassView.swift"
TEST = "tests/faz3/hxp-rate-parity.test.ts"


def kos(sahte_kok):
    env = dict(os.environ, CHW_IOS_DIR=str(sahte_kok))
    p = subprocess.run(["npx", "jest", TEST, "--silent"], cwd=KOK, capture_output=True, text=True, env=env)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)  # ANSI renkleri sayıların önünde duruyor
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0")
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3))


def sahte(mutasyon, ayni_olabilir=False):
    d = Path(tempfile.mkdtemp(prefix="sahte-ios-"))
    hedef = d / "CryptoHighway/View/Main/HighwayPassView.swift"
    hedef.parent.mkdir(parents=True)
    s = IOS_VIEW.read_text(encoding="utf-8")
    s2 = mutasyon(s)
    assert s2 != s or ayni_olabilir, "mutasyon çıpası tutmadı"
    hedef.write_text(s2, encoding="utf-8")
    return d


def MP1(s):
    return s.replace("    private var hxpSources: [HxpSource] {",
                     "    private var hxpSources: [HxpSource] {\n        let _ = [(xp: 30, dailyCap: 30)]", 1)


def MP2(s):
    return re.sub(r'\n\s*case "LFA_DROP":\n[^\n]*\n', "\n", s, count=1)


def MP3(s):
    return s.replace("(vm.home?.dailyQuota ?? [])", "([] as [SeasonQuotaDTO])", 1)


def KONTROL(s):
    return s.replace("/// 🔴 ELLE YAZILI TABLO SÖKÜLDÜ", "/// 🔴 ELLE YAZILI TABLO SOKULDU (kontrol)", 1)


def main():
    if not IOS_VIEW.is_file():
        print("🔴 iOS görünümü yok"); return 1
    m0 = sahte(lambda s: s, ayni_olabilir=True)
    rc, (f, p, t) = kos(m0)
    print(f"M0 (temiz kopya)                              exit={rc}  fail={f} pass={p} total={t}")
    shutil.rmtree(m0)
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); return 1
    sonuc = []
    for ad, mut, bekle in (("MP1 · elle yazılı çift geri döner", MP1, 1), ("MP2 · LFA_DROP case'i silinir", MP2, 1),
                           ("MP3 · dailyQuota okuması silinir", MP3, 1), ("KONTROL · yorum değişir", KONTROL, 0)):
        d = sahte(mut)
        rc, (f, p, t) = kos(d)
        shutil.rmtree(d)
        ok = (rc != 0) == (bekle == 1) and t != "0"
        print(f"{'✅' if ok else '🔴'} {ad:<40} exit={rc} (beklenen {'≠0' if bekle else '0'}) fail={f} pass={p} total={t}")
        sonuc.append(ok)
    return 0 if all(sonuc) else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
