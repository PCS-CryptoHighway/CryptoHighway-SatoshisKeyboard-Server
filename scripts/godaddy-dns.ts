/**
 * GODADDY DNS — SPF/TXT kayıtlarını OKU ve (izinle) YAZ.
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
 * Reader sordu: *"Sen yapamıyorsan ben nasıl yapacağım?"* — ve haklıydı.
 * "GoDaddy paneline gir" demek bir reçete değil, bir devretmedir. Ölçüldü:
 * alan adı GoDaddy'de (`ns43/ns44.domaincontrol.com`) ve GoDaddy'nin
 * **public bir DNS API'si var**. Yani DNS işi devredilmek zorunda DEĞİL —
 * tek eksik bir API anahtarı.
 *
 * Bu betik o anahtarla DNS'i okur ve (açık izinle) SPF'i düzeltir.
 *
 * ═══ ANAHTAR NASIL ALINIR (Reader, ~1 dk) ════════════════════════════════════
 *   1. https://developer.godaddy.com/keys  → giriş yap
 *   2. "Create New API Key" → Environment: **Production** → ad: `cryptohighway-dns`
 *   3. İki değer çıkar: **Key** ve **Secret** (Secret bir daha GÖSTERİLMEZ)
 *   4. Sunucuya değil, YEREL `.env` dosyasına yapıştır:
 *        GODADDY_KEY=...
 *        GODADDY_SECRET=...
 *      ⚠ Bunlar DNS'i değiştirebilir — repoya commit edilmez (.env zaten ignore).
 *
 * ═══ KULLANIM ════════════════════════════════════════════════════════════════
 *   set -a && . ./.env && set +a
 *   npx tsx scripts/godaddy-dns.ts                    # SALT-OKUR: mevcut TXT/MX
 *   ALLOW_WRITE=1 npx tsx scripts/godaddy-dns.ts spf-gmail-ekle
 *
 * ⚠ Varsayılan salt-okurdur. Yazma yalnız `ALLOW_WRITE=1` + açık komutla.
 * ⚠ Yazmadan ÖNCE mevcut kaydı basar ve neyin neye döneceğini gösterir.
 */
const ALAN = process.env.MAIL_DOMAIN || 'cryptohighway.app';
const KEY = process.env.GODADDY_KEY || '';
const SECRET = process.env.GODADDY_SECRET || '';
const YAZ = process.env.ALLOW_WRITE === '1';
const KOMUT = process.argv[2] ?? '';

type Kayit = { type: string; name: string; data: string; ttl?: number };

async function api(method: string, path: string, body?: unknown) {
  const r = await fetch(`https://api.godaddy.com${path}`, {
    method,
    headers: {
      Authorization: `sso-key ${KEY}:${SECRET}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const metin = await r.text();
  let json: unknown = null;
  try {
    json = metin ? JSON.parse(metin) : null;
  } catch {
    /* düz metin */
  }
  return { status: r.status, json, metin };
}

async function main() {
  // 🔴 VAKUM: anahtar yoksa "sorun yok" DEMEK DEĞİLDİR.
  if (!KEY || !SECRET) {
    console.log('🔴 ÖLÇÜLEMEDİ: GODADDY_KEY / GODADDY_SECRET yok.');
    console.log('   Bu "DNS temiz" DEMEK DEĞİLDİR — anahtar hiç sorulmadı.');
    console.log('   Anahtar alma adımları bu dosyanın başlığında yazılı (~1 dk).');
    process.exitCode = 1;
    return;
  }

  const r = await api('GET', `/v1/domains/${ALAN}/records`);
  if (r.status === 401 || r.status === 403) {
    console.log(`🔴 YETKİ REDDEDİLDİ (HTTP ${r.status}) — anahtar yanlış ya da`);
    console.log('   Production yerine OTE (test) ortamında üretilmiş olabilir.');
    process.exitCode = 1;
    return;
  }
  if (r.status >= 400 || !Array.isArray(r.json)) {
    console.log(`🔴 OKUNAMADI (HTTP ${r.status}): ${r.metin.slice(0, 200)}`);
    process.exitCode = 1;
    return;
  }

  const kayitlar = r.json as Kayit[];
  const txt = kayitlar.filter(k => k.type === 'TXT');
  const mx = kayitlar.filter(k => k.type === 'MX');
  const spf = txt.find(k => k.data.toLowerCase().includes('v=spf1'));

  console.log(`\n═══ ${ALAN} — DNS (${kayitlar.length} kayıt)\n`);
  console.log(`  MX  : ${mx.map(m => m.data).join(', ') || '(yok)'}`);
  console.log(`  SPF : ${spf ? spf.data : '(yok)'}`);
  for (const t of txt.filter(k => k !== spf)) {
    console.log(`  TXT ${t.name}: ${t.data.slice(0, 70)}`);
  }

  if (!KOMUT) {
    console.log('\n(salt-okur. Komut vermek için: spf-gmail-ekle)\n');
    return;
  }

  if (KOMUT !== 'spf-gmail-ekle') {
    console.log(`\n🔴 Bilinmeyen komut: ${KOMUT}`);
    process.exitCode = 1;
    return;
  }

  // ── SPF'e Gmail'i ekle
  if (!spf) {
    console.log('\n🔴 SPF kaydı YOK — bu komut mevcut kaydı GENİŞLETİR, sıfırdan yazmaz.');
    process.exitCode = 1;
    return;
  }
  if (spf.data.includes('_spf.google.com')) {
    console.log('\n✅ SPF Gmail\'i ZATEN kapsıyor — yapılacak bir şey yok.');
    return;
  }

  // `-all` her zaman SONDA kalmalı; include'lar ondan önce gelir.
  const yeni = spf.data.replace(/\s*([-~?+]all)\s*$/, ' include:_spf.google.com $1').trim();
  console.log('\n  ŞU AN : ' + spf.data);
  console.log('  OLACAK: ' + yeni);

  if (!YAZ) {
    console.log('\n== ÖN KONTROL. Uygulamak için:');
    console.log('   ALLOW_WRITE=1 npx tsx scripts/godaddy-dns.ts spf-gmail-ekle\n');
    return;
  }

  // GoDaddy TXT yazımı: aynı ada sahip TÜM kayıtlar birlikte gönderilir.
  const ayniAd = txt.filter(k => k.name === spf.name);
  const govde = ayniAd.map(k => ({
    data: k === spf ? yeni : k.data,
    ttl: k.ttl ?? 3600,
  }));
  const w = await api('PUT', `/v1/domains/${ALAN}/records/TXT/${spf.name}`, govde);
  if (w.status >= 400) {
    console.log(`\n🔴 YAZILAMADI (HTTP ${w.status}): ${w.metin.slice(0, 250)}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\n✅ SPF güncellendi (HTTP ${w.status}).`);
  console.log('   ⚠ DNS yayılımı birkaç dakika sürer. Doğrulama:');
  console.log('     dig +short TXT ' + ALAN + ' | grep spf');
  console.log('     npx tsx scripts/mail-deliverability-check.ts\n');
}

main().catch(e => {
  console.error('🔴 ÖLÇÜLEMEDİ:', e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
