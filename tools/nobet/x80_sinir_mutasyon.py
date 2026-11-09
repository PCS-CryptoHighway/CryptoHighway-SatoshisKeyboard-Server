#!/usr/bin/env python3
"""X80 · eşik sınırı mutasyonu (P17 · P09 · P10 · P18 + ortak süre tavanı). X13 deseni: her mutant tek karşılaştırmayı
katı ↔ eşitli çevirir; hedef testler izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile.
İki kademe: önce saf testler, sağ kalırsa DB testleri de. Kilit mutant başına alınır (komşu süitler araya girebilsin).
Kullanım: python3 tools/nobet/x80_sinir_mutasyon.py <Server kökü> [ön ek ...]   (ör. k r  ya da tam ad)"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
KILIT = os.path.expanduser('~/sk-data/log/server-tam-suit.lock')
D = 'src/features/sk-train/kalip/'
KR, RJ, IK, AK, ST = D + 'kabul-ret.ts', D + 'rejim.ts', D + 'ikili.ts', D + 'akis.ts', D + 'sure.tavani.ts'
t = lambda *a: [f'tests/sk/sk-train-{x}.test.ts' for x in a]
HEDEF = {
    'k': (t('x80-sinir', 'kalip-p17', 'p17-vektor'), t('p17-db')),
    'r': (t('x80-sinir', 'kalip-p09', 'sure'), t('uyku')),
    'i': (t('x80-sinir', 'kalip-p10'), t('p10-db')),
    'a': (t('x80-sinir', 'kalip-p18', 'p18-kart', 'p18-vektor'), t('p18-kayit', 'p18-okuma', 'p18-db')),
    's': (t('sure'), t('sure-p04')),
}
MUTANTLAR = [
    # ── P17 kabul-ret ──
    ('k01-sure-dolumu-gte', KR, 't - z.lockT > s.EXPIRE', 't - z.lockT >= s.EXPIRE'),
    ('k02-ihtiyac-kilit-lt', KR, 'if (g + DAKIKA_MS - 1 <= z.lockT) return false', 'if (g + DAKIKA_MS - 1 < z.lockT) return false'),
    ('k03-ihtiyac-destek-lt', KR, "return z.side === 'S' ? l <= z.y1 : h >= z.y0", "return z.side === 'S' ? l < z.y1 : h >= z.y0"),
    ('k04-ihtiyac-direnc-gt', KR, "return z.side === 'S' ? l <= z.y1 : h >= z.y0", "return z.side === 'S' ? l <= z.y1 : h > z.y0"),
    ('k05-ihtiyac-away-destek-gt', KR, 'h >= z.y1 + s.AWAY * z.atr', 'h > z.y1 + s.AWAY * z.atr'),
    ('k06-ihtiyac-away-direnc-lt', KR, 'l <= z.y0 - s.AWAY * z.atr', 'l < z.y0 - s.AWAY * z.atr'),
    ('k07-hist-yuksek-gt', KR, 'const hit = c.high >= y0 && c.low <= y1', 'const hit = c.high > y0 && c.low <= y1'),
    ('k08-hist-dusuk-lt', KR, 'const hit = c.high >= y0 && c.low <= y1', 'const hit = c.high >= y0 && c.low < y1'),
    ('k09-hist-kapanis-alt-gt', KR, 'if (c.close >= y0 && c.close <= y1) closes++', 'if (c.close > y0 && c.close <= y1) closes++'),
    ('k10-hist-kapanis-ust-lt', KR, 'if (c.close >= y0 && c.close <= y1) closes++', 'if (c.close >= y0 && c.close < y1) closes++'),
    ('k11-saat-kapanis-gte', KR, 'if (saat + s.IVMS > t ||', 'if (saat + s.IVMS >= t ||'),
    ('k12-saat-tekrar-lt', KR, 'saat <= d.kapanisSaati', 'saat < d.kapanisSaati'),
    # k13 `g <= d.dakikaMs` → `<` EŞDEĞER: aynı g'de ikinci dakikaBasi etkisiz (saat kapanışı kapanisSaati ile tek; süre dolumu aynı t ile
    # aynı sonuç; o dakikanın fiyatı henüz kapanmamış saatte). Korkuluk performans için, davranış için değil.
    ('k14-best-touch-lte', KR, 'm.openTime < z.touchT!', 'm.openTime <= z.touchT!'),
    ('k15-void-kilit-gte', KR, 'aktifMi(z) && g + DAKIKA_MS - 1 > z.lockT', 'aktifMi(z) && g + DAKIKA_MS - 1 >= z.lockT'),
    ('k16-karne-esigi-gt', KR, 'const hazir = t.length >= KABUL_RET_KARNE_ESIGI', 'const hazir = t.length > KABUL_RET_KARNE_ESIGI'),
    ('k17-wicky-gt', KR, 'z.ol.fitil >= s.WICKY', 'z.ol.fitil > s.WICKY'),
    ('k18-wicky-lte', KR, 'z.ol.fitil < s.WICKY', 'z.ol.fitil <= s.WICKY'),
    ('k19-many-gt', KR, 'z.ol.ziyaret >= s.MANY', 'z.ol.ziyaret > s.MANY'),
    ('k20-cizim-mum-lt', KR, 'if (m1.length <= CIZIM_MUM_ESIGI)', 'if (m1.length < CIZIM_MUM_ESIGI)'),
    ('k21-kilit-dakika-gte', KR, 'if (g > kilitDk + DAKIKA_MS) return false', 'if (g >= kilitDk + DAKIKA_MS) return false'),
    ('k22-tur-boyu-gt', KR, 'onceki.bolgeler.length >= TUR_BOYU', 'onceki.bolgeler.length > TUR_BOYU'),
    ('k23-aktif-anlik-lte', KR, 'k.baglam.aktif < onceki', 'k.baglam.aktif <= onceki'),
    ('k24-sira-anlik-gt', KR, 'z.n >= k.baglam.n', 'z.n > k.baglam.n'),
    # ── P09 rejim ──
    ('r01-kutu-lte', RJ, 'if (kapanmis.length < s.BOXN) return null', 'if (kapanmis.length <= s.BOXN) return null'),
    ('r02-range-alt-gt', RJ, "if (kapanis >= z.alt && kapanis <= z.ust) return 'range'", "if (kapanis > z.alt && kapanis <= z.ust) return 'range'"),
    ('r03-range-ust-lt', RJ, "if (kapanis >= z.alt && kapanis <= z.ust) return 'range'", "if (kapanis >= z.alt && kapanis < z.ust) return 'range'"),
    ('r04-away-gt', RJ, "return disari >= s.AWAY * z.atr ? 'trend' : 'mixed'", "return disari > s.AWAY * z.atr ? 'trend' : 'mixed'"),
    ('r05-yer-alt-gt', RJ, "if (p >= z.alt && p <= z.ust) return { yer: 'ICERIDE'", "if (p > z.alt && p <= z.ust) return { yer: 'ICERIDE'"),
    ('r06-yer-ust-lt', RJ, "if (p >= z.alt && p <= z.ust) return { yer: 'ICERIDE'", "if (p >= z.alt && p < z.ust) return { yer: 'ICERIDE'"),
    ('r07-yan-ust-gte', RJ, "const x = c > z.ust ? 'u' : c < z.alt ? 'd' : null", "const x = c >= z.ust ? 'u' : c < z.alt ? 'd' : null"),
    ('r08-yan-alt-lte', RJ, "const x = c > z.ust ? 'u' : c < z.alt ? 'd' : null", "const x = c > z.ust ? 'u' : c <= z.alt ? 'd' : null"),
    ('r09-mum-ust-gte', RJ, "const x = c.close > z.ust ? 'u' : c.close < z.alt ? 'd' : null", "const x = c.close >= z.ust ? 'u' : c.close < z.alt ? 'd' : null"),
    ('r10-mum-alt-lte', RJ, "const x = c.close > z.ust ? 'u' : c.close < z.alt ? 'd' : null", "const x = c.close > z.ust ? 'u' : c.close <= z.alt ? 'd' : null"),
    ('r11-tur-dolu-gt', RJ, "if (okumalar.length >= s.MAXO) return { neden: 'TUR_DOLU'", "if (okumalar.length > s.MAXO) return { neden: 'TUR_DOLU'"),
    # r12 `açık ≥ MAXO` → `>` EŞDEĞER: açık sayısı ≤ okuma sayısı < MAXO (bir üst satır TUR_DOLU); dal ölü. Ürün değişmez ilkesiyle duruyor.
    ('r13-since-gt', RJ, 'c.openTime >= sonKilit', 'c.openTime > sonKilit'),
    ('r14-space-lte', RJ, 'if (since < s.SPACE) {', 'if (since <= s.SPACE) {'),
    ('r15-beklenen-lt', RJ, 'm.openTime <= beklenen', 'm.openTime < beklenen'),
    ('r16-win-bas-lte', RJ, 'c.openTime < z.winStart || c.openTime >= z.winEnd', 'c.openTime <= z.winStart || c.openTime >= z.winEnd'),
    ('r17-win-son-gt', RJ, 'c.openTime < z.winStart || c.openTime >= z.winEnd', 'c.openTime < z.winStart || c.openTime > z.winEnd'),
    ('r18-win-sayi-gt', RJ, 'if (z.k >= s.WIN) {', 'if (z.k > s.WIN) {'),
    ('r19-eksik-bas-lte', RJ, 'g < z.winStart || g >= z.winEnd', 'g <= z.winStart || g >= z.winEnd'),
    ('r20-eksik-son-gt', RJ, 'g < z.winStart || g >= z.winEnd', 'g < z.winStart || g > z.winEnd'),
    ('r21-narrow-lt', RJ, 'z.yukseklikAtr <= s.NARROW', 'z.yukseklikAtr < s.NARROW'),
    ('r22-narrow-gte', RJ, 'z.yukseklikAtr > s.NARROW', 'z.yukseklikAtr >= s.NARROW'),
    ('r23-diry-gt', RJ, 'z.yonPayi >= s.DIRY', 'z.yonPayi > s.DIRY'),
    ('r24-diry-lte', RJ, 'z.yonPayi < s.DIRY', 'z.yonPayi <= s.DIRY'),
    ('r25-karne-hazir-gt', RJ, 'const hazir = t.length >= s.MAXO', 'const hazir = t.length > s.MAXO'),
    # ── P10 ikili ──
    ('i01-band-ust-gte', IK, "v > s.BAND ? 'BIRLIKTE'", "v >= s.BAND ? 'BIRLIKTE'"),
    ('i02-band-alt-lte', IK, "v < -s.BAND ? 'TERS'", "v <= -s.BAND ? 'TERS'"),
    ('i03-pencere-mum-lte', IK, 'm.closeTime < pencereMs', 'm.closeTime <= pencereMs'),
    ('i04-adim-gte', IK, 'Math.abs(k.tahminAdim) > adimSiniri(s)', 'Math.abs(k.tahminAdim) >= adimSiniri(s)'),
    ('i05-pencere-bugun-gte', IK, 'k.pencereMs > bugun ||', 'k.pencereMs >= bugun ||'),
    ('i06-pencere-omur-lte', IK, 'k.pencereMs < bugun - s.PENCERE_OMRU_GUN * s.IVMS', 'k.pencereMs <= bugun - s.PENCERE_OMRU_GUN * s.IVMS'),
    ('i07-tur-dolu-gt', IK, 'olculenler(tahminler).length >= s.ROUND', 'olculenler(tahminler).length > s.ROUND'),
    ('i08-deneme-aralik-gt', IK, 'simdiMs - x.sonDenemeMs >= s.DENEME_MS', 'simdiMs - x.sonDenemeMs > s.DENEME_MS'),
    ('i09-canli-ara-lt', IK, 'ara <= 2 * s.DENEME_MS', 'ara < 2 * s.DENEME_MS'),
    ('i10-deneme-tavan-gt', IK, 'y.deneme >= s.DENEME_TAVANI', 'y.deneme > s.DENEME_TAVANI'),
    ('i11-canli-tavan-gt', IK, 'y.canliMs >= s.TAVAN_MS', 'y.canliMs > s.TAVAN_MS'),
    ('i12-kapandi-gt', IK, 'olculenler(t).length >= s.ROUND && !bekleyenVar(t)', 'olculenler(t).length > s.ROUND && !bekleyenVar(t)'),
    ('i13-seri-kilit-gt', IK, 'o.length >= s.ROUND ? o[s.ROUND - 1]', 'o.length > s.ROUND ? o[s.ROUND - 1]'),
    # ── P18 akis ──
    ('a01-atr-mum-lte', AK, 'm.acilisMs < W)', 'm.acilisMs <= W)'),
    ('a02-atr-sayi-lte', AK, 'if (k.length < c.atrLook ||', 'if (k.length <= c.atrLook ||'),
    ('a03-dflat-gt', AK, 'Math.abs(dX) >= c.dFlat', 'Math.abs(dX) > c.dFlat'),
    ('a04-pflat-gt', AK, 'Math.abs(pX) >= c.pFlat', 'Math.abs(pX) > c.pFlat'),
    ('a05-taker-canli-gte', AK, 'tb > v) return null\n  const alinan', 'tb >= v) return null\n  const alinan'),
    ('a05b-taker-urun-gte', AK, 'tb > v) return null\n  const o = sayi', 'tb >= v) return null\n  const o = sayi'),
    ('a06-acilis-due-lt', AK, 'simdiMs - F <= c.dueMs', 'simdiMs - F < c.dueMs'),
    ('a07-hukum-acik-gt', AK, 'simdiMs >= W + c.winMs + c.dueMs', 'simdiMs > W + c.winMs + c.dueMs'),
    ('a08-olc-ilk-gt', AK, "return simdiMs >= ilk ? 'olc' : null", "return simdiMs > ilk ? 'olc' : null"),
    ('a09-kayit-ilk-lte', AK, 'k.sonDenemeMs === null ? simdiMs < ilk', 'k.sonDenemeMs === null ? simdiMs <= ilk'),
    ('a10-retry-lte', AK, 'simdiMs - k.sonDenemeMs < c.retryMs', 'simdiMs - k.sonDenemeMs <= c.retryMs'),
    ('a11-cagri-sure-gte', AK, "return simdiMs > k.sonKararMs! ? 'sure' : null", "return simdiMs >= k.sonKararMs! ? 'sure' : null"),
    ('a12-cagri-suruyor-lt', AK, 'if (simdiMs <= k.sonKararMs!) throw', 'if (simdiMs < k.sonKararMs!) throw'),
    ('a13-try-max-gt', AK, 'y.deneme >= c.tryMax', 'y.deneme > c.tryMax'),
    ('a14-try-ms-gt', AK, 'simdiMs - y.ilkDenemeMs >= c.tryMs', 'simdiMs - y.ilkDenemeMs > c.tryMs'),
    ('a15-secim-son-gte', AK, 'if (simdiMs > k.sonKararMs!) throw new TrainHatasi', 'if (simdiMs >= k.sonKararMs!) throw new TrainHatasi'),
    ('a16-kapandi-gt', AK, 'akisSayilanlar(d.kartlar).length >= c.tur', 'akisSayilanlar(d.kartlar).length > c.tur'),
    ('a17-seri-kilit-gt', AK, 's.length >= c.tur ? s[c.tur - 1]', 's.length > c.tur ? s[c.tur - 1]'),
    ('a18-kazandi-gte', AK, 'kazandi: tembel ? isabet > tembel.isabet', 'kazandi: tembel ? isabet >= tembel.isabet'),
    ('a19-tembel-esitlik-gte', AK, 'n[b] > n[a]', 'n[b] >= n[a]'),
    # ── ortak süre tavanı (P04 · P09 · P10 · P17 · P18) ──
    ('s01-zil-gt', ST, 'hatirlat: gecen >= t.IDLE_BELL_MS', 'hatirlat: gecen > t.IDLE_BELL_MS'),
    ('s02-kapanis-gt', ST, 'kapat: gecen >= t.IDLE_CLOSE_MS', 'kapat: gecen > t.IDLE_CLOSE_MS'),
]


def kilitli(fn):
    while True:
        try:
            os.mkdir(KILIT)
            break
        except FileExistsError:
            time.sleep(20)
    try:
        with open(KILIT + '/sahip', 'w') as f:
            f.write(f'536 x80 mutasyon {time.strftime("%H:%M")}\n')
        return fn()
    finally:
        try:
            os.remove(KILIT + '/sahip')
        finally:
            os.rmdir(KILIT)


def kos(testler):
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    saf, db = HEDEF[ad[0]]
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        def koşu():
            rc, c = kos(saf)
            if rc == 0:
                rc, c = kos(db)
            return rc, c
        rc, cikti = kilitli(koşu)
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, f'{time.time() - bas:.0f}s', flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
