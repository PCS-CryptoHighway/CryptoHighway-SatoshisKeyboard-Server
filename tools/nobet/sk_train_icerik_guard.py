#!/usr/bin/env python3
"""
SK TRAIN İÇERİK NÖBETİ — ders deposu: şema · EN/TR · sığma · kaynak izi · telif · yayın kapısı
══════════════════════════════════════════════════════════════════════════════
(TS-0, 2026-10-02 · TRAIN-MIMARI-NOTU §3.5 · §7)

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
Train dersleri Server'da doğar (`src/content/sk/train/`), üç istemci uçtan
okur. Bir dersin TR'si eksik, başlığı ekrana sığmıyor, sabitinin kaynağı yok
ya da telif ölçülmeden `yayinda` ise bunu ekranda değil burada görmek gerekir.
Yükleyici (`icerik.yukleyici.ts`) şemayı ve yayın kapısını sunarken de
denetler; bu nöbet içeriği push'tan ÖNCE durdurur.

═══ ALTI YASA ════════════════════════════════════════════════════════════════
  T1 ŞEMA — `index.json` ve her `dersler/<id>.json`, `sema.json`a uyar
     (sema.json Zod'dan ÜRETİLİR: `train.schema.ts` → `trainSemaJson()`;
     bayatlığı `tests/sk/sk-train-sozlesme.test.ts` ölçer). Dosya adı = kimlik
     küçük harf; kimlik tekil; manifest bağları tutar (yol → ders, kapanış
     yolun içinde, ders iki yolda değil, ustalık ön koşulu bir yol). Katı
     şema: manifestte elle sayaç, soruda cevap anahtarı açılamaz.
  T2 EN/TR — her rol alanı iki dilde, aynı iskelet (dizi uzunluğu, anahtar
     kümesi); `{{yer tutucu}}` kümesi ve sayılar (ayırıcı atılarak: 0.1 = 0,1)
     eşit; TR, EN'in aynısı olamaz (`enKalir` listesi hariç); korunmuş ad
     (`sk_tr_parite_guard.KORUNAN`, tek kaynak) TR'de aynen geçer.
  T3 SIĞMA — rol başına karakter üst sınırı (EN ve TR ayrı ölçülür) + TR/EN
     ≤ 1,30 (EN ≥ 12 karakter; `sk_tr_parite_guard` P3 kuralı — Train sıfırdan
     başladığı için MANDALSIZ, taban 0).
  T4 KAYNAK İZİ — her ders sabitinin kodu `kaynak-izi/kayit.json`da var.
  T5 TELİF — `telif` alanı her derste (null = ölçülmedi, TT tek koşu).
  T6 YAYIN KAPISI — `durum: yayinda` ⇒ telif ölçülmüş, `bayrakli` = 0,
     `adIsabeti` = 0 ve `durumTr: onayli` (yazan onaylamaz; M5 TR hattı).

═══ SIĞMA BÜTÇESİ — ÖLÇÜM (2026-10-02, sayı uydurulmadı) ═════════════════════
M0 taslağı `M0/m0/ch-sk-m0.html` › TRAIN · LESSONS · PATHS ekranları, başsız
Chrome, ekran 393 × 852 pt, rol fontuyla (roles.css: etiket 10 px .22em büyük
harf · satır 12 px). Her rolün TEK SATIRA sığan EN UZUN metni:
  etiket  32  "TODAY’S LESSON · STATISTICS 1/18" (10 px, 343 pt içinde tek satır;
              43–44 karakterlik iki etiket rol fontuna sığmayıp 9,2 px'e küçüldü)
  baslik  34  "Revenge trading and the Still Hand" (ders listesi, 12 px, 292 pt;
              43 karakterlik "Standard deviation — volatility is a number"
              hem kartta 14 px kalın hem listede İKİ satıra kırıldı)
  vaat    44  "9 min · quiz at the end · +25 gold on a pass" (12 px, 343 pt)
  satir   49  "› What it is: the average distance from the mean." (12 px, 343 pt)
TR sınırı EN ile AYNI sayı: M0 fontu eş genişliklidir ("SF Mono" →
ui-monospace/Menlo) — aynı rol fontunda her glif aynı genişlik, TR harfleri
dahil (ölçüldü: 12 px'te M · i · İ · Ş · ğ · ı · ü · ç · ö · — hepsi 7,225 pt).
Gerçek sığmayı iOS karesi ayrıca ölçer (iki katman, §3.5).

⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: `train/index.json`, `train/sema.json` ya da kaynak izi
  kaydı yoksa nöbet 2 döner. Ders 0 iken nöbet yeşildir ve bunu SÖYLER
  (TS-3 dersleri yazar); kuralların kör olmadığını jest mutasyonu ölçer.

Koşum:  python3 tools/nobet/sk_train_icerik_guard.py [--kok <depo kökü>]
Mutasyon sınavı: tests/sk/sk-train-sozlesme.test.ts › "N · nöbet"
"""
from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
if "--kok" in sys.argv:
    KOK = Path(sys.argv[sys.argv.index("--kok") + 1]).resolve()
EV = KOK / "src/content/sk/train"
KAYIT = KOK / "src/content/sk/kaynak-izi/kayit.json"

# Rol başına karakter üst sınırı (yukarıdaki ölçüm; EN = TR, eş genişlikli font).
BUTCE = {"etiket": 32, "baslik": 34, "vaat": 44, "satir": 49}
UZUNLUK_ORANI = 1.30  # sk_tr_parite_guard P3
ORAN_ALT_SINIR = 12   # P3: daha kısa EN dizede oran ölçülmez

YER = re.compile(r"\{\{\s*([A-Za-z0-9_]+)\s*\}\}")
SAYI = re.compile(r"\d+(?:[.,]\d+)*")


def korunan_adlar() -> list[str]:
    """`sk_tr_parite_guard.KORUNAN` — korunmuş adların tek kaynağı."""
    yol = Path(__file__).resolve().parent / "sk_tr_parite_guard.py"
    spec = importlib.util.spec_from_file_location("sk_tr_parite_guard", yol)
    if spec is None or spec.loader is None:
        raise RuntimeError("sk_tr_parite_guard yüklenemedi")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return list(mod.KORUNAN)


# ─── JSON Schema alt kümesi (trainSemaJson'un ürettiği anahtarlar) ──────────

def _desen(p: str) -> re.Pattern[str]:
    # JS `$` yalnız dize sonunda eşleşir; Python `$` sondaki \n'den önce de → `\Z`.
    if p.endswith("$") and not p.endswith("\\$"):
        p = p[:-1] + r"\Z"
    return re.compile(p)


def _tip(v: object, t: str) -> bool:
    if t == "string":
        return isinstance(v, str)
    if t == "boolean":
        return isinstance(v, bool)
    if t == "null":
        return v is None
    if t == "object":
        return isinstance(v, dict)
    if t == "array":
        return isinstance(v, list)
    if isinstance(v, bool):
        return False
    if t == "integer":
        return isinstance(v, int) or (isinstance(v, float) and v.is_integer())
    if t == "number":
        return isinstance(v, (int, float))
    raise ValueError(f"bilinmeyen tür {t}")


def dogrula(v: object, s: dict, yol: str, hata: list[str], rol: list[tuple[str, str, str]]) -> None:
    """`hata`ya ihlal, `rol`e (yol, rol, metin) ekler. Yalnız sema.json'un kullandığı anahtarlar."""
    bilinen = {"type", "properties", "required", "additionalProperties", "propertyNames", "items", "minItems",
               "maxItems", "minLength", "maxLength", "pattern", "enum", "const", "anyOf", "oneOf", "minimum",
               "maximum", "x-rol", "description"}
    fazla = set(s) - bilinen
    if fazla:
        raise ValueError(f"sema.json'da desteklenmeyen anahtar: {sorted(fazla)}")
    for anah in ("anyOf", "oneOf"):
        if anah in s:
            denemeler = []
            for dal in s[anah]:
                h: list[str] = []
                r: list[tuple[str, str, str]] = []
                dogrula(v, dal, yol, h, r)
                denemeler.append((h, r))
            uyan = [d for d in denemeler if not d[0]]
            if anah == "oneOf" and len(uyan) > 1:
                hata.append(f"{yol}: birden çok seçeneğe uyuyor")
            if uyan:
                rol.extend(uyan[0][1])
            else:
                en_az = min(denemeler, key=lambda d: len(d[0]))[0]
                hata.append(f"{yol}: hiçbir seçeneğe uymuyor — " + "; ".join(en_az[:2]))
            return
    if "const" in s and v != s["const"]:
        hata.append(f"{yol}: {s['const']!r} olmalı")
        return
    if "type" in s and not _tip(v, s["type"]):
        hata.append(f"{yol}: {s['type']} olmalı ({type(v).__name__})")
        return
    if "enum" in s and v not in s["enum"]:
        hata.append(f"{yol}: {v!r} izinli değil {s['enum']}")
    if isinstance(v, str):
        if "minLength" in s and len(v) < s["minLength"]:
            hata.append(f"{yol}: boş/kısa")
        if "maxLength" in s and len(v) > s["maxLength"]:
            hata.append(f"{yol}: uzun")
        if "pattern" in s and not _desen(s["pattern"]).search(v):
            hata.append(f"{yol}: biçim /{s['pattern']}/ değil: {v[:40]!r}")
        if "x-rol" in s:
            rol.append((yol, s["x-rol"], v))
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        if "minimum" in s and v < s["minimum"]:
            hata.append(f"{yol}: < {s['minimum']}")
        if "maximum" in s and v > s["maximum"]:
            hata.append(f"{yol}: > {s['maximum']}")
    if isinstance(v, list):
        if "minItems" in s and len(v) < s["minItems"]:
            hata.append(f"{yol}: en az {s['minItems']} öğe")
        if "maxItems" in s and len(v) > s["maxItems"]:
            hata.append(f"{yol}: en çok {s['maxItems']} öğe")
        for i, o in enumerate(v):
            dogrula(o, s.get("items", {}), f"{yol}.{i}", hata, rol)
    if isinstance(v, dict):
        ozellik = s.get("properties", {})
        for k in s.get("required", []):
            if k not in v:
                hata.append(f"{yol}.{k}: eksik")
        for k, o in v.items():
            if k in ozellik:
                dogrula(o, ozellik[k], f"{yol}.{k}", hata, rol)
                continue
            if "propertyNames" in s:
                dogrula(k, s["propertyNames"], f"{yol}[{k}]", hata, [])
            ek = s.get("additionalProperties", True)
            if ek is False:
                hata.append(f"{yol}.{k}: tanımsız alan (katı şema)")
            elif isinstance(ek, dict):
                dogrula(o, ek, f"{yol}.{k}", hata, rol)


# ─── Kurallar ───────────────────────────────────────────────────────────────

def dil_anahtari(yol: str) -> tuple[str, str] | None:
    """`P01.metin.en.baslik` → ('P01.metin.*.baslik', 'en')."""
    parca = yol.split(".")
    for i in range(len(parca) - 1, -1, -1):
        if parca[i] in ("en", "tr"):
            return ".".join(parca[:i] + ["*"] + parca[i + 1:]), parca[i]
    return None


def sayilar(s: str) -> list[str]:
    return sorted(re.sub(r"[.,]", "", x) for x in SAYI.findall(s))


def harfli(s: str, korunan: list[str]) -> bool:
    for ad in korunan:
        s = s.replace(ad, "")
    return re.search(r"[A-Za-zÇĞİÖŞÜçğıöşü]", s) is not None


def en_tr_ve_sigma(on: str, rol: list[tuple[str, str, str]], en_kalir: set[str], korunan: list[str], ihlal: list[str]) -> int:
    gruplar: dict[str, dict[str, tuple[str, str]]] = {}
    for yol, r, metin in rol:
        da = dil_anahtari(yol)
        if da is None:
            ihlal.append(f"T2 EN/TR: {yol} dil dalı yok")
            continue
        gruplar.setdefault(da[0], {})[da[1]] = (r, metin)
        # T3 mutlak bütçe (her dil ayrı)
        if len(metin) > BUTCE[r]:
            ihlal.append(f"T3 SIĞMA: {yol} [{r}] {len(metin)} > {BUTCE[r]} karakter: “{metin[:50]}”")
    for anahtar, diller in gruplar.items():
        if set(diller) != {"en", "tr"}:
            eksik = {"en", "tr"} - set(diller)
            ihlal.append(f"T2 EN/TR: {anahtar} → {', '.join(sorted(eksik))} yok (iskelet ayrı)")
            continue
        en, tr = diller["en"][1], diller["tr"][1]
        if set(YER.findall(en)) != set(YER.findall(tr)):
            ihlal.append(f"T2 EN/TR: {anahtar} yer tutucu farklı")
        if sayilar(en) != sayilar(tr):
            ihlal.append(f"T2 EN/TR: {anahtar} sayı farklı ({sayilar(en)} ≠ {sayilar(tr)})")
        goreli = anahtar[len(on) + 1:] if anahtar.startswith(on + ".") else anahtar
        if en == tr and goreli not in en_kalir and harfli(en, korunan):
            ihlal.append(f"T2 EN/TR: {anahtar} TR çevrilmemiş (EN ile aynı; bilerekse `enKalir`a yaz)")
        for ad in korunan:
            if re.search(rf"(?<![\w']){re.escape(ad)}(?:'s)?(?![\w'])", en) and ad not in tr and ad.lower() not in tr.lower():
                ihlal.append(f"T2 ÖZEL AD: {anahtar} → `{ad}` TR'de yok")
        if len(en) >= ORAN_ALT_SINIR and len(tr) / len(en) > UZUNLUK_ORANI:
            ihlal.append(f"T3 SIĞMA: {anahtar} TR/EN ×{len(tr) / len(en):.2f} > {UZUNLUK_ORANI:.2f}")
    return len(gruplar)


def main() -> int:
    sema_yolu, manifest_yolu = EV / "sema.json", EV / "index.json"
    for y in (sema_yolu, manifest_yolu, KAYIT):
        if not y.exists():
            print(f"⚠️  ÖLÇÜLEMEDİ — {y.relative_to(KOK) if y.is_relative_to(KOK) else y} yok. Temiz DEĞİL.")
            return 2
    try:
        sema = json.loads(sema_yolu.read_text(encoding="utf-8"))["$defs"]
        manifest = json.loads(manifest_yolu.read_text(encoding="utf-8"))
        kodlar = {k["kod"] for k in json.loads(KAYIT.read_text(encoding="utf-8"))["kayitlar"]}
    except (OSError, json.JSONDecodeError, KeyError) as h:
        print(f"⚠️  ÖLÇÜLEMEDİ — şema/manifest/kayıt okunamadı ({h.__class__.__name__}: {h}). Temiz DEĞİL.")
        return 2
    if not kodlar:
        print("⚠️  ÖLÇÜLEMEDİ — kaynak izi kaydı boş. Temiz DEĞİL.")
        return 2
    korunan = korunan_adlar()

    ihlal: list[str] = []
    rol_alani = 0

    # T1 manifest
    h: list[str] = []
    r: list[tuple[str, str, str]] = []
    dogrula(manifest, sema["manifest"], "index", h, r)
    ihlal += [f"T1 ŞEMA: {x}" for x in h]
    if not h:
        rol_alani += en_tr_ve_sigma("index", r, set(), korunan, ihlal)

    # T1 dersler
    dersler: dict[str, dict] = {}
    klasor = EV / "dersler"
    dosyalar = sorted(p for p in klasor.iterdir() if not p.name.startswith(".")) if klasor.is_dir() else []
    for p in dosyalar:
        if p.suffix != ".json":
            ihlal.append(f"T1 ŞEMA: dersler/{p.name} .json değil")
            continue
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as e:
            ihlal.append(f"T1 ŞEMA: dersler/{p.name} okunamadı ({e.__class__.__name__})")
            continue
        h, r = [], []
        on = str(d.get("id", p.stem)) if isinstance(d, dict) else p.stem
        dogrula(d, sema["ders"], on, h, r)
        ihlal += [f"T1 ŞEMA: dersler/{p.name} › {x}" for x in h]
        if h:
            continue
        if p.name != f"{d['id'].lower()}.json":
            ihlal.append(f"T1 ŞEMA: dersler/{p.name} → dosya adı {d['id'].lower()}.json olmalı")
        if d["id"] in dersler:
            ihlal.append(f"T1 ŞEMA: {d['id']} kimliği tekrar")
        dersler[d["id"]] = d
        rol_alani += en_tr_ve_sigma(on, r, set(d.get("enKalir", [])), korunan, ihlal)
        # T4
        for ad, s in d["sabitler"].items():
            if s["kaynakIzi"] not in kodlar:
                ihlal.append(f"T4 KAYNAK İZİ: {d['id']}.sabitler.{ad} → {s['kaynakIzi']} kayıtta yok")
        # T6 (T5'in alanı şema zorunluluğu)
        if d["durum"] == "yayinda":
            t = d["telif"]
            if t["olcumTarihi"] is None or t["skor"] is None:
                ihlal.append(f"T6 YAYIN: {d['id']} yayinda ama telif ölçülmedi")
            if t["bayrakli"] != 0:
                ihlal.append(f"T6 YAYIN: {d['id']} yayinda ama telif.bayrakli = {t['bayrakli']}")
            if t["adIsabeti"] != 0:
                ihlal.append(f"T6 YAYIN: {d['id']} yayinda ama telif.adIsabeti = {t['adIsabeti']}")
            if d["durumTr"] != "onayli":
                ihlal.append(f"T6 YAYIN: {d['id']} yayinda ama TR onaylı değil ({d['durumTr']})")

    # T1 manifest bağları
    yollar = manifest.get("yollar", []) if isinstance(manifest, dict) else []
    ustalik = manifest.get("ustalik", {}) if isinstance(manifest, dict) else {}
    yolu: dict[str, str] = {}
    gorulen_yol: set[str] = set()
    gorulen_sira: set[int] = set()
    for y in yollar if all(isinstance(y, dict) for y in yollar) else []:
        yid = y.get("id")
        if yid in gorulen_yol:
            ihlal.append(f"T1 MANİFEST: yol tekrar ({yid})")
        if y.get("sira") in gorulen_sira:
            ihlal.append(f"T1 MANİFEST: yol sırası tekrar ({yid})")
        gorulen_yol.add(yid)
        gorulen_sira.add(y.get("sira"))
        if y.get("kapanis") not in y.get("dersler", []):
            ihlal.append(f"T1 MANİFEST: {yid}.kapanis yolun derslerinde değil")
        for did in y.get("dersler", []):
            if did not in dersler:
                ihlal.append(f"T1 MANİFEST: {yid} → {did} ders dosyası yok")
            elif dersler[did]["yol"] != yid:
                ihlal.append(f"T1 MANİFEST: {did}.yol = {dersler[did]['yol']} ama {yid} yolunda listeli")
            if did in yolu:
                ihlal.append(f"T1 MANİFEST: {did} iki yolda")
            yolu[did] = yid
    on_kosul = ustalik.get("onKosul") if isinstance(ustalik, dict) else None
    ust_dersler = ustalik.get("dersler", []) if isinstance(ustalik, dict) else []
    if on_kosul is not None and on_kosul not in gorulen_yol:
        ihlal.append(f"T1 MANİFEST: ustalik.onKosul yol değil ({on_kosul})")
    if ust_dersler and on_kosul is None:
        ihlal.append("T1 MANİFEST: ustalık dersi var ama onKosul yok (KARAR 15)")
    for did in ust_dersler:
        if did not in dersler:
            ihlal.append(f"T1 MANİFEST: ustalik → {did} ders dosyası yok")
        elif dersler[did]["yol"] is not None:
            ihlal.append(f"T1 MANİFEST: ustalık dersi {did}.yol null olmalı")
        if did in yolu:
            ihlal.append(f"T1 MANİFEST: {did} hem yolda hem ustalıkta")
    for did, d in dersler.items():
        if d["yol"] is not None and yolu.get(did) != d["yol"]:
            ihlal.append(f"T1 MANİFEST: {did}.yol = {d['yol']} ama o yolun listesinde değil")

    durum = {k: sum(1 for d in dersler.values() if d["durum"] == k) for k in ("taslak", "denetimli", "yayinda")}
    print(f"🚂 SK TRAIN İÇERİK: ders {len(dersler)} (taslak {durum['taslak']} · denetimli {durum['denetimli']} · "
          f"yayinda {durum['yayinda']}) · yol {len(yollar)} · rol alanı {rol_alani} · "
          f"bütçe etiket {BUTCE['etiket']} / başlık {BUTCE['baslik']} / vaat {BUTCE['vaat']} / satır {BUTCE['satir']}")
    if not dersler:
        print("   ders 0 — denetlenecek ders metni yok (TS-3 yazar); manifest + şema denetlendi.")
    if ihlal:
        print(f"🔴 TRAIN İÇERİK İHLALİ: {len(ihlal)}")
        for i in ihlal[:25]:
            print(f"   ✕ {i}")
        if len(ihlal) > 25:
            print(f"   … {len(ihlal) - 25} ihlal daha")
        return 1
    print("✅ train içeriği: şema · EN/TR · sığma · kaynak izi · telif · yayın kapısı temiz")
    return 0


if __name__ == "__main__":
    sys.exit(main())
