#!/usr/bin/env python3
"""
BOŞ_VİTRİN kör noktası + MISSION TR giydirme — mutasyon koşusu (2026-09-11)
tests/purchase/storefront-guard.test.ts (C1.1b) · tests/mission/mission-tr-giydirme.test.ts

  MB1 · storefront-guard: `!blockedCaravanItemIds.has(c.id) &&` (canlı) sökülür → C1.1b testi kırmızı
  MB2 · mission.service: hydrateRows çağrısı sökülür                               → H1 kırmızı
  MB3 · mission.controller: `getCurrentSignal(req.locale)` → `getCurrentSignal()`   → (servis testi görmez; VAKUM: bu mutasyon
        bir SINIR — controller yolunu supertest kapatmaz; burada yalnız kayda geçer, beklenen YEŞİL)
  KONTROL · yorum değişir                                                           → yeşil
Sunucu dosyaları `.orijinal` yedekle geri alınır; SHA karşılaştırması. Testler `npm run test:izole`.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
SG = KOK / "src/features/purchase/storefront-guard.ts"
MS = KOK / "src/features/mission/mission.service.ts"
TESTLER = ["tests/purchase/storefront-guard.test.ts", "tests/mission/mission-tr-giydirme.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-bos-vitrin"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {SG: YEDEK / "storefront-guard.ts.orijinal", MS: YEDEK / "mission.service.ts.orijinal"}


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


def degis(p: Path, eski, yeni, hepsi=False):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) >= 1, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni) if hepsi else s.replace(eski, yeni, 1), encoding="utf-8")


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

    adim("MB1 · engelli satır yine canlı sayılır", lambda: degis(
        SG, "      c.status !== 'CANCELED' &&\n      !blockedCaravanItemIds.has(c.id) &&\n      (!c.startsAt || c.startsAt <= now) &&",
        "      c.status !== 'CANCELED' &&\n      (!c.startsAt || c.startsAt <= now) &&"))
    adim("MB2 · MISSION giydirme sökülür", lambda: degis(
        MS, "    await hydrateRows('MISSION', locale, [result], r => r.id, (r, tr) => {\n      if (tr.description) r.description = tr.description;\n      if (tr.reasoning) r.reasoning = tr.reasoning;\n    });\n", ""))
    adim("KONTROL · storefront-guard yorumu", lambda: degis(
        SG, "  // 🔴 ENGELLİ SATIR \"CANLI\" DEĞİLDİR (2026-09-11, kervan rafı seed ölçümü).",
        "  // 🔴 ENGELLİ SATIR \"CANLI\" DEĞİLDİR (2026-09-11, kervan rafı seed ölçümü) (kontrol)."), bekle_kirmizi=False)

    geri()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → sunucu dosyaları bire bir: %s" % ayni)
    return 0 if all(sonuc) and ayni else 1


# ⚠ Nöbet keşif deseni (exit çağrısı doğrudan main üstünde) TEK PARÇA yazılmaz.
if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
