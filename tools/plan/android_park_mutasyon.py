#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ANDROID PARK KAPISI — MUTASYON KARNESİ (2026-09-09).

Altı mutasyon + KONTROL. Her mutasyon KENDİ yasasını kırar ve kırdığı yasa
ADIYLA doğrulanır — "kırmızı yandı" yetmez, DOĞRU SEBEPLE yanmalı.

⚠ HİÇBİR GERÇEK DOSYAYA DOKUNULMAZ: mutasyon KOPYA üstünde koşar
(`PLANS_DIR` / `RN_KOK` / `ANDROID_PARK_TABANI`). `finally` öldürülen
süreçte KOŞMAZ; bu depo o bedeli ödedi — o yüzden geri alınacak bir şey
BIRAKILMAZ. Kanıt olarak orijinallerin sha256'sı ÖNCE ve SONRA basılır.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KAPI = KOK / "tools/plan/android_park_kapisi.py"
TABAN = KOK / "tools/plan/android_park_tabani.json"
PLANS = Path.home() / ".claude/plans"
IZLENEN = [PLANS / "is-defteri.jsonl", PLANS / "defter-hukumleri.jsonl",
           PLANS / "fazlar/00-INDEKS.md", TABAN, KAPI]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16]


def kos(plans=None, rn=None, taban=None):
    env = dict(os.environ)
    if plans:
        env["PLANS_DIR"] = str(plans)
    if rn:
        env["RN_KOK"] = str(rn)
    if taban:
        env["ANDROID_PARK_TABANI"] = str(taban)
    r = subprocess.run([sys.executable, str(KAPI)], capture_output=True,
                       text=True, env=env)
    return r.returncode, (r.stdout + r.stderr).strip()


def plans_kopya(tmp: Path, defter_donustur=None, indeks_donustur=None) -> Path:
    """PLANS'in ölçülen parçalarının KOPYASI. İki dosya da satır satır
    dönüştürülebilir — Y4/Y5 gerekçe yasası bir AYRIKTIR (defter YA DA
    indeks), dolayısıyla onu sınayan mutasyon İKİ kaynağı da susturmalıdır."""
    d = tmp / "plans"
    (d / "fazlar").mkdir(parents=True, exist_ok=True)
    idx = (PLANS / "fazlar/00-INDEKS.md").read_text(encoding="utf-8").splitlines()
    if indeks_donustur:
        yeni, degisti = [], 0
        for l in idx:
            o = indeks_donustur(l)
            if o != l:
                degisti += 1
            yeni.append(o)
        if degisti == 0:
            raise SystemExit("🔴 MUTASYON UYGULANMADI (indeks) — sınav geçersiz.")
        idx = yeni
    (d / "fazlar/00-INDEKS.md").write_text("\n".join(idx) + "\n", encoding="utf-8")
    satirlar = (PLANS / "is-defteri.jsonl").read_text(encoding="utf-8").splitlines()
    if defter_donustur:
        yeni, degisti = [], 0
        for l in satirlar:
            o = defter_donustur(l)
            if o != l:
                degisti += 1
            if o is not None:
                yeni.append(o)
        satirlar = yeni
        # 🔴 SIFIRINCI SORU: mutasyon GERÇEKTEN uygulandı mı.
        if degisti == 0:
            raise SystemExit("🔴 MUTASYON UYGULANMADI — sınav geçersiz.")
    (d / "is-defteri.jsonl").write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    return d


def taban_kopya(tmp: Path, ad: str, **degis) -> Path:
    t = json.loads(TABAN.read_text(encoding="utf-8"))
    for k, v in degis.items():
        if k not in t:
            raise SystemExit("🔴 MUTASYON UYGULANMADI: taban alanı `%s` yok." % k)
        t[k] = v
    p = tmp / (ad + ".json")
    p.write_text(json.dumps(t, ensure_ascii=False, indent=2), encoding="utf-8")
    return p


def durum_degistir(hedef, yeni):
    def f(l):
        if '"id": "%s"' % hedef in l:
            d = json.loads(l)
            d["durum"] = yeni
            d["gerekce"] = d.get("gerekce")
            return json.dumps(d, ensure_ascii=False)
        return l
    return f


def satir_sil(hedef):
    def f(l):
        return None if '"id": "%s"' % hedef in l else l
    return f


def main() -> int:
    print("═══ ORİJİNAL DOSYALAR — ÖNCE (sha256/16) ═══")
    once = {p: sha(p) for p in IZLENEN}
    for p, h in once.items():
        print("   %s  %s" % (h, p.name))

    sonuc = []
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)

        # ── KONTROL ────────────────────────────────────────────────────
        rc, out = kos()
        sonuc.append(("KONTROL · mutasyonsuz", "—", 0, rc, out.splitlines()[0], "YEŞİL"))

        # ── MB1 · Y4 sahte kapanış ─────────────────────────────────────
        p = plans_kopya(tmp / "mb1", durum_degistir("indeks:23.1", "YAPILDI"))
        rc, out = kos(plans=p)
        sonuc.append(("MB1 · 23.1 `PARK-READER` → `YAPILDI`",
                      "Y4 SAHTE KAPANIŞ", 1, rc,
                      [l for l in out.splitlines() if "Y4" in l][:1],
                      "Y4 SAHTE KAPANIŞ" in out))

        # ── MB2 · Y5 devir adresi düştü ────────────────────────────────
        p = plans_kopya(tmp / "mb2", satir_sil("indeks:18.12"))
        rc, out = kos(plans=p)
        sonuc.append(("MB2 · `indeks:18.12` defterden SİLİNDİ",
                      "Y5 DEVİR ADRESİ DÜŞTÜ", 1, rc,
                      [l for l in out.splitlines() if "Y5" in l][:1],
                      "Y5 DEVİR ADRESİ DÜŞTÜ" in out))

        # ── MB3 · Y2 gövde sapması ─────────────────────────────────────
        t = taban_kopya(tmp, "mb3", rn_src_dosya=720)
        rc, out = kos(taban=t)
        sonuc.append(("MB3 · taban `rn_src_dosya` 719 → 720",
                      "Y2 GÖVDE SAPTI", 1, rc,
                      [l for l in out.splitlines() if "Y2" in l][:1],
                      "Y2 GÖVDE SAPTI" in out))

        # ── MB4 · Y1 mühür: HEAD kıpırdadı ─────────────────────────────
        t = taban_kopya(tmp, "mb4", rn_head="0" * 40)
        rc, out = kos(taban=t)
        sonuc.append(("MB4 · taban `rn_head` başka commit (RN kıpırdamış gibi)",
                      "Y1 MÜHÜR KIRIK", 1, rc,
                      [l for l in out.splitlines() if "Y1 MÜHÜR KIRIK: " in l][:1],
                      "Y1 MÜHÜR KIRIK: RN HEAD" in out))

        # ── MB5 · Y1b mühür: çalışma ağacına YENİ dokunuş ──────────────
        kirli = json.loads(TABAN.read_text(encoding="utf-8"))["rn_kirli_src"]
        t = taban_kopya(tmp, "mb5", rn_kirli_src=kirli[1:])
        rc, out = kos(taban=t)
        sonuc.append(("MB5 · tabandan 1 kirli kayıt çıkarıldı "
                      "(Android'e YENİ dokunuş gibi)",
                      "Y1 MÜHÜR KIRIK (çalışma ağacı)", 1, rc,
                      [l for l in out.splitlines() if "çalışma ağacı" in l][:1],
                      "çalışma ağacı" in out))

        # ── MB6 · Y3 belge YOK ─────────────────────────────────────────
        belge = json.loads(TABAN.read_text(encoding="utf-8"))["belgeler"]
        yok = [dict(belge[0], yol=belge[0]["yol"] + ".silinmis")] + belge[1:]
        t = taban_kopya(tmp, "mb6", belgeler=yok)
        rc, out = kos(taban=t)
        sonuc.append(("MB6 · park kaydının BELGESİ diskten silinmiş gibi",
                      "Y3 BELGE YOK", 1, rc,
                      [l for l in out.splitlines() if "Y3 BELGE YOK" in l][:1],
                      "Y3 BELGE YOK" in out))

        # ── MB7 · Y3 belge boşaldı ─────────────────────────────────────
        kucuk = [dict(belge[0], en_az_bayt=999_999)] + belge[1:]
        t = taban_kopya(tmp, "mb7", belgeler=kucuk)
        rc, out = kos(taban=t)
        sonuc.append(("MB7 · belge tabandan KÜÇÜK (sessiz boşaltma gibi)",
                      "Y3 BELGE BOŞALDI", 1, rc,
                      [l for l in out.splitlines() if "Y3 BELGE BOŞALDI" in l][:1],
                      "Y3 BELGE BOŞALDI" in out))

        # ── MB8 · Y4 gerekçesiz hüküm ──────────────────────────────────
        def _gerekce_sil(l):
            if '"id": "indeks:23.1"' in l:
                d = json.loads(l)
                d["gerekce"] = None
                return json.dumps(d, ensure_ascii=False)
            return l
        def _idx_gerekce_sil(l):
            # 🔴 İLK HÂLİ YEŞİL KALDI: yalnız defteri susturmak yetmedi, çünkü
            # Y4'ün gerekçe yasası bir AYRIKTIR (defter YA DA indeks satırı) —
            # gerekçe indeks parantezinde YAŞIYORDU. Kural İKİ YERDEYDİ;
            # düzeltilen KURAL değil MUTASYON oldu ([[feedback_mutasyon_yesil_kalirsa]]).
            if l.startswith("| 23.1 |"):
                s = l.split("|")
                s[3] = " PARK-READER "
                return "|".join(s)
            return l
        p = plans_kopya(tmp / "mb8", _gerekce_sil, _idx_gerekce_sil)
        rc, out = kos(plans=p)
        sonuc.append(("MB8 · 23.1 gerekçesi HER İKİ kaynaktan da silindi",
                      "Y4 GEREKÇESİZ HÜKÜM", 1, rc,
                      [l for l in out.splitlines() if "GEREKÇESİZ" in l][:1],
                      "Y4 GEREKÇESİZ HÜKÜM" in out))

        # ── MB9 · Y6 vakum ─────────────────────────────────────────────
        rc, out = kos(rn=tmp / "olmayan-rn")
        sonuc.append(("MB9 · RN kökü YOK (ölçüm hiç koşmadı)",
                      "Y6 VAKUM", 2, rc,
                      [l for l in out.splitlines() if "VAKUM" in l][:1],
                      "VAKUM" in out))

    print("\n═══ MUTASYON KARNESİ ═══")
    kirik = 0
    for ad, yasa, bek, rc, iz, dogru in sonuc:
        ok = (rc == bek) and (dogru is True or dogru == "YEŞİL")
        if not ok:
            kirik += 1
        print("%s %-58s kırdığı yasa: %-34s çıkış %s (beklenen %s)"
              % ("✅" if ok else "🔴", ad, yasa, rc, bek))
        for l in (iz if isinstance(iz, list) else [iz]):
            print("      ↳ %s" % str(l)[:150])

    print("\n═══ ORİJİNAL DOSYALAR — SONRA (sha256/16) ═══")
    for p in IZLENEN:
        h = sha(p)
        im = "✅" if h == once[p] else "🔴 DEĞİŞTİ"
        print("   %s  %s  %s" % (h, p.name, im))
        if h != once[p]:
            kirik += 1

    print("\n" + ("🔴 %d SINAV DÜŞTÜ" % kirik if kirik else
                  "✅ 9 MUTASYON + KONTROL — hepsi KENDİ yasasını kırdı, "
                  "orijinal dosyalar DEĞİŞMEDİ"))
    return 1 if kirik else 0


if __name__ == "__main__":
    sys.exit(main())
