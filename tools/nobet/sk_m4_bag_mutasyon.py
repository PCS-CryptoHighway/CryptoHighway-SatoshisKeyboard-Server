"""SK M4 BAĞLARI · MUTASYON SINAVI (S5-c', 2026-10-02)

Bağlar geri alınırsa `tests/sk/sk-m4-bag.test.ts` bunu SÖYLEMELİ. Her mutasyon
bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin describe adı
denetlenir; "bir şey kırıldı" yetmez).

  N1  arena ödemesinin seri kuyruğu sökülür              → B1 (düello serisi)
  N2  royale kürsü kozmetiği ödemede basılmaz            → B4
  N3  düello bataryası klavyeyi yok sayar (K1 sabiti)     → B1
  N4  maçın kaldıracı klavyeden okunmaz (hep 1,0×)        → B1
  N5  süresi geçmiş deneme klavyesi geçerli sayılır       → B2
  N6  VOID iadesi ödenen bataryayı değil K1 sabitini verir → B2
  N7  kuyruk piyasa seçimini yok sayar (hep rotasyon)      → B3 (B1 rotasyon ETH'ye denk gelirse yeşil kalabilir)
  N8  REMATCH piyasayı taşımaz                            → B3
  N9  Merge Fall bitişi seriyi ilerletmez                 → B6
  N10 Merge Fall drop'ları bitişte basılmaz               → B6
  N11 Merge Fall geriye dönük basımı sökülür              → B5
  N12 basımın idempotent kapısı sökülür                   → B5
  N13 royale geriye dönük basımı sökülür                  → B5
  N14 BTC Fall v2 seriyi ilerletmez                       → B7
  N15 seri kuyruğu geri sarılan ödemeyi de sayar          → B11
  N16 seri kuyruğu aynı ödemeyi iki kez sayar             → B11
  N17 lig kum havuzunu dışlamaz                           → B8
  N18 lig, komşu yokken de dolu döner ("yoksa boş" bozulur) → B0
  N19 kurul satırına kademe yazılmaz                      → B9
  N20 rehber düelloyu hiç bitmiş saymaz                   → B10
  N21 rehberin M4 bayrağı kopar                           → B10

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  SK_TEST_DB=cryptohighway_sk_m4bag_test SK_TEST_REDIS_URL=redis://127.0.0.1:6413/0 \\
        SK_ENV_DOSYASI=../Server/.env.test python3 tools/nobet/sk_m4_bag_mutasyon.py
        (değerler basılmaz; env dosyası okunmaz — dotenv süreçte yükler, URL'ler ezilir)
Karne:  tools/nobet/sk-m4-bag-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
ARENA = KOK / "src/features/sk-arena"
MAC = ARENA / "mac.service.ts"
DUEL = ARENA / "duel.ts"
KLAVYE = ARENA / "mac.klavye.ts"
KURAL = ARENA / "mac.rules.ts"
KUYRUK = ARENA / "queue.ts"
SERI = ARENA / "m4.seri.ts"
KOZ = ARENA / "m4.kozmetik.ts"
KONT = ARENA / "arena.controller.ts"
DERECE = ARENA / "rating.ts"
KADEME = ARENA / "kurul.kademe.ts"
MF = KOK / "src/features/sk-merge-fall/merge-fall.service.ts"
BTC = KOK / "src/features/photon/mergefall/v2.service.ts"
YOL = KOK / "src/features/sk-ilerleme/yol.service.ts"
SUIT = "tests/sk/sk-m4-bag.test.ts"
# SK_MUTASYON_SADECE="N12,…": yalnız seçilen mutasyonlar (+ M0, KONTROL, SON) → ayrı karne `…-karnesi-<seçim>.txt`.
SADECE = [x.strip() for x in os.environ.get("SK_MUTASYON_SADECE", "").split(",") if x.strip()]
KARNE = Path(__file__).resolve().parent / ("sk-m4-bag-mutasyon-karnesi.txt" if not SADECE else f"sk-m4-bag-mutasyon-karnesi-{'-'.join(SADECE)}.txt")
SURE_SINIRI_SN = 600


def komut(suit: str) -> list[str]:
    db = os.environ.get("SK_TEST_DB")
    if not db:
        return ["npm", "run", "test:izole", "--", suit]
    if not re.fullmatch(r"[A-Za-z0-9_]+_test", db):
        raise SystemExit("SK_TEST_DB '_test' ile bitmeli (test DB kilidi)")
    redis = os.environ.get("SK_TEST_REDIS_URL", "")
    if not re.fullmatch(r"redis://127\.0\.0\.1:\d+/\d+", redis):
        raise SystemExit("SK_TEST_REDIS_URL redis://127.0.0.1:<port>/<db> olmalı (kendi kalıcılıksız Redis'in)")
    env_dosyasi = os.environ.get("SK_ENV_DOSYASI", ".env.test")
    ic = (
        'export DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_URL);u.pathname=\\"/' + db
        + '\\";console.log(u.toString())")"; '
        'export REDIS_URL="' + redis + '"; '
        'export FIREBASE_AUTH_MOCK=true; '
        'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --runInBand "$0"'
    )
    return ["./node_modules/.bin/dotenv", "-e", env_dosyasi, "--", "bash", "-c", ic, suit]


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        komut(suit), cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu betiğin kendi başlattığı süreç grubu
        p.communicate()
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines() if l.strip().startswith("● ") and "›" in l]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, kırılması beklenen describe öneki)
MUTASYONLAR = [
    ("N1 · arena ödemesinin seri kuyruğu sökülür", MAC,
     "  await seriyiCommitSonrasinaBirak(tx, uid, anahtar);", "  void seriyiCommitSonrasinaBirak;", "B1 ·"),
    ("N2 · royale kürsü kozmetiği basılmaz", MAC,
     "  await royaleKursuBas(tx, matchId, uid);", "  void royaleKursuBas;", "B4 ·"),
    ("N3 · düello bataryası klavyeyi yok sayar", DUEL,
     "`duel ${market} ${durationS}s ${k.leverage}x`, k.batteryGold);", "`duel ${market} ${durationS}s ${k.leverage}x`);", "B1 ·"),
    ("N4 · maçın kaldıracı hep 1,0×", KLAVYE,
     "  const leverage = leverageOf(tier, k.plus);", "  const leverage = FUN_KALDIRACI + 0 * leverageOf(tier, k.plus);", "B1 ·"),
    ("N5 · süresi geçmiş deneme klavyesi geçerli", KLAVYE,
     "(k.trialEndsAt == null || k.trialEndsAt.getTime() > now.getTime())", "(k.trialEndsAt == null || now.getTime() > 0)", "B2 ·"),
    ("N6 · VOID iadesi K1 sabiti", DUEL,
     "    await iadeEt(tx, d.aUserId, id, `duel void: ${sebep}`, d.aBatteryGold);\n    await iadeEt(tx, d.bUserId, id, `duel void: ${sebep}`, d.bBatteryGold);\n",
     "    await iadeEt(tx, d.aUserId, id, `duel void: ${sebep}`);\n    await iadeEt(tx, d.bUserId, id, `duel void: ${sebep}`);\n", "B2 ·"),
    ("N7 · kuyruk piyasa seçimini yok sayar", KURAL,
     "  return secim != null && duelloPiyasasiGecerliMi(secim) ? secim : rotasyon",
     "  return secim != null && duelloPiyasasiGecerliMi(secim) && secim.length < 0 ? secim : rotasyon", "B3 ·"),
    ("N8 · REMATCH piyasayı taşımaz", KUYRUK,
     "  return kuyrugaGir(uid, d.durationS, kaynak, now, duelloPiyasasiGecerliMi(d.market) ? d.market : null);",
     "  return kuyrugaGir(uid, d.durationS, kaynak, now, null);", "B3 ·"),
    ("N9 · Merge Fall bitişi seriyi ilerletmez", MF,
     "  if (odendi) await seriIlerlet(uid, MF_ODUL_ANAHTARI(g.id));", "  if (odendi && g.id.length < 0) await seriIlerlet(uid, MF_ODUL_ANAHTARI(g.id));", "B6 ·"),
    ("N10 · Merge Fall drop'ları bitişte basılmaz", MF,
     "    if (drops.length) await droplariBas(tx, uid, g.id, drops);", "    if (drops.length && g.id.length < 0) await droplariBas(tx, uid, g.id, drops);", "B6 ·"),
    ("N11 · Merge Fall geriye dönük basımı sökülür", MF,
     "    await bekleyenDroplariBas(uid);", "    void bekleyenDroplariBas;", "B5 ·"),
    ("N12 · basımın idempotent kapısı sökülür", KOZ,
     "  if (await tx.economyMutation.findUnique({ where: { idempotencyKey: a.anahtar }, select: { id: true } })) return 'ZATEN';\n",
     "", "B5 ·"),
    ("N13 · royale geriye dönük basımı sökülür", KONT,
     "    await bekleyenRoyaleKursuleri(uid);", "    void bekleyenRoyaleKursuleri;", "B5 ·"),
    ("N14 · BTC Fall v2 seriyi ilerletmez", BTC,
     "      await seriIlerlet(guncel.userId, BTC_FALL_ODEME_ANAHTARI(guncel.id));", "      void seriIlerlet;", "B7 ·"),
    ("N15 · seri kuyruğu geri sarılan ödemeyi de sayar", SERI,
     "  if (!yazildi || islenen.has(is.anahtar)) return;", "  if (islenen.has(is.anahtar)) return;", "B11 ·"),
    ("N16 · seri kuyruğu aynı ödemeyi iki kez sayar", SERI,
     "  if (!yazildi || islenen.has(is.anahtar)) return;", "  if (!yazildi) return;", "B11 ·"),
    ("N17 · lig kum havuzunu dışlamaz", DERECE,
     "  const ust = await disla(ustHam); // yakından uzağa", "  const ust = ustHam; // yakından uzağa", "B8 ·"),
    ("N18 · lig, komşu yokken de dolu", DERECE,
     "  const rows = secilen.length\n    ? ", "  const rows = secilen.length >= 0\n    ? ", "B0 ·"),
    ("N19 · kurul satırına kademe yazılmaz", KADEME,
     "    const k = m.get(r.userId);", "    const k = m.get(`${r.userId}#yok`);", "B9 ·"),
    ("N20 · rehber düelloyu hiç bitmiş saymaz", YOL,
     "    duelPlayed: duel != null,", "    duelPlayed: duel != null && duel.id.length < 0,", "B10 ·"),
    ("N21 · rehberin M4 bayrağı kopar", YOL,
     "  duel: [MODULE_FLAG.duel!],", "  duel: ['SK_DUEL_YOK'],", "B10 ·"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KOZ,
     "/** Kaydın bastığı seri numaraları (sıra korunur); kayıt yoksa null. */",
     "/** Kaydın bastığı seri numaraları (sıra korunur); kayıt yoksa null. [kontrol mutasyonu] */", None),
]

DOSYALAR = (MAC, DUEL, KLAVYE, KURAL, KUYRUK, SERI, KOZ, KONT, DERECE, KADEME, MF, BTC, YOL)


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
            if SADECE and beklenen is not None and ad.split(" ·")[0] not in SADECE:
                continue
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(SUIT)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(f"● {beklenen}" in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)

        # Son kontrol: geri yüklenmiş ağaç yine yeşil (yedek dönüşü doğru).
        for d, y in yedekler.items():
            shutil.copy2(y, d)
        durum, ozet, _ = kos(SUIT)
        iyi = durum == "YEŞİL"
        kotu += 0 if iyi else 1
        satirlar.append(f"SON · geri yüklenmiş ağaç → {'✓' if iyi else '🔴'} {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK M4 BAĞLARI · MUTASYON KARNESİ (S5-c', 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
