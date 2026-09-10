#!/usr/bin/env python3
"""Kuru korpus JSON'unu mission-yaz.js'in başına gömer → tek dosya, stdin'den `node -` ile koşar.
Kullanım: python3 tools/prod-yaz/mission-yaz-birlestir.py <korpus.json> <cikti.js>
Sunucuya dosya bırakılmaz; JSON gövdesi standart girdiyle gider."""
import json
import sys
from pathlib import Path

korpus_yolu, cikti_yolu = Path(sys.argv[1]), Path(sys.argv[2])
korpus = json.loads(korpus_yolu.read_text(encoding="utf-8"))
assert korpus["satirSayisi"] == len(korpus["satirlar"]) >= 40, "korpus eksik (EN_AZ_SATIR 40)"
for s in korpus["satirlar"]:
    assert s["tr"]["description"] and s["tr"]["reasoning"], f"TR boş: {s['id']}"
betik = (Path(__file__).parent / "mission-yaz.js").read_text(encoding="utf-8")
cikti_yolu.write_text("const KORPUS = " + json.dumps(korpus, ensure_ascii=False) + ";\n" + betik, encoding="utf-8")
print(f"birleşik betik: {cikti_yolu} · {len(korpus['satirlar'])} satır · {cikti_yolu.stat().st_size} bayt")
