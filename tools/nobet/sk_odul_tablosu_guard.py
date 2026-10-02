#!/usr/bin/env python3
"""
SK ÖDÜL TABLOSU NÖBETİ — KARAR 4 tablosu tek, kaynak izli; sayı koda gömülmez
══════════════════════════════════════════════════════════════════════════════
(TS-0 eki, 2026-10-02 · DERSLER KARAR 35 · ODUL-TABLOSU-NOTU §4)

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
Gold, rozet ve sezon miktarları sezon ekonomisiyle TEK tabloda yaşar
(`src/content/sk/odul/tablo.json`). Bugün iki kampüsün hiçbir dersi bir sayı
vermiyor → her değer `null` doğar ve okuyucu hiçbir şey yazmaz. Bu nöbet
"sayı yok" hâlinin sessizce bir koda gömülmüş sayıya ya da kaynaksız bir
satıra dönmesini durdurur. (Bugünkü 14 DEMO gold kaynağı ayrı dilimdir; bu
nöbet onlara bakmaz.)

═══ ALTI YASA ════════════════════════════════════════════════════════════════
  O1 ŞEMA — `{surum, satirlar[]}`; satır tam olarak `olay · gold · rozetId ·
     sezon · kaynakIzi`; gold/sezon tamsayı ≥ 0 ya da null; rozetId dolu dize
     ya da null.
  O2 KAYNAK İZİ — her satırda 8 karakterlik geçerli kod (2 harf + 6 Crockford)
     VE `kaynak-izi/kayit.json`da kayıtlı.
  O3 OLAY — biçim `<alan>.<kapsam>[.<kimlik>].<an>`, dosyada tekil; `train.*`
     olayı Train sözlüğünde (T1–T6; yol/ders kimliği desenleri `train/sema.json`dan).
  O4 SAYI ↔ KAYNAK — gold ya da sezon sayıysa kaynak izi "sayı yok" kodu
     (`EOH8K4VS`) OLAMAZ: kararlaşan sayı kendi kaydını açar (§4.1).
  O5 KODDA GOLD YOK — `src/features/sk-train/**` içinde gold literali yok
     (`gold…: 25` · `gold = 25` · `25 gold`); miktar yalnız tablodan.
  O6 DOĞUM — dört Train satırı var: tur.kapandi · sefer.bitti · sefer.iflas
     · ustalik.bitti (yol/ders satırları yollar ve ders koşulları yazılınca).

⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: tablo, kaynak izi kaydı, `train/sema.json` ya da
  `src/features/sk-train` yoksa nöbet 2 döner.

Koşum:  python3 tools/nobet/sk_odul_tablosu_guard.py [--kok <depo kökü>]
Mutasyon sınavı: tests/sk/sk-train-sozlesme.test.ts › "Ö · ödül tablosu"
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
if "--kok" in sys.argv:
    KOK = Path(sys.argv[sys.argv.index("--kok") + 1]).resolve()
TABLO = KOK / "src/content/sk/odul/tablo.json"
KAYIT = KOK / "src/content/sk/kaynak-izi/kayit.json"
SEMA = KOK / "src/content/sk/train/sema.json"
KOD = KOK / "src/features/sk-train"

SAYI_YOK = "EOH8K4VS"
KAYNAK_IZI = re.compile(r"[A-Z]{2}[0-9A-HJKMNP-TV-Z]{6}\Z")
OLAY = re.compile(r"[a-z][a-z0-9-]*(?:\.[A-Za-z0-9-]+)+\Z")
ALANLAR = {"olay", "gold", "rozetId", "sezon", "kaynakIzi"}
SABIT = ("train.tur.kapandi", "train.sefer.bitti", "train.sefer.iflas", "train.ustalik.bitti")
GOLD_LITERALI = [
    re.compile(r"\b\w*gold\w*\s*[:=]\s*-?\d", re.IGNORECASE),
    re.compile(r"\b\d+(?:[.,]\d+)?\s*gold\b", re.IGNORECASE),
]


def olculemedi(m: str) -> int:
    print(f"⚠️  ÖLÇÜLEMEDİ — {m}. Temiz DEĞİL.")
    return 2


def tamsayi_ya_da_null(v: object) -> bool:
    return v is None or (isinstance(v, int) and not isinstance(v, bool) and v >= 0)


def ic(desen: str) -> str:
    return desen[1:-1] if desen.startswith("^") and desen.endswith("$") else desen


def main() -> int:
    for y in (TABLO, KAYIT, SEMA):
        if not y.exists():
            return olculemedi(f"{y.relative_to(KOK)} yok")
    if not KOD.is_dir() or not list(KOD.rglob("*.ts")):
        return olculemedi(f"{KOD.relative_to(KOK)} boş/yok (O5 kör kalır)")
    try:
        tablo = json.loads(TABLO.read_text(encoding="utf-8"))
        kodlar = {k["kod"] for k in json.loads(KAYIT.read_text(encoding="utf-8"))["kayitlar"]}
        manifest = json.loads(SEMA.read_text(encoding="utf-8"))["$defs"]["manifest"]["properties"]
        yol_deseni = ic(manifest["yollar"]["items"]["properties"]["id"]["pattern"])
        ders_deseni = ic(manifest["yollar"]["items"]["properties"]["kapanis"]["pattern"])
    except (OSError, json.JSONDecodeError, KeyError, TypeError) as h:
        return olculemedi(f"tablo/kayıt/şema okunamadı ({h.__class__.__name__}: {h})")
    if not kodlar:
        return olculemedi("kaynak izi kaydı boş")
    train_olay = re.compile(
        rf"train\.(?:tur\.kapandi|sefer\.bitti|sefer\.iflas|ustalik\.bitti|yol\.{yol_deseni}\.kapandi|ders\.{ders_deseni}\.kosul)\Z"
    )

    ihlal: list[str] = []
    satirlar = tablo.get("satirlar") if isinstance(tablo, dict) else None
    if not isinstance(tablo, dict) or set(tablo) != {"surum", "satirlar"} or not isinstance(satirlar, list):
        ihlal.append("O1 ŞEMA: kök tam olarak {surum, satirlar[]} olmalı")
        satirlar = satirlar if isinstance(satirlar, list) else []
    elif not (isinstance(tablo["surum"], int) and not isinstance(tablo["surum"], bool) and tablo["surum"] >= 1):
        ihlal.append("O1 ŞEMA: surum tamsayı ≥ 1 olmalı")

    gorulen: set[str] = set()
    sayili = 0
    for i, s in enumerate(satirlar):
        yer = f"satirlar.{i}"
        if not isinstance(s, dict):
            ihlal.append(f"O1 ŞEMA: {yer} nesne değil")
            continue
        if set(s) != ALANLAR:
            eksik, fazla = ALANLAR - set(s), set(s) - ALANLAR
            ihlal.append(f"O1 ŞEMA: {yer} alanlar — eksik {sorted(eksik)} · fazla {sorted(fazla)}")
        olay = s.get("olay")
        yer = f"{yer} ({olay})"
        for alan in ("gold", "sezon"):
            if alan in s and not tamsayi_ya_da_null(s[alan]):
                ihlal.append(f"O1 ŞEMA: {yer}.{alan} tamsayı ≥ 0 ya da null olmalı ({s[alan]!r})")
        if "rozetId" in s and not (s["rozetId"] is None or (isinstance(s["rozetId"], str) and s["rozetId"].strip())):
            ihlal.append(f"O1 ŞEMA: {yer}.rozetId dolu dize ya da null olmalı")
        kod = s.get("kaynakIzi")
        if not isinstance(kod, str) or not KAYNAK_IZI.match(kod):
            ihlal.append(f"O2 KAYNAK İZİ: {yer} geçerli 8 karakterlik kod yok ({kod!r})")
        elif kod not in kodlar:
            ihlal.append(f"O2 KAYNAK İZİ: {yer} {kod} kayıtta yok")
        if not isinstance(olay, str) or not OLAY.match(olay):
            ihlal.append(f"O3 OLAY: {yer} biçim dışı")
        else:
            if olay in gorulen:
                ihlal.append(f"O3 OLAY: {olay} tekrar")
            gorulen.add(olay)
            if olay.startswith("train.") and not train_olay.match(olay):
                ihlal.append(f"O3 OLAY: {olay} Train sözlüğünde yok (T1–T6)")
        sayi_var = isinstance(s.get("gold"), int) or isinstance(s.get("sezon"), int)
        sayili += 1 if sayi_var else 0
        if sayi_var and kod == SAYI_YOK:
            ihlal.append(f"O4 SAYI ↔ KAYNAK: {yer} sayı taşıyor ama kaynak izi \"sayı yok\" ({SAYI_YOK}) — kararlaşan sayı kendi kaydını açar")

    for o in SABIT:
        if o not in gorulen:
            ihlal.append(f"O6 DOĞUM: {o} satırı yok")

    taranan = 0
    for dosya in sorted(KOD.rglob("*.ts")):
        taranan += 1
        for n, satir in enumerate(dosya.read_text(encoding="utf-8").splitlines(), 1):
            if any(d.search(satir) for d in GOLD_LITERALI):
                ihlal.append(f"O5 KODDA GOLD: {dosya.relative_to(KOK)}:{n} “{satir.strip()[:70]}”")

    print(f"🏅 SK ÖDÜL TABLOSU: satır {len(satirlar)} (sayılı {sayili}, sayı yok {len(satirlar) - sayili}) · "
          f"olay {len(gorulen)} · sk-train dosyası {taranan} tarandı")
    if ihlal:
        print(f"🔴 ÖDÜL TABLOSU İHLALİ: {len(ihlal)}")
        for i in ihlal[:25]:
            print(f"   ✕ {i}")
        if len(ihlal) > 25:
            print(f"   … {len(ihlal) - 25} ihlal daha")
        return 1
    print("✅ ödül tablosu: şema · kaynak izi · tekil olay · sayı↔kaynak · kodda gold yok · dört Train satırı")
    return 0


if __name__ == "__main__":
    sys.exit(main())
