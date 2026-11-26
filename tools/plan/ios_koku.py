"""iOS deposunun kökü — Python araçları için TEK yer (#419).

`src/core/ios-koku.ts` (#411) ile AYNI sıra:
`CHW_IOS_KOK` -> `CRYPTOHIGHWAY_IOS_KOK` -> `CHW_IOS_DIR` -> proje kökündeki kardeş `IOS/`.
Eski mutlak yol (başka bir kullanıcının ev dizinindeki bayat kopya) son çare olarak
KALDIRILDI. Kök yoksa yol yine döner; varlığı çağıran sınar (TS `iosKokuYolu` gibi).

Not: araçlar `python3 -I` ile koşabilsin diye çağıran dosya `sys.path`'e kendi
klasörünü elle ekler (-I betik klasörünü yola koymaz).
"""
import os
from pathlib import Path

DEPO_KOKU = Path(__file__).resolve().parents[2]


def ios_koku(ortam=None, depo_koku=None) -> Path:
    o = os.environ if ortam is None else ortam
    d = o.get("CHW_IOS_KOK") or o.get("CRYPTOHIGHWAY_IOS_KOK") or o.get("CHW_IOS_DIR")
    if d:
        return Path(d)
    return Path(depo_koku or DEPO_KOKU).parent / "IOS"


def ios_kardes(ek: str, ortam=None, depo_koku=None) -> Path:
    """`IOS-<ek>` (gorsel · anatomi). Sıra: `CHW_IOS_<EK>_KOK` → kardeş `IOS-<ek>` (VARSA)
    → `~/Documents/CryptoHighwayIOS-<ek>` (VARSA; kullanıcının kendi deposu) → kardeş yol
    (hiçbiri yoksa; varlığı çağıran sınar)."""
    o = os.environ if ortam is None else ortam
    d = o.get(f"CHW_IOS_{ek.upper()}_KOK")
    if d:
        return Path(d)
    k = ios_koku(o, depo_koku)
    kardes = k.parent / f"{k.name}-{ek}"
    ev = Path.home() / "Documents" / f"CryptoHighwayIOS-{ek}"
    return kardes if kardes.exists() or not ev.exists() else ev
