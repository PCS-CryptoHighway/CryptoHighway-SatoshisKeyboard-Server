"""SK FORGE KEYS + EŞYA KİLİDİ · MUTASYON SINAVI (S2-k, 2026-10-02, dal `sk-forge-keys`)

S2-k kararları geri alınırsa `tests/sk/sk-forge-keys.test.ts` ve
`tests/sk/sk-esya-kilidi.test.ts` bunu SÖYLEMELİ. Her mutasyon bir kararı bozar
ve KENDİ testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı"
yetmez).

  K1  KEYS düşmedi (vuruş deltaKeyUnits 0)        → bedel geçitten düşer        → FK1
  K2  keysSpent yazılmaz                          → her vuruşta bedel kadar     → FK1
  K3  KEYS engeli sökülür                         → önizleme NO_KEYS            → FK1
  A1  aktarım kilidi silindi (transferUserItem)   → 409 SK_ITEM_NOT_TRANSFERABLE → T1
  A2  SK hediyesi kilidi silindi                  → 409                          → T3
  D1  seri → kademe (DTO `plus` = seri no)        → kademe SkKeyboard'dan        → E1
  C1  copy sabit true (malzeme yok sayılır)       → aynı eşya harcanır           → FM1
  C2  kopya CONSUMED olmaz                        → kopya envanterden düşer      → FM1
  C3  açık pozisyon engeli sökülür                → MATERIAL_IN_USE              → FM2
  P1  paket KEYS düşmedi                          → keyUnits fiyat + ücret düşer → PK1
  P2  hediye "bir kez" cevabı sökülür             → 409 GIFT_PACK_USED           → PG1

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: hediye tekilliği üç katlıdır (geçit anahtarı · `giftPackOpenedAt`
koşullu güncelleme · kısmi tekil indeks); tek satırlık bir mutasyon ikinci
hediyeyi AÇAMAZ — P2 yalnız cevabın KODUNU bozar (yazılı sınır, arcade emsali).

Koşum:  python3 tools/nobet/sk_forge_keys_mutasyon.py
        (varsayılan `npm run test:izole` — her koşu kendi DB'si. Hazır, göçü
        uygulanmış bir `_test` DB ile: MUT_DB_ADI=<ad> MUT_REDIS_URL=redis://127.0.0.1:<port>/0)
Karne:  tools/nobet/sk-forge-keys-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
FORGE = KOK / "src/features/sk-forge/forge.service.ts"
ENGEL = KOK / "src/features/sk-forge/engel.rules.ts"
DENETCI = KOK / "src/features/sk-forge/forge.controller.ts"
PAKET = KOK / "src/features/sk-paket/paket.service.ts"
ESYA = KOK / "src/features/user/item/user.item.service.ts"
HEDIYE = KOK / "src/features/sk-buyume/hediye.service.ts"
KURAL = KOK / "src/features/sk-klavye/aktarim.rules.ts"
SUIT_FORGE = "tests/sk/sk-forge-keys.test.ts"
SUIT_ESYA = "tests/sk/sk-esya-kilidi.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-forge-keys-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 600


def komut(suit: str) -> list[str]:
    db = os.environ.get("MUT_DB_ADI")
    if not db:
        return ["npm", "run", "test:izole", "--", suit]
    if not db.endswith("_test"):
        raise SystemExit("MUT_DB_ADI `_test` ile bitmeli (test DB kilidi)")
    redis = os.environ.get("MUT_REDIS_URL", "")
    # `.env.test` OKUNMAZ: dotenv-cli önceden set edilmiş değişkeni ezmez; DB adı süreç içinde değişir.
    ic = (
        'export DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_URL);'
        f'u.pathname=\\"/{db}\\";console.log(u.toString())")"; '
        + (f'export REDIS_URL="{redis}"; ' if redis else "")
        + f'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --verbose=false {suit}'
    )
    return ["./node_modules/.bin/dotenv", "-e", ".env.test", "--", "bash", "-c", ic]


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
    ("K1 · KEYS düşmedi", FORGE,
     "        deltaKeyUnits: -BigInt(o.cost.keys),", "        deltaKeyUnits: 0n,", SUIT_FORGE, "FK1"),
    ("K2 · keysSpent yazılmaz", FORGE,
     "          ...(o.cost.keys > 0 ? { keysSpent: { increment: o.cost.keys } } : {}),", "", SUIT_FORGE, "FK1"),
    ("K3 · KEYS engeli sökülür", ENGEL,
     "              : g.balances.keyUnits < BigInt(c.key)", "              : false", SUIT_FORGE, "FK1"),
    ("A1 · aktarım kilidi silindi", ESYA,
     "  skAktarimKapisi(seller.item.itemCode);\n", "", SUIT_ESYA, "T1"),
    ("A2 · SK hediyesi kilidi silindi", HEDIYE,
     "  skAktarimKapisi(itemCode); // S2-k: klavye/Master başka oyuncuya geçmez (`sk-klavye/aktarim.rules`)\n",
     "", SUIT_ESYA, "T3"),
    ("D1 · seri → kademe", ESYA,
     "        plus: d.plus,", "        plus: d.serial,", SUIT_ESYA, "E1"),
    ("C1 · copy sabit true", DENETCI,
     "await vur(uidOf(req), { strikeId, keyboardId, boost, copy, materialId: materialId ?? null });",
     "await vur(uidOf(req), { strikeId, keyboardId, boost, copy: true, materialId: copy ? null : (materialId ?? null) });",
     SUIT_FORGE, "FM1"),
    ("C2 · kopya CONSUMED olmaz", FORGE,
     "    data: { status: 'CONSUMED', equipped: false },", "    data: { equipped: false },", SUIT_FORGE, "FM1"),
    ("C3 · açık pozisyon engeli sökülür", ENGEL,
     "  if (g.malzeme.acikPozisyon) return { kod: 'MATERIAL_IN_USE' }\n", "", SUIT_FORGE, "FM2"),
    ("P1 · paket KEYS düşmedi", PAKET,
     "        deltaKeyUnits: para === 'keys' ? -BigInt(toplam) : 0n,", "        deltaKeyUnits: 0n,", SUIT_FORGE, "PK1"),
    ("P2 · hediye 'bir kez' cevabı sökülür", PAKET,
     "        if (gift) throw hediyeKullanildi();\n", "", SUIT_FORGE, "PG1"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "/** Başka oyuncuya geçemeyen SK eşya kodları (klavye — deneme dahil —, Master ve kozmetik). */",
     "/** Başka oyuncuya geçemeyen SK eşya kodları (klavye — deneme dahil —, Master ve kozmetik) [kontrol]. */",
     SUIT_ESYA, None),
]


def main() -> int:
    dosyalar = {FORGE, ENGEL, DENETCI, PAKET, ESYA, HEDIYE, KURAL}
    yedekler = {}
    for d in dosyalar:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in (SUIT_FORGE, SUIT_ESYA):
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
        "SK FORGE KEYS + EŞYA KİLİDİ · MUTASYON KARNESİ (S2-k, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
