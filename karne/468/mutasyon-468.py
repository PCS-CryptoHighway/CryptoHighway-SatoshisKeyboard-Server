# #468 mutasyon karnesi: her mutasyon kaynağa yazılır, ilgili test koşar, kaynak HER durumda geri yazılır.
# Kullanım (Server kökünde, DB gerekmez): DATABASE_URL=<..._test> python3 karne/468/mutasyon-468.py
# Koşarken bu dosyaların düzenlenmesi yasak (betik okuduğu hâli geri yazar).
import os, re, subprocess
if __name__ != "__main__":
    raise ImportError("mutasyon-468 import edilmez; doğrudan koş")
SRV = os.getcwd()
K = 'src/core/process/redis-hazir-kurulum.ts'
H = 'src/features/health/health.controller.ts'
TK = 'tests/core/redis-hazir-kurulum-468.test.ts'
TH = 'tests/health/health-bekci-kurulum-468.test.ts'
# (kod, ad, dosya, [(eski, yeni), ...], test) — çok parçalı mutasyon katmanlı savunmayı birlikte kaldırır.
MUT = [
  ('M1', 'düşen kurulum zamanlı yeniden denenmez', K, [("    if (!dusen) return;\n", "    if (!dusen || ardisikBasarisizTur >= 0) return;\n")], TK),
  ('M2', 'tek tur kilidi + kuruluyor bekçisi yok (yarışta çift kurulum)', K,
   [("    if (suren) return suren;\n", ''),
    ("      if (durumlar.get(is.ad) !== 'bekliyor') continue;\n", "      if (durumlar.get(is.ad) === 'kuruldu') continue;\n")], TK),
  ('M3', 'başarıda zamanlayıcı temizlenmez', K, [("    if (hepsiKuruldu) {\n      zamanlayiciyiTemizle();\n", "    if (hepsiKuruldu) {\n")], TK),
  ('M4', 'geri çekilme üstel değil', K, [("a.ilkMs * 2 ** Math.min(n - 1, 30)", "a.ilkMs")], TK),
  ('M5', 'geri çekilmede üst sınır yok', K, [("return Math.min(a.ustMs, a.ilkMs * 2 ** Math.min(n - 1, 30));", "return a.ilkMs * 2 ** Math.min(n - 1, 30);")], TK),
  ('M6', 'durdur zamanlayıcıyı temizlemez', K, [("      durduruldu = true;\n      zamanlayiciyiTemizle();\n", "      durduruldu = true;\n")], TK),
  ('M7', 'health bekçi kurulum alanı okunmaz', H, [("    liquidationWatcherSetup: hazirKurulumIsAyrintisi('liquidationWatcher') ?? {", "    liquidationWatcherSetup: hazirKurulumIsAyrintisi('yokIs') ?? {")], TH),
  ('M8', 'retrying durumu waiting görünür', K, [("      ? { status: 'retrying', ...temel, nextRetryAt: sonrakiDenemeAt }", "      ? { status: 'waiting', ...temel, nextRetryAt: sonrakiDenemeAt }")], TK),
  ('M9', 'son hata zamanı yazılmaz', K, [("    hatalar.set(ad, { attempts: (onceki?.attempts ?? 0) + 1, lastErrorAt: new Date().toISOString() });", "    hatalar.set(ad, { attempts: (onceki?.attempts ?? 0) + 1, lastErrorAt: '' });")], TH),
  # Denetçi-3 mutantları (#468 son yorum): K3 = 466 M3 eşi · K4 · K5
  ('M10', 'K3 (466 M3 eşi): catch dalı düşeni kuruldu sayar', K, [("        durumlar.set(is.ad, 'bekliyor');\n        dusen = true;", "        durumlar.set(is.ad, 'kuruldu');\n        dusen = true;")], TK),
  ('M11', 'K4: turSonu durduruldu kontrolü yok', K, [("    if (durduruldu) return;\n    const hepsiKuruldu", "    const hepsiKuruldu")], TK),
  ('M12', 'K5: zamanlayıcı unref edilmez', K, [("    zamanlayici.unref?.();\n", '')], TK),
]
sonuc = []
for kod, ad, dosya, parcalar, test in MUT:
    p = os.path.join(SRV, dosya)
    asil = open(p, encoding='utf8').read()
    yeni = asil
    for a, b in parcalar:
        assert yeni.count(a) == 1, (kod, a)
        yeni = yeni.replace(a, b)
    try:
        open(p, 'w', encoding='utf8').write(yeni)
        r = subprocess.run(['perl', '-e', 'alarm 300; exec @ARGV', 'node', 'node_modules/.bin/jest', test],
                           cwd=SRV, capture_output=True, text=True, timeout=330)
        cikti = r.stdout + r.stderr
        m = re.search(r'Tests:.*', cikti)
        derlenmedi = m is None or ' 0 total' in m.group(0)
        sonuc.append((kod, ad, 'DERLENMEDI' if derlenmedi else ('KIRMIZI' if r.returncode != 0 else 'YESIL(KACTI)'), m.group(0) if m else cikti[-200:]))
    finally:
        open(p, 'w', encoding='utf8').write(asil)
for s in sonuc:
    print(s)
print(f"mutasyon {sum(1 for s in sonuc if s[2] == 'KIRMIZI')}/{len(sonuc)}")
