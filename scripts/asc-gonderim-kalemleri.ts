/**
 * GÖNDERİMİN KENDİ KALEM LİSTESİ — Apple ne görüyor (salt-okur, 2026-09-07)
 *
 * Ekran "Other Items (14)" diyor; ürün sorgum 13 buldu. Tutmayan sayıya
 * "temiz" DENMEZ ([[feedback_dolu_alan_dogru_deger_degil]]). Bu betik
 * gönderimin KENDİ kalemlerini Apple'dan okur — türü ve durumuyla.
 *
 * Gönderim kimliği: `ASC_GONDERIM_ID` env ile geçilir; yoksa aşağıdaki
 * varsayılan (2026-08-29 gönderimi) kullanılır.
 *
 * ═══ İLK KOŞU (2026-09-07) — VE CEVABI ════════════════════════════════════
 * 15 kalem = 1 uygulama sürümü + 14 diğer. Ekranın söylediği sayıyla BİREBİR.
 * **Hepsi `READY_FOR_REVIEW`** ⇒ hiçbiri geliştirici eylemi beklemiyor.
 *
 * Bu sorgu bir boşluğu kapatıyor: `asc-app-status` gönderimin DURUMUNU
 * söylüyordu, `asc-urun-engelleri` ÜRÜNLERİ; ama "Apple bu gönderimde tam
 * olarak neyi görüyor ve her biri hangi durumda" sorusunu hiçbiri sormuyordu.
 * Ürün sorgusu 13 buldu, ekran 14 diyordu — tutmayan sayıya "temiz" denmez
 * ([[feedback_dolu_alan_dogru_deger_degil]]); fark bu betikle kapandı.
 *
 * ⚠ NE ÖLÇMÜYOR: kalemlerin İLİŞKİ adları (`include` istenmiyor), yani 14.
 * kalemin ADI burada görünmez — yalnız SAYISI ve DURUMU. Ve Apple'ın İÇ
 * inceleme kuyruğu hiçbir API'den görünmez.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const GONDERIM =
  process.env.ASC_GONDERIM_ID ?? 'e9276e76-05f4-41f1-9497-8872e03e5250';

function jwt(): string {
  const key = readFileSync(process.env.ASC_KEY_PATH!, 'utf8');
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const g =
    b64({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }) +
    '.' +
    b64({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  const s = createSign('SHA256');
  s.update(g);
  return g + '.' + s.sign({ key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

async function api(p: string): Promise<any> {
  const r = await fetch('https://api.appstoreconnect.apple.com' + p, {
    headers: { Authorization: 'Bearer ' + jwt() },
  });
  const t = await r.text();
  if (!r.ok) return { __hata: r.status, __govde: t.slice(0, 240) };
  return JSON.parse(t);
}

async function main() {
  const sub = await api(`/v1/reviewSubmissions/${GONDERIM}`);
  if (sub.__hata) {
    console.log('🔴 gönderim okunamadı: HTTP ' + sub.__hata + ' ' + sub.__govde);
    process.exit(1);
  }
  const a = sub.data?.attributes ?? {};
  console.log('═══ GÖNDERİM ' + GONDERIM.slice(0, 8));
  console.log('  durum        : ' + a.state);
  console.log('  platform     : ' + a.platform);
  console.log('  gönderildi   : ' + a.submittedDate);
  console.log('  Apple güncel : ' + (a.lastUpdatedByActor ?? '?'));

  const items = await api(`/v1/reviewSubmissions/${GONDERIM}/items?limit=200`);
  if (items.__hata) {
    console.log('\n🔴 kalem listesi okunamadı: HTTP ' + items.__hata);
    process.exit(1);
  }
  const d = items.data ?? [];
  console.log(`\n═══ KALEMLER — ${d.length} adet (ekran "1 uygulama + 14 diğer" diyor)`);
  const say = new Map<string, number>();
  for (const it of d) {
    const at = it.attributes ?? {};
    const iliski = Object.entries(it.relationships ?? {})
      .filter(([, v]: any) => v?.data)
      .map(([k, v]: any) => `${k}=${v.data.id}`)
      .join(' ');
    const tur = iliski.split('=')[0] || '?';
    say.set(tur, (say.get(tur) ?? 0) + 1);
    console.log(`  ${String(at.state ?? '?').padEnd(24)} ${iliski}`);
  }
  console.log('\n═══ TÜR SAYIMI');
  for (const [k, n] of [...say].sort()) console.log(`  ${k.padEnd(34)} ${n}`);
}

main().catch(e => {
  console.error('🔴', e instanceof Error ? e.message : e);
  process.exit(1);
});
