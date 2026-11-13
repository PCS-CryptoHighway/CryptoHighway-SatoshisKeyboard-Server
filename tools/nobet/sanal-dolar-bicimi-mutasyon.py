#!/usr/bin/env python3
"""SANAL $ + SAYI BİÇİMİ NÖBETİ — mutasyon koşumu (KARAR 52 a–i · 2026-10-02).

Nöbetler: `tests/icerik/sanal-dolar-bicimi.test.ts` (ortak vektör + Intl
taraması), `tests/icerik/tr-para-bicimi.test.ts` (el yazısı TR/EN biçim),
`tests/icerik/p1x-oyuncu-metni.test.ts` (kurulan metin), `tests/kunye/
kunye-uc-blok.test.ts`, `tests/reward/odul-haberi.test.ts`.

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
(yorum, EN metinde EN biçim) YEŞİL kalmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (test DB'si + kendi Redis'i ortamda, ORKESTRA.md › Tuzaklar):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> \
    python3 tools/nobet/sanal-dolar-bicimi-mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/icerik/sanal-dolar-bicimi.test.ts",
    "tests/icerik/tr-para-bicimi.test.ts",
    "tests/icerik/p1x-oyuncu-metni.test.ts",
    "tests/kunye/kunye-uc-blok.test.ts",
    "tests/reward/odul-haberi.test.ts",
    "tests/icerik/sayi-bicimi.test.ts",
]
SAYI = "src/features/sk-cekirdek/sayi.rules.ts"
PARA = "src/features/sk-cekirdek/para.rules.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "a · TR ayraçları en-US", SAYI,
     "tr: { binlik: '.', ondalik: ',' },", "tr: { binlik: ',', ondalik: '.' },"),
    ("M2", "KIRMIZI", "a · dil yok sayıldı (hep EN)", PARA,
     "const { binlik, ondalik } = AYRAC[dil]\n  const cent = Math.round(Math.abs(p1x))",
     "const { binlik, ondalik } = AYRAC.en\n  const cent = Math.round(Math.abs(p1x))"),
    ("M3", "KIRMIZI", "c · $ sonda", PARA,
     "return (p1x < 0 && cent !== 0 ? '-' : '') + '$' + dolar + ondalik + kurus",
     "return (p1x < 0 && cent !== 0 ? '-' : '') + dolar + ondalik + kurus + ' $'"),
    ("M4", "KIRMIZI", "d · eksi U+2212", PARA,
     "return (p1x < 0 && cent !== 0 ? '-' : '') + '$'", "return (p1x < 0 && cent !== 0 ? '\u2212' : '') + '$'"),
    ("M5", "KIRMIZI", "e · iki hane düştü", PARA,
     "const kurus = String(cent % P1X_PER_DOLAR).padStart(2, '0')", "const kurus = String(cent % P1X_PER_DOLAR)"),
    ("M6", "KIRMIZI", "f · kısa yuvarlama half-up (Intl gibi)", PARA,
     "let onda = asagiBol(cent, 10 ** (3 * kademe + 1))", "let onda = Math.round(cent / 10 ** (3 * kademe + 1))"),
    ("M7", "KIRMIZI", "f · TR kısa harfler EN", PARA,
     "tr: ['', '\\u00A0B', '\\u00A0Mn', '\\u00A0Mr', '\\u00A0Tn'],", "tr: ['', 'K', 'M', 'B', 'T'],"),
    ("M8", "KIRMIZI", "f · bölünmez boşluk düz boşluk", PARA,
     "tr: ['', '\\u00A0B', '\\u00A0Mn', '\\u00A0Mr', '\\u00A0Tn'],", "tr: ['', ' B', ' Mn', ' Mr', ' Tn'],"),
    ("M9", "KIRMIZI", "f · negatif 999.9'a kırpıldı (kayıp küçük)", PARA,
     "    kademe += 1\n    onda = asagiBol(cent, 10 ** (3 * kademe + 1))", "    onda = onda < 0 ? -9_999 : 9_999"),
    ("M10", "KIRMIZI", "h · künye TR bloğu EN tutar", "src/features/items/kunye/kunye.derle.ts",
     "dolar: sanalDolarMetni(p.p1xCost, 'tr'),", "dolar: sanalDolarMetni(p.p1xCost, 'en'),"),
    ("M11", "KIRMIZI", "h · ödül özeti TR'de EN söz", "src/features/leaderboard/reward/odul-ozeti.ts",
     "tr: { tanimsiz: 'ÖDÜL TANIMSIZ', bilinmeyenTutar: '? sanal $',", "tr: { tanimsiz: 'ÖDÜL TANIMSIZ', bilinmeyenTutar: '? virtual $',"),
    ("M12", "KIRMIZI", "h · bildirim tek dil (yerel harita düştü)", "src/features/leaderboard/reward/odul-ozeti.ts",
     "return { 'tr-TR': odulOzeti(rewards, 'tr', adlar),", "return { 'tr-TR': odulOzeti(rewards, 'en', adlar),"),
    ("M13", "KIRMIZI", "g · forge TR çift birim geri geldi", "src/features/sk-forge/engel.rules.ts",
     "tr: `Bu adım sanal ${dolar(e.usd ?? 0, 'tr')} ister.`,", "tr: `Bu adım ${dolar(e.usd ?? 0, 'tr')} sanal dolar ister.`,"),
    ("M14", "KIRMIZI", "g · kampanya TR çift birim geri geldi", "src/content/odul-kampanya/odul-kampanya.icerik.ts",
     "'İlk {gun} gün boyunca her gün sanal {gunluk}.", "'İlk {gun} gün boyunca her gün sanal $ olarak {gunluk}."),
    ("M15", "KIRMIZI", "b · kampanya tutarı cümlenin dilinde değil", "src/features/reward/campaign/kampanya-metni.ts",
     ".replace(/\\{gunluk\\}/g, sanalDolarMetni(sayilar.gunlukP1x, dil))", ".replace(/\\{gunluk\\}/g, sanalDolarMetni(sayilar.gunlukP1x, 'en'))"),
    ("M16", "KIRMIZI", "S7 · ⓘ TR en-US kalıntı geri geldi", "src/content/sk/info-tr/overlay.icerik.tr.json",
     "yalnız $10.000 ve üstü bakiyeyle", "yalnız $10,000 ve üstü bakiyeyle"),
    ("M17", "KIRMIZI", "S8 · ⓘ TR EN kısa harf geri geldi", "src/content/sk/info-tr/terminal.icerik.tr.json",
     "$150 B JUP'ta", "$150K JUP'ta"),
    ("M18", "KIRMIZI", "c · kaynak izi TR $ sonda geri geldi", "src/content/sk/kaynak-izi/kayit.json",
     "risk $100, başlangıç $10.000", "risk 100 $, başlangıç $10.000"),
    ("M19", "KIRMIZI", "g · ⓘ TR çift birim geri geldi", "src/content/sk/info-tr/wallet.icerik.tr.json",
     "bir kerelik sanal $10.000 eklenir", "bir kerelik $10.000 sanal dolar eklenir"),
    ("M20", "KIRMIZI", "a · ⓘ EN'de TR grubu", "src/content/sk/info/wallet.icerik.json",
     "a one-time $10,000 in virtual dollars", "a one-time $10.000 in virtual dollars"),
    ("M21", "KIRMIZI", "T3 · TS TR alanı en-US", "src/content/av-defteri/av-defteri.icerik.ts",
     "ornekTR: '$24.000,00 kaldı',", "ornekTR: '$24,000.00 kaldı',"),
    # ── ikinci dilim (KARAR 52 i): fiyat, Gold, KEYS, adet, yüzde ──
    ("M22", "KIRMIZI", "i · sayı ayracı dili yok sayıyor", SAYI,
     "  const { binlik, ondalik } = AYRAC[dil]\n  return isaret + grupla(tam, binlik)",
     "  const { binlik, ondalik } = AYRAC.en\n  return isaret + grupla(tam, binlik)"),
    ("M23", "KIRMIZI", "i · TR yüzdede % sonda", SAYI,
     "return dil === 'tr' ? `${isaret}%${govde}` : `${isaret}${govde}%`", "return `${isaret}${govde}%`"),
    ("M24", "KIRMIZI", "i · sıfıra yuvarlanan negatif '-' taşıyor", SAYI,
     "const isaret = sifir ? '' : n < 0 ? '-' : isaretli ? '+' : ''", "const isaret = n < 0 ? '-' : isaretli && !sifir ? '+' : ''"),
    ("M25", "KIRMIZI", "i · fiyat hanesi bozuk (KARAR 154 a: 1–1000 bandı 3 haneye döndü)", SAYI, "if (p >= 1) return 2", "if (p >= 1) return 3"),
    ("M26", "KIRMIZI", "i · dize biçimleyici ondalığı çevirmiyor", SAYI,
     "grupla(tam.replace(/^0+(?=\\d)/, ''), binlik) + (kesir ? ondalik + kesir : '')",
     "grupla(tam.replace(/^0+(?=\\d)/, ''), binlik) + (kesir ? '.' + kesir : '')"),
    ("M27", "KIRMIZI", "i · ajan TR fiyatı EN", "src/features/sk-ajan/ajan.rules.ts",
     "pozisyonun likidasyona yakın: $${fmtPrice(price, 'tr')}", "pozisyonun likidasyona yakın: $${fmtPrice(price, 'en')}"),
    ("M28", "KIRMIZI", "i · ajan TR yüzdesi EN", "src/features/sk-ajan/ajan.rules.ts",
     "beş dakikada ${fmtPct(pct, 'tr')} oynadı", "beş dakikada ${fmtPct(pct, 'en')} oynadı"),
    ("M29", "KIRMIZI", "i · kesim özeti TR KEYS EN", "src/features/sk-ajan/ajan.rules.ts",
     # Blok 105 (KARAR 79): ajan özeti iki dilde `kesimOzetMetni`den — çapa oraya taşındı
     "tr: kesimOzetMetni(t, 'tr') }", "tr: kesimOzetMetni(t, 'en') }"),
    ("M30", "KIRMIZI", "i · ajan bildirim fiyatı tek dil", "src/features/sk-ajan/ajan.bildirim.ts",
     "price: { 'en-US': fmtPrice(d.price, 'en'), 'tr-TR': fmtPrice(d.price, 'tr') },",
     "price: { 'en-US': fmtPrice(d.price, 'en'), 'tr-TR': fmtPrice(d.price, 'en') },"),
    ("M31", "KIRMIZI", "i · forge TR gold EN", "src/features/sk-forge/engel.rules.ts",
     "tr: `Bu adım ${para(e.gold ?? 0, 'tr')} gold ister.`", "tr: `Bu adım ${para(e.gold ?? 0, 'en')} gold ister.`"),
    ("M32", "KIRMIZI", "i · forge TR KEYS EN", "src/features/sk-forge/engel.rules.ts",
     "tr: `Bu adım ${k(e.keys, 'tr')} ister.", "tr: `Bu adım ${k(e.keys, 'en')} ister."),
    ("M33", "KIRMIZI", "i · ödül özeti Gold ham sayı", "src/features/leaderboard/reward/odul-ozeti.ts",
     "typeof o.amount === 'number' ? sayiMetni(o.amount, dil) : (o.amount ?? '?')} Gold`",
     "o.amount ?? '?'} Gold`"),
    # Blok 105 (KARAR 79): `fmtKeys` kalktı; kesim özeti KEYS'i `keysMetni`den alır — kopya geri gelirse kırmızı
    ("M34", "KIRMIZI", "i · kesim KEYS toFixed kopyasına döndü", "src/features/sk-kesim/kesim.rules.ts",
     "t.keyUnits > 0 ? `+${keysMetni(t.keyUnits, dil)}` : '',",
     "t.keyUnits > 0 ? `+${(t.keyUnits / KEY_PER_KEYS).toFixed(2)} KEYS` : '',"),
    ("M35", "KIRMIZI", "T1b · ⓘ TR birimli sayı en-US", "src/content/sk/info-tr/boards.icerik.tr.json",
     "kulvar başına 1.250 KEYS", "kulvar başına 1,250 KEYS"),
    ("M36", "KIRMIZI", "T2b · ⓘ EN birimli sayı TR", "src/content/sk/info/boards.icerik.json",
     "(1,250 KEYS per lane)", "(1.250 KEYS per lane)"),
    # ── Train ders JSON'u (sk-tr-para-kok · 10-03): iki dil tek dosyada ──
    ("M37", "KIRMIZI", "T3 · Train ders TR alanı en-US grup", "src/content/sk/train/dersler/p05.json",
     "Büyüklük: giriş başına sanal $1.000.", "Büyüklük: giriş başına sanal $1,000."),
    ("M38", "KIRMIZI", "T3 · Train ders EN alanı TR grup", "src/content/sk/train/dersler/p05.json",
     "Size: VIRTUAL $1,000 per entry.", "Size: VIRTUAL $1.000 per entry."),
    ("K4", "YESIL", "KONTROL: Train ders EN'de EN grup serbest", "src/content/sk/train/dersler/p02.json",
     "You start with VIRTUAL $10,000.", "You start with VIRTUAL $10,000 ($10K)."),
    # ── Kaynak izi balonu (sk-tr-onay4 · 10-03): sonda `$` ve sonda rol terimi ──
    # (10-08: M39 çapası "1×" yazıyordu, dosyada "1x" → UYGULANMADI'ydı; düzeltildi)
    ("M39", "KIRMIZI", "T1 · balon TR sonda $", "src/content/sk/kaynak-izi/kayit.json",
     "1x ATR stop, sanal $1.000 başlangıç.", "1x ATR stop, 1.000 $ başlangıç."),
    ("M40", "KIRMIZI", "T1 · balon TR sayı önde sanal $ sonda", "src/content/sk/kaynak-izi/kayit.json",
     "Arena: eşit sanal $1.000 bakiye", "Arena: eşit 1.000 sanal $ bakiye"),
    ("M41", "KIRMIZI", "T2 · balon EN sayı önde VIRTUAL $ sonda", "src/content/sk/kaynak-izi/kayit.json",
     "Arena: equal VIRTUAL $1,000 balance", "Arena: equal 1,000 VIRTUAL $ balance"),
    # ── S-K6 (KARAR 62 · K6 notu §3.2 · 10-07): kaldıraç, çarpan, eksen, tam yarım ──
    ("M42", "KIRMIZI", "62a · kaldıraç dili yok sayıyor (hep EN)", SAYI,
     "  return sayiMetni(x, dil, { min: hane, max: hane }) + 'x'", "  return x.toFixed(hane) + 'x'"),
    ("M43", "KIRMIZI", "62b · kaldıraç glifi ×", SAYI,
     "  return sayiMetni(x, dil, { min: hane, max: hane }) + 'x'", "  return sayiMetni(x, dil, { min: hane, max: hane }) + '×'"),
    ("M44", "KIRMIZI", "62c · çarpan önde x", SAYI,
     "  return sayiMetni(x, dil, hane) + 'x'", "  return 'x' + sayiMetni(x, dil, hane)"),
    ("M45", "KIRMIZI", "K6-b · eksen hanesi etiket başına (fiyatBasamagi)", SAYI,
     "  return sayiMetni(n, dil, { min: hane, max: hane })\n}", "  return fiyatSayisi(n, dil)\n}"),
    ("M46", "KIRMIZI", "tam yarım çifte yuvarlandı (printf gibi)", SAYI,
     "Math.abs(n).toFixed(max).split('.')",
     "(Math.abs(n) * 10 ** max % 1 === 0.5 && Math.floor(Math.abs(n) * 10 ** max) % 2 === 0 ? Math.floor(Math.abs(n) * 10 ** max) / 10 ** max : Math.abs(n)).toFixed(max).split('.')"),
    ("M47", "KIRMIZI", "62d · fmtLeverage dili yok sayıyor", "src/features/sk-klavye/keyboard.rules.ts",
     "  return kaldiracMetni(x, dil, 1)", "  return kaldiracMetni(x, 'en', 1)"),
    ("M48", "KIRMIZI", "kesin değer yerine en kısa yazım (Intl gibi)", SAYI,
     "Math.abs(n).toFixed(max).split('.')",
     "new Intl.NumberFormat('en-US', { minimumFractionDigits: max, maximumFractionDigits: max, useGrouping: false }).format(Math.abs(n)).split('.')"),
    # ── TR yüzde önde (KARAR 52 i · sk-k6-ek 10-08): ⓘ TR'de sonda `85%` ──
    ("M49", "KIRMIZI", "i · ⓘ TR sonda yüzde geri geldi", "src/content/sk/info-tr/overlay.icerik.tr.json",
     "SAKLA'nın yanında %85 GERİ SAT durur", "KEEP'in yanında SELL BACK 85% durur"),
    ("K6", "YESIL", "KONTROL: TR ajan komut örneği (trail 1%) etiket", "src/content/sk/i18n/tr/ajan.json",
     "trail 1% · close", "trail 2% · close"),
    ("K5", "YESIL", "KONTROL: çıplak (sanal $) rol terimi serbest", "src/content/sk/train/dersler/p08.json",
     "Her dolum %0,1 ücret öder (sanal $).", "Her dolum %0,1 ücret öder (yalnız sanal $)."),
    # ── T1c · TR'de para biriminin İngilizce adı yok (sk-tr-sanal · 10-08): ad SANAL $ ──
    ("M50", "KIRMIZI", "T1c · i18n TR künye VIRTUAL $", "src/content/sk/i18n/tr/train.json",
     "Eğitim · SANAL $ · yatırım tavsiyesi değil", "Eğitim · VIRTUAL $ · yatırım tavsiyesi değil"),
    ("M51", "KIRMIZI", "T1c · ⓘ TR Train VIRTUAL $", "src/content/sk/info-tr/train.icerik.tr.json",
     "Her dolum %0,1 ücret öder (sanal $); derinlik", "Her dolum %0,1 ücret öder (VIRTUAL $); derinlik"),
    ("M52", "KIRMIZI", "T1c · Train ders TR VIRTUAL $", "src/content/sk/train/dersler/p01.json",
     "Her tur SL'de sanal $100 riske eder.", "Her tur SL'de VIRTUAL $100 riske eder."),
    ("M53", "KIRMIZI", "T1c · balon TR VIRTUAL $", "src/content/sk/kaynak-izi/kayit.json",
     "Derslerdeki sanal $ tutarları", "Derslerdeki VIRTUAL $ tutarları"),
    ("M54", "KIRMIZI", "T1c · Train zili TR VIRTUAL $", "src/features/sk-train/zil.metni.ts",
     "tr: 'sanal $' }", "tr: 'VIRTUAL $' }"),
    ("M55", "KIRMIZI", "T1c · tr-TR bildirim Virtual $", "src/seed/notification-templates.data.ts",
     "emrin {{price}} fiyattan doldu. Canlı veri · Sanal $.", "emrin {{price}} fiyattan doldu. Live Data · Virtual $."),
    ("K7", "YESIL", "KONTROL: EN künyede VIRTUAL $ serbest", "src/content/sk/i18n/en/train.json",
     "Education · VIRTUAL $ · not investment advice", "Education · VIRTUAL $ · never investment advice"),
    # ── T1d · TR'de canlı rozetin EN adı yok (sk-tr-rozet-adi · 10-08, KARAR 58 a) ──
    ("M56", "KIRMIZI", "T1d · ⓘ TR OFFLINE geri geldi", "src/content/sk/info-tr/terminal.icerik.tr.json",
     "Fiyat ÇEVRİMDIŞI iken hiçbir şey denetlenmez.", "Fiyat OFFLINE iken hiçbir şey denetlenmez."),
    ("M57", "KIRMIZI", "T1d · ⓘ TR LIVE geri geldi", "src/content/sk/info-tr/terminal.icerik.tr.json",
     "CANLI ve ÇEVRİMDIŞI fiyatlar", "LIVE ve ÇEVRİMDIŞI fiyatlar"),
    ("M58", "KIRMIZI", "T1d · balon TR CONNECTING geri geldi", "src/content/sk/kaynak-izi/kayit.json",
     "Canlı rozet: CANLI, ÇEVRİMDIŞI ya da BAĞLANIYOR", "Canlı rozet: CANLI, ÇEVRİMDIŞI ya da CONNECTING"),
    ("K8", "YESIL", "KONTROL: EN ⓘ OFFLINE serbest", "src/content/sk/info/terminal.icerik.json",
     "LIVE and OFFLINE prices", "LIVE and OFFLINE prices (feed)"),
    ("K3", "YESIL", "KONTROL: TR komut örneği (swap 0.5 SOL) sayı kuralı dışı", "src/content/sk/info-tr/agent.icerik.tr.json",
     "swap 0.5 SOL to KEYS on-chain", "swap 0.25 SOL to KEYS on-chain"),
    ("K1", "YESIL", "KONTROL: yorumdaki en-US tutar oyuncuya gitmez", PARA,
     "export const P1X_PER_DOLAR = 100\n", "export const P1X_PER_DOLAR = 100\n// kontrol: '$10,000' yorumda\n"),
    ("K2", "YESIL", "KONTROL: EN metinde EN kısa biçim serbest", "src/content/sk/info/wallet.icerik.json",
     "a one-time $10,000 in virtual dollars", "a one-time $10,000 ($10K) in virtual dollars"),
]


def yedek_yolu(p: Path) -> Path:
    return p.with_name(p.name + ".MUTYEDEK")


def artik_geri_yukle() -> None:
    for p in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in p.parts:
            continue
        hedef = p.with_name(p.name[: -len(".MUTYEDEK")])
        shutil.move(str(p), str(hedef))
        print(f"  ↺ yarım kalan mutasyon geri yüklendi: {hedef.relative_to(KOK)}")


def kos() -> tuple[bool, str]:
    # MUT_NOBET=tests/icerik/sayi-bicimi.test.ts → yalnız o nöbet (DB'siz alt küme; paylaşılan test DB'sine dokunmaz)
    nobetler = [n for n in os.environ.get("MUT_NOBET", "").split(",") if n] or NOBETLER
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *nobetler],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    artik_geri_yukle()
    karne: list[str] = []
    yesil, sayim = kos()
    karne.append(f"M0    taban                                   bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
    if not yesil:
        print("\n".join(karne))
        print("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    # MUT_SADECE=M37,M38,K4 → yalnız adı verilen mutasyonlar (alt küme karnesi)
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni in secili:
        p = KOK / dosya
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            uygulanmadi += 1
            karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc=UYGULANMADI  !!! ESLESMEDI — KANIT DEGIL !!!")
            continue
        shutil.copy2(p, yedek_yolu(p))
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            yesil, sayim = kos()
        finally:
            shutil.move(str(yedek_yolu(p)), str(p))
        sonuc = "YESIL" if yesil else "KIRMIZI"
        hukum = "TUTTU" if sonuc == bekle else "!!! KACIRDI !!!"
        if sonuc == bekle:
            tuttu += 1
        else:
            kacirdi += 1
        karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc={sonuc:7}  {hukum}  {sayim}")
    # GERİ AL: mutasyonlar geri yüklendikten sonra taban yeniden yeşil olmalı
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
