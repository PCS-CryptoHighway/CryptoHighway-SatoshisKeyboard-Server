/**
 * E-POSTA TESLİM NÖBETİ — SALT OKUR (2026-08-18).
 *
 *   npx tsx scripts/mail-deliverability-check.ts
 *   MAIL_FROM='"CryptoHighway" <no-reply@cryptohighway.app>' npx tsx scripts/…
 *
 * ═══ NEDEN VAR ════════════════════════════════════════════════════════════
 * [203] turunda trafik kovasının ALTINDAN aktığı ölçüldü. Landing page VAR,
 * form VAR, ön-kayıt backend'i VAR — ama e-posta omurgası kırık:
 *
 *   MX     YOK   → support@cryptohighway.app MAİL ALAMIYOR. O adres hem
 *                  ön-kayıt maillerinin İÇİNDE yazılı, hem App Store
 *                  inceleme iletişim adresi. Reviewer yazarsa BOUNCE alır.
 *   SPF    YOK
 *   DMARC  VAR ve p=quarantine
 *          → Dayandığı iki kayıt yokken politika UYGULANIR: kendi DNS'imiz
 *            kendi mailimizin karantinaya alınmasını EMREDİYOR.
 *
 * Ve bu yalnız ön-kaydı değil OYUNUN KAYIT DOĞRULAMA KODUNU da vurur —
 * `auth.controller` aynı `transporter`ı kullanıyor.
 *
 * Bu script o durumu bir KAPIYA çevirir. Deponun yasası: *"iddiasını
 * doğrulamayan kapı yoktur."* Her hüküm kendi kanıtını basar; uyuşmazlıkta
 * **exit 1** döner ve DÜZELTME KAYDINI yazar (Reader tahmin etmez).
 *
 * ⚠ DÜRÜST SINIR — söylemeyen kapı yalan söyler:
 * DKIM seçicileri DNS üzerinden **numaralandırılamaz** (seçici adı gizli
 * bir etikettir). Yaygın seçiciler denenir; bulunamaması YOKLUK KANITI
 * DEĞİLDİR ve bu yüzden **hard fail üretmez** — `BİLİNMİYOR` raporlanır ve
 * tek kesin doğrulama yolu yazılır (gerçek bir posta kutusundaki başlıkta
 * `dkim=pass`). Yanlış alarm kapıyı öldürür; bu deponun iki kez öğrendiği ders.
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız DNS sorgusu.
 */
import { resolveMx, resolveTxt } from 'dns/promises';

/** `"CryptoHighway" <no-reply@cryptohighway.app>` → `cryptohighway.app` */
function fromDomain(mailFrom: string): string | null {
  const acili = mailFrom.match(/<([^>]+)>/);
  const adres = (acili ? acili[1] : mailFrom).trim();
  const at = adres.lastIndexOf('@');
  return at === -1 ? null : adres.slice(at + 1).toLowerCase();
}

async function txt(host: string): Promise<string[]> {
  try {
    // Uzun TXT kayıtları 255 baytlık parçalara bölünür — BİRLEŞTİRİLMELİ,
    // yoksa `v=spf1 …` araması uzun kayıtlarda sessizce ıskalar.
    return (await resolveTxt(host)).map(p => p.join(''));
  } catch {
    return [];
  }
}

async function mx(host: string): Promise<string[]> {
  try {
    return (await resolveMx(host)).map(r => `${r.priority} ${r.exchange}`);
  } catch {
    return [];
  }
}

type Bulgu = { agir: boolean; baslik: string; kanit: string; duzeltme?: string };

async function main(): Promise<void> {
  const MAIL_FROM =
    process.env.MAIL_FROM || '"CryptoHighway" <no-reply@cryptohighway.app>';
  const SUPPORT = process.env.SUPPORT_EMAIL || 'support@cryptohighway.app';

  const alan = fromDomain(MAIL_FROM);
  if (!alan) {
    console.error(`🔴 MAIL_FROM ayrıştırılamadı: ${MAIL_FROM}`);
    process.exit(1);
  }
  const destekAlan = fromDomain(SUPPORT) ?? alan;

  console.log('═══ E-POSTA TESLİM NÖBETİ ═══');
  console.log(`  gönderen alan : ${alan}          (MAIL_FROM)`);
  console.log(`  destek alan   : ${destekAlan}    (SUPPORT_EMAIL)\n`);

  const bulgular: Bulgu[] = [];

  // ── 1. MX — destek adresi mail ALABİLİYOR mu ────────────────────────────
  const mxler = await mx(destekAlan);
  if (mxler.length === 0) {
    bulgular.push({
      agir: true,
      baslik: `MX YOK → ${SUPPORT} mail ALAMIYOR`,
      kanit: `dig +short MX ${destekAlan}  →  (boş)`,
      duzeltme:
        `${destekAlan} için MX kaydı eklenir (posta sağlayıcının verdiği host).\n` +
        `      Bu adres App Store inceleme iletişimi VE ön-kayıt maillerinin\n` +
        `      içinde yazılı — bugün oraya yazan herkes bounce alıyor.`,
    });
  } else {
    console.log(`  ✅ MX (${destekAlan}): ${mxler.join(' · ')}`);
  }

  // ── 2. SPF — bu alandan gönderim YETKİLİ mi ─────────────────────────────
  const kokTxt = await txt(alan);
  const spf = kokTxt.find(t => t.toLowerCase().startsWith('v=spf1'));
  if (!spf) {
    bulgular.push({
      agir: true,
      baslik: `SPF YOK → ${alan} adına gönderilen mail YETKİSİZ`,
      kanit: `dig +short TXT ${alan} | grep spf  →  (boş)`,
      duzeltme:
        `TXT @  →  "v=spf1 include:<sağlayıcı> ~all"\n` +
        `      (Gmail/Workspace ile gönderiliyorsa include:_spf.google.com)`,
    });
  } else {
    console.log(`  ✅ SPF: ${spf}`);
  }

  // ── 3. DMARC — politika, dayanağı olmadan uygulanıyor mu ────────────────
  const dmarcTxt = await txt(`_dmarc.${alan}`);
  const dmarc = dmarcTxt.find(t => t.toLowerCase().startsWith('v=dmarc1'));
  const politika = dmarc?.match(/p\s*=\s*(none|quarantine|reject)/i)?.[1]?.toLowerCase();
  if (!dmarc) {
    console.log('  ⚠️  DMARC kaydı yok (politika uygulanmıyor).');
  } else {
    console.log(`  ℹ️  DMARC: p=${politika ?? '?'}`);
    if (!spf && politika && politika !== 'none') {
      bulgular.push({
        agir: true,
        baslik: `KENDİ DNS'İMİZ KENDİ MAİLİMİZİ KARANTİNAYA EMREDİYOR`,
        kanit:
          `DMARC p=${politika} · SPF YOK  →  hizalama başarısız → politika uygulanır`,
        duzeltme:
          `SPF (ve DKIM) oturana kadar DMARC GEÇİCİ olarak p=none'a indirilir,\n` +
          `      kayıtlar doğrulanınca p=quarantine'e geri alınır. Sıra önemli:\n` +
          `      önce dayanak, sonra politika.`,
      });
    }
  }

  // ── 4. DKIM — numaralandırılamaz; yokluk KANITLANAMAZ ───────────────────
  const seciciler = ['default', 'google', 'mail', 'selector1', 'selector2', 's1', 's2', 'k1', 'dkim'];
  const bulunan: string[] = [];
  for (const s of seciciler) {
    const kayit = await txt(`${s}._domainkey.${alan}`);
    if (kayit.some(k => k.toLowerCase().includes('v=dkim1'))) bulunan.push(s);
  }
  if (bulunan.length > 0) {
    console.log(`  ✅ DKIM seçici: ${bulunan.join(', ')}`);
  } else {
    console.log(
      `  ❓ DKIM: yaygın ${seciciler.length} seçicide bulunamadı — ` +
        `bu YOKLUK KANITI DEĞİL (seçici adı gizlidir).\n` +
        `      Tek kesin doğrulama: gerçek bir posta kutusuna mail at,\n` +
        `      başlıkta \`dkim=pass\` oku. Bu script onu ölçemez ve ölçtüğünü İDDİA ETMEZ.`,
    );
  }

  // ── HÜKÜM ───────────────────────────────────────────────────────────────
  console.log('');
  if (bulgular.length === 0) {
    console.log('✅ TESLİM KAPISI AÇIK — MX + SPF var, DMARC dayanaksız değil.');
    console.log('   (DKIM ve fiili teslim yalnız gerçek posta kutusunda kanıtlanır.)');
    return;
  }

  console.log(`🔴 ${bulgular.length} AĞIR BULGU — trafik kovasına su dökülmez:\n`);
  for (const b of bulgular) {
    console.log(`  ▸ ${b.baslik}`);
    console.log(`    kanıt   : ${b.kanit}`);
    if (b.duzeltme) console.log(`    düzeltme: ${b.duzeltme}`);
    console.log('');
  }
  console.log('Reçete: READER_RUNBOOK.md → "E-POSTA OMURGASI" bölümü.');
  process.exit(1);
}

main().catch(e => {
  console.error('🔴', e?.message ?? e);
  process.exit(1);
});
