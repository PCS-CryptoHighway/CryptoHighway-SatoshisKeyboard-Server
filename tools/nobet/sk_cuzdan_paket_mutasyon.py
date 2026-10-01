"""SK CÜZDAN · KEYS + HER BAĞLANANA PAKET · MUTASYON SINAVI (S2-e', 2026-10-01)
   + KARAR 36 "bağlı" tek tanım = Apple/Google kanıtı (2026-10-02)

`tests/sk/sk-cuzdan-paket.test.ts` kararları geri alınırsa bunu SÖYLEMELİ.
Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin
adı denetlenir; "bir şey kırıldı" yetmez).

  K1  paket anahtarı her çağrıda değişir (İKİNCİ PAKET) → hesap başına tek anahtar → P3
  K2  kit anahtarı her çağrıda değişir (ikinci kit)     → hesap başına tek anahtar → P3
  K3  CH /users/me/link yolu kancasız           → Apple'la bağlanan bağlı olur → P4
  K4  POST /users yolu kancasız                 → Apple'la doğan bağlı doğar   → P4
  K5  balances.keyUnits alanı yok               → KEYS defteri okunur       → P7
  K6  keyUnits defterden okunmaz (hep 0)        → SkWallet.keyUnits         → P7
  K7  CH kancasının bayrak kapısı sökülür       → SK kapalıyken no-op       → P1
  K8  E-POSTA YOLU BAĞLI SAYILIR (kanıtsız token APPLE yazılır) → KARAR 36 → P3
  K9  doğrulanmış e-posta Apple/Google kanıtı sayılır           → KARAR 36 → P3
  K10 cuzdanBagla birthDate'i geçirmez          → yaş kapısı bu yolda da    → P8
  K11 denetleyici birthDate'i okumaz            → gövdeden servise          → P8
  K12 soru hakkı üç                             → KARAR: iki (bir kez daha) → P9
  K13 bağlıyken soru hakkı sıfırlanmaz          → bağlı hesapta 0           → P3
  K14 "Not now" hak düşmez                      → her erteleme bir hak      → P9
  K15 DAVET KAPISI CH YÜKLEMİNE DÖNER (isRewardEligible) → davet altını yalnız bağlıya → P10
  K16 davet kodu CH yüklemiyle (e-posta hesabı kod alır) → kod yalnız bağlıya          → P10
  K17 CH kancası tek bağlamayı yazmaz, yalnız paket+kit  → aynı anda connectedAt      → P4
  K18 bağlamada trial başlamaz                           → aynı anda trial             → P4
  K19 ACCOUNT_REQUIRED metni Apple/Google demez          → tek metin, adıyla           → P3
  K20 forge kendi ACCOUNT_REQUIRED metnine döner         → tek metin                   → P3

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum (koşucu ortamdan; varsayılan `npm run test:izole --`, `.env.test` ister):
  SK_MUT_KOSU="<dilim koşucusu> node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js" \\
    python3 tools/nobet/sk_cuzdan_paket_mutasyon.py
Karne:  tools/nobet/sk-cuzdan-paket-mutasyon-karnesi.txt
"""
import os
import re
import shlex
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
CUZDAN = KOK / "src/features/sk-cuzdan/cuzdan.service.ts"
DENETLEYICI = KOK / "src/features/sk-cuzdan/cuzdan.controller.ts"
KULLANICI = KOK / "src/features/user/user.controller.ts"
DAVET = KOK / "src/features/sk-buyume/davet.service.ts"
HESAP = KOK / "src/features/sk-ilerleme/hesap.ts"
FORGE = KOK / "src/features/sk-forge/forge.service.ts"
SUIT = "tests/sk/sk-cuzdan-paket.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-cuzdan-paket-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
KOSU = shlex.split(os.environ.get("SK_MUT_KOSU", "npm run test:izole --"))


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        [*KOSU, suit, "--verbose"],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız kendi başlattığımız süreç grubu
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


# (ad, [(dosya, eski, yeni), ...], kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("K1 · paket anahtarı her çağrıda değişir", [(CUZDAN,
     "export const PAKET_ANAHTARI = (uid: string) => `sk-starter-pack:${uid}`;",
     "export const PAKET_ANAHTARI = (uid: string) => `sk-starter-pack:${uid}:${Date.now()}:${Math.random()}`;")], "P3"),
    ("K2 · kit anahtarı her çağrıda değişir", [(CUZDAN,
     "export const KIT_ANAHTARI = (uid: string) => `sk-starter-kit:${uid}`;",
     "export const KIT_ANAHTARI = (uid: string) => `sk-starter-kit:${uid}:${Date.now()}:${Math.random()}`;")], "P3"),
    ("K3 · CH /users/me/link yolu kancasız", [(KULLANICI,
     "    await chBaglamaKancasi({\n",
     "    void chBaglamaKancasi;\n    void ({\n")], "P4"),
    ("K4 · POST /users yolu kancasız", [(KULLANICI,
     "    await yeniHesapKancasi({\n",
     "    void yeniHesapKancasi;\n    void ({\n")], "P4"),
    ("K5 · balances.keyUnits alanı yok", [
     (CUZDAN,
      "  balances: { usdCents: number; gold: number; h2oCenti: number; keyUnits: number };",
      "  balances: { usdCents: number; gold: number; h2oCenti: number };"),
     (CUZDAN,
      "    keyUnits: cuzdan ? Number(cuzdan.keyUnits) : 0,\n",
      "    ...(cuzdan ? {} : {}),\n")], "P7"),
    ("K6 · keyUnits defterden okunmaz", [(CUZDAN,
     "    keyUnits: cuzdan ? Number(cuzdan.keyUnits) : 0,\n",
     "    keyUnits: cuzdan ? 0 : 0,\n")], "P7"),
    ("K7 · CH kancasının bayrak kapısı sökülür", [(CUZDAN,
     "  return (await skAcikMi()) && (await skModulAcikMi(uid, CUZDAN_MODUL_BAYRAGI));",
     "  void skAcikMi; void skModulAcikMi;\n  return uid.length > 0;")], "P1"),
    ("K8 · e-posta yolu bağlı sayılır (kanıtsız token APPLE yazılır)", [(CUZDAN,
     "  const provider = kanitlananSaglayici(token);\n",
     "  const provider = kanitlananSaglayici(token) ?? ('APPLE' as const);\n")], "P3"),
    ("K9 · doğrulanmış e-posta Apple/Google kanıtı sayılır", [(CUZDAN,
     "  return token.signInProvider === kimlik;\n",
     "  return token.signInProvider === kimlik || token.emailVerified;\n")], "P3"),
    ("K10 · cuzdanBagla birthDate'i geçirmez", [(CUZDAN,
     "      // (yoksa 400 BIRTH_DATE_REQUIRED, 17 altı 403) — `/users/me/link` ile aynı.\n      birthDate,\n",
     "      // (yoksa 400 BIRTH_DATE_REQUIRED, 17 altı 403) — `/users/me/link` ile aynı.\n      birthDate: birthDate === undefined ? undefined : undefined,\n")], "P8"),
    ("K11 · denetleyici birthDate'i okumaz", [(DENETLEYICI,
     "      req.body.birthDate,\n",
     "      undefined,\n")], "P8"),
    ("K12 · soru hakkı üç", [(CUZDAN,
     "export const BAGLAMA_SORU_HAKKI = 2;",
     "export const BAGLAMA_SORU_HAKKI = 3;")], "P9"),
    ("K13 · bağlıyken soru hakkı sıfırlanmaz", [(CUZDAN,
     "  const asksLeft = connected ? 0 : Math.max(0, BAGLAMA_SORU_HAKKI - deferCount);",
     "  const asksLeft = connected ? Math.max(0, BAGLAMA_SORU_HAKKI - deferCount) : Math.max(0, BAGLAMA_SORU_HAKKI - deferCount);")], "P3"),
    ("K14 · \"Not now\" hak düşmez", [(CUZDAN,
     "  const asksLeft = connected ? 0 : Math.max(0, BAGLAMA_SORU_HAKKI - deferCount);",
     "  const asksLeft = connected ? 0 : Math.max(0, BAGLAMA_SORU_HAKKI - 0 * deferCount);")], "P9"),
    ("K15 · davet kapısı CH yüklemine döner", [
     (DAVET,
      "import { BAGLI_SECIMI, bagliMi, bagliSatir } from '../sk-ilerleme/hesap';\n",
      "import { BAGLI_SECIMI, bagliMi, bagliSatir } from '../sk-ilerleme/hesap';\nimport { isRewardEligible } from '../user/account-link.guard';\n"),
     (DAVET,
      "  const bagli = bagliSatir(cuzdan);\n",
      "  void bagliSatir;\n  const davetli = await prisma.user.findUnique({ where: { id: satir.inviteeId }, select: { isGuest: true, linkedAt: true, isVerified: true } });\n  const bagli = davetli != null && davetli.isGuest !== true && isRewardEligible(davetli);\n")], "P10"),
    ("K16 · davet kodu CH yüklemiyle", [(DAVET,
     "  const bagli = await bagliMi(uid);\n",
     "  const bagli = (await bagliMi(uid)) || (await prisma.user.count({ where: { id: uid, isGuest: false } })) === 1;\n")], "P10"),
    ("K17 · CH kancası tek bağlamayı yazmaz, yalnız paket+kit", [(CUZDAN,
     "  await baglamayiYaz(token.uid, provider, yol, now);\n",
     "  void baglamayiYaz; void yol;\n  await paketVer(token.uid);\n  await kitVer(token.uid, now);\n")], "P4"),
    ("K18 · bağlamada trial başlamaz", [(CUZDAN,
     "  await trialBaslat(uid, now); // S2-d: uyanış bittiyse trial bağlanınca başlar\n  if (yazilan || paketIndi)",
     "  void trialBaslat;\n  if (yazilan || paketIndi)")], "P4"),
    ("K19 · ACCOUNT_REQUIRED metni Apple/Google demez", [(HESAP,
     "export const HESAP_GEREKLI_METNI = 'Connect your account with Apple or Google first';",
     "export const HESAP_GEREKLI_METNI = 'Connect your account first';")], "P3"),
    ("K20 · forge kendi ACCOUNT_REQUIRED metnine döner", [(FORGE,
     "  if (!(await bagliMi(uid))) throw hesapGerekli();\n",
     "  void hesapGerekli;\n  if (!(await bagliMi(uid))) throw new HttpError(409, 'Connect your account first', undefined, 'ACCOUNT_REQUIRED');\n")], "P3"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", [(CUZDAN,
     "/** Plan §0.3 Hesap KARAR: strike sonu + trial bitişi = iki soru (dosya başlığı). */",
     "/** Plan §0.3 Hesap KARAR: strike sonu + trial bitişi = iki soru [kontrol mutasyonu]. */")], None),
]


def main() -> int:
    dosyalar = (CUZDAN, DENETLEYICI, KULLANICI, DAVET, HESAP, FORGE)
    yedekler = {}
    for d in dosyalar:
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

        for ad, degisiklikler, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            tuttu = True
            for dosya, eski, yeni in degisiklikler:
                metin = dosya.read_text(encoding="utf-8")
                if metin.count(eski) != 1:
                    satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                    print(satirlar[-1]); kotu += 1; tuttu = False
                    break
                dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            if not tuttu:
                continue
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
        "SK CÜZDAN · KEYS + HER BAĞLANANA PAKET · MUTASYON KARNESİ (S2-e', 2026-10-01 · KARAR 36, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
