#!/usr/bin/env python3
"""
KÜLÜN KAYNAĞI — mutasyon koşusu (indeks:21.6 · T25, 2026-09-11)
  tests/item/kul-kaynagi-nobeti.test.ts

  MK1 · ödeme kümesi TERS türetilir (`kazanimYolu` true olanlar)   → Y1/Y2 kırmızı
  MK2 · `splitKapisi` ödeme kontrolünü ATLAR                       → Y2 kırmızı
  MK3 · kanal yoksa FAIL-OPEN (açık döner)                         → Y4 kırmızı
  MK4 · yaldız/kuşanılı sırası TERS (sebep yanlış ada düşer)       → Y5 kırmızı
  KONTROL · dosyaya ödeme kanallarını ANAN bir YORUM eklenir       → yeşil

Yedek DİSKTE (`tools/plan/kanit/.mutasyon-kul-kaynagi/`, gitignore'da) + SHA karşılaştırması.
Testler `npm run test:izole` ile koşar (paylaşık DB'ye dokunmaz — ajan koşuları paraleldir).
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
KAYNAK = KOK / "src/features/user/item/kul-kaynagi.ts"
TESTS = ["tests/item/kul-kaynagi-nobeti.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-kul-kaynagi"
YEDEK.mkdir(parents=True, exist_ok=True)
ORJ = YEDEK / "kul-kaynagi.ts.orijinal"


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos():
    p = subprocess.run(["npm", "run", "test:izole", "--", *TESTS, "--silent"],
                       cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-400:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(eski, yeni):
    s = KAYNAK.read_text(encoding="utf-8")
    assert s.count(eski) == 1, "çıpa: %r (%d)" % (eski[:60], s.count(eski))
    KAYNAK.write_text(s.replace(eski, yeni), encoding="utf-8")


def ekle(metin):
    KAYNAK.write_text(KAYNAK.read_text(encoding="utf-8") + metin, encoding="utf-8")


def main():
    shutil.copyfile(KAYNAK, ORJ)
    ilk = sha(KAYNAK)
    rc, (f, p, t), hata = kos()
    print("M0 (temiz)%sexit=%s  fail=%s pass=%s total=%s" % (" " * 34, rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); shutil.copyfile(ORJ, KAYNAK); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        shutil.copyfile(ORJ, KAYNAK)
        uygula()
        rc, (f, p, t), hata = kos()
        shutil.copyfile(ORJ, KAYNAK)
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-48s exit=%s (beklenen %s) fail=%s pass=%s total=%s"
              % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    " + hata[-240:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MK1 · ödeme kümesi TERS türetilir", lambda: degis(
        ".filter(t => !t.kazanimYolu)", ".filter(t => t.kazanimYolu)"))
    adim("MK2 · splitKapisi ödeme kontrolünü atlar", lambda: degis(
        "  if (odemeKanaliVarMi(kanallar)) return { acik: false, sebep: 'ODEME_RAYI_VAR' };\n", ""))
    adim("MK3 · kanal yoksa FAIL-OPEN", lambda: degis(
        "if (kanallar.length === 0) return { acik: false, sebep: 'KANAL_YOK' };",
        "if (kanallar.length === 0) return { acik: true, sebep: 'ACIK' };"))
    adim("MK4 · yaldız/kuşanılı sırası ters", lambda: degis(
        "  if (yigin.yaldizli) return { acik: false, sebep: 'YALDIZLI' };\n"
        "  if (yigin.kusanili) return { acik: false, sebep: 'KUSANILI' };\n",
        "  if (yigin.kusanili) return { acik: false, sebep: 'KUSANILI' };\n"
        "  if (yigin.yaldizli) return { acik: false, sebep: 'YALDIZLI' };\n"))
    adim("KONTROL · ödeme kanallarını anan YORUM", lambda: ekle(
        "\n// CASH_SKU · SUB_DELIVERY · TERMINAL_CARAVAN — bu satır bir YORUMDUR, kural değil (kontrol).\n"),
        bekle_kirmizi=False)

    shutil.copyfile(ORJ, KAYNAK)
    rc, _, _ = kos()
    ayni = sha(KAYNAK) == ilk
    print("\nGERİ → M0 exit=%s · dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    sys.exit(main())
