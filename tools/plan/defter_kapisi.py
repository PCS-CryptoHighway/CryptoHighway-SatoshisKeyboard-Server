#!/usr/bin/env python3
"""
defter_kapisi.py — MOTORUN NÖBETİ: defter çürürse motor yanlış iş seçer (2026-09-07).

Bir seçici script ancak beslendiği veri kadar iyidir. Bu kapı olmadan
`is-defteri.jsonl` sessizce çürür ve `sirada.py` "kafana göre" seçmeye
teknik olarak geri döner — yalnız bu kez suçlu bir script olur.

═══ ALTI KURAL ══════════════════════════════════════════════════════════════
  K1 SÖZLÜK      `durum` KAPALI kümede mi (7 değer). İndeksin bugünkü 18
                 yazımlı serbest metni bir daha oluşamaz.
  K2 GEREKÇE     `YAPILMAYACAK` GEREKÇESİZ yazılamaz — sessizce düşürme yok.
  K3 KAPSAM      Her kaynak ≥ beklenen sayıda kayıt vermiş mi. **CIRCIR:**
                 sayı DÜŞEMEZ; düşerse bir kaynak sessizce kırılmıştır.
  K4 BAĞ CIRCIRI `indekse bağlı` oranı düşemez (`defter-circir.json` mandalı).
  K5 DENGE       oyuncu-görünür / atölye oranı — atölyeye kaçış ölçülür.
  K6 VAKUM       kural kümelerinin kendisi boşaltılmış mı; ve defter boş mu.
                 **Boş kümede her iddia doğrudur** ([[feedback_vakum_basari]]).

═══ NİYE K6 VAR ════════════════════════════════════════════════════════════
Bu projede en pahalı yanılgı "aracın başarısızlığı başarısıyla aynı şekle
sahip olabilir"dir: `exit 0` · boş liste · `all([])`. Bir nöbet kendi
susturulmasını göremiyorsa nöbet değildir. K6 tam olarak bunu sınar ve
MD5 mutasyonunun hedefidir.

MUTASYON KANITI (`defter_kapisi_mutasyon.py`):
  MD1 sözlük dışı `durum` yazılır          → 🔴 K1
  MD2 gerekçesiz `YAPILMAYACAK`            → 🔴 K2
  MD3 bir kaynağın kayıtları düşürülür     → 🔴 K3
  MD4 bağ cırcırı düşürülür                → 🔴 K4
  MD5 kural kümesi boşaltılır (dedektör)   → 🔴 K6  ← vakum
  MD6 defter tamamen boşaltılır            → 🔴 K6
"""
import argparse, json, os, subprocess, sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
DEFTER = PLANS / "is-defteri.jsonl"
CIRCIR = PLANS / "defter-circir.json"

DURUMLAR = {"ACIK", "YAPILDI", "PARK-READER", "PARK-PROD", "PARK-ARAC",
            "YAPILMAYACAK", "YINELENEN"}
TURLER = {"is", "ilke"}
# Her kaynağın beklenen kayıt sayısı — ÖLÇÜLDÜ (2026-09-07), tahmin değil.
BEKLENEN = {"pk": 256, "talep": 75, "gerek": 3691, "kapi": 468, "env": 966,
            "gerekham": 3742, "derinlik": 228, "yuzey": 131, "ryu": 22,
            "icerik": 16, "pnueli": 626, "indeks": 375}


def oku():
    if not DEFTER.exists():
        return None
    return [json.loads(l) for l in DEFTER.read_text(encoding="utf-8").splitlines()
            if l.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mandalla", action="store_true",
                    help="cırcır tabanını BUGÜNKÜ değere çeker (yalnız YÜKSELTİR)")
    a = ap.parse_args()
    hata = []

    # ── K6a · VAKUM: kural kümelerinin KENDİSİ sağlam mı ──────────────────
    # Bu blok EN BAŞTA durur çünkü aşağıdaki her döngü boş kümede sessizce
    # "kusur yok" der. Nöbet önce KENDİNİ sınar.
    if len(DURUMLAR) != 7 or len(TURLER) != 2 or len(BEKLENEN) != 12:
        print(f"🔴 K6 VAKUM: kural kümeleri bozulmuş "
              f"(durum {len(DURUMLAR)}/7 · tür {len(TURLER)}/2 · kaynak {len(BEKLENEN)}/12)"
              f"\n   Boş/eksik kümede her iddia doğrudur — bu kapı ÖLÇMÜYOR.")
        return 1
    if sum(BEKLENEN.values()) < 10000:
        print(f"🔴 K6 VAKUM: beklenen toplam {sum(BEKLENEN.values())} < 10.000 — "
              "kaynak listesi budanmış")
        return 1

    kayitlar = oku()
    if not kayitlar:
        print(f"🔴 K6 VAKUM: defter yok ya da BOŞ ({DEFTER})")
        return 1
    if len(kayitlar) < 10000:
        print(f"🔴 K6 VAKUM: defter {len(kayitlar)} satır — 10.000'in altında, "
              "bir kaynak sessizce düşmüş")
        return 1

    # ── K1 · KAPALI SÖZLÜK ────────────────────────────────────────────────
    disi = Counter(k["durum"] for k in kayitlar if k["durum"] not in DURUMLAR)
    if disi:
        hata.append(f"K1 SÖZLÜK: {sum(disi.values())} kayıt sözlük dışı durum "
                    f"taşıyor → {dict(disi.most_common(5))}")
    tdisi = Counter(k.get("tur") for k in kayitlar if k.get("tur") not in TURLER)
    if tdisi:
        hata.append(f"K1 SÖZLÜK: {sum(tdisi.values())} kayıt sözlük dışı tür → {dict(tdisi)}")

    # ── K2 · GEREKÇESİZ DÜŞÜRME YOK ───────────────────────────────────────
    ysz = [k["id"] for k in kayitlar
           if k["durum"] == "YAPILMAYACAK" and not (k.get("gerekce") or "").strip()]
    if ysz:
        hata.append(f"K2 GEREKÇE: {len(ysz)} kalem GEREKÇESİZ 'YAPILMAYACAK' — "
                    f"sessizce düşürme yasak → {ysz[:4]}")

    # ── K3 · KAYNAK KAPSAMI (cırcır: DÜŞEMEZ) ─────────────────────────────
    say = Counter(k["id"].split(":")[0] for k in kayitlar)
    for kay, bek in sorted(BEKLENEN.items()):
        n = say.get(kay, 0)
        if n == 0:
            hata.append(f"K3 KAPSAM: `{kay}` 0 kayıt — ingest KIRIK "
                        "(0 'kaynak boş' değil 'okuma kırık' demektir)")
        elif n < bek:
            hata.append(f"K3 KAPSAM: `{kay}` {n} < {bek} — kaynak sessizce daralmış")

    # ── K4/K5 · CIRCIRLAR ─────────────────────────────────────────────────
    isler = [k for k in kayitlar if k["tur"] == "is" and k["durum"] != "YINELENEN"]
    bagli = sum(1 for k in isler if k.get("indeks"))
    oran_bag = bagli / max(1, len(isler))
    oyun = sum(1 for k in isler
               if k.get("sinif") in {"gorsel", "dil", "doktrin", "ekonomi"})
    atolye = sum(1 for k in isler if k.get("sinif") in {"surec", "teknik"})
    oran_denge = oyun / max(1, oyun + atolye)

    taban = {}
    if CIRCIR.exists():
        taban = json.loads(CIRCIR.read_text(encoding="utf-8"))
    if a.mandalla:
        yeni = {"bag": max(taban.get("bag", 0), round(oran_bag, 4)),
                "denge": max(taban.get("denge", 0), round(oran_denge, 4)),
                "satir": max(taban.get("satir", 0), len(kayitlar)),
                "not": "MANDAL: yalnız yükselir. Düşürmek bir KUSURDUR, bir ayar değil."}
        CIRCIR.write_text(json.dumps(yeni, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"🔩 MANDAL → bağ {yeni['bag']:.4f} · denge {yeni['denge']:.4f} · "
              f"satır {yeni['satir']}")
        taban = yeni
    if taban:
        if oran_bag < taban.get("bag", 0) - 1e-9:
            hata.append(f"K4 BAĞ CIRCIRI: {oran_bag:.4f} < taban {taban['bag']:.4f} — "
                        "kapsam DÜŞTÜ; bir kaynak indeksten koptu")
        if len(kayitlar) < taban.get("satir", 0):
            hata.append(f"K3 SATIR CIRCIRI: {len(kayitlar)} < taban {taban['satir']} — "
                        "defterden kayıt DÜŞMÜŞ ('kaybolmadan' ihlali)")
        if oran_denge < taban.get("denge", 0) - 0.02:
            hata.append(f"K5 DENGE: oyuncu-görünür oranı {oran_denge:.4f} < "
                        f"taban {taban['denge']:.4f} — atölyeye kayış")

    if hata:
        print(f"🔴 DEFTER KAPISI — {len(hata)} KUSUR")
        for h in hata:
            print(f"   · {h}")
        return 1

    print(f"✅ DEFTER KAPISI TEMİZ — {len(kayitlar)} kayıt · 12/12 kaynak · "
          f"sözlük kapalı (7 durum)")
    print(f"   bağ {oran_bag:.3f} ({bagli}/{len(isler)}) · "
          f"denge {oran_denge:.3f} (oyun {oyun} / atölye {atolye})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
