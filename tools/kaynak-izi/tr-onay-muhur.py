#!/usr/bin/env python3
"""
KAYNAK İZİ TR ONAY MÜHRÜ (X54 · Onay 244) — `kayit.json`ın oyuncuya giden TR alanlarının onay defteri.

NEDEN: Onay 244 (`DENETIM-TR-ONAY-244.md`) kaynak izi balonlarının bugüne dek hiçbir TR onayından geçmeden
indiğini buldu. Oyuncuya görünen her TR satırı başka bir gözden geçer; mühür testi
(`tests/sk/kaynak-izi-tr-onay.test.ts`) defterde olmayan ya da baytı değişen alanı kırmızıya düşürür.

Alanlar (`kaynak-izi.service.ts › oyuncuKaydi` ile aynı liste):
  <KOD>.balon.kisa · .balon.kaynak · .balon.oyunda · .balon.gercekte · .sonuc_dil · .gercek_karsilik

Defter: `tools/nobet/kaynak-izi-tr-onay.json`
  muhur   : { "<KOD>.<alan>": { "sha": sha256(NFC)[:12], "onay": <no> } }  — onaylı bayt
  bekleyen: { "<KOD>.<alan>": { "sha", "neden" } }  — yazanın yeni baytı, TR onayı açık (orkestra izler; boşalır).
  onaysiz : { "<KOD>.<alan>": sha }  — yalnız ölçüm satırları (sonuc_dil · gercek_karsilik; Onay 244 E-3 kapsam dışı).
            Balon alanı burada duramaz: yeni balon onaysız inemez (en çok `bekleyen`de, gerekçesiyle).

Kullanım (yazan oturum çalıştırır; bayt okuyanın baytına eşit olmalı — orkestra kuralı 10-22):
  python3 tools/kaynak-izi/tr-onay-muhur.py durum                      # eksik / değişmiş alanları basar
  python3 tools/kaynak-izi/tr-onay-muhur.py muhurle <onay-no> <KOD.alan> ...   # o alanların bugünkü baytını mühürler
"""
from __future__ import annotations
import hashlib
import json
import pathlib
import sys
import unicodedata

KOK = pathlib.Path(__file__).resolve().parents[2]
KAYIT = KOK / "src/content/sk/kaynak-izi/kayit.json"
DEFTER = KOK / "tools/nobet/kaynak-izi-tr-onay.json"
BALON = ("kisa", "kaynak", "oyunda", "gercekte")


def sha(s: str) -> str:
    return hashlib.sha256(unicodedata.normalize("NFC", s).encode("utf-8")).hexdigest()[:12]


def alanlar() -> dict[str, str]:
    o: dict[str, str] = {}
    for k in json.loads(KAYIT.read_text(encoding="utf-8"))["kayitlar"]:
        for b in BALON:
            d = k["balon"].get(b)
            if d:
                o[f"{k['kod']}.balon.{b}"] = d["tr"]
        c = (k.get("kaynak") or {}).get("canli_olcum")
        if c and c.get("sonuc_dil"):
            o[f"{k['kod']}.sonuc_dil"] = c["sonuc_dil"]["tr"]
        g = k.get("gercek_karsilik")
        if g:
            o[f"{k['kod']}.gercek_karsilik"] = g["metin"]["tr"]
    return o


def yaz(d: dict) -> None:
    d["muhur"] = dict(sorted(d["muhur"].items()))
    d["bekleyen"] = dict(sorted(d.get("bekleyen", {}).items()))
    d["onaysiz"] = dict(sorted(d["onaysiz"].items()))
    DEFTER.write_text(json.dumps(d, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv: list[str]) -> int:
    d = json.loads(DEFTER.read_text(encoding="utf-8"))
    a = alanlar()
    if argv[:1] == ["durum"]:
        bek = d.get("bekleyen", {})
        eksik = [k for k in a if k not in d["muhur"] and k not in d["onaysiz"] and k not in bek]
        degisen = [k for k in a if (k in d["muhur"] and d["muhur"][k]["sha"] != sha(a[k])) or (k in bek and bek[k]["sha"] != sha(a[k]))]
        for k in bek:
            print("bekleyen", k, a.get(k))
        for k in eksik:
            print("eksik", k, a[k])
        for k in degisen:
            print("değişmiş", k, a[k])
        print(f"alan {len(a)} · mühürlü {len(d['muhur'])} · bekleyen {len(bek)} · onaysız {len(d['onaysiz'])} · eksik {len(eksik)} · değişmiş {len(degisen)}")
        return 1 if eksik or degisen else 0
    if argv[:1] == ["muhurle"] and len(argv) >= 3:
        no = argv[1]
        if no not in d["onaylar"]:
            print(f"onay {no} defterin `onaylar` listesinde yok — önce belgesiyle ekle")
            return 1
        for k in argv[2:]:
            if k not in a:
                print("alan yok:", k)
                return 1
            d["muhur"][k] = {"sha": sha(a[k]), "onay": int(no)}
            d["onaysiz"].pop(k, None)
            d.get("bekleyen", {}).pop(k, None)
        yaz(d)
        print(f"mühürlendi: {len(argv) - 2} alan · onay {no}")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
