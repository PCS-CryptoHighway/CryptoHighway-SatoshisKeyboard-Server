#!/usr/bin/env python3
"""
LFA_ONLY_LAUNCH KAPISI — mutasyon koşusu (PK-compliance-12, 2026-09-10)

  MK1 · app.ts kapı şekli `!== 'false'` → `=== 'true'` (güvenli varsayılan gider) → Y1
  MK2 · `/offers` mount'u `if (!LFA_ONLY_LAUNCH)` bloğunun dışına çıkar           → Y1
  MK3 · sahte prod kanıtı `LFA_ONLY_LAUNCH_false=1` (`--kanit`)                     → Y2
  MK4 · sahte prod kanıtı `ssh_rc=255` (ölçülemedi)                                → Y2
  KONTROL · app.ts'de yorum değişir                                                → YEŞİL
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması. app.ts'yi DEĞİŞTİRİR — kapilar.sh ile eşzamanlı koşulmaz.
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
APP = KOK / "src/app.ts"
KAPI = KOK / "tools/plan/lfa_only_launch_kapisi.py"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-lfa-only-launch"
YEDEK.mkdir(parents=True, exist_ok=True)
Y = YEDEK / "app.ts.orijinal"


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kapi(*ek):
    p = subprocess.run([sys.executable, str(KAPI), *ek], capture_output=True, text=True)
    return p.returncode, (p.stdout + p.stderr).strip()


def sahte_kanit(**alan):
    taban = {"env_dosyasi_var": "1", "LFA_ONLY_LAUNCH_satir": "1", "LFA_ONLY_LAUNCH_false": "0",
             "pm2_env_false": "0", "boot_log_true": "0", "ssh_rc": "0"}
    taban.update(alan)
    f = tempfile.NamedTemporaryFile("w", suffix="-2026-09-10.txt", prefix="prod-lfa-only-launch-", delete=False, encoding="utf-8")
    f.write("# sahte kanıt (mutasyon)\n" + "\n".join(f"{k}={v}" for k, v in taban.items()) + "\n")
    f.close()
    return f.name


def main():
    shutil.copyfile(APP, Y)
    ilk = sha(APP)
    kod, cikti = kapi()
    print(f"M0 (temiz)                                   exit={kod}  {cikti.splitlines()[0][:90]}")
    if kod != 0:
        print("🔴 M0 yeşil değil"); return 1
    sonuc = []

    def adim(ad, imza, uygula, ek=()):
        shutil.copyfile(Y, APP); uygula()
        kod, cikti = kapi(*ek); shutil.copyfile(Y, APP)
        bekle = 0 if imza is None else 1
        ok = kod == bekle and (imza is None or imza in cikti)
        print(f"{'✅' if ok else '🔴'} {ad:<48} exit={kod} (beklenen {bekle})")
        for l in cikti.splitlines():
            if l.strip().startswith("✕"):
                print(f"    {l.strip()[:110]}")
        sonuc.append(ok)

    def mk1():
        s = APP.read_text(encoding="utf-8")
        eski = "process.env.LFA_ONLY_LAUNCH !== 'false'"
        assert eski in s, "MK1 çıpa"; APP.write_text(s.replace(eski, "process.env.LFA_ONLY_LAUNCH === 'true'", 1), encoding="utf-8")
    adim("MK1 · kapı şekli `=== 'true'` olur", "Y1 kapı ŞEKLİ", mk1)

    def mk2():
        s = APP.read_text(encoding="utf-8")
        eski = "if (!LFA_ONLY_LAUNCH) {\n  app.use('/offers', offerRouter);\n  app.use('/trades', tradeRouter);\n}"
        assert eski in s, "MK2 çıpa"
        APP.write_text(s.replace(eski, "app.use('/offers', offerRouter);\nif (!LFA_ONLY_LAUNCH) {\n  app.use('/trades', tradeRouter);\n}", 1), encoding="utf-8")
    adim("MK2 · /offers mount'u bloktan çıkar", "Y1 `offerRouter` mount'u", mk2)

    k3 = sahte_kanit(LFA_ONLY_LAUNCH_false="1")
    adim("MK3 · sahte kanıt: prod'da false=1", "Y2 🔴 PROD'DA LFA_ONLY_LAUNCH=false", lambda: None, ("--kanit", k3))
    k4 = sahte_kanit(ssh_rc="255")
    adim("MK4 · sahte kanıt: ssh_rc=255 (ölçülemedi)", "Y2 prod ÖLÇÜLEMEDİ", lambda: None, ("--kanit", k4))
    for f in (k3, k4):
        os.unlink(f)

    def kontrol():
        s = APP.read_text(encoding="utf-8")
        eski = "// explicit LFA_ONLY_LAUNCH=false."
        assert eski in s, "KONTROL çıpa"; APP.write_text(s.replace(eski, "// explicit LFA_ONLY_LAUNCH=false. (kontrol)", 1), encoding="utf-8")
    adim("KONTROL · yorum değişir", None, kontrol)

    shutil.copyfile(Y, APP)
    kod, _ = kapi()
    ayni = sha(APP) == ilk
    print(f"\nGERİ → M0 exit={kod} · app.ts bire bir: {ayni}")
    return 0 if all(sonuc) and kod == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
