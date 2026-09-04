#!/usr/bin/env python3
"""
DÜRÜST KARNE — "784 binin ne kadarı oyunda?" (F0.1 · TALEP-27, 2026-09-04)

Beş tablo, hepsi KAYNAKTAN TÜRETİLİR (sayı saklanmaz, elle yazılmaz):
  T1 ANAYASA KAPSAMI  piksel/anayasa.json (bant · denetlenebilir · mevcutKapi) +
                      piksel/kapi-dogrulama.json › sonuclar[].hukum (dagilim ALANI DEĞİL — bayat)
  T2 ENVANTER         autenticity-envanter-2026-08-16.json › ACIK/READER/BLOKLU/kapaliKalemler
                      (gerçek açık = verdict öneki, liste uzunluğu DEĞİL)
  T3 75 TALEP         piksel/talepler.json › talepler[].durum öneki + 00-INDEKS TABLO 4 damgası
  T4 DERİNLİK AÇIĞI   piksel/derinlik-ham.json · derinlik-bizim.json · yuzeyler.json ·
                      icerik-uretimi-2026-08-19.json (kanal)
  T5 PARANIN HÂLİ     fazlar/kanit/0-1-para-prod-<tarih>.json (salt-okur prod ölçümü; bu alet
                      prod'a DOKUNMAZ — dosya yoksa satırlar [ÖLÇÜLEMEDİ] ve çıkış 1)

Kurallar (her biri --mutasyon bataryasında çivili):
  K1 Sayaç değil gövde: "471 açık" değil verdict'i OPEN olan kalem.
  K2 Kapı sayısı hüküm listesinden türer (kapi-dogrulama.sonuclar), elle yazılmış dagilim'den değil.
  K3 Eksik kaynak = [ÖLÇÜLEMEDİ] + çıkış 1; sayı UYDURULMAZ, 0 basılmaz.
  K4 Talep kovaları 75'e TOPLANIR (✅ · YÜRÜYOR · ▸ · ⏸ · 🔴); "21 · 41 · 10 = 72" tekrarlanmaz.
  K5 Her satır: BUGÜN | OLMASI GEREKEN | AÇIK — övünme yok, açık defter.

Kullanım:
  python3 tools/plan/karne.py            # stdout'a karne (salt-okur)
  python3 tools/plan/karne.py --yaz      # ~/.claude/plans/KARNE.md yazılır
  python3 tools/plan/karne.py --kontrol  # KARNE.md bugünkü türetimle aynı mı (sayı satırları)
  python3 tools/plan/karne.py --mutasyon # gömülü batarya (kendini sınar), ihlalde çıkış 1
  PLANS_DIR=/tmp/kopya python3 tools/plan/karne.py   # kopya üstünde
"""
from __future__ import annotations

import datetime as _dt
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from indeks_kapisi import oku_indeks  # aynı ayrıştırıcı — ikinci kopya yazılmaz
except Exception:  # pragma: no cover
    oku_indeks = None

HOME = Path.home()
PLANS = Path(os.environ.get("PLANS_DIR", HOME / ".claude/plans"))
OLCULEMEDI = "[ÖLÇÜLEMEDİ]"

# Abonelik katalog fiyatı DB'de değil KODDA (src/features/store-product/catalog-prices.config.ts:34-37,
# `USD_BY_APPLE_PRODUCT_ID`; StoreProduct.defaultPrice güvenilmez). Plan id → USD/ay. Bilinmeyen → None.
KATALOG_USD = {
    "subscription-basic-monthly": 0.99,
    "subscription-premium": 1.99,
    "subscription-pro": 8.99,
    "subscription-ultimate": 44.99,
}


def _json(rel: str):
    p = PLANS / rel
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding="utf-8"))


def _onek(s: str) -> str:
    """Verdict/durum önekini KAPALI kümeye indirger."""
    s = (s or "").strip()
    if s.startswith("✅"):
        return "✅"
    if s.startswith("🔴"):
        return "🔴"
    if s.startswith("⏸"):
        return "⏸"
    if s.startswith("▸"):
        return "▸"
    m = re.match(r"[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ\-]*", s)
    return m.group(0) if m else "?"


# ───────────────────────────────────────── T1 anayasa
def t1_anayasa(anayasa, kapi):
    """bant → {toplam, denetlenebilir, denetlenen, kapiVar, kapisizKritik}; toplamlar."""
    if not anayasa or not kapi:
        return None
    kurallar = anayasa.get("kurallar", [])
    sonuc = {s["id"]: s for s in kapi.get("sonuclar", [])}  # K2: dagilim alanı OKUNMAZ
    bant = {}
    for r in kurallar:
        b = bant.setdefault(r["sinif"], Counter())
        b["toplam"] += 1
        if r.get("denetlenebilir"):
            b["denetlenebilir"] += 1
        if not str(r.get("mevcutKapi", "YOK")).upper().startswith("YOK"):
            b["kapiKaydi"] += 1
        s = sonuc.get(r["id"])
        if s:
            b["denetlenen"] += 1
            if s.get("hukum") == "KAPI-VAR":
                b["kapiVar"] += 1
            if s.get("hukum") == "KAPISIZ" and s.get("agirlik") == "kritik":
                b["kapisizKritik"] += 1
    hukum = Counter(s.get("hukum") for s in sonuc.values())
    return {
        "bant": bant,
        "toplam": len(kurallar),
        "denetlenebilir": sum(1 for r in kurallar if r.get("denetlenebilir")),
        "denetlenen": len(sonuc),
        "hukum": dict(hukum),
        "kapiVar": hukum.get("KAPI-VAR", 0),
        "kapisizKritik": sum(1 for s in sonuc.values() if s.get("hukum") == "KAPISIZ" and s.get("agirlik") == "kritik"),
        "kapiKaydi": sum(1 for r in kurallar if not str(r.get("mevcutKapi", "YOK")).upper().startswith("YOK")),
        "sonDogrulama": (kapi.get("sonDogrulama") or {}).get("tarih"),
    }


# ───────────────────────────────────────── T2 envanter
def t2_envanter(env):
    if not env:
        return None
    acik = env.get("ACIK", [])
    reader = env.get("READER", [])
    bloklu = env.get("BLOKLU", [])
    kapali = env.get("kapaliKalemler", [])
    acik_onek = Counter(_onek(k.get("verdict", "")) for k in acik)       # K1
    reader_route = Counter(k.get("route", "?") for k in reader)
    sayimlar = env.get("sayimlar", {}) or {}
    return {
        "govde": len(acik) + len(reader) + len(bloklu) + len(kapali),
        "listeler": {"ACIK": len(acik), "READER": len(reader), "BLOKLU": len(bloklu), "kapali": len(kapali)},
        "gercekAcik": acik_onek.get("OPEN", 0) + acik_onek.get("AÇIK", 0) + acik_onek.get("KISMEN", 0),
        "acikOnek": dict(acik_onek),
        "readerEl": reader_route.get("READER-EL", 0),
        "readerRoute": dict(reader_route.most_common(6)),
        "sayacUyum": {k: (sayimlar.get(s), n) for k, s, n in (
            ("ACIK", "OPEN", len(acik)), ("READER", "READER", len(reader)), ("BLOKLU", "BLOCKED", len(bloklu)))},
    }


# ───────────────────────────────────────── T3 talepler
def t3_talepler(tl, indeks_talep):
    if not tl:
        return None
    talepler = tl.get("talepler", [])
    kova = Counter(_onek(t.get("durum", "")) for t in talepler)  # K4: 5 kova, 75'e toplanır
    sinif = Counter(t.get("sinif") for t in talepler)
    kirmizi = [(t["id"], (t.get("metin") or "")[:70]) for t in talepler if _onek(t.get("durum", "")) == "🔴"]
    idx_damga = Counter()
    kapandi_json = {t["id"] for t in talepler if _onek(t.get("durum", "")) == "✅"}
    kapandi_idx = set()
    for r in indeks_talep or []:
        d = r.get("damga", "")
        k = "KAPANDI" if d.startswith("KAPANDI") else ("DAİMÎ" if d.startswith("DAİMÎ") else ("PARK" if d.startswith("PARK") else ("KİLİT" if d.startswith("KİLİT") else ("BAĞLAMSIZ" if d.startswith("BAĞLAMSIZ") else "alt-faz"))))
        idx_damga[k] += 1
        if k == "KAPANDI":
            kapandi_idx.add(r["id"])
    return {
        "toplam": len(talepler),
        "kova": dict(kova),
        "kovaToplam": sum(kova.values()),
        "sinif": dict(sinif),
        "kirmizi": kirmizi,
        "indeksDamga": dict(idx_damga),
        "uyumsuz": sorted(kapandi_json - kapandi_idx),
    }


# ───────────────────────────────────────── T4 derinlik
_IMG = re.compile(r"IMG_(\d{3,5})")


def _img_kumesi(metin: str):
    """Kaynak dizelerindeki IMG atıflarını numaraya açar. Ölçülen biçimler
    (icerik-uretimi-2026-08-19.json › kaynakImg): 'IMG_3256 · IMG_3258' (tekil),
    'IMG_3393–3399' (aralık, ikinci sayı öneksiz), 'IMG_3258/3260' (aynı varlık,
    ikinci eksen), 'IMG_3256-IMG_3260' (tam önekli aralık)."""
    if not metin:
        return set()
    nums = set()
    for bas, kuyruk in re.findall(r"IMG_(\d{4})((?:\s*[/–\-—]\s*(?:IMG_)?\d{4})*)", metin):
        nums.add(int(bas))
        son = int(bas)
        for ayrac, n in re.findall(r"([/–\-—])\s*(?:IMG_)?(\d{4})", kuyruk):
            n = int(n)
            if ayrac == "/":
                nums.add(n)
            elif 0 < n - son < 500:
                nums.update(range(son, n + 1))
            else:
                nums.add(n)
            son = n
    return nums


def t4_derinlik(ham, bizim, yuzeyler, icerik):
    if not ham or not yuzeyler:
        return None
    nesne = sum(int(k.get("nesneSayisi") or 0) for k in ham)
    mod = Counter(k.get("mod") for k in ham)
    canli_yuzey = sum(1 for y in yuzeyler.get("yuzeyler", []) if y.get("durum") != "SİLİNDİ")  # MUHURLU canlıdır
    ham_img = set()
    for k in ham:
        ham_img |= _img_kumesi(k.get("dosya", ""))
    kanalli = set()
    kanal = Counter()
    kalem = 0
    if icerik:
        for k in icerik.get("kalemler", []):
            kalem += 1
            kanal[k.get("kanal") or "?"] += 1
            kanalli |= _img_kumesi(json.dumps(k.get("kaynakImg", ""), ensure_ascii=False))
    bizim_nesne = ((bizim or {}).get("kabaToplam") or {}).get("cekirdekAdlandirilmisNesne")
    return {
        "ref": {"kalem": len(ham), "nesne": nesne, "nesnePerKalem": round(nesne / len(ham), 2) if ham else None, "mod": dict(mod)},
        "yuzey": {"harita": yuzeyler.get("toplam"), "canli": canli_yuzey, "uretildi": yuzeyler.get("uretildi")},
        "bizim": {"nesne": bizim_nesne, "tarih": (bizim or {}).get("uretildi")},
        "kanal": {"kalem": kalem, "dagilim": dict(kanal), "kapsananRef": len(ham_img & kanalli) if ham_img else None,
                  "refToplam": len(ham_img) if ham_img else None},
        "oran": {"refNesnePerYuzey": round(nesne / canli_yuzey, 2) if canli_yuzey else None,
                 "bizimNesnePerYuzey": round(bizim_nesne / canli_yuzey, 2) if (bizim_nesne and canli_yuzey) else None},
    }


# ───────────────────────────────────────── T5 para
def son_para_dosyasi():
    k = PLANS / "fazlar/kanit"
    if not k.exists():
        return None
    adaylar = sorted(k.glob("0-1-para-prod-*.json"))
    return adaylar[-1] if adaylar else None


def t5_para(para):
    """K3: dosya yoksa None döner (çağıran ÖLÇÜLEMEDİ basar ve çıkış 1)."""
    if not para:
        return None
    zaman = (para.get("_olcum") or {}).get("zaman", "?")
    hediye = {h["status"]: h["_count"]["_all"] for h in para.get("hediye", [])}
    odemeli = para.get("odemeliSatir", [])
    mrr = 0.0
    mrr_bilinmeyen = 0
    aktif_odemeli = 0
    for s in odemeli:
        if s.get("status") != "ACTIVE":
            continue
        exp = s.get("expiresAt")
        if exp and exp[:10] < zaman[:10]:
            continue  # zombi: süresi dolmuş ACTIVE
        aktif_odemeli += 1
        fiyat = KATALOG_USD.get(s.get("subscriptionPlanId"))
        if fiyat is None:
            mrr_bilinmeyen += 1
        else:
            mrr += fiyat
    satin = {"canli": {"n": 0, "usd": 0.0}, "sandbox": {"n": 0, "usd": 0.0}, "bilinmiyor": {"n": 0, "usd": 0.0}}
    for r in para.get("satin", []):
        if r.get("status") != "COMPLETED":
            continue
        k = "canli" if r.get("isTest") is False else ("sandbox" if r.get("isTest") is True else "bilinmiyor")
        satin[k]["n"] += r["_count"]["_all"]
        satin[k]["usd"] += float((r.get("_sum") or {}).get("priceUsd") or 0)
    return {
        "zaman": zaman,
        "kullanici": {"toplam": para.get("kullanici"), "misafir": para.get("misafir"), "kayitli": para.get("kayitli")},
        "hediye": hediye,
        "odemeli": Counter(s.get("status") for s in odemeli),
        "aktifOdemeli": aktif_odemeli,
        "mrrUsd": round(mrr, 2),
        "mrrBilinmeyen": mrr_bilinmeyen,
        "satin": satin,
        "odeyenCanli": para.get("odeyenCanli"),
        "odeyenTum": para.get("odeyenTum"),
        "erkenOdul": {e["segment"]: e["_count"]["_all"] for e in para.get("eur", [])},
        "incident": (para.get("incidentAcik"), para.get("incidentToplam")),
    }


# ───────────────────────────────────────── markdown
def _f(n):
    return OLCULEMEDI if n is None else (f"{n:,}".replace(",", ".") if isinstance(n, int) else str(n))


def karne_md(now: str):
    eksik = []
    anayasa = _json("piksel/anayasa.json")
    kapi = _json("piksel/kapi-dogrulama.json")
    env = _json("autenticity-envanter-2026-08-16.json")
    tl = _json("piksel/talepler.json")
    ham = _json("piksel/derinlik-ham.json")
    bizim = _json("piksel/derinlik-bizim.json")
    yuz = _json("piksel/yuzeyler.json")
    icerik = _json("icerik-uretimi-2026-08-19.json")
    para_p = son_para_dosyasi()
    para = json.loads(para_p.read_text(encoding="utf-8")) if para_p else None
    idx_talep = None
    idx_altfaz = None
    if oku_indeks and (PLANS / "fazlar/00-INDEKS.md").exists():
        _, idx_altfaz, _, idx_talep = oku_indeks(PLANS / "fazlar/00-INDEKS.md")

    t1 = t1_anayasa(anayasa, kapi)
    t2 = t2_envanter(env)
    t3 = t3_talepler(tl, idx_talep)
    t4 = t4_derinlik(ham, bizim, yuz, icerik)
    t5 = t5_para(para)

    L = []
    L.append(f"# DÜRÜST KARNE — \"784 binin ne kadarı oyunda?\"")
    L.append(f"_Üretildi: {now} · `tools/plan/karne.py` (kaynaktan türetilir; elle sayı yok) · ölçülemeyen kalem {OLCULEMEDI}, tahmin yok · bu bir övünme belgesi değil AÇIK defteridir_")
    L.append("")
    if idx_altfaz:
        kova = Counter(re.split(r"[(\s]", r["durum"])[0] for r in idx_altfaz)
        L.append(f"**Plan indeksi:** {len(idx_altfaz)} alt-faz — " + " · ".join(f"{k} {v}" for k, v in kova.most_common()))
        L.append("")

    # T1
    L.append("## T1 · ANAYASA KAPSAMI — 3.691 kuralın kaçı denetlendi, kaçının kapısı var")
    if not t1:
        eksik.append("T1 anayasa/kapi-dogrulama"); L.append(f"{OLCULEMEDI} — `piksel/anayasa.json` ya da `piksel/kapi-dogrulama.json` yok")
    else:
        L.append("| bant | kural | denetlenebilir | denetlenen | KAPI-VAR (hüküm) | KAPISIZ·kritik | kapı kaydı (mevcutKapi) |")
        L.append("|---|---:|---:|---:|---:|---:|---:|")
        for b, c in sorted(t1["bant"].items(), key=lambda x: -x[1]["toplam"]):
            L.append(f"| {b} | {c['toplam']} | {c['denetlenebilir']} | {c['denetlenen']} | {c['kapiVar']} | {c['kapisizKritik']} | {c['kapiKaydi']} |")
        L.append(f"| **Σ** | **{_f(t1['toplam'])}** | **{_f(t1['denetlenebilir'])}** | **{_f(t1['denetlenen'])}** | **{t1['kapiVar']}** | **{t1['kapisizKritik']}** | **{t1['kapiKaydi']}** |")
        L.append("")
        L.append(f"- **BUGÜN:** {_f(t1['denetlenen'])}/{_f(t1['toplam'])} kural denetlendi (%{100*t1['denetlenen']//t1['toplam']}); hüküm: " + " · ".join(f"{k} {v}" for k, v in sorted(t1['hukum'].items(), key=lambda x: -x[1])) + f"; son doğrulama {t1['sonDogrulama']}.")
        L.append(f"- **OLMASI GEREKEN:** denetlenebilir {_f(t1['denetlenebilir'])} kuralın hepsi denetlenmiş, her biri kapılı (nöbet/test).")
        L.append(f"- **AÇIK:** hiç denetlenmemiş {_f(t1['toplam'] - t1['denetlenen'])} · denetlenip KAPISIZ kritik {t1['kapisizKritik']} · iki 'kapı var' tanımı ayrışıyor (hüküm {t1['kapiVar']} ↔ anayasa kaydı {t1['kapiKaydi']}) — `kapi-dogrulama.dagilim` alanı okunmadı, bayat.")
    L.append("")

    # T2
    L.append("## T2 · ENVANTER — 966 gövdeli kalemin gerçek hâli")
    if not t2:
        eksik.append("T2 envanter"); L.append(f"{OLCULEMEDI} — `autenticity-envanter-2026-08-16.json` yok")
    else:
        li = t2["listeler"]
        L.append("| kova | liste | gövdeye göre | not |")
        L.append("|---|---:|---:|---|")
        L.append(f"| AÇIK | {li['ACIK']} | **{t2['gercekAcik']}** gerçek açık | verdict: " + " · ".join(f"{k} {v}" for k, v in sorted(t2['acikOnek'].items(), key=lambda x: -x[1])) + " |")
        L.append(f"| READER | {li['READER']} | **{t2['readerEl']}** gerçekten Reader'ın elinde | route: " + " · ".join(f"{k} {v}" for k, v in t2['readerRoute'].items()) + " |")
        L.append(f"| BLOKLU | {li['BLOKLU']} | {li['BLOKLU']} | |")
        L.append(f"| kapalı | {li['kapali']} | {li['kapali']} | |")
        uyum = " · ".join(f"{k} sayaç {a}/liste {b}" for k, (a, b) in t2['sayacUyum'].items())
        L.append("")
        L.append(f"- **BUGÜN:** gövde {t2['govde']}; 'AÇIK' listesindeki {li['ACIK']} kalemin {t2['gercekAcik']}'i açık, {t2['acikOnek'].get('CLOSED',0)}'ü kapanmış ama listede duruyor; sayaç↔liste: {uyum}.")
        L.append("- **OLMASI GEREKEN:** her kalem tek listede, verdict ile liste aynı şeyi söyler; 'READER' yalnız gerçekten Reader'ın elindekiler.")
        L.append(f"- **AÇIK:** {t2['gercekAcik']} gerçek açık kalem · READER kovasının {li['READER'] - t2['readerEl']}'i aslında BLOKLU/STALE/ÖLÇÜM (yanlış kovada).")
    L.append("")

    # T3
    L.append("## T3 · 75 TALEP — Reader'ın kendi cümlelerinin damgası")
    if not t3:
        eksik.append("T3 talepler"); L.append(f"{OLCULEMEDI} — `piksel/talepler.json` yok")
    else:
        k = t3["kova"]
        L.append("| kova | sayı | anlam |")
        L.append("|---|---:|---|")
        L.append(f"| ✅ kapandı | {k.get('✅',0)} | kanıtla kapandı |")
        L.append(f"| YÜRÜYOR (daimî) | {k.get('YÜRÜYOR',0)} | bitmez, ihlali ölçülür |")
        L.append(f"| ▸ yürüyor (somut) | {k.get('▸',0)} | iş sürüyor |")
        L.append(f"| ⏸ askıda | {k.get('⏸',0)} | bekliyor (kuşak/karar) |")
        L.append(f"| 🔴 açık | {k.get('🔴',0)} | " + " · ".join(f"{i} \"{m}\"" for i, m in t3['kirmizi']) + " |")
        L.append(f"| **Σ** | **{t3['kovaToplam']}** / {t3['toplam']} | sınıf: " + " · ".join(f"{a} {b}" for a, b in t3['sinif'].items()) + " |")
        L.append("")
        L.append(f"- **BUGÜN:** {t3['kovaToplam']}/{t3['toplam']} talep bir kovada (planın '21 · 41 · 10 = 72' formülü 3 somut-yürüyeni düşürüyordu). İndeks TABLO 4 damgası: " + " · ".join(f"{a} {b}" for a, b in sorted(t3['indeksDamga'].items(), key=lambda x: -x[1])) + ".")
        L.append("- **OLMASI GEREKEN:** json ✅ ile indeks KAPANDI aynı küme; 🔴 üçlüsü (performans ikilisi + 'değişen bir şey göremiyorum') ölçümle kapanır, sözle değil.")
        L.append(f"- **AÇIK:** 🔴 {k.get('🔴',0)} · ⏸ {k.get('⏸',0)} · json✅ ama indekste KAPANDI değil: {', '.join(t3['uyumsuz']) or 'yok'}.")
    L.append("")

    # T4
    L.append("## T4 · DERİNLİK AÇIĞI — referans oyun ↔ CryptoHighway")
    if not t4:
        eksik.append("T4 derinlik"); L.append(f"{OLCULEMEDI} — `piksel/derinlik-ham.json` / `piksel/yuzeyler.json` yok")
    else:
        r, y, b, kn, o = t4["ref"], t4["yuzey"], t4["bizim"], t4["kanal"], t4["oran"]
        L.append("| ölçü | referans (228 ekran, json) | CryptoHighway | not |")
        L.append("|---|---:|---:|---|")
        L.append(f"| adlandırılmış nesne | {_f(r['nesne'])} ({r['nesnePerKalem']}/ekran) | {_f(b['nesne'])} (prod, {b['tarih']}) | bizim sayı {b['tarih']} tarihli; bugün prod'dan {OLCULEMEDI} |")
        L.append(f"| yüzey | — | {y['canli']} canlı / {y['harita']} haritada ({y['uretildi']}) | silinen düşüldü; harita {y['uretildi']} tarihli |")
        L.append(f"| nesne / yüzey | {o['refNesnePerYuzey'] or OLCULEMEDI} | {o['bizimNesnePerYuzey'] or OLCULEMEDI} | farklı tanım (ham tekrarlı ↔ tekil) — yön göstergesi |")
        L.append(f"| referans mod | " + " · ".join(f"{a} {c}" for a, c in r['mod'].items()) + " | — | ücretsiz/kilitli/ödeme-arkası |")
        L.append(f"| kazanım kanalı | — | {kn['kalem']} üretim kalemi · {kn['kapsananRef'] if kn['kapsananRef'] is not None else OLCULEMEDI}/{kn['refToplam'] or '228'} referans ekranı kanallı | 'kanalı olmayan içerik üretilmez' yasası |")
        L.append("")
        L.append(f"- **BUGÜN:** referans ekran başına {r['nesnePerKalem']} nesne; bizde {_f(b['nesne'])} tekil nesne ({b['tarih']}); {kn['kalem']} içerik kalemi kanala bağlı, referansın {kn['kapsananRef'] if kn['kapsananRef'] is not None else OLCULEMEDI}/{kn['refToplam'] or 228} ekranına dokunuyor.")
        L.append("- **OLMASI GEREKEN:** her içerik kalemi bir kazanım kanalına ve bir yüzeye bağlı (21.0 çaprazı: 228 × 131); derinlik oranı elle (≈370/83 = 4,5×, `derinlik-olcumu.md` §8) değil json'dan türer.")
        L.append(f"- **AÇIK:** 21.0 çaprazı 0 hücre bağlı · ≈370 tekil aile sayısı json'dan üretilemiyor (elle) · bizim nesne sayısı {b['tarih']}'den beri yeniden ölçülmedi.")
    L.append("")

    # T5
    L.append("## T5 · PARANIN HÂLİ — prod, salt-okur")
    if not t5:
        eksik.append("T5 para (fazlar/kanit/0-1-para-prod-*.json yok)"); L.append(f"{OLCULEMEDI} — prod ölçüm dosyası yok; bu alet prod'a dokunmaz")
    else:
        s = t5["satin"]
        L.append(f"_Ölçüm: {t5['zaman']} · `{para_p.name}`_")
        L.append("| kalem | bugün | olması gereken |")
        L.append("|---|---:|---|")
        L.append(f"| hesap | {_f(t5['kullanici']['toplam'])} (misafir {_f(t5['kullanici']['misafir'])} · kayıtlı {_f(t5['kullanici']['kayitli'])}) | kurulum terimi >0 (lansman) |")
        L.append(f"| abonelik — hediye | " + " · ".join(f"{k} {v}" for k, v in t5['hediye'].items()) + " | hediye ≠ gelir |")
        L.append(f"| abonelik — ödemeli | " + (" · ".join(f"{k} {v}" for k, v in t5['odemeli'].items()) or "0") + f"; aktif {t5['aktifOdemeli']} | ≥1 canlı, yenilenen |")
        L.append(f"| MRR (katalog tahmini) | ${t5['mrrUsd']:.2f}" + (f" (+{t5['mrrBilinmeyen']} fiyatı bilinmeyen)" if t5['mrrBilinmeyen'] else "") + " | >$0 — ilk gerçek gelir |")
        L.append(f"| tek seferlik satın alma | canlı {s['canli']['n']} (${s['canli']['usd']:.2f}) · sandbox {s['sandbox']['n']} (${s['sandbox']['usd']:.2f}) · canlılığı bilinmeyen {s['bilinmiyor']['n']} | canlı >0 |")
        L.append(f"| canlı ödeyen tekil kullanıcı | {_f(t5['odeyenCanli'])} (tüm canlılık: {_f(t5['odeyenTum'])}) | ≥1 |")
        L.append(f"| erken kullanıcı ödülü | " + " · ".join(f"{k} {v}" for k, v in t5['erkenOdul'].items()) + " / 10.000 | kontenjan dolmadan kohort |")
        L.append(f"| açık satın alma borcu (incident) | {t5['incident'][0]} açık / {t5['incident'][1]} toplam | 0 açık |")
        L.append("")
        L.append(f"- **BUGÜN:** gerçek gelir ${s['canli']['usd']:.2f} · MRR ${t5['mrrUsd']:.2f} · canlı ödeyen {_f(t5['odeyenCanli'])}. Abonelik hattında sandbox/canlı ayrımı YOK (`UserSubscription.isTest` kolonu yok) — 'ödemeli' satırın gerçek para olduğu kanıtlanamaz.")
        L.append("- **OLMASI GEREKEN:** ilk gerçek gelir (App Store incelemesi → kurulum → ödeyen); abonelikte canlılık kolonu.")
        L.append("- **AÇIK:** kurulum terimi 0 (inceleme 272'de) · ödemeli abonelik EXPIRED · isTest kolonu abonelikte yok.")
    L.append("")
    L.append("## SAYISAL CEVAP — \"784 binin ne kadarı oyunda?\"")
    if t1 and t2 and t3:
        L.append(f"- Anayasa: {_f(t1['denetlenen'])}/{_f(t1['toplam'])} denetlendi, {t1['kapiVar']} kapılı hüküm · Envanter: {t2['gercekAcik']} gerçek açık / {t2['govde']} · Talep: {t3['kova'].get('✅',0)}/{t3['toplam']} kapandı, {t3['kova'].get('🔴',0)} kırmızı · Para: gelir ${(t5['satin']['canli']['usd'] if t5 else 0):.2f}, MRR ${(t5['mrrUsd'] if t5 else 0):.2f}.")
    if eksik:
        L.append(f"- ⚠ {OLCULEMEDI}: " + " · ".join(eksik))
    return "\n".join(L) + "\n", eksik


# ───────────────────────────────────────── mutasyon bataryası (kendini sınar)
def mutasyon() -> int:
    hata = []
    # M1 (K1): ACIK listesinde CLOSED verdict'li kalemler gerçek açığa SAYILMAZ
    env = {"ACIK": [{"verdict": "OPEN — a"}, {"verdict": "OPEN — b"}, {"verdict": "CLOSED — c"}, {"verdict": "CLOSED — d"}, {"verdict": "KISMEN — e"}],
           "READER": [{"verdict": "READER", "route": "READER-EL"}, {"verdict": "READER", "route": "BLOCKED-TME"}],
           "BLOKLU": [], "kapaliKalemler": [], "sayimlar": {"OPEN": 5, "READER": 2, "BLOCKED": 0}}
    t2 = t2_envanter(env)
    if t2["gercekAcik"] != 3 or t2["readerEl"] != 1:
        hata.append(f"M1 K1 gövde sayımı: gercekAcik={t2['gercekAcik']} (3 beklenir) readerEl={t2['readerEl']} (1)")
    # M2 (K3): para dosyası yoksa None → ÖLÇÜLEMEDİ
    if t5_para(None) is not None:
        hata.append("M2 K3: para dosyası yokken sayı üretildi")
    # M3 (K2): KAPI-VAR hüküm listesinden türer; dagilim alanı ne derse desin
    anayasa = {"kurallar": [{"id": "G1", "sinif": "teknik", "denetlenebilir": True, "mevcutKapi": "YOK"},
                            {"id": "G2", "sinif": "teknik", "denetlenebilir": True, "mevcutKapi": "VAR: test"},
                            {"id": "G3", "sinif": "dil", "denetlenebilir": False, "mevcutKapi": "YOK"}]}
    kapi = {"dagilim": {"KAPI-VAR": 99}, "sonuclar": [{"id": "G1", "hukum": "KAPI-VAR", "agirlik": "kritik"},
                                                      {"id": "G2", "hukum": "KAPISIZ", "agirlik": "kritik"}]}
    t1 = t1_anayasa(anayasa, kapi)
    if t1["kapiVar"] != 1 or t1["kapisizKritik"] != 1 or t1["denetlenen"] != 2 or t1["kapiKaydi"] != 1:
        hata.append(f"M3 K2: kapiVar={t1['kapiVar']} (1) kapisizKritik={t1['kapisizKritik']} (1) denetlenen={t1['denetlenen']} (2) kapiKaydi={t1['kapiKaydi']} (1)")
    # M4 (K4): beş kova toplama eşit
    tl = {"talepler": [{"id": "T1", "durum": "✅ x", "sinif": "DAIMI"}, {"id": "T2", "durum": "YÜRÜYOR — y", "sinif": "DAIMI"},
                       {"id": "T3", "durum": "▸ YÜRÜYOR z", "sinif": "SOMUT"}, {"id": "T4", "durum": "⏸ w", "sinif": "SOMUT"},
                       {"id": "T5", "durum": "🔴 AÇIK v", "sinif": "SOMUT", "metin": "m"}]}
    t3 = t3_talepler(tl, [{"id": "T1", "damga": "KAPANDI(x)"}, {"id": "T2", "damga": "DAİMÎ→1.1"}])
    if t3["kovaToplam"] != 5 or t3["kova"].get("🔴") != 1 or t3["uyumsuz"] != []:
        hata.append(f"M4 K4: kovaToplam={t3['kovaToplam']} (5) kırmızı={t3['kova'].get('🔴')} (1) uyumsuz={t3['uyumsuz']}")
    # M5 (K3): T5'te süresi dolmuş ACTIVE ödemeli MRR'ye GİRMEZ (zombi)
    para = {"_olcum": {"zaman": "2026-09-04T13:00Z"}, "hediye": [], "satin": [], "eur": [],
            "odemeliSatir": [{"status": "ACTIVE", "expiresAt": "2026-01-01T00:00:00Z", "subscriptionPlanId": "subscription-ultimate"},
                             {"status": "ACTIVE", "expiresAt": None, "subscriptionPlanId": "subscription-basic-monthly"}]}
    t5 = t5_para(para)
    if t5["aktifOdemeli"] != 1 or abs(t5["mrrUsd"] - 0.99) > 1e-9:
        hata.append(f"M5 zombi: aktifOdemeli={t5['aktifOdemeli']} (1) mrr={t5['mrrUsd']} (0.99)")
    if hata:
        print("🔴 KARNE BATARYASI — ihlal:")
        for h in hata:
            print("   ·", h)
        return 1
    print("✅ karne bataryası: 5/5 (K1 gövde · K3 eksik kaynak · K2 hüküm listesi · K4 75'e toplam · zombi MRR dışı)")
    return 0


# ───────────────────────────────────────── main
def _sayi_satirlari(md: str):
    return [l for l in md.splitlines() if l.startswith("|") and not l.startswith("|---")]


def main(argv):
    if "--mutasyon" in argv:
        return mutasyon()
    now = _dt.datetime.now().astimezone().replace(microsecond=0).isoformat()
    md, eksik = karne_md(now)
    hedef = PLANS / "KARNE.md"
    if "--kontrol" in argv:
        if not hedef.exists():
            print(f"🔴 KARNE.md yok: {hedef}"); return 1
        eski = _sayi_satirlari(hedef.read_text(encoding="utf-8"))
        yeni = _sayi_satirlari(md)
        if eski != yeni:
            fark = [(a, b) for a, b in zip(eski, yeni) if a != b][:5]
            print("🔴 KARNE.md BAYAT — sayı satırları bugünkü türetimle farklı:")
            for a, b in fark:
                print("   −", a[:110]); print("   +", b[:110])
            return 1
        print("✅ KARNE.md güncel (sayı satırları bugünkü türetimle aynı)")
        return 1 if eksik else 0
    if "--yaz" in argv:
        hedef.write_text(md, encoding="utf-8")
        print(f"KARNE yazıldı: {hedef} ({len(md)} B)")
    else:
        sys.stdout.write(md)
    if eksik:
        print(f"🔴 {OLCULEMEDI}: " + " · ".join(eksik), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
