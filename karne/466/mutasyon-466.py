# #466 mutasyon karnesi: her mutasyon kaynağa yazılır, ilgili test koşar, kaynak HER durumda geri yazılır.
# Kullanım (Server kökünde, DB gerekmez): DATABASE_URL=<..._test> python3 karne/466/mutasyon-466.py
# Koşarken bu dosyaların düzenlenmesi yasak (betik okuduğu hâli geri yazar).
import os, re, subprocess, sys
if __name__ != "__main__":
    raise ImportError("mutasyon-466 import edilmez; doğrudan koş")
SRV = os.getcwd()
K = 'src/core/process/redis-hazir-kurulum.ts'
W = 'src/sockets/wssOnline.ts'
L = 'src/features/leverage/activeMission/liquidation.watcher.ts'
H = 'src/features/health/health.controller.ts'
S = 'src/server.ts'
TK = 'tests/core/redis-hazir-kurulum-466.test.ts'
TW = 'tests/sk/ws-redis-abonelik-466.test.ts'
TL = 'tests/leverage/liquidation-watcher-yeniden-kurulum-466.test.ts'
TH = 'tests/health/health-fiyat-abonelik-466.test.ts'
TX = 'tests/workers/x219-api-kapanisi.test.ts'
MUT = [
  ('M1', 'ready dinleyicisi kurulmaz', K, "  a.istemci.on('ready', hazirDinleyici);\n", '', TK),
  ('M2', 'kurulmuş iş yeniden kurulur', K, "      if (durumlar.get(is.ad) !== 'bekliyor') continue;\n", "      if (durumlar.get(is.ad) === 'kuruluyor') continue;\n", TK),
  ('M3', 'düşen iş kuruldu sayılır', K, "        durumlar.set(is.ad, 'bekliyor');\n        a.logger.error", "        durumlar.set(is.ad, 'kuruldu');\n        a.logger.error", TK),
  ('M4', 'kapalı subscriber bağlatılmaz', K, "    if (!a.istemci.isOpen) {", "    if (false) {", TK),
  ('M5', 'durdur dinleyiciyi sökmez', K, "      a.istemci.off('ready', hazirDinleyici);\n", '', TK),
  ('M6', 'tek tur kilidi yok', K, "    if (suren) return suren;\n", '', TK),
  ('M7', 'WS kanal tekrarı engellenmez', W, "  if (wsAboneKanallar.has(kanal)) return;\n", '', TW),
  ('M8', 'fiyat durumu subscriber hazırlığına bakmaz', W, " && subscriber.isReady === true ? 'live'", " ? 'live'", TW),
  ('M9', 'yarıda düşen WS kurulumu true döner', W, "    logger.error(`WS: Redis subscribe fail: ${String(err)}`);\n    return false;", "    logger.error(`WS: Redis subscribe fail: ${String(err)}`);\n    return true;", TW),
  ('M10', 'bekçi düşen açılışta kilitte kalır', L, "      this.started = false;\n      terminalGozcusu.durdur();\n      await this.dinleyicileriSok()", "      terminalGozcusu.durdur();\n      await this.dinleyicileriSok()", TL),
  ('M11', 'bekçi stop bütün dinleyicileri söker', L, "await subscriber.unsubscribe(PRICE_UPDATE_CHANNEL, f);", "await subscriber.unsubscribe(PRICE_UPDATE_CHANNEL);", TL),
  ('M12', 'health abonelik down yok sayılır', H, "    wsSubscription === 'down' && fiyatYazari.status !== 'stale'", "    false", TH),
  ('M13', 'unsubscribed üst status düşürmez', H, " && fiyatMetrik.status !== 'unsubscribed';", ";", TH),
  ('M14', 'server.ts eski redisReady kapısı', S, "      { ad: 'wsRedisSubscriptions', kur: () => initializeRedisSubscriptionsForWs(wss) },\n", '', TK),
  ('M15', 'kapanışa hazır kurulum durdurucusu eklenmez', S, "  kapanisIscileri.unshift({ ad: 'redisHazirKurulum', dur: () => redisHazirKurulum.durdur() });\n", "  void redisHazirKurulum;\n", TX),
]
sonuc = []
for kod, ad, dosya, a, b, test in MUT:
    p = os.path.join(SRV, dosya)
    asil = open(p, encoding='utf8').read()
    assert asil.count(a) == 1, (kod, a)
    try:
        open(p, 'w', encoding='utf8').write(asil.replace(a, b, 1))
        try:
            r = subprocess.run(['node', 'node_modules/jest/bin/jest.js', test], cwd=SRV, capture_output=True, text=True, timeout=600)
            m = re.search(r'Tests:.*', r.stderr + r.stdout)
            hal = 'KIRMIZI' if r.returncode != 0 else 'YESIL!'
            ozet = m.group(0) if m else '?'
        except subprocess.TimeoutExpired:
            hal, ozet = 'SURE', 'timeout 600s'
    finally:
        open(p, 'w', encoding='utf8').write(asil)
    sonuc.append((kod, ad, hal, ozet))
    print(sonuc[-1], flush=True)
olduren = sum(1 for s in sonuc if s[2] == 'KIRMIZI')
print(f'mutasyon {olduren}/{len(sonuc)}')
sys.exit(0 if olduren == len(sonuc) else 1)
