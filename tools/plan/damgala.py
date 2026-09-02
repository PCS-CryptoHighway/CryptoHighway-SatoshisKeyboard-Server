#!/usr/bin/env python3
"""damgala.py — PLAN.md damgasını TAZELER: ÖLÇÜM saatini yazar, indeks_kapisi.py koşar, DAMGA + BEŞ KAPI bloğunu KOPYALAR (elle yazılmaz). Her commit/push sonrası koşulur."""
import re, subprocess, sys
from datetime import datetime, timezone
from pathlib import Path
P = Path.home() / ".claude/plans/PLAN.md"
SCRIPT = Path(__file__).resolve().parent / "indeks_kapisi.py"
plan = P.read_text(encoding="utf-8")
now = datetime.now(timezone.utc).astimezone().replace(microsecond=0).isoformat()
plan = re.sub(r"^ÖLÇÜM: .*$", "ÖLÇÜM: " + now, plan, count=1, flags=re.M)
P.write_text(plan, encoding="utf-8")                       # önce damga saati, sonra koşu (KAPI-5 bu saate bakar)
r = subprocess.run([sys.executable, str(SCRIPT), "--tablo2"], capture_output=True, text=True)
txt = (r.stdout or "").rstrip("\n")
damga = [l for l in txt.splitlines() if l.startswith("DAMGA →")][-1].replace("DAMGA → ", "")
plan = P.read_text(encoding="utf-8")
plan = re.sub(r"^DAMGA: .*$", "DAMGA: " + damga, plan, count=1, flags=re.M)
plan = re.sub(r"(## BEŞ KAPI — son koşu[^\n]*\n\n```\n).*?(\n```)", lambda m: m.group(1) + txt + m.group(2), plan, count=1, flags=re.S)
P.write_text(plan, encoding="utf-8")
print("ÖLÇÜM:", now)
print("DAMGA:", damga)
print("EXIT:", r.returncode)
