#!/usr/bin/env python3
"""
ÖLÜ SLUG ÖLÇÜMÜ — mutasyon koşusu (2026-09-10, indeks:1.11)
  tests/leaderboard/olu-slug-olcumu.test.ts

  MO1 · olu-slug.ts: `logger.info(...)` çağrısı sökülür                 → Y1 kırmızı (satır yok)
  MO2 · servis: ölü case'ler ölçümsüz `getEmptyLeaderboard(req)` döner   → Y1 kırmızı
  MO3 · olu-slug.ts: OLU_TAHTA_SLUGLARI = []                             → VAKUM + parite kırmızı
  MO4 · olu-slug.ts: yüke `ip: null` eklenir                             → Y3 (PII anahtar sayımı) kırmızı
  MO5 · kontrolör: UA ayrıştırması sökülür (`appBuild: null`)            → Y5 kırmızı
  MO6 · servis: ölçüm switch'in ÜSTÜNE alınır (canlı slug da loglanır)   → Y2 kırmızı (+Y1 çift satır)
  KONTROL · olu-slug.ts yorumu değişir                                   → yeşil
Yedek DİSKTE (`.orijinal`, tools/plan/kanit/.mutasyon-olu-slug/ — gitignore'da);
SHA karşılaştırması. Testler YALNIZ `npm run test:izole -- <yol>` ile koşar.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
OLU = KOK / "src/features/leaderboard/olu-slug.ts"
SERVIS = KOK / "src/features/leaderboard/leaderboard.service.ts"
KONTROLOR = KOK / "src/features/leaderboard/leaderboard.controller.ts"
TESTS = ["tests/leaderboard/olu-slug-olcumu.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-olu-slug"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (OLU, SERVIS, KONTROLOR)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(["npm", "run", "test:izole", "--", *TESTS, "--silent"], cwd=KOK, capture_output=True, text=True)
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
    print("M0 (temiz)                                       exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, p, t), hata = kos(); geri()
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-50s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MO1 · log çağrısı sökülür", lambda: degis(
        OLU, "  logger.info(OLU_SLUG_OLAYI, { slug, appBuild });", "  void slug; void appBuild;"))
    adim("MO2 · ölü case'ler ölçümsüz döner", lambda: degis(
        SERVIS, "return getEmptyLeaderboard(req, { slug: title, appBuild: istek.appBuild ?? null });",
        "return getEmptyLeaderboard(req);"))
    adim("MO3 · ölü slug listesi boşaltılır (VAKUM)", lambda: degis(
        OLU, "= ['dailychallenge', 'achievements', 'wallet'];", "= [];"))
    adim("MO4 · yüke PII kokulu anahtar (ip) eklenir", lambda: degis(
        OLU, "{ slug, appBuild });", "{ slug, appBuild, ip: null });"))
    adim("MO5 · kontrolör UA ayrıştırmasını geçirmez", lambda: degis(
        KONTROLOR, "appBuild: appBuildFromUserAgent(req.get('user-agent')),", "appBuild: null,"))
    adim("MO6 · ölçüm switch üstüne (canlı slug da loglanır)", lambda: degis(
        SERVIS, "  try {\n    switch (title) {", "  try {\n    oluSlugOlc(title, istek.appBuild ?? null);\n    switch (title) {"))
    adim("KONTROL · olu-slug.ts yorumu değişir", lambda: degis(
        OLU, "/** Ölü slug istendi: tek yapısal satır, PII yok. */", "/** Olu slug istendi: tek yapisal satir, PII yok (kontrol). */"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · üç dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
