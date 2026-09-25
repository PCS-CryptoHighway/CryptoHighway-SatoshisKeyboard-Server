#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ANDROID PARK MÜHRÜ — F23'ün tek kalemi (`indeks:23.1`) bir İŞ değil bir İDDİADIR.

═══ NİYE VAR ═══════════════════════════════════════════════════════════════
F23 (ANDROID) 27 fazın sıfırda olan üçünden biri ve TEK kalemi bir **park
kaydı**: *"76 bulgu · 719 dosya · T9 mührü"*. Üstünde HUKUM **T9** duruyor
(*"once ios a odaklan … android bizim kaynagimiz degil donusturulmesi gereken
eski bir surum"*) + **YASAK-13** (sıra gelmeden Android işine girmek) +
**YASAK-14** (*"sunucuyu backendi ve IOS u bozma"*). Yani bu fazda KOD işi
yapmak yasağın kendisidir.

⇒ O yüzden buradaki tek gerçek iş, park kaydını KOD yazmadan **dürüst
tutmaktır**. Bir park bir işin bittiğini değil ERTELENDİĞİNİ söyler; ve bir
erteleme kaydı **sessizce çürür**: kaynak kıpırdar, belge silinir, hüküm
"YAPILDI"ya döner, devredilen canlı kusurun adresi düşer. Hiçbiri kırmızı
yanmaz — çünkü kimse ölçmüyordu. Bu kapı o çürümeyi ölçülebilir yapar.

🔴 VE PARKIN KENDİSİ BUGÜN YARI YALANDI (2026-09-09 ölçümü):
`CryptoHighwayRN` HEAD gerçekten donuk (`7314db0`, 2026-04-03) AMA çalışma
ağacı değil — `src` altında **37 kayıt kirli** (32 izlenen M/D + 5
izlenmeyen; LFA bileşenleri, WebSocketProvider, Terminal ekranları). "Depo
donmuş" cümlesi commit'e bakınca doğru, diske bakınca değil. Kapı bu kiri
AFFETMEZ, **DONDURUR** (cırcır): bugünkü küme tabana yazıldı; küme
BÜYÜRSE — yani biri Android'e yeni dokunursa — kırmızı yanar.

═══ YASALAR ════════════════════════════════════════════════════════════════
  Y1 MÜHÜR (T9 · YASAK-13)   RN deposunun HEAD'i tabandaki commit'tir; ve
                             `src` altındaki kirli küme tabanı AŞMAZ.
                             İş ya commit'e ya diske düşer — iki kapı da
                             kapalı olmadan "donmuş" denemez.
  Y2 GÖVDE (İDDİA DOĞRULUĞU) Park kaydının kendi sayısı — `src` altındaki
                             .ts/.tsx dosya sayısı — tabandaki 719'dur.
  Y3 BELGE                   Kaydın GÖVDESİ iki belgedir; ikisi de diskte ve
                             tabandaki boyutun altına DÜŞMEMİŞ. Park kaydı
                             belgesi olmadan içi boş bir kutudur.
  Y4 HÜKÜM DÜRÜSTLÜĞÜ        `indeks:23.1` defterde `PARK-*` ve gerekçesi
                             DOLU. `YAPILDI`/`KAPANDI*` YASAK: park bir
                             bitiş değildir, öyle damgalamak defteri ve
                             karneyi birlikte kirletir.
  Y5 DEVİR ADRESİ            Parkın meşruiyeti, canlı Android kusurlarının
                             BAŞKA deftere devredilmiş olmasıdır
                             (`indeks:18.12` kayıt yolu %100 kırık ·
                             `indeks:18.6` Play Data Safety). O kayıtlar
                             ayakta, `PARK-*` ve gerekçeleri yazılı olmalı
                             (defterde ya da indeks satırında). Adresi
                             düşmüş bir devir, parkı canlı kusurun ÖRTÜSÜ
                             yapar — merdivenin 1. basamağı.
  Y6 VAKUM                   Her ölçüm gerçekten koştu mu: RN kökü var mı,
                             defter/indeks dolu mu. Boş kümede her iddia
                             doğrudur; ölçemeyen kapı YEŞİL YANMAZ.

═══ NASIL SINANIR ══════════════════════════════════════════════════════════
Her yasa kendi mutasyonuyla kırılır; hiçbiri gerçek dosyaya dokunmadan —
`PLANS_DIR`, `RN_KOK`, `ANDROID_PARK_TABANI` ortam değişkenleriyle KOPYA
üstünde koşulur (`finally` öldürülen süreçte koşmaz; bu depo o bedeli ödedi).
"""
import json
import os
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
DEFTER = PLANS / "is-defteri.jsonl"
IDX = PLANS / "fazlar/00-INDEKS.md"
TABAN_YOLU = Path(os.environ.get(
    "ANDROID_PARK_TABANI", Path(__file__).resolve().parent / "android_park_tabani.json"))

# Terminal olmayan tek durum: iş HÂLÂ kuyrukta demektir.
PARK_ONEKI = "PARK-"
SAHTE_KAPANIS = {"YAPILDI", "KAPANDI", "KAPANDI-KARARLA", "YAPILMAYACAK"}

sys.path.insert(0, str(Path(__file__).resolve().parent))


def _yol(p: str) -> Path:
    return Path(os.path.expanduser(p))


def _git(rn: Path, *arg):
    """RN deposuna salt-okunur git sorgusu. Çıkışı ve başarısını AYRI döner —
    `exit 0` yalan söyleyebilir, hata dalı ayrı yazılır."""
    try:
        # Başka depoya bakan git: kancanın dışa verdiği GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE o depoyu ezmesin (pre-push 2026-09-25).
        r = subprocess.run(["git", "-C", str(rn), *arg],
                           capture_output=True, text=True, timeout=20,
                           env={k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")})
    except (OSError, subprocess.SubprocessError) as e:
        return None, "%s: %s" % (type(e).__name__, e)
    if r.returncode != 0:
        return None, (r.stderr or "").strip()[:200] or "çıkış %d" % r.returncode
    return r.stdout, None


def main() -> int:
    ihlal, vakum, not_ = [], [], []

    # ── TABAN ────────────────────────────────────────────────────────────
    if not TABAN_YOLU.exists():
        print("🔴 VAKUM: taban dosyası YOK (%s) — kapı ölçemez." % TABAN_YOLU)
        return 2
    try:
        taban = json.loads(TABAN_YOLU.read_text(encoding="utf-8"))
    except ValueError as e:
        print("🔴 VAKUM: taban okunamadı (%s)" % e)
        return 2

    rn = _yol(os.environ.get("RN_KOK", taban["rn_kok"]))
    uzanti = tuple(taban.get("rn_uzanti") or [])

    # ── Y6 · VAKUM: RN kökü ──────────────────────────────────────────────
    if not (rn / "src").is_dir():
        vakum.append("RN kökü (`%s/src`) YOK — 'Android'e dokunulmadı' iddiası "
                     "ÖLÇÜLEMEDİ; ölçemeyen kapı yeşil yanmaz." % rn)
    if not uzanti:
        vakum.append("taban `rn_uzanti` BOŞ — dosya sayımı boş kümeye bakardı.")

    # ── Y1 · MÜHÜR: HEAD donuk mu ────────────────────────────────────────
    if not vakum:
        head, hata = _git(rn, "rev-parse", "HEAD")
        if head is None:
            vakum.append("RN HEAD okunamadı (%s) — mühür ÖLÇÜLEMEDİ." % hata)
        elif head.strip() != taban["rn_head"]:
            ihlal.append(
                "Y1 MÜHÜR KIRIK: RN HEAD `%s` — taban `%s` (%s). T9/YASAK-13: "
                "Android Kuşak 3'e parklı; depo kıpırdadıysa park kaydı ARTIK "
                "YALANDIR ve F23 yeniden ölçülmelidir."
                % (head.strip()[:12], taban["rn_head"][:12], taban["rn_head_tarih"]))

    # ── Y1b · MÜHÜR: çalışma ağacı cırcırı ───────────────────────────────
    if not vakum:
        cikti, hata = _git(rn, "status", "--porcelain", "--", "src")
        if cikti is None:
            vakum.append("RN `git status` okunamadı (%s) — kir kümesi "
                         "ÖLÇÜLEMEDİ." % hata)
        else:
            simdi = {l.rstrip("\n") for l in cikti.splitlines() if l.strip()}
            tabankir = set(taban.get("rn_kirli_src") or [])
            yeni = sorted(simdi - tabankir)
            if yeni:
                ihlal.append(
                    "Y1 MÜHÜR KIRIK (çalışma ağacı): `src` altında tabanda "
                    "OLMAYAN %d kirli kayıt → %s. Commit atılmamış olması "
                    "'dokunulmadı' demek değildir — iş diskte duruyor."
                    % (len(yeni), ", ".join(y.strip()[:60] for y in yeni[:4])))
            temizlenen = len(tabankir - simdi)
            not_.append("RN kirli küme: %d (taban %d%s)"
                        % (len(simdi), len(tabankir),
                           ", %d taban kaydı temizlenmiş" % temizlenen if temizlenen else ""))

    # ── Y2 · GÖVDE: 719 dosya iddiası ────────────────────────────────────
    if not vakum:
        say = sum(1 for p in (rn / "src").rglob("*")
                  if p.is_file() and p.suffix in uzanti)
        if say == 0:
            vakum.append("RN `src` altında 0 kaynak dosya sayıldı — sayım "
                         "boşluğa baktı.")
        elif say != taban["rn_src_dosya"]:
            ihlal.append(
                "Y2 GÖVDE SAPTI: `src` altında %d %s dosyası var, park kaydı "
                "**%d** diyor. Kaydın kendi sayısı tutmuyorsa kayıt BAYATTIR; "
                "76 bulgunun hangi ağaçta ölçüldüğü belirsizleşir."
                % (say, "/".join(uzanti), taban["rn_src_dosya"]))
        else:
            not_.append("RN src dosya: %d = taban" % say)

    # ── Y3 · BELGE: park kaydının gövdesi ────────────────────────────────
    for b in taban.get("belgeler") or []:
        p = _yol(b["yol"])
        if not p.is_file():
            ihlal.append(
                "Y3 BELGE YOK: `%s` diskte değil — park kaydının GÖVDESİ o "
                "belgedir; belgesiz park, içi boş bir kutudur." % b["yol"])
            continue
        bayt = p.stat().st_size
        if bayt < b["en_az_bayt"]:
            ihlal.append(
                "Y3 BELGE BOŞALDI: `%s` %d bayt — taban %d. Küçülme sessiz "
                "silme demektir." % (b["yol"], bayt, b["en_az_bayt"]))
        else:
            not_.append("belge %s: %d B ≥ %d" % (p.name, bayt, b["en_az_bayt"]))
    if not (taban.get("belgeler") or []):
        vakum.append("taban `belgeler` BOŞ — Y3 hiçbir şeye bakmadı.")

    # ── DEFTER ───────────────────────────────────────────────────────────
    kayit = {}
    if not DEFTER.exists():
        vakum.append("`%s` YOK — hüküm ÖLÇÜLEMEDİ." % DEFTER.name)
    else:
        for l in DEFTER.read_text(encoding="utf-8").splitlines():
            if not l.strip():
                continue
            try:
                d = json.loads(l)
            except ValueError:
                continue
            if d.get("id"):
                kayit[d["id"]] = d          # son satır kazanır
        if len(kayit) < taban.get("en_az_defter_kaydi", 1):
            vakum.append("defterden yalnız %d kayıt okundu (≥%d bekleniyordu) — "
                         "kapı KÖR koştu." % (len(kayit), taban.get("en_az_defter_kaydi", 1)))

    # ── İNDEKS (gerekçe indeks satırında da yazılı olabilir) ─────────────
    idx_durum = {}
    try:
        from indeks_kapisi import oku_indeks
        _f, altfaz, _a, _b = oku_indeks(IDX)
        if len(altfaz) < taban.get("en_az_altfaz", 1):
            vakum.append("indeksten yalnız %d alt-faz okundu (≥%d) — kör ölçüm."
                         % (len(altfaz), taban.get("en_az_altfaz", 1)))
        for r in altfaz:
            idx_durum["indeks:" + r["id"]] = r["durum"]
    except BaseException as e:      # oku_indeks dosya yoksa sys.exit eder
        vakum.append("indeks okunamadı (%s: %s) — bu bir körlüktür, başarı değil."
                     % (type(e).__name__, e))

    def _gerekceli(kid):
        """Gerekçe DEFTERDE ya da indeks satırının parantezinde yazılı mı."""
        g = (kayit.get(kid, {}).get("gerekce") or "").strip()
        if len(g) >= 40:
            return True, "defter"
        d = idx_durum.get(kid, "")
        if "(" in d and len(d.split("(", 1)[1]) >= 40:
            return True, "indeks"
        return False, None

    # ── Y4 · HÜKÜM DÜRÜSTLÜĞÜ ────────────────────────────────────────────
    if kayit:
        kid = taban["kalem"]
        k = kayit.get(kid)
        if not k:
            ihlal.append("Y4 HÜKÜMSÜZ: `%s` defterde YOK — F23'ün tek kalemi "
                         "kayıtsız." % kid)
        else:
            durum = (k.get("durum") or "").strip()
            if durum in SAHTE_KAPANIS:
                ihlal.append(
                    "Y4 SAHTE KAPANIŞ: `%s` durumu `%s`. Park kaydı bir işin "
                    "BİTTİĞİNİ değil ERTELENDİĞİNİ söyler; `PARK-*` dışında "
                    "her damga defteri de karneyi de kirletir (İDDİA "
                    "DOĞRULUĞU)." % (kid, durum))
            elif not durum.startswith(PARK_ONEKI):
                ihlal.append(
                    "Y4 HÜKÜM YAZILMAMIŞ: `%s` durumu `%s` — `PARK-*` bekleniyor. "
                    "Hükümsüz kalem motoru hafızasız bırakır: her tur yeniden "
                    "seçilir." % (kid, durum or "boş"))
            var, nerede = _gerekceli(kid)
            if not var:
                ihlal.append(
                    "Y4 GEREKÇESİZ HÜKÜM: `%s` için gerekçe ne defterde ne "
                    "indeks satırında yazılı (≥40 karakter). Gerekçesiz hüküm "
                    "bir karar değil bir ETİKETTİR." % kid)
            else:
                not_.append("23.1 hükmü: %s (gerekçe %s)" % (durum, nerede))

    # ── Y5 · DEVİR ADRESİ ────────────────────────────────────────────────
    if kayit:
        devir = taban.get("devir") or []
        if not devir:
            vakum.append("taban `devir` BOŞ — Y5 hiçbir adres denetlemedi.")
        for kid in devir:
            k = kayit.get(kid)
            if not k:
                ihlal.append(
                    "Y5 DEVİR ADRESİ DÜŞTÜ: `%s` defterde YOK. F23'ün parkı, "
                    "canlı Android kusurlarının BAŞKA fazda adlandırılmış "
                    "olmasına dayanır; adres düşerse park canlı kusurun "
                    "ÖRTÜSÜ olur (SESSİZ KAYIP)." % kid)
                continue
            durum = (k.get("durum") or "").strip()
            if not durum.startswith(PARK_ONEKI):
                ihlal.append(
                    "Y5 DEVİR DURUMU DEĞİŞTİ: `%s` → `%s`; `PARK-*` bekleniyordu. "
                    "Devredilen kalem sessizce kapandıysa F23'ün gerekçesi de "
                    "geçersizdir." % (kid, durum or "boş"))
            var, nerede = _gerekceli(kid)
            if not var:
                ihlal.append(
                    "Y5 DEVİR GEREKÇESİZ: `%s` neden parkta olduğunu hiçbir "
                    "yerde SÖYLEMİYOR." % kid)
            else:
                not_.append("devir %s: %s (gerekçe %s)" % (kid, durum, nerede))

    # ── SONUÇ ────────────────────────────────────────────────────────────
    if vakum:
        print("🔴 ANDROID PARK — VAKUM: %d ölçüm hiç koşmadı" % len(vakum))
        for v in vakum:
            print("  ✕ " + v)
        for i in ihlal:
            print("  ✕ (ayrıca) " + i)
        return 2
    if ihlal:
        print("🔴 ANDROID PARK MÜHRÜ KIRIK — %d ihlal" % len(ihlal))
        for i in ihlal:
            print("  ✕ " + i)
        return 1

    print("✅ ANDROID PARK MÜHRÜ SAĞLAM — F23 `%s` dürüst park (T9 · YASAK-13/14)"
          % taban["kalem"])
    for n in not_:
        print("   · " + n)
    return 0


if __name__ == "__main__":
    sys.exit(main())
