#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AV DEFTERİ — havuz daraltma testinin MUTASYON SINAVI (2026-09-10 · 21.6).

Her mutasyon `tests/leaderboard/av-defteri-daraltma.test.ts`in KENDİ
iddiasını kırar; bir KONTROL yeşil KALMALI.

⚠ YEDEK ÖNCE DİSKE (`tools/plan/kanit/av-defteri-yedek/`) — `finally`
  öldürülen süreçte koşmaz. Rapor ARTIMLI yazılır.
⚠ Test her koşumda ~8 s (ts-jest tip denetimi AÇIK): derlenmeyen mutasyon
  kanıt DEĞİLDİR — TS hatası veren mutasyon "KIRMIZI ama DERLENMEDİ" diye
  ayrı basılır ve sayılmaz.

Elle koşum: python3 tools/plan/av_defteri_daraltma_mutasyon.py
"""
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
MODUL = KOK / "src/features/leaderboard/reward/av-defteri-daraltma.ts"
DROP = KOK / "src/features/lfa/lfa.drop.ts"
TEST = "tests/leaderboard/av-defteri-daraltma.test.ts"
KANIT = KOK / "tools/plan/kanit"
YEDEK = KANIT / "av-defteri-yedek"
RAPOR = KANIT / f"av-defteri-daraltma-mutasyon-{date.today().isoformat()}.txt"
HEDEFLER = [MODUL, DROP]


def yedekle():
    YEDEK.mkdir(parents=True, exist_ok=True)
    for h in HEDEFLER:
        shutil.copy2(h, YEDEK / (h.name + ".orijinal"))


def geri_yukle():
    for h in HEDEFLER:
        shutil.copy2(YEDEK / (h.name + ".orijinal"), h)


def yaz(s):
    with RAPOR.open("a", encoding="utf-8") as f:
        f.write(s + "\n")
    print(s)


def degistir(yol: Path, eski: str, yeni: str):
    m = yol.read_text(encoding="utf-8")
    if eski not in m:
        raise RuntimeError(f"hedef bulunamadı: {yol.name}: {eski[:50]}")
    yol.write_text(m.replace(eski, yeni, 1), encoding="utf-8")


def test_kos():
    p = subprocess.run(
        ["npm", "run", "-s", "test:file", "--", TEST],
        capture_output=True, text=True, cwd=str(KOK),
    )
    cikti = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)  # jest renk kodları sayımı gizliyordu
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", cikti)
    derlendi = "error TS" not in cikti and "Test suite failed to run" not in cikti
    return p.returncode, cikti, m, derlendi


# ── mutasyonlar (her biri kendi iddiasını kırar) ────────────────────────────

def mt1():  # ① boş çıkmaz / ② tam
    degistir(MODUL, "if (aileHavuzu.length === 0) return { havuz: [...havuz], basamak: 'tam' };",
             "if (aileHavuzu.length === 0) return { havuz: [], basamak: 'tam' };")


def mt2():  # ② aileden
    degistir(MODUL, "const aileHavuzu = havuz.filter(e => aileUyesiMi(e.itemCode, aile));",
             "const aileHavuzu = havuz.filter(e => !aileUyesiMi(e.itemCode, aile));")


def mt3():  # ④ paket daraltmaz
    degistir(MODUL, "    case 'paket':\n      return null;", "    case 'paket':\n      return 'keys';")


def mt4():  # ⑥ önek alt-dizesi üye değil
    degistir(MODUL, "if (aile.startsWith('set:')) return itemCode.startsWith(`${aile.slice(4)}_`);",
             "if (aile.startsWith('set:')) return itemCode.startsWith(aile.slice(4));")


def mt5():  # ⑤ consumable daraltılmaz
    degistir(MODUL, "  return !consumableOnly;", "  return true;")


def mt6():  # ⑦ LFA DONUK — drop havuzu modülü içe alır
    m = DROP.read_text(encoding="utf-8")
    DROP.write_text("import { havuzuDaralt } from '../leaderboard/reward/av-defteri-daraltma';\n" + m, encoding="utf-8")


def mt7():  # ③ sahip olunan elenmez
    degistir(MODUL, "const sahipsiz = aileHavuzu.filter(e => !sahipOlunanKodlar.has(e.itemCode));",
             "const sahipsiz = aileHavuzu;")


def mk1():  # KONTROL — yerel ad değişir, davranış aynı
    # ⚠ İLK KOŞU (2026-09-10) bu kontrolü YANLIŞ kurmuştu: `sahipsiz` → `sahipsizler`
    #   dize literalini ('aile-sahipsiz') de değiştirip DAVRANIŞI bozdu; kontrol
    #   kırmızı yandı. Tanımlayıcı sözcük sınırıyla değişir, literal dokunulmaz.
    m = re.sub(r"\baileHavuzu\b", "aileHavuzuYerel", MODUL.read_text(encoding="utf-8"))
    MODUL.write_text(m, encoding="utf-8")


ADIMLAR = [
    ("MT1", "aile yoksa BOŞ döner", "①/②", mt1, "KIRMIZI"),
    ("MT2", "aile süzgeci ters", "②", mt2, "KIRMIZI"),
    ("MT3", "paket 'keys' ailesi alır", "④", mt3, "KIRMIZI"),
    ("MT4", "set öneki '_'siz eşleşir", "⑥", mt4, "KIRMIZI"),
    ("MT5", "consumable kademe daraltılır", "⑤", mt5, "KIRMIZI"),
    ("MT6", "lfa.drop.ts modülü içe alır", "⑦", mt6, "KIRMIZI"),
    ("MT7", "sahip olunan elenmez", "③", mt7, "KIRMIZI"),
    ("MK1", "yerel ad değişir (KONTROL)", "—", mk1, "YESIL"),
]


def main():
    KANIT.mkdir(parents=True, exist_ok=True)
    if RAPOR.exists():
        RAPOR.unlink()
    yedekle()
    yaz(f"AV DEFTERİ — havuz daraltma mutasyon sınavı · {date.today().isoformat()}")
    yaz(f"yedek: {YEDEK}")
    yaz("=" * 74)
    kod, cikti, m, derlendi = test_kos()
    yaz(f"M0  taban → exit {kod} · {m.group(0) if m else 'sayım okunamadı'}  {'🟢' if kod == 0 else '🔴'}")
    if kod != 0:
        yaz("🔴 TABAN KIRMIZI — sınav anlamsız, durduruldu.")
        return 1
    basarisiz = 0
    for ad, aciklama, iddia, fn, beklenen in ADIMLAR:
        geri_yukle()
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            yaz(f"{ad}  {aciklama:<34} ❌ mutasyon UYGULANAMADI: {e}")
            basarisiz += 1
            continue
        kod, cikti, m, derlendi = test_kos()
        gercek = "YESIL" if kod == 0 else "KIRMIZI"
        if gercek == "KIRMIZI" and not derlendi:
            yaz(f"{ad}  {aciklama:<34} ❌ KIRMIZI ama DERLENMEDİ — kanıt değil")
            basarisiz += 1
            continue
        tuttu = gercek == beklenen
        basarisiz += 0 if tuttu else 1
        sayim = m.group(0) if m else "sayım okunamadı"
        yaz(f"{ad}  {aciklama:<34} iddia={iddia:<5} beklenen={beklenen:<8} gerçek={gercek:<8} {'✅' if tuttu else '❌'} · {sayim}")
    geri_yukle()
    kod, _, m, _ = test_kos()
    yaz("=" * 74)
    yaz(f"GERİ YÜKLEME sonrası taban → exit {kod} · {m.group(0) if m else '?'}  {'🟢' if kod == 0 else '🔴'}")
    yaz(f"SONUÇ: {len(ADIMLAR) - basarisiz}/{len(ADIMLAR)} adım beklendiği gibi.")
    return 0 if (basarisiz == 0 and kod == 0) else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
