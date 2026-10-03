"""SK KEYS İLE PAKET · TEK YÜKLEM · MUTASYON SINAVI (DERSLER KARAR 55, 2026-10-02, dal `sk-keys-paket`)

KARAR 55 geri alınırsa `tests/sk/sk-keys-paket.test.ts` (ve h.42 invaryantı için
`tests/sk/sk-kesim.test.ts`) bunu SÖYLEMELİ. Her mutasyon bir kararı bozar ve
KENDİ testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  Y1  katalog yüklemi okumaz (keys hep listelenir)      → KY1
  Y2  POST yüklemi okumaz (kapalıyken keys kabul)       → KY1
  Y3  cüzdan keysEarnable sabit false                   → KY2
  Y4  forge kaynak satırı yüklemi okumaz (hep "açık")   → KY1
  Y5  katalog paraları süzülmez (kural katmanı)         → KY1
  Y6  KEYS_FORBIDDEN_SOURCES'tan IAP çıkarılır (h.42)   → K10c
  Y7  geçici yüklem bugün doğru der                     → KY0
Yüklemin GÖVDESİ `sk-craft-kulvar`ındır (orkestra koordinasyonu); bu dalda geçici
`return false`. Tüketiciler testte iki yoldan mocklanır; Y7 yalnız "bugün yanlış"
gerçeğini korur (craft dalı inince o dalın kendi mutasyonları yerini alır).
KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: karar notunun 4. mutasyonu ("iOS enum'da keys yokken katalog
keys verir → sütun çizilmeli") istemci tarafıdır; bu dalda istemci yok (iOS I1).

Koşum:  python3 tools/nobet/sk_keys_paket_mutasyon.py
        (varsayılan `npm run test:izole` — her koşu kendi DB'si. Hazır, göçü
        uygulanmış bir `_test` DB ile: MUT_DB_ADI=<ad> MUT_REDIS_URL=redis://127.0.0.1:<port>/0)
Karne:  tools/nobet/sk-keys-paket-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
PAKET = KOK / "src/features/sk-paket/paket.service.ts"
PAKET_KURAL = KOK / "src/features/sk-paket/paket.rules.ts"
CUZDAN = KOK / "src/features/sk-cuzdan/cuzdan.service.ts"
FORGE = KOK / "src/features/sk-forge/forge.service.ts"
KAYNAK = KOK / "src/features/sk-kesim/kesim.kaynak.ts"
EKONOMI = KOK / "src/features/memoryCore/economy.service.ts"
SUIT = "tests/sk/sk-keys-paket.test.ts"
SUIT_KESIM = "tests/sk/sk-kesim.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-keys-paket-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 600


def komut(suit: str) -> list[str]:
    db = os.environ.get("MUT_DB_ADI")
    if not db:
        return ["npm", "run", "test:izole", "--", suit]
    if not db.endswith("_test"):
        raise SystemExit("MUT_DB_ADI `_test` ile bitmeli (test DB kilidi)")
    redis = os.environ.get("MUT_REDIS_URL", "")
    env_dosyasi = os.environ.get("MUT_ENV_DOSYASI", ".env.test")
    # `.env.test` OKUNMAZ: dotenv-cli önceden set edilmiş değişkeni ezmez; DB adı süreç içinde değişir.
    ic = (
        'export DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_URL);'
        f'u.pathname=\\"/{db}\\";console.log(u.toString())")"; '
        + (f'export REDIS_URL="{redis}"; ' if redis else "")
        + f'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --verbose=false {suit}'
    )
    return ["./node_modules/.bin/dotenv", "-e", env_dosyasi, "--", "bash", "-c", ic]


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        komut(suit), cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        # Yalnız kendi başlattığımız süreç grubu (pid = pgid; CLAUDE.md 5a).
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines()
                  if l.strip().startswith("✕") or (l.strip().startswith("● ") and "›" in l)]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, süit, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("Y1 · katalog yüklemi okumaz", PAKET,
     "  return paketKatalogu(w?.connectedAt != null && w.giftPackOpenedAt == null, keysAcik);",
     "  return paketKatalogu(w?.connectedAt != null && w.giftPackOpenedAt == null, true);", SUIT, "KY1"),
    ("Y2 · POST yüklemi okumaz", PAKET,
     "      if (keysKapaliMi) throw keysKapali();\n", "", SUIT, "KY1"),
    ("Y3 · cüzdan keysEarnable sabit false", CUZDAN,
     "    keysKazanilir(),\n  ]);", "    Promise.resolve(false),\n  ]);", SUIT, "KY2"),
    ("Y4 · forge kaynak satırı yüklemi okumaz", FORGE,
     "    keysEarnable, // KARAR 55 (f): NO_KEYS kaynak satırı",
     "    keysEarnable: true,", SUIT, "KY1"),
    ("Y5 · katalog paraları süzülmez", PAKET_KURAL,
     "  return keysAcik ? PAKET_PARALARI : PAKET_PARALARI.filter((p) => p !== 'keys')",
     "  return PAKET_PARALARI", SUIT, "KY1"),
    ("Y6 · KEYS_FORBIDDEN_SOURCES'tan IAP çıkarılır", EKONOMI,
     "export const KEYS_FORBIDDEN_SOURCES: ReadonlySet<EconomyMutationSource> = new Set([\n  'IAP',\n",
     "export const KEYS_FORBIDDEN_SOURCES: ReadonlySet<EconomyMutationSource> = new Set([\n",
     SUIT_KESIM, "K10c"),
    ("Y7 · geçici yüklem bugün doğru der", KAYNAK,
     "export async function keysKazanilir(): Promise<boolean> { return false }",
     "export async function keysKazanilir(): Promise<boolean> { return true }", SUIT, "KY0"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KAYNAK,
     "/** Play · Arcade — uzlaşmış girişlerin net kârı. */",
     "/** Play · Arcade — uzlaşmış girişlerin net kârı [kontrol]. */", SUIT, None),
]


def main() -> int:
    dosyalar = {PAKET, PAKET_KURAL, CUZDAN, FORGE, KAYNAK, EKONOMI}
    yedekler = {}
    for d in dosyalar:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in (SUIT, SUIT_KESIM):
            durum, ozet, _ = kos(suit)
            satirlar.append(f"M0 · dokunulmamış ağaç · {suit} → {durum}  ({ozet})")
            print(satirlar[-1], flush=True)
            if durum != "YEŞİL":
                satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
                print(satirlar[-1])
                return 1

        for ad, dosya, eski, yeni, suit, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(suit)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(f"{beklenen} ·" in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad} · {suit}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK KEYS İLE PAKET · TEK YÜKLEM · MUTASYON KARNESİ (KARAR 55, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
