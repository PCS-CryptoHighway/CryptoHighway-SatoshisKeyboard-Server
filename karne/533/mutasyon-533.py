# #533 mutasyon karnesi (tür: para). Her mutasyon çalışma ağacına yazılır, src tsc ile derlenir,
# üç #533 test dosyası İZOLE DB'de koşar (scripts/test-izole.sh), kaynak HER durumda geri yazılır.
# Kullanım (Server ağacının kökünde, `.env.test` olan ağaçta):
#   python3 karne/533/mutasyon-533.py <sonuc.json> [kod ...]
# Sonda mutasyonsuz bir KONTROL koşusu yapar (hepsi yeşil olmalı).
# Koşarken bu ağaçta dosya düzenlenmez (betik okuduğu hâli geri yazar); betik alarmla kesilmez.
import json, os, re, signal, subprocess, sys, tempfile, time

if __name__ != "__main__":
    raise ImportError("doğrudan koş")

T = os.getcwd()
assert os.path.isfile(os.path.join(T, 'scripts/test-izole.sh')), 'Server ağacının kökünde koş'
SONUC = sys.argv[1]
SECILEN = set(sys.argv[2:])

G = 'src/features/subscription/grant/subscription-grant.service.ts'
D = 'src/features/subscription/grant/islem-defteri.ts'
P = 'src/features/subscription/subscription-purchase.service.ts'
R = 'src/features/subscription/subscription-restore.service.ts'
W = 'src/features/subscription/subscription.service.ts'

TESTLER = [
    'tests/subscription/islem-tek-paket.test.ts',
    'tests/subscription/islem-defteri.test.ts',
    'tests/subscription/islem-defteri-yapi.test.ts',
]

# (kod, ad, dosya, [(eski, yeni), ...])  — çok dosyalı mutasyonda dosya None, parça (dosya, eski, yeni)
MUT = [
    ('M01', 'paketi bağlı işlem kapıdan geçer (bağlı mı sorusu sökülü)', G,
     [("    if (paketiBagli(kayit)) {\n", "    if (paketiBagli(kayit) && ctx.monthIndex < 0) {\n")]),
    ('M02', 'grantTierRewards işlem kilidini almaz', G,
     [("    await islemKilidi(tx, ctx.islem.platform, ctx.islem.transactionId);\n", "")]),
    ('M03', 'işlem deftere erken girmez (sırası verilmiş işlem iz bırakmaz)', G,
     [("    await islemiGorulduYaz(tx, ctx.islem);\n  }\n\n  // ═══ 🔴 YARIŞ KİLİDİ", "  }\n\n  // ═══ 🔴 YARIŞ KİLİDİ")]),
    ('M04', 'verilen paket işleme bağlanmaz', G,
     [("    await islemePaketBagla(tx, ctx.islem, {\n      reason: ctx.reason,\n      monthIndex: ctx.monthIndex,\n      tierLevel,\n    });\n",
       "    await islemiGorulduYaz(tx, ctx.islem);\n")]),
    ('M05', 'görülen işlem bağlı sayılır (bildirim görülmüş yenilemenin paketini veremez)', D,
     [("  return kayit !== null && kayit.grantReason !== null;\n", "  return kayit !== null;\n")]),
    ('M06', 'bağlama dolu satırın üstüne yazar', D,
     [("    where: { platform: islem.platform, transactionId: islem.transactionId, grantReason: null },\n",
       "    where: { platform: islem.platform, transactionId: islem.transactionId },\n")]),
    ('M07', 'defter araması sağlayıcıya bakmaz (hep APPLE)', D,
     [("    where: { platform_transactionId: { platform, transactionId } },\n",
       "    where: { platform_transactionId: { platform: 'APPLE', transactionId } },\n")]),
    ('M08', 'satın alma ucu işlem kilidini almaz (eşzamanlı kopya satırı eski hâliyle okur)', P,
     [("      await islemKilidi(tx, islem.platform, islem.transactionId);\n", "")]),
    ('M09', 'satın alma ucu yalnız PAKETİ BAĞLI işlemi tanır (görülmüş işlem yeni sayılır)', P,
     [("        const islemGorulmus = oncekiKayit !== null;\n",
       "        const islemGorulmus = oncekiKayit !== null && oncekiKayit.grantReason !== null;\n")]),
    ('M10', 'yükseltme dalında görülmüş işlem kapısı yok', P,
     [("gercekYukseltme && islemGorulmus) {\n", "gercekYukseltme && islemGorulmus && newTierLevel > 9) {\n")]),
    ('M11', 'süresi geçmiş dönüş dalında görülmüş işlem kapısı yok', P,
     [("          if (tierLevel >= 1 && tierLevel <= 4 && islemGorulmus) {\n",
       "          if (tierLevel >= 1 && tierLevel <= 4 && islemGorulmus && tierLevel > 9) {\n")]),
    ('M12', 'satın alma ucu değerlendirdiği işlemi deftere yazmaz', P,
     [("        await islemiGorulduYaz(tx, islem);\n\n        logger.info('subscription.purchase.upgraded', {\n",
       "        logger.info('subscription.purchase.upgraded', {\n")]),
    ('M13', 'satın alma ucu satırın eski son işlemini deftere yazmaz', P,
     [("        if (existing.latestTransactionId) {\n          await islemiGorulduYaz(tx, {\n",
       "        if (existing.latestTransactionId && existing.latestTransactionId.length < 0) {\n          await islemiGorulduYaz(tx, {\n")]),
    ('M14', 'ilk paket işleme bağlanmaz', P,
     [("            priceCurrency: validationResult.priceCurrency,\n            islem,\n          },\n          tx,\n        );\n      } else {\n        logger.warn('subscription.purchase.unknownTierLevel', {\n",
       "            priceCurrency: validationResult.priceCurrency,\n          },\n          tx,\n        );\n      } else {\n        logger.warn('subscription.purchase.unknownTierLevel', {\n")]),
    ('M15', 'yükseltme paketi işleme bağlanmaz', P,
     [("                // Yükseltmede Apple ORANTILI ücret alır — tek gerçek kaynak bu.\n                priceMilliunits: validationResult.priceMilliunits,\n                priceCurrency: validationResult.priceCurrency,\n                islem,\n",
       "                // Yükseltmede Apple ORANTILI ücret alır — tek gerçek kaynak bu.\n                priceMilliunits: validationResult.priceMilliunits,\n                priceCurrency: validationResult.priceCurrency,\n")]),
    ('M16', 'süresi geçmiş dönüş paketi işleme bağlanmaz', P,
     [("                monthIndex,\n                priceMilliunits: validationResult.priceMilliunits,\n                priceCurrency: validationResult.priceCurrency,\n                islem,\n",
       "                monthIndex,\n                priceMilliunits: validationResult.priceMilliunits,\n                priceCurrency: validationResult.priceCurrency,\n")]),
    ('M17', 'geri yükleme paketi işleme bağlamaz', R,
     [("      monthIndex: 0,\n      islem,\n    },\n    tx,\n  );\n};\n", "      monthIndex: 0,\n    },\n    tx,\n  );\n};\n")]),
    ('M18', 'geri yükleme satırın eski son işlemini deftere yazmaz', R,
     [("          existingSubscription.latestTransactionId !== validationResult.transactionId\n        ) {\n",
       "          existingSubscription.latestTransactionId === validationResult.transactionId\n        ) {\n")]),
    ('M19', 'geri yükleme arşiv kapısında işlemi deftere yazmaz', R,
     [("    await islemiGorulduYaz(tx, islem);\n    return;\n  }\n", "    return;\n  }\n")]),
    ('M20', 'geri yükleme (mevcut satır) işlem kilidini almaz', R,
     [("        await islemKilidi(tx, PaymentProvider.GOOGLE, validationResult.transactionId);\n        const updated = await tx.userSubscription.update({\n",
       "        const updated = await tx.userSubscription.update({\n")]),
    ('M21', 'yenileme bildirimi işlem kimliğini geçirmez', W,
     [("            // #533 — paket yenilemenin KENDİ işlemine bağlanır.\n            transactionInfo.transactionId,\n", "")]),
    ('M22', 'yenileme bildirimi işlemi yanlış sağlayıcıyla yazar', W,
     [("        platform: PaymentProvider.APPLE,\n        transactionId: islemKimligi,\n",
       "        platform: PaymentProvider.GOOGLE,\n        transactionId: islemKimligi,\n")]),
    ('M23', '"görüldü" yazımı var olan satırda düşer (çakışmayı yutmaz)', D,
     [("        source: islem.kaynak,\n      },\n    ],\n    skipDuplicates: true,\n  });\n}\n\n/**\n * Az önce VERİLEN",
       "        source: islem.kaynak,\n      },\n    ],\n    skipDuplicates: false,\n  });\n}\n\n/**\n * Az önce VERİLEN")]),
    # İKİ KATMAN BİRLİKTE: bağlı işlem hem `grantTierRewards` kapısında hem satın alma ucunun iki dalında
    # durdurulur (M01 · M10 · M11 tek tek sökülünce H1 / H2 öteki katmanla yeşil kalır). Üçü birden sökülünce
    # sözleşme testleri kırmızıya dönmeli — iki katmanın da gerçekten taşıdığının kanıtı.
    ('M24', 'iki katman birlikte sökülü (M01 + M10 + M11): bağlı işlem hiçbir kapıda durmaz', None,
     [(G, "    if (paketiBagli(kayit)) {\n", "    if (paketiBagli(kayit) && ctx.monthIndex < 0) {\n"),
      (P, "gercekYukseltme && islemGorulmus) {\n", "gercekYukseltme && islemGorulmus && newTierLevel > 9) {\n"),
      (P, "          if (tierLevel >= 1 && tierLevel <= 4 && islemGorulmus) {\n",
       "          if (tierLevel >= 1 && tierLevel <= 4 && islemGorulmus && tierLevel > 9) {\n")]),
]


def kos(komut, sure):
    """Kendi oturum grubunda koşar; süre aşılırsa YALNIZ o grup kapatılır."""
    p = subprocess.Popen(komut, cwd=T, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=sure)
        return p.returncode, cikti
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        cikti, _ = p.communicate()
        return 124, cikti + '\n[ZAMAN ASIMI]'


sonuclar = []
if os.path.exists(SONUC):
    sonuclar = json.load(open(SONUC, encoding='utf8'))
bitenler = {s['kod'] for s in sonuclar}

for kod, ad, dosya, parcalar in MUT:
    if SECILEN and kod not in SECILEN:
        continue
    if kod in bitenler and not SECILEN:
        continue
    uclu = [(dosya, a, b) for a, b in parcalar] if dosya else list(parcalar)
    asillar = {}
    yeniler = {}
    for d, a, b in uclu:
        yol = os.path.join(T, d)
        if d not in asillar:
            asillar[d] = open(yol, encoding='utf8').read()
            yeniler[d] = asillar[d]
        assert yeniler[d].count(a) == 1, (kod, yeniler[d].count(a), a[:60])
        yeniler[d] = yeniler[d].replace(a, b)
    assert all(yeniler[d] != asillar[d] for d in asillar), kod
    kayit = {'kod': kod, 'ad': ad, 'dosya': dosya or sorted(asillar)}
    bas = time.time()
    try:
        for d in asillar:
            open(os.path.join(T, d), 'w', encoding='utf8').write(yeniler[d])
        rc, cikti = kos(['node', '--max-old-space-size=4096', './node_modules/typescript/bin/tsc',
                         '--noEmit', '-p', 'tsconfig.json'], 600)
        if rc != 0:
            kayit.update(sonuc='DERLENMEDI', ayrinti=cikti[-600:])
        else:
            with tempfile.TemporaryDirectory() as tmp:
                js = os.path.join(tmp, 'j.json')
                rc, cikti = kos(['bash', 'scripts/test-izole.sh', *TESTLER, '--json', f'--outputFile={js}'], 1200)
                if not os.path.exists(js):
                    kayit.update(sonuc='KOSMADI', ayrinti=cikti[-800:])
                else:
                    j = json.load(open(js, encoding='utf8'))
                    dusen = {}
                    kosmayan = []
                    for tr in j['testResults']:
                        rel = os.path.relpath(tr['name'], T)
                        if not tr['assertionResults']:
                            kosmayan.append(rel)
                        for a in tr['assertionResults']:
                            if a['status'] == 'failed':
                                dusen.setdefault(os.path.basename(rel), []).append(a['title'])
                    toplam = j['numTotalTests']
                    kirmizi = j['numFailedTests']
                    if kosmayan:
                        kayit.update(sonuc='SUIT_DUSTU', ayrinti=kosmayan, cikti=cikti[-800:])
                    else:
                        kayit.update(sonuc='KIRMIZI' if kirmizi > 0 else 'YESIL(KACTI)',
                                     toplam=toplam, kirmizi=kirmizi, dusen=dusen)
    finally:
        for d in asillar:
            open(os.path.join(T, d), 'w', encoding='utf8').write(asillar[d])
    kayit['sn'] = round(time.time() - bas)
    sonuclar = [s for s in sonuclar if s['kod'] != kod] + [kayit]
    json.dump(sonuclar, open(SONUC, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(kod, kayit['sonuc'], kayit.get('kirmizi'), kayit['sn'], 'sn', flush=True)

# KONTROL: mutasyonsuz ağaçta üç dosya yeşil mi (yeşil değilse yukarıdaki kırmızılar bir şey kanıtlamaz)
if not SECILEN:
    rc, cikti = kos(['bash', 'scripts/test-izole.sh', *TESTLER], 1200)
    m = re.findall(r'^Tests:.*$', cikti, re.M)
    print('KONTROL', 'rc=%d' % rc, m[-1] if m else cikti[-300:], flush=True)

# artık kalmadı mı
rc, cikti = kos(['git', 'status', '--porcelain'], 60)
print('git status:', repr(cikti.strip()))
oldu = sum(1 for s in sonuclar if s['sonuc'] == 'KIRMIZI')
print(f'mutasyon {oldu}/{len(sonuclar)}')
