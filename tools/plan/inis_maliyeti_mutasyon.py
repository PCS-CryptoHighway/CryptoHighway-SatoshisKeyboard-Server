#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""İNİŞ MALİYETİ KAPISI — MUTASYON KARNESİ (2026-09-29).

Kapının her yasası SENTETİK bir depoda kırılır ve DOĞRU SEBEPLE yandığı
mesajıyla doğrulanır — rc tek başına yetmez: bu kapının kırmızı yolu bir kez
`TypeError` ile çöktü ve rc=1 "geçti" sanıldı ([[feedback_kapi_kanit_imha]]).
Bu yüzden her senaryo beklenen HÜKÜM satırını arar ve `Traceback` görmez.

⚠ HİÇBİR GERÇEK DEPOYA DOKUNULMAZ: senaryolar `tempfile` altındaki kopyasız,
sıfırdan kurulan depolarda koşar (`INIS_ANATOMI_DEPO`). Gerçek anatomi deposu
yalnız KONTROL'de ve yalnız OKUNUR. Kapının sha256'sı ÖNCE ve SONRA basılır.
"""
import hashlib
import os
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KAPI = KOK / "tools/plan/inis_maliyeti_kapisi.py"
CANLI = "feat/simulated-framing-compliance"
DAL = "feat/ev-ekrani"
BUGUN = "2026-09-29"
ESKI = "2026-08-01T12:00:00"   # 59 gün → yaşlı ata
GENC = "2026-09-20T12:00:00"   # 9 gün  → taze ata
TEMIZ_ENV = {k: v for k, v in os.environ.items()
             if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16]


class Depo:
    def __init__(self, kok: Path, ata_tarih: str):
        self.kok = kok
        kok.mkdir(parents=True)
        self.g("init", "-q", "-b", CANLI)
        self.yaz("app/A.swift", "a0", "base", ata_tarih)
        self.g("branch", DAL)

    def g(self, *a, tarih=None):
        env = dict(TEMIZ_ENV, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t",
                   GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")
        if tarih:
            env["GIT_AUTHOR_DATE"] = env["GIT_COMMITTER_DATE"] = tarih
        r = subprocess.run(["git", "-C", str(self.kok), *a], env=env,
                           capture_output=True, text=True)
        if r.returncode:
            raise SystemExit("sentetik depo kurulamadı: %s\n%s" % (a, r.stderr))
        return r.stdout.strip()

    def yaz(self, yol, icerik, mesaj, tarih):
        p = self.kok / yol
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(icerik)
        self.g("add", "-A")
        self.g("commit", "-q", "-m", mesaj, tarih=tarih)
        return self.g("rev-parse", "HEAD")

    def dal(self, ad):
        self.g("checkout", "-q", ad)


def kos(depo=None):
    env = dict(TEMIZ_ENV)
    if depo is not None:
        env["INIS_ANATOMI_DEPO"] = str(depo)
    r = subprocess.run([sys.executable, str(KAPI), "--bugun", BUGUN],
                       capture_output=True, text=True, env=env)
    return r.returncode, (r.stdout + r.stderr)


def senaryolar(tmp: Path):
    # M1 · Y1: inmemiş KOD + yaşlı ata → kırmızı, hüküm BASILMALI.
    d = Depo(tmp / "m1", ESKI)
    d.dal(DAL); d.yaz("app/EV.swift", "ev", "feat(ev): kok", "2026-08-02T10:00:00")
    d.dal(CANLI); d.yaz("app/A.swift", "a1", "canli ilerler", "2026-09-10T10:00:00")
    yield "M1 inmemiş KOD · yaşlı ata", d.kok, 1, ["YAŞLANDI", "inmemiş KOD commit'leri", "feat(ev): kok"]

    # M2 · Y4: cherry-pick'le inmiş dal + yaşlı ata → yeşil (09-29 olayı).
    d = Depo(tmp / "m2", ESKI)
    d.dal(DAL); h = d.yaz("app/EV.swift", "ev", "feat(ev): kok", "2026-08-02T10:00:00")
    d.dal(CANLI); d.g("cherry-pick", h, tarih="2026-09-11T10:00:00")
    yield "M2 cherry-pick iniş · yaşlı ata", d.kok, 0, ["HAT İNDİ", "1 inmiş"]

    # M3 · Y4 kendiliğinden kapanır: inişten sonra dala yeni KOD → kırmızı.
    d.dal(DAL); d.yaz("app/EV.swift", "ev2", "feat(ev): ikinci", "2026-09-15T10:00:00")
    yield "M3 iniş sonrası yeni KOD", d.kok, 1, ["YAŞLANDI", "feat(ev): ikinci"]

    # M4 · Y4 sahte karşılık: aynı başlık, farklı yazar tarihi → inmemiş sayılır.
    d = Depo(tmp / "m4", ESKI)
    d.dal(DAL); d.yaz("app/EV.swift", "ev", "feat(ev): kok", "2026-08-02T10:00:00")
    d.dal(CANLI); d.yaz("app/EV.swift", "baska", "feat(ev): kok", "2026-09-11T10:00:00")
    yield "M4 aynı başlık · başka yazar tarihi", d.kok, 1, ["YAŞLANDI", "1 inmemiş KOD"]

    # M5 · Y4 defter: yalnız DEFTER dosyasına dokunan inmemiş commit KOD değildir.
    d = Depo(tmp / "m5", ESKI)
    d.dal(DAL); h = d.yaz("app/EV.swift", "ev", "feat(ev): kok", "2026-08-02T10:00:00")
    d.yaz("DURUM.md", "d", "docs(durum): not", "2026-08-03T10:00:00")
    d.dal(CANLI); d.g("cherry-pick", h, tarih="2026-09-11T10:00:00")
    yield "M5 inmemiş yalnız defter", d.kok, 0, ["HAT İNDİ", "defter", "docs(durum): not"]

    # M6 · Y1 eşik altı: inmemiş KOD + genç ata → yeşil TAZE.
    d = Depo(tmp / "m6", GENC)
    d.dal(DAL); d.yaz("app/EV.swift", "ev", "feat(ev): kok", "2026-09-21T10:00:00")
    yield "M6 inmemiş KOD · genç ata", d.kok, 0, ["ÖLÇÜLÜ VE TAZE"]

    # M7 · Y3 vakum: depo yok → kırmızı (2), "sorun yok" değil.
    yield "M7 vakum · depo yok", tmp / "yok", 2, ["VAKUM"]

    # M8 · dal canlıyla aynı → yeşil.
    d = Depo(tmp / "m8", ESKI)
    yield "M8 dal = canlı", d.kok, 0, ["İNMEMİŞ İŞ YOK"]


def main() -> int:
    once = sha(KAPI)
    print("kapı sha256 önce : %s" % once)
    hata = 0

    rc, out = kos()
    ok = rc == 0 and "HAT İNDİ" in out and "Traceback" not in out
    print("%s KONTROL gerçek anatomi deposu (salt-okur) → rc=%d (beklenen 0 · HAT İNDİ)"
          % ("✅" if ok else "🔴", rc))
    if not ok:
        hata += 1
        print(out)

    with tempfile.TemporaryDirectory(prefix="inis-mutasyon-") as t:
        for ad, depo, beklenen_rc, isaretler in senaryolar(Path(t)):
            rc, out = kos(depo)
            eksik = [i for i in isaretler if i not in out]
            ok = rc == beklenen_rc and not eksik and "Traceback" not in out
            print("%s %s → rc=%d (beklenen %d)%s" % (
                "✅" if ok else "🔴", ad, rc, beklenen_rc,
                "" if ok else " · eksik hüküm: %s" % eksik))
            if not ok:
                hata += 1
                print(out)

    sonra = sha(KAPI)
    print("kapı sha256 sonra: %s %s" % (sonra, "(aynı)" if sonra == once else "🔴 DEĞİŞTİ"))
    if sonra != once:
        hata += 1
    print("\n%s MUTASYON KARNESİ: %d hata" % ("✅" if hata == 0 else "🔴", hata))
    return 1 if hata else 0


sys.exit(main())
