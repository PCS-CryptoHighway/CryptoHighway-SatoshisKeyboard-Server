/**
 * Blok 517 A2 · CANLI KANIT KOŞUSU — KARAR-NOTU-517 §4 «Canlı kanıt».
 *
 * Gerçek Binance ucuna bağlanır (bayrak yerine enjekte `acik=true`), Redis
 * AÇIKÇA `redis://127.0.0.1:6380`, önek `sk:liq:kanit517`. Kayıt: kapsam
 * aralıkları + durum + özet log + `kapsam:acik.son` örneklemesi + bir ELLE
 * SESSİZLİK denemesi (mesajlar `yut` kancasıyla yutulur, bekçi 10 sn'de
 * soketi düşürmeli, aralık `sessiz` kapanmalı) + okuyucunun 3 sembolde son
 * 10 dk cevabı. Sonunda öneğin anahtarları silinir ve sayısı (0) basılır.
 *
 * Koşum: npx tsx scripts/sk-liq-canli-kanit.ts [dakika=11]
 */
import WebSocket from 'ws';
import { createClient } from 'redis';
import { BEKCI_MS, LIQ_SYMS, OZET_MS, liqAnahtar } from '../src/features/sk-train/zorunlu-akis.kayit';
import { akisOku } from '../src/features/sk-train/zorunlu-akis.okuyucu';
import { ZorunluAkisDinleyici, type LiqRedis } from '../src/workers/sk-zorunlu-akis.worker';

const REDIS_URL = 'redis://127.0.0.1:6380';
const ONEK = 'sk:liq:kanit517';
const DAKIKA = Number(process.argv[2] ?? 11);
const SESSIZLIK_DK = 5; // elle sessizlik bu dakikada, 15 sn

const yaz = (ad: string, veri?: unknown) => console.log(JSON.stringify({ t: new Date().toISOString(), ad, ...(veri as object) }));

async function main() {
  const r = createClient({ url: REDIS_URL });
  await r.connect();
  const port = new URL(REDIS_URL).port;
  yaz('kanit.redis', { url: REDIS_URL, port, ping: await r.ping() });
  const k = liqAnahtar(ONEK);
  const eski = await r.keys(`${ONEK}:*`);
  if (eski.length) await r.del(eski);

  let yutuyor = false;
  const d = new ZorunluAkisDinleyici({
    redis: r as unknown as LiqRedis,
    onek: ONEK,
    bayrak: async () => true,
    soketYap: (url) => {
      yaz('kanit.baglan', { url });
      return new WebSocket(url, { handshakeTimeout: 10_000 });
    },
    log: { info: yaz, warn: yaz, error: yaz } as never,
    yut: () => yutuyor,
  });
  await d.basla();
  await d.bayrakTik();
  const bas = Date.now();
  const z = [
    setInterval(() => d.bekciTik(), BEKCI_MS),
    setInterval(() => d.ozetTik(), OZET_MS),
    setInterval(async () => {
      const a = await r.hGetAll(k.kapsamAcik);
      yaz('kanit.acik', { ...a, simdiEksiSon: a.son ? Date.now() - Number(a.son) : null, durum: d.durum });
    }, 30_000),
  ];
  setTimeout(() => {
    yutuyor = true;
    yaz('kanit.sessizlik.basladi', { sureMs: 15_000 });
    setTimeout(() => {
      yutuyor = false;
      yaz('kanit.sessizlik.bitti', { durum: d.durum });
    }, 15_000);
  }, SESSIZLIK_DK * 60_000);

  await new Promise((ok) => setTimeout(ok, DAKIKA * 60_000));
  z.forEach(clearInterval);

  const simdi = Date.now();
  const from = simdi - 10 * 60_000;
  for (const sym of LIQ_SYMS) {
    for (const yon of [1, -1] as const) yaz('kanit.okuyucu', { sym, yon, from, to: simdi, sonuc: await akisOku(sym, yon, from, simdi, simdi, r, ONEK) });
  }
  yaz('kanit.kapsam', { araliklar: await r.zRange(k.kapsam, 0, -1), acik: await r.hGetAll(k.kapsamAcik) });
  yaz('kanit.durum', { durum: await r.hGetAll(k.durum), sureDk: (simdi - bas) / 60_000 });
  for (const sym of LIQ_SYMS) yaz('kanit.ham', { sym, adet: await r.zCard(k.ham(sym)) });
  await d.dur();
  yaz('kanit.kapsam.dur', { araliklar: await r.zRange(k.kapsam, 0, -1) });
  const kalan = await r.keys(`${ONEK}:*`);
  if (kalan.length) await r.del(kalan);
  yaz('kanit.temizlik', { silinen: kalan.length, kalan: (await r.keys(`${ONEK}:*`)).length });
  await r.quit();
  process.exit(0);
}

main().catch((e) => {
  yaz('kanit.hata', { error: String(e?.stack ?? e) });
  process.exit(1);
});
