#!/usr/bin/env python3
"""kapi_test.py — indeks_kapisi.py'nin KENDİ sınavı (0.15 · 0.16, 2026-09-05).

Bir kapı sınanmıyorsa "kapı var" bir iddiadır. Bu dosya iki kapıyı gerçek koşullarında sınar:

  T1 · KAPI-4  `KANITLI·KOD İNMİŞ(` damgalı bir satırın kanıt yolu bozulunca kapı 🔴 olmalı
               (0.16: eskiden yalnız `İNMİŞ(` ile başlayan satır sayılıyordu — 13 satır kaçaktı).
  T2 · KAPI-5  ölçümden SONRA gelen YALNIZ-DEFTER commit'i (DURUM.md) planı BAYATLATMAZ;
               ölçümden sonra gelen KOD commit'i (src/) BAYATLATIR (0.15).

Her şey KOPYA üstünde koşar: `PLANS_DIR` (planların kopyası) + `KAPI_HATLAR` (geçici git deposu).
Canlı plan dosyalarına ve gerçek depolara DOKUNULMAZ.

Mutasyon reçetesi (kanıt için, elle):
  MA  `kanit_ister` → `return durum.startswith("İNMİŞ")`      ⇒ T1 kırmızı olmalı
  MB  `git_son_commit(p, KOD_YOLLARI.get(hat))` → `git_son_commit(p)`  ⇒ T2 kırmızı olmalı

Kullanım: python3 tools/plan/kapi_test.py   (çıkış 0 = iki sınav da geçti)
"""
import json, os, re, shutil, subprocess, sys, tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path.home()
PLANS = HOME / ".claude/plans"
SCRIPT = Path(__file__).resolve().parent / "indeks_kapisi.py"


def kos(env_ek, plans_dir):
    env = dict(os.environ, PLANS_DIR=str(plans_dir), **env_ek)
    r = subprocess.run([sys.executable, str(SCRIPT)], capture_output=True, text=True, env=env, timeout=120)
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def kopya_plans(tmp):
    hedef = tmp / "plans"
    shutil.copytree(PLANS, hedef, ignore=shutil.ignore_patterns("*.png", "*.jpg", "*.jpeg", "*.mov", "*.mp4", "ARSIV-*"))
    return hedef


def sahte_repo(tmp, t0):
    """src/a.ts + DURUM.md ile tek commit'lik geçici depo; commit saati t0."""
    r = tmp / "repo"
    r.mkdir()
    (r / "src").mkdir()
    (r / "src/a.ts").write_text("export const a = 1;\n")
    (r / "DURUM.md").write_text("# durum\n")
    g = lambda *a, tarih=None: subprocess.run(
        ["git", "-C", str(r), *a], capture_output=True, text=True, check=True,
        env=dict({k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}, GIT_AUTHOR_DATE=tarih or "", GIT_COMMITTER_DATE=tarih or "",
                 GIT_AUTHOR_NAME="kapi", GIT_AUTHOR_EMAIL="kapi@test", GIT_COMMITTER_NAME="kapi", GIT_COMMITTER_EMAIL="kapi@test"))
    g("init", "-q")
    g("add", "-A")
    g("commit", "-q", "-m", "ilk: kod + defter", tarih=t0.isoformat())
    return r, g


def damga_yaz(plan_md, t):
    s = plan_md.read_text(encoding="utf-8")
    s2, n = re.subn(r"^ÖLÇÜM: .*$", "ÖLÇÜM: " + t.isoformat(), s, count=1, flags=re.M)
    assert n == 1, "PLAN.md'de ÖLÇÜM satırı yok"
    plan_md.write_text(s2, encoding="utf-8")


def main():
    sonuc = []
    with tempfile.TemporaryDirectory(prefix="kapi-test-") as d:
        tmp = Path(d)
        plans = kopya_plans(tmp)
        idx = plans / "fazlar/00-INDEKS.md"
        plan_md = plans / "PLAN.md"
        # KAPI-5'in 48 saat kuralı var: sahne "şimdi"ye göre kurulur (t0 = 3 saat önce).
        t0 = (datetime.now(timezone.utc) - timedelta(hours=3)).astimezone().replace(microsecond=0)
        repo, g = sahte_repo(tmp, t0)
        hat_env = {"KAPI_HATLAR": json.dumps({"sunucu": str(repo)}), "KAPI_KOD_YOLLARI": json.dumps({"sunucu": ["src"]})}
        damga_yaz(plan_md, t0 + timedelta(hours=1))

        # ── T0 · temel: kopya üstünde beş kapı yeşil (aksi hâlde sınavın zemini yok) ──
        kod, out = kos(hat_env, plans)
        m = re.search(r"KANIT (\d+)/(\d+) İNMİŞ", out)
        taban_ok = kod == 0 and m is not None
        sonuc.append(("T0 zemin: kopyada 5/5 kapı", taban_ok, out.strip().splitlines()[-1][:120] if out.strip() else "çıktı yok"))
        if not taban_ok:
            return sonuc
        kanit_toplam = int(m.group(2))

        # ── T1 · KAPI-4: KANITLI·KOD İNMİŞ satırının kanıt yolu bozulur → 🔴 ve sayaç bir eksik ──
        s = idx.read_text(encoding="utf-8")
        satirlar = s.splitlines()
        hedef_i = next((i for i, l in enumerate(satirlar) if re.match(r"^\| \d+\.\d+ \| .* \| KANITLI·KOD İNMİŞ\(", l)), None)
        assert hedef_i is not None, "indekste KANITLI·KOD İNMİŞ satırı yok — sınav zemini eksik"
        hucreler = satirlar[hedef_i].split(" | ")
        # kanıt sütunu (4.) → var olmayan dosya
        hucreler[3] = "`fazlar/kanit/YOK-boyle-bir-dosya-yok.txt`"
        satirlar[hedef_i] = " | ".join(hucreler)
        idx.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        kod, out = kos(hat_env, plans)
        m2 = re.search(r"KANIT (\d+)/(\d+) İNMİŞ", out)
        t1 = kod != 0 and m2 is not None and int(m2.group(1)) == kanit_toplam - 1 and "kanıt dosyası yok" in out
        sonuc.append((f"T1 KAPI-4: KANITLI·KOD İNMİŞ satırının kanıtı bozulunca 🔴 ({kanit_toplam}→{kanit_toplam-1})", t1,
                      (m2.group(0) if m2 else "KANIT satırı yok") + f" · exit {kod}"))
        idx.write_text(s, encoding="utf-8")  # geri al

        # ── T2a · KAPI-5: ölçümden SONRA yalnız-defter commit'i → yeşil kalır ──
        (repo / "DURUM.md").write_text("# durum\nsatır eklendi\n")
        g("add", "DURUM.md"); g("commit", "-q", "-m", "docs(durum): yalnız defter", tarih=(t0 + timedelta(hours=2)).isoformat())
        kod, out = kos(hat_env, plans)
        t2a = kod == 0 and "BAYAT 0" in out and "ölçümden SONRA" not in out
        sonuc.append(("T2a KAPI-5: ölçümden sonra YALNIZ-DEFTER commit'i → yeşil", t2a, f"exit {kod} · " + ("BAYAT 0" if "BAYAT 0" in out else "BAYAT ≠ 0")))

        # ── T2b · KAPI-5: ölçümden SONRA kod commit'i → 🔴 ──
        (repo / "src/a.ts").write_text("export const a = 2;\n")
        g("add", "src/a.ts"); g("commit", "-q", "-m", "feat: kod", tarih=(t0 + timedelta(hours=3)).isoformat())
        kod, out = kos(hat_env, plans)
        t2b = kod != 0 and "ölçümden SONRA KOD commit'i" in out
        sonuc.append(("T2b KAPI-5: ölçümden sonra KOD commit'i → 🔴", t2b, f"exit {kod} · " + ("KOD commit'i yakalandı" if t2b else "yakalanmadı")))
    return sonuc


if __name__ == "__main__":
    sonuc = main()
    gecti = 0
    for ad, ok, not_ in sonuc:
        print(("✅" if ok else "🔴"), ad, "—", not_)
        gecti += bool(ok)
    print(f"KAPI SINAVI: {gecti}/{len(sonuc)}")
    sys.exit(0 if gecti == len(sonuc) and len(sonuc) == 4 else 1)
