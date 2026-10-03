"""SK LFK/ARENA/ROYALE UÇLARI · MUTASYON SINAVI (M4, 2026-10-02)

Bu dilimin kararları geri alınırsa `tests/sk/sk-lfk-uclar.test.ts` bunu
SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan
testin adı denetlenir; "bir şey kırıldı" yetmez).

  O1  odak DTO'sunda pozisyon hep null          → açık odak pozisyonu        → U1
  O2  pozisyonun klavyesi varsayılan yuva        → seansın klavyesi           → U1
  O3  kapanmış pozisyon da "açık" sayılır        → yalnız OPEN satır          → U1
  B1  lfkBoard kademesiz                         → kurulaKademe               → U3
  B2  /me klavyesiz satıra Standard +0 yazmaz    → prototip `?? 'standard'`   → U3
  R1  royale bataryası K1 sabiti                 → klavyenin bataryası        → U5a
  R2  koltuk kaldıracı sabit 1                   → klavyenin kaldıracı        → U5a
  R3  kalkış iadesi K1 sabiti                    → ÖDENEN batarya             → U5a
  R4  iptal iadesi K1 sabiti                     → ÖDENEN batarya             → U5c
  R5  terminal royale pozisyonu Fun 1,0×         → koltuğun kaldıracı         → U5b
  R6  `royaleKaldiraci` anlık görüntüyü okumaz   → koltuk satırı              → U5b
  R7  maç klavyesi bayrağa bakmaz                → bayrak kapalı = bugünkü    → U4
  R8  görünümde koltuk klavyesi yok              → `seats[].keyboard`         → U5a
  P1  pozisyon klavyesi yardımcısı varsayılan    → anlık görüntüdeki klavye   → U1 · U5b · U7
  D1  düello pozisyonu klavyesiz (eski hâl)      → maça götürülen klavye      → U7
  D2  düello anlık görüntüsü kimliği yazmaz      → `aKeyboardId/bKeyboardId`  → U7
  D3  royale pozisyonu klavyesiz (eski hâl)      → koltuğun klavyesi          → U5b

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Ortam: koşu çağıranın ortamını devralır (`DATABASE_URL` boş bir `*_test` DB'ye,
`REDIS_URL` boş bir Redis'e). `.env` KOPYALANMAZ, değeri basılmaz. Ortam yoksa
`npm run test:izole` (izole DB) kullanılır.

Koşum:  python3 tools/nobet/sk_lfk_uclar_mutasyon.py
Karne:  tools/nobet/sk-lfk-uclar-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
LFK = KOK / "src/features/sk-lfk/lfk.service.ts"
OKUYUCU = KOK / "src/features/sk-arena/board.reader.ts"
ROYALE = KOK / "src/features/sk-arena/royale.ts"
MACKLAVYE = KOK / "src/features/sk-arena/mac.klavye.ts"
TERMINAL = KOK / "src/features/sk-terminal/terminal.service.ts"
DUEL = KOK / "src/features/sk-arena/duel.ts"
DOSYALAR = (LFK, OKUYUCU, ROYALE, MACKLAVYE, TERMINAL, DUEL)
SUIT = "tests/sk/sk-lfk-uclar.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-lfk-uclar-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 900


def kos(suit: str) -> tuple[str, str, list[str]]:
    if os.environ.get("DATABASE_URL", "").endswith("_test") or "_test?" in os.environ.get("DATABASE_URL", ""):
        komut = ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", suit]
    else:
        komut = ["npm", "run", "test:izole", "--", suit]
    p = subprocess.Popen(komut, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu sınavın kendi süreç grubu
        p.communicate()
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines() if l.strip().startswith("●") and "›" in l]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


MUTASYONLAR = [
    ("O1 · odak DTO'sunda pozisyon hep null", LFK,
     "    position: await odakPozisyonu(s, now),\n",
     "    position: null,\n", "U1"),
    ("O2 · pozisyonun klavyesi varsayılan yuva", LFK,
     "  return { ...d, keyboard: await macPozisyonKlavyesi(s.keyboardId) };",
     "  return { ...d, keyboard: await macPozisyonKlavyesi(null) };", "U1"),
    ("O3 · kapanmış pozisyon da açık sayılır", LFK,
     "    where: { userId: s.userId, matchContext: 'FOCUS', matchId: s.id, status: 'OPEN' },\n    orderBy: { openedAt: 'asc' },",
     "    where: { userId: s.userId, matchContext: 'FOCUS', matchId: s.id },\n    orderBy: { openedAt: 'asc' },", "U1"),
    ("B1 · lfkBoard kademesiz", OKUYUCU,
     "  return kurulaKademe(await kurul(ham, args, (o, h) => ({ ...o, score: h.deger, runs: h.adet })), args.now);",
     "  return kurul(ham, args, (o, h) => ({ ...o, score: h.deger, runs: h.adet }));", "U3"),
    ("B2 · /me klavyesiz satıra Standard +0 yazmaz", LFK,
     "({ ...r, tier: r.tier ?? 'standard', plus: r.plus ?? 0 })",
     "({ ...r, tier: r.tier, plus: r.plus })", "U3"),
    ("R1 · royale bataryası K1 sabiti", ROYALE,
     "${k.leverage}x`, k.batteryGold);",
     "${k.leverage}x`);", "U5a"),
    ("R2 · koltuk kaldıracı sabit 1", ROYALE,
     "leverage: k.leverage.toFixed(2), batteryGold: k.batteryGold, keyboardId: k.keyboardId },",
     "leverage: '1.00', batteryGold: k.batteryGold, keyboardId: k.keyboardId },", "U5a"),
    ("R3 · kalkış iadesi K1 sabiti", ROYALE,
     "'royale seat left before the start', koltuk.batteryGold);",
     "'royale seat left before the start');", "U5a"),
    ("R4 · iptal iadesi K1 sabiti", ROYALE,
     "`royale cancelled: ${sebep}`, k.batteryGold);",
     "`royale cancelled: ${sebep}`);", "U5c"),
    ("R5 · terminal royale pozisyonu Fun 1,0×", TERMINAL,
     "  return (await royaleKaldiraci(mac.matchId, uid)) ?? FUN_KALDIRACI;",
     "  return FUN_KALDIRACI;", "U5b"),
    ("R6 · royaleKaldiraci anlık görüntüyü okumaz", MACKLAVYE,
     "  return k.leverage == null ? FUN_KALDIRACI : Number(k.leverage);",
     "  return FUN_KALDIRACI;", "U5b"),
    ("R7 · maç klavyesi bayrağa bakmaz", MACKLAVYE,
     "  const k = (await skModulAcikMi(uid, SK_TERMINAL_KLAVYE_BAYRAGI)) ? await kusanilmisKilitli(tx, uid, now) : null;",
     "  const k = await kusanilmisKilitli(tx, uid, now);", "U4"),
    ("R8 · görünümde koltuk klavyesi yok", ROYALE,
     "      keyboard: koltukKlavyesi(k),\n",
     "      keyboard: null as unknown as MacKlavyesi,\n", "U5a"),
    ("P1 · pozisyon klavyesi yardımcısı varsayılan", MACKLAVYE,
     "  return klavyeOzeti(k ? kusanilmisGorunum(k) : null);",
     "  return klavyeOzeti(null);", "U7"),
    ("D1 · düello pozisyonu klavyesiz", DUEL,
     "        ? { ...pozisyonDto(ben.o.acikSatir, now.getTime()), keyboard: await macPozisyonKlavyesi(benA ? d.aKeyboardId : d.bKeyboardId) }",
     "        ? pozisyonDto(ben.o.acikSatir, now.getTime())", "U7"),
    ("D2 · düello anlık görüntüsü kimliği yazmaz", DUEL,
     "aBatteryGold: ka.batteryGold, aKeyboardId: ka.keyboardId,",
     "aBatteryGold: ka.batteryGold, aKeyboardId: null,", "U7"),
    ("D3 · royale pozisyonu klavyesiz", ROYALE,
     "position: ben._o.acikSatir ? { ...pozisyonDto(ben._o.acikSatir, now.getTime()), keyboard: await macPozisyonKlavyesi(ben._keyboardId) } : null }",
     "position: ben._o.acikSatir ? pozisyonDto(ben._o.acikSatir, now.getTime()) : null }", "U5b"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", ROYALE,
     "/** Koltuğun klavyesi (koltuk alınırkenki anlık görüntü; eski satırda Fun 1,0× / K1) — düello `you.keyboard` biçimi. */",
     "/** Koltuğun klavyesi [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos(SUIT)
        satirlar.append(f"M0 · dokunulmamış ağaç · {SUIT} → {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
            if os.environ.get("SK_MUTASYON_SADECE") and not ad.startswith(os.environ["SK_MUTASYON_SADECE"]):
                continue
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1], flush=True)
                kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(SUIT)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(beklenen in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK LFK/ARENA/ROYALE UÇLARI · MUTASYON KARNESİ (M4, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
