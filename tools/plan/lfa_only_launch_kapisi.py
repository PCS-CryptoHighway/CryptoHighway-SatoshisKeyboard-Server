#!/usr/bin/env python3
"""
LFA_ONLY_LAUNCH KAPISI — gerçek-kripto yolu (P2P/ONCHAIN_IN) canlıda KAPALI mı? (PK-compliance-12 · 19.5, 2026-09-10)

═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════════
Kod yarısı 08-19'da inmişti (`process.env.LFA_ONLY_LAUNCH !== 'false'`, güvenli
varsayılan; /offers · /trades · /v3/exchange · /v3/prompts `if (!LFA_ONLY_LAUNCH)`
arkasında). PROD yarısı hiç ölçülmüyordu: env yanlış yazılırsa ban riski taşıyan
uçlar SESSİZCE canlıya çıkardı. Kalemin önerdiği "dışarıdan GET → 404" probu
ÖLÇÜLDÜ VE GEÇERSİZ ÇIKTI: global `app.use(authenticator)` (app.ts:224) mount
bölgesinin ÜSTÜNDE — var olmayan yol bile 401 döner
(`/this-route-does-not-exist-xyz` → 401). Dışarıdan 401, "mount edilmemiş"
demek DEĞİLDİR. Doğru prod ölçümü kutunun İÇİNDEN, salt-okur: env dosyasında
`^LFA_ONLY_LAUNCH=false` satır sayısı + pm2 ortamı. Yalnız SAYI okunur, değer basılmaz.

═══ YASALAR ═════════════════════════════════════════════════════════════════
  Y1  KOD (her koşuda, statik): app.ts'de kapı ŞEKLİ `!== 'false'` (güvenli varsayılan)
      ve dört router (`offerRouter` `tradeRouter` `v3ExchangeRouter` `v3PromptRouter`)
      YALNIZ `if (!LFA_ONLY_LAUNCH) {` bloğunun içinden mount edilir.
  Y2  PROD (her koşuda, kanıt dosyasından): `tools/plan/kanit/prod-lfa-only-launch-*.txt`
      en yeni dosya ≤ 7 gün eski ve `LFA_ONLY_LAUNCH_false=0` · `pm2_env_false=0` ·
      `ssh_rc=0`. Bayat/eksik kanıt = KIRMIZI ("ölçülmedi" yeşil değildir).
      `--prod` ile ölçüm YENİLENİR (SSH salt-okur, yalnız sayaçlar) ve kanıt yazılır.
  Y3  VAKUM: kanıt dosyası en az 5 sayaç satırı taşır; app.ts'de mount satırı < 4 → tarayıcı bozuk.
Mutasyon (lfa_only_launch_mutasyon.py): MK1 kapı şekli `=== 'true'` → Y1 · MK2 `/offers`
mount'u bloktan çıkar → Y1 · MK3 sahte kanıt `LFA_ONLY_LAUNCH_false=1` → Y2 · KONTROL yeşil.
"""
import datetime as dt
import glob
import os
import re
import subprocess
import sys

KOK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
APP = os.path.join(KOK, "src", "app.ts")
KANIT_DIR = os.path.join(KOK, "tools", "plan", "kanit")
ROUTERLAR = ("offerRouter", "tradeRouter", "v3ExchangeRouter", "v3PromptRouter")
SSH = ("ssh -i ~/.ssh/cryptohighway-server.pem -o BatchMode=yes -o ConnectTimeout=20 "
       "-o StrictHostKeyChecking=accept-new ubuntu@api.cryptohighway.app")
UZAK = r'''cd /home/ubuntu/CryptoHighwayServer || exit 9
echo "env_dosyasi_var=$([ -f .env ] && echo 1 || echo 0)"
echo "LFA_ONLY_LAUNCH_satir=$(grep -c "^LFA_ONLY_LAUNCH=" .env 2>/dev/null)"
echo "LFA_ONLY_LAUNCH_false=$(grep -c "^LFA_ONLY_LAUNCH=false" .env 2>/dev/null)"
echo "pm2_env_false=$(pm2 env 0 2>/dev/null | grep -c "^LFA_ONLY_LAUNCH: false")"
echo "boot_log_true=$(cat ~/.pm2/logs/*out*.log 2>/dev/null | grep -c "LFA_ONLY_LAUNCH=true")"'''


def yorumsuz(s):
    s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
    return re.sub(r"^[ \t]*//.*$", "", s, flags=re.M)


def y1_kod():
    ihlal = []
    s = yorumsuz(open(APP, encoding="utf-8").read())
    if not re.search(r"const LFA_ONLY_LAUNCH\s*=\s*process\.env\.LFA_ONLY_LAUNCH\s*!==\s*'false'", s):
        ihlal.append("Y1 kapı ŞEKLİ bozuk — `process.env.LFA_ONLY_LAUNCH !== 'false'` (güvenli varsayılan) yok")
    L = s.split("\n")
    mount = 0
    for i, l in enumerate(L):
        m = re.search(r"app\.use\(\s*'[^']+'\s*,\s*(\w+)\s*\)", l)
        if not m or m.group(1) not in ROUTERLAR:
            continue
        mount += 1
        # geriye doğru: en yakın `if (!LFA_ONLY_LAUNCH) {` ve o bloğun kapanışı bu satırın altında mı
        icinde = False
        for j in range(i, -1, -1):
            if re.search(r"if\s*\(\s*!LFA_ONLY_LAUNCH\s*\)\s*\{", L[j]):
                d = 0
                for k in range(j, len(L)):
                    d += L[k].count("{") - L[k].count("}")
                    if d == 0:
                        icinde = k >= i
                        break
                break
        if not icinde:
            ihlal.append("Y1 `%s` mount'u (app.ts:%d) `if (!LFA_ONLY_LAUNCH)` bloğunun DIŞINDA — gerçek-kripto yolu koşulsuz canlı" % (m.group(1), i + 1))
    if mount < 4:
        ihlal.append("Y3 VAKUM: app.ts'de kapılı router mount'u %d/4 — tarayıcı ya da ad listesi bozuk" % mount)
    return ihlal


def kanit_oku(yol):
    d = {}
    for l in open(yol, encoding="utf-8"):
        if "=" in l:
            k, v = l.strip().split("=", 1)
            d[k.strip()] = v.strip()
    return d


def prod_olc():
    p = subprocess.run(SSH + " '" + UZAK + "'", shell=True, capture_output=True, text=True, timeout=90)
    satirlar = [l for l in p.stdout.splitlines() if "=" in l and "postgres://" not in l.lower() and "database_url" not in l.lower()]
    satirlar.append("ssh_rc=%d" % p.returncode)
    tarih = dt.date.today().isoformat()
    yol = os.path.join(KANIT_DIR, "prod-lfa-only-launch-%s.txt" % tarih)
    with open(yol, "w", encoding="utf-8") as f:
        f.write("# PROD SALT-OKUR ÖLÇÜM — LFA_ONLY_LAUNCH (yalnız sayaçlar) · %s\n" % tarih)
        f.write("\n".join(satirlar) + "\n")
    return yol


def y2_prod(kanit_yolu=None):
    ihlal = []
    dosyalar = sorted(glob.glob(os.path.join(KANIT_DIR, "prod-lfa-only-launch-*.txt")))
    yol = kanit_yolu or (dosyalar[-1] if dosyalar else None)
    if yol is None:
        return ["Y2 prod kanıtı YOK — `--prod` ile ölç (ölçülmemiş kapı yeşil değildir)"], None
    d = kanit_oku(yol)
    m = re.search(r"(\d{4}-\d{2}-\d{2})", os.path.basename(yol))
    if m and (dt.date.today() - dt.date.fromisoformat(m.group(1))).days > 7:
        ihlal.append("Y2 prod kanıtı BAYAT (%s > 7 gün) — `--prod` ile yenile" % m.group(1))
    if len([k for k in d if k != "ssh_rc"]) < 5:
        ihlal.append("Y3 VAKUM: kanıt dosyası %d sayaç taşıyor (≥5) — SSH çıktısı boş dönmüş" % len(d))
    if d.get("ssh_rc") != "0":
        ihlal.append("Y2 prod ÖLÇÜLEMEDİ (ssh_rc=%s) — kapı yeşil sayılamaz" % d.get("ssh_rc"))
    if d.get("env_dosyasi_var") != "1":
        ihlal.append("Y2 prod .env bulunamadı — kapı hangi değeri okuyor bilinmiyor")
    if d.get("LFA_ONLY_LAUNCH_false", "?") != "0" or d.get("pm2_env_false", "?") != "0":
        ihlal.append("Y2 🔴 PROD'DA LFA_ONLY_LAUNCH=false — gerçek-kripto uçları CANLI (env %s · pm2 %s)"
                     % (d.get("LFA_ONLY_LAUNCH_false"), d.get("pm2_env_false")))
    return ihlal, yol


def main() -> int:
    args = sys.argv[1:]
    kanit = None
    if "--prod" in args:
        kanit = prod_olc()
    if "--kanit" in args:
        kanit = args[args.index("--kanit") + 1]
    ihlal = y1_kod()

    # ═══ ÜRETİM OPERASYON KAPISI — 2.0 İNŞAATINDA GEÇERSİZ ══════════════════
    # (Reader hükmü 2026-09-21)
    #
    # Y2, ÜRETİM sunucusunu okuyarak `LFA_ONLY_LAUNCH`in canlıda hâlâ true
    # olduğunu ölçer. 2.0 inşaatında bu ölçüm YAPILMAZ: koruma kuralı 1
    # üretim sunucusuna ve veritabanına dokunmayı yasaklar, ve 7 günde bir
    # üretime SSH açmak o yasağı bir alışkanlığa çevirirdi. Kapı yanlış
    # değil — YANLIŞ KİLOMETRE TAŞINDA. Yeri yayın hazırlığıdır (M5/M9).
    #
    # Y1 (KOD tarafı) AYNEN KOŞAR: dört router'ın kapı içinde olduğu ve
    # şeklin `!== 'false'` kaldığı her koşuda ölçülür. Susan tek şey canlı
    # sunucu okumasıdır.
    #
    # 🔴 KALICI DEĞİL — KENDİ KOŞULUYLA ÖLÜR, İKİ YOLDAN:
    #   (a) `--prod` ya da `--kanit` ile açıkça çağrılırsa muafiyet YOK:
    #       ölçüm istenmiştir, kapı tam koşar (yayın hazırlığı böyle yapar);
    #   (b) `SK_YAYIN_HAZIRLIGI=1` ortamında muafiyet YOK — yayın treni
    #       başladığı an kapı kendiliğinden geri gelir.
    _acik_cagri = ("--prod" in args) or ("--kanit" in args)
    _yayin = os.environ.get("SK_YAYIN_HAZIRLIGI") == "1"
    if not _acik_cagri and not _yayin:
        i2, yol = [], None
        print("ⓘ ÜRETİM OPERASYON KAPISI — Y2 (canlı sunucu okuması) 2.0 inşaatında KOŞMADI")
        print("   Koruma kuralı 1: üretim sunucusu inşaat boyunca okunmaz/yazılmaz.")
        print("   Y1 (kod tarafı) koştu. Yayın hazırlığında geri gelir:")
        print("     `python3 tools/plan/lfa_only_launch_kapisi.py --prod`  ya da  SK_YAYIN_HAZIRLIGI=1")
    else:
        i2, yol = y2_prod(kanit)
    ihlal += i2
    if ihlal:
        print("🔴 LFA_ONLY_LAUNCH KAPISI: %d ihlal" % len(ihlal))
        for s in ihlal:
            print("   ✕ %s" % s)
        return 1
    if yol is None:
        print("✅ LFA_ONLY_LAUNCH — kod: 4 router kapı içinde, şekil `!== 'false'` · prod: ÖLÇÜLMEDİ (2.0 inşaatı)")
    else:
        print("✅ LFA_ONLY_LAUNCH — kod: 4 router kapı içinde, şekil `!== 'false'` · prod: env false=0 · pm2 false=0 (%s)"
              % os.path.relpath(yol, KOK))
    print("   ⓘ dışarıdan 401 ≠ kapalı (authenticator mount'tan önce) — bu kapı kutunun İÇİNDEN, salt-okur ölçer")
    return 0


if __name__ == "__main__":
    sys.exit(main())
