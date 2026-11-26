#!/usr/bin/env python3
"""BEŞ YASA — ÇÜRÜTÜLEBİLİRLİK MATRİSİ (indeks:26.24).

═══ NİYE VAR ══════════════════════════════════════════════════════════════
Planın beş yasası — **GERÇEK · KİMLİKLİ · CANLI · DÜRÜST · KUSURSUZ** —
külliyatta onlarca yerde tekrarlanıyor. Ama bir yasa, onu **çürütecek
gözlemi** adlandırmadığı sürece bir yasa değil bir TEMENNİDİR.

Bu dosya her yasa için üç şeyi yazar ve ÖLÇER:
    ① ÇÜRÜTEN GÖZLEM — bu görülürse yasa yalanlanmıştır
    ② KAPI          — o gözlemi üreten alet (dosya adıyla)
    ③ KANIT         — kapının mutasyonla sınandığı yer

⚠ Matris bir BELGE değil bir KAPIDIR: adı yazılı bir kapı diskte yoksa,
  ya da bir yasanın hiç kapısı kalmamışsa bu araç KIRMIZI yanar. Yani
  "yasa uygulanıyor" cümlesi bir daha kendi kendini doğrulayamaz
  ([[feedback_vakum_basari]]: iddia ile kanıt aynı şekle sahip olamaz).

⚠ SINIR DÜRÜSTLÜĞÜ: bu araç "kapı VAR" der, "kapı YETERLİ" demez. Bir
  yasanın kaç kapısı olduğu, o yasanın ne kadar korunduğunu ÖLÇMEZ —
  yalnız korumasız KALMADIĞINI gösterir. Tek geçerli yeterlilik kanıtı
  her kapının kendi mutasyon koşusudur.
"""
import json
import sys
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

IOS = ios_koku()
SRV = Path(__file__).resolve().parents[2]
TABAN = Path(__file__).with_name("bes_yasa_taban.json")

# ── MATRİS ────────────────────────────────────────────────────────────────
# Her kapı yolu KÖKE GÖRE: "ios:" iOS deposu · "srv:" sunucu deposu.
YASALAR = {
    "GERÇEK": {
        "curuten": "Oyuncuya basılan bir SAYI ya da İDDİA, kaynağındaki değerle "
                   "tutmuyorsa yasa yalanlanmıştır. (Metin doğru görünür, değer bozuktur.)",
        "kapilar": [
            "ios:tools/numbers/yuzde_yuz_yol_dogrulugu_guard.py",
            "ios:tools/numbers/ekonomi_sayisi_dogrulugu_guard.py",
            "ios:tools/numbers/nufus_iddiasi_guard.py",
            "ios:tools/numbers/olmayan_mekanik_guard.py",
            "ios:tools/numbers/lfa_sabit_aynasi_guard.py",
        ],
    },
    "KİMLİKLİ": {
        "curuten": "Aynı şey iki adla anılıyorsa ya da bir işaret (altın · mühür · "
                   "unvan) kazanılmamış bir şeye takılıyorsa yasa yalanlanmıştır.",
        "kapilar": [
            "ios:tools/numbers/altin_yasasi_guard.py",
            "ios:tools/numbers/muhur_sozlugu_guard.py",
            "ios:tools/i18n/kanonik_ad_guard.py",
            "ios:tools/numbers/quantum_reforge_adi_guard.py",
            "ios:tools/numbers/skor_kaynagi_guard.py",
        ],
    },
    "CANLI": {
        "curuten": "Envanterde sayılan bir yüzey koddan doğmuyorsa, ya da bir "
                   "dokunuş sessizce yutuluyorsa yasa yalanlanmıştır.",
        "kapilar": [
            "ios:tools/numbers/muhur_envanter_guard.py",
            "ios:tools/numbers/olu_yuzey_muhur_guard.py",
            "ios:tools/numbers/olu_rota_guard.py",
            "ios:tools/numbers/olu_tap_guard.py",
            "ios:tools/numbers/toren_gating_kapsami_guard.py",
        ],
    },
    "DÜRÜST": {
        "curuten": "Tarih verilemeyen bir vaat, satın alınanı kazanılmış gösteren "
                   "bir dil, ya da simülasyonu gizleyen bir yüzey varsa yasa "
                   "yalanlanmıştır.",
        "kapilar": [
            "ios:tools/i18n/doktrin_sesi_guard.py",
            "ios:tools/numbers/hiz_skor_satilmaz_guard.py",
            "ios:tools/numbers/kazanim_fiili_guard.py",
            "ios:tools/numbers/simulated_kapsam_guard.py",
            "ios:tools/numbers/compliance_metin_guard.py",
        ],
    },
    "KUSURSUZ": {
        "curuten": "Bir dize kırpılıyorsa, bir çeviri sessizce düşüyorsa ya da bir "
                   "biçim belirteci argümanı yanlış yere gönderiyorsa yasa "
                   "yalanlanmıştır.",
        "kapilar": [
            "ios:tools/i18n/strings_doctor.py",
            "ios:tools/i18n/bicim_belirteci_paritesi_guard.py",
            "ios:tools/i18n/kisa_yuva_tasma_guard.py",
            "ios:tools/i18n/para_yuzeyi_dili_guard.py",
            "ios:tools/numbers/rdl_token_guard.py",
        ],
    },
}


def coz(yol: str) -> Path:
    kok, _, kalan = yol.partition(":")
    return (IOS if kok == "ios" else SRV) / kalan


def kapi_mi(p: Path) -> bool:
    """Bir dosya KAPI mıdır — `sys.exit(main())` deseni ya da jest süiti."""
    if not p.exists():
        return False
    if p.suffix == ".ts":
        return True
    return "sys.exit(main())" in p.read_text(encoding="utf-8", errors="replace")


def main() -> int:
    # VAKUM: iki depo da okunabiliyor mu — biri yoksa "hepsi var" bir körlüktür.
    if not IOS.exists() or not SRV.exists():
        print(f"🔴 VAKUM: depo bulunamadı (iOS={IOS.exists()} SRV={SRV.exists()})")
        return 1

    kirmizi = 0
    toplam_kapi = 0
    rapor = []
    for yasa, kayit in YASALAR.items():
        eksik, kapi_degil, saglam = [], [], []
        for yol in kayit["kapilar"]:
            p = coz(yol)
            if not p.exists():
                eksik.append(yol)
            elif not kapi_mi(p):
                kapi_degil.append(yol)
            else:
                saglam.append(yol)
        toplam_kapi += len(saglam)
        rapor.append((yasa, saglam, eksik, kapi_degil))
        if eksik:
            kirmizi = 1
        if kapi_degil:
            kirmizi = 1
        # Bir yasa KAPISIZ kalamaz — kalırsa o bir yasa değil bir temennidir.
        if not saglam:
            kirmizi = 1

    print("═══ BEŞ YASA — ÇÜRÜTÜLEBİLİRLİK MATRİSİ ═══")
    for yasa, saglam, eksik, kapi_degil in rapor:
        isaret = "🔴" if (eksik or kapi_degil or not saglam) else "✅"
        print(f"\n{isaret} {yasa} — sağlam kapı {len(saglam)}")
        print(f"   ÇÜRÜTEN GÖZLEM: {YASALAR[yasa]['curuten']}")
        for y in saglam:
            print(f"   · {y}")
        for y in eksik:
            print(f"   🔴 DİSKTE YOK: {y}")
        for y in kapi_degil:
            print(f"   🔴 KAPI DEĞİL (çalıştırılabilir değil): {y}")
        if not saglam:
            print("   🔴 BU YASANIN HİÇ KAPISI YOK — bir yasa değil, bir TEMENNİ.")

    # MANDAL: sağlam kapı sayısı DÜŞEMEZ.
    taban = json.loads(TABAN.read_text(encoding="utf-8")) if TABAN.exists() else None
    if taban is None:
        TABAN.write_text(json.dumps({"saglamKapi": toplam_kapi}, ensure_ascii=False,
                                    indent=1) + "\n", encoding="utf-8")
        print(f"\nⓘ TABAN DOĞDU: sağlam kapı {toplam_kapi}")
    else:
        t = taban["saglamKapi"]
        if toplam_kapi < t:
            kirmizi = 1
            print(f"\n🔴 MANDAL KIRILDI — taban {t}, şimdi {toplam_kapi} ({toplam_kapi - t}). "
                  "Bir yasanın koruması AZALDI.")
        elif toplam_kapi > t:
            print(f"\n✅ TABAN YÜKSELTİLEBİLİR: {t} → {toplam_kapi} — kalıcıysa elle "
                  f"kilitle ({TABAN.name}).")
        else:
            print(f"\n✅ MANDAL: sağlam kapı {toplam_kapi} (taban {t})")

    print("\n⚠ SINIR: bu araç 'kapı VAR' der, 'kapı YETERLİ' demez. Yeterlilik "
          "kanıtı her kapının KENDİ mutasyon koşusudur.")
    return kirmizi


if __name__ == "__main__":
    sys.exit(main())
