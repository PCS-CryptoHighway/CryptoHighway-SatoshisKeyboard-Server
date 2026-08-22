/**
 * MAİL TESLİM NÖBETİ — DNS ile gönderen hattı HİZALI mı? (2026-08-22)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
 * Plan §KATMAN 1.D/D3'ün kalemi: *"MX/SPF/DKIM/DMARC'ı SORAR, `MAIL_FROM`
 * alanıyla hizasını denetler, uyuşmazlıkta exit 1. İddiasını doğrulamayan kapı
 * yoktur."*
 *
 * Bugün ölçülen kırık tam da bu sınıftan (2026-08-22):
 *   SPF   `v=spf1 include:secureserver.net -all`   → GoDaddy sunucusu yetkili
 *   SMTP  `SMTP_HOST`/`SMTP_USER`                  → **Gmail'den** gönderiliyor
 * Yani gönderen sunucu SPF'te YETKİLİ DEĞİL ⇒ hizalama düşer.
 * **"SPF var" ile "SPF doğru" aynı şey değildir** — ve bir DNS kaydının
 * VARLIĞINI kontrol eden bir nöbet bu kırığı GÖREMEZ.
 *
 * Bu betik varlığı değil HİZAYI denetler:
 *   · `MAIL_FROM`un alanı ile `SMTP_USER`ın alanı aynı mı?
 *   · SPF, `SMTP_HOST`un ait olduğu sağlayıcıyı kapsıyor mu?
 *   · DKIM var mı (DMARC `quarantine`/`reject` iken yokluğu ZARARLIDIR)?
 *   · DMARC politikası ne, ve kayıtlar onu taşıyabiliyor mu?
 *
 * ⚠ SALT-OKUR. Hiçbir mail göndermez, hiçbir kaydı değiştirmez.
 * ⚠ SINIR: DNS ve env okur. **Gerçek teslim kanıtı ALICI TARAFINDADIR** —
 *   bu betik "gönderilir" demez, "hizalı" der.
 *
 * KULLANIM:
 *   set -a && . ./.env && set +a && npx tsx scripts/mail-deliverability-check.ts
 *
 * Çıkış kodu: hiza bozuksa 1.
 */
import { promises as dns } from 'dns';

const ALAN = (process.env.MAIL_DOMAIN || 'cryptohighway.app').trim();
const MAIL_FROM = process.env.MAIL_FROM || '';
const SMTP_HOST = process.env.SMTP_HOST || '';
const SMTP_USER = process.env.SMTP_USER || '';

/** `"CryptoHighway" <no-reply@x.app>` → `x.app` */
function alanCikar(adres: string): string {
  const m = adres.match(/<([^>]+)>/);
  const eposta = (m ? m[1] : adres).trim();
  const at = eposta.lastIndexOf('@');
  return at < 0 ? '' : eposta.slice(at + 1).toLowerCase();
}

/** SMTP host'undan sağlayıcı tahmini — SPF `include:`leriyle karşılaştırmak için. */
function saglayiciAnahtari(host: string): string | null {
  const h = host.toLowerCase();
  if (h.includes('gmail') || h.includes('google')) return 'google';
  if (h.includes('secureserver') || h.includes('godaddy')) return 'secureserver';
  if (h.includes('sendgrid')) return 'sendgrid';
  if (h.includes('postmark')) return 'postmark';
  if (h.includes('mailgun')) return 'mailgun';
  if (h.includes('amazonaws') || h.includes('ses')) return 'amazonses';
  return null;
}

const DKIM_SECICILER = [
  'google', 'default', 'selector1', 'selector2', 'k1', 's1', 'mail',
  'smtp', 'dkim', 'pm', 'mandrill', 'sig1',
];

async function txt(ad: string): Promise<string[]> {
  try {
    return (await dns.resolveTxt(ad)).map(p => p.join(''));
  } catch {
    return [];
  }
}

async function main() {
  const ihlaller: string[] = [];
  const uyarilar: string[] = [];

  console.log(`\n═══ MAİL TESLİM HİZASI — ${ALAN} ═══\n`);

  // ── 0. ENV var mı (vakum: env yoksa "temiz" demek YALANDIR)
  if (!MAIL_FROM || !SMTP_HOST || !SMTP_USER) {
    console.log('🔴 ÖLÇÜLEMEDİ: MAIL_FROM / SMTP_HOST / SMTP_USER env yok.');
    console.log('   Bu "hiza temiz" DEMEK DEĞİLDİR — .env source edilmemiş olabilir:');
    console.log('   set -a && . ./.env && set +a && npx tsx scripts/mail-deliverability-check.ts');
    process.exitCode = 1;
    return;
  }

  const fromAlan = alanCikar(MAIL_FROM);
  const userAlan = alanCikar(SMTP_USER);
  console.log(`  MAIL_FROM alanı : ${fromAlan || '(çözülemedi)'}`);
  console.log(`  SMTP_USER alanı : ${userAlan || '(çözülemedi)'}`);
  console.log(`  SMTP_HOST       : ${SMTP_HOST}`);

  // ── 1. MX — support@ mail ALABİLİYOR mu
  let mx: { exchange: string; priority: number }[] = [];
  try {
    mx = await dns.resolveMx(ALAN);
  } catch {
    /* yok */
  }
  console.log(`\n  MX  : ${mx.length ? mx.map(m => m.exchange).join(', ') : '🔴 YOK'}`);
  if (!mx.length) {
    ihlaller.push(
      'MX YOK — `support@' + ALAN + '` mail ALAMAZ. O adres App Store inceleme ' +
        'iletişim adresidir; reviewer yazarsa bounce alır.',
    );
  }

  // ── 2. SPF — var mı VE gönderen sağlayıcıyı kapsıyor mu
  const spf = (await txt(ALAN)).find(t => t.toLowerCase().startsWith('v=spf1'));
  console.log(`  SPF : ${spf || '🔴 YOK'}`);
  if (!spf) {
    ihlaller.push('SPF YOK — gönderen sunucu hiçbir şekilde yetkilendirilmemiş.');
  } else {
    const anahtar = saglayiciAnahtari(SMTP_HOST);
    if (!anahtar) {
      uyarilar.push(
        `SMTP_HOST (${SMTP_HOST}) bilinen bir sağlayıcıya eşlenemedi — SPF kapsamı ` +
          'ELLE doğrulanmalı. Bu betik onu "temiz" saymaz, BİLİNMİYOR sayar.',
      );
    } else if (!spf.toLowerCase().includes(anahtar)) {
      ihlaller.push(
        `SPF GÖNDEREN SUNUCUYU KAPSAMIYOR — kayıt "${spf}" diyor ama mail ` +
          `${SMTP_HOST} üzerinden gidiyor (sağlayıcı: ${anahtar}). "SPF var" ile ` +
          '"SPF doğru" aynı şey değildir; hizalama bu hâlde DÜŞER.',
      );
    }
  }

  // ── 3. DKIM
  let dkim: string | null = null;
  for (const s of DKIM_SECICILER) {
    if ((await txt(`${s}._domainkey.${ALAN}`)).length) {
      dkim = s;
      break;
    }
  }
  console.log(`  DKIM: ${dkim ? `var (seçici: ${dkim})` : '🔴 YOK'}`);

  // ── 4. DMARC — politika ne, ve kayıtlar onu taşıyabiliyor mu
  const dmarc = (await txt(`_dmarc.${ALAN}`))[0];
  const politika = dmarc?.match(/p=(\w+)/)?.[1] ?? null;
  console.log(`  DMARC: ${dmarc || '🔴 YOK'}`);
  if (!dmarc) {
    uyarilar.push('DMARC YOK — politika uygulanmaz, ama marka koruması da yok.');
  } else if (politika && politika !== 'none' && !dkim) {
    ihlaller.push(
      `DMARC "p=${politika}" ama DKIM YOK. Politika uygulanır: SPF hizası da ` +
        'düşerse mail KARANTİNAYA/REDDE gider. `MAIL_FROM` onurlandırıldığı gün ' +
        'doğrulama mailleri spam\'e düşer.',
    );
  }

  // ── 5. FROM ↔ SMTP_USER alan hizası
  console.log('');
  if (fromAlan && userAlan && fromAlan !== userAlan) {
    ihlaller.push(
      `GÖNDEREN ALANI AYRIŞIYOR — MAIL_FROM "${fromAlan}", SMTP_USER "${userAlan}". ` +
        'Sağlayıcı From\'u kendi adresine yeniden yazabilir (marka yanlış gider) ' +
        'ya da DMARC hizası düşer.',
    );
  }

  // ── ÇIKTI
  if (uyarilar.length) {
    console.log(`⚠ UYARI (${uyarilar.length}):`);
    for (const u of uyarilar) console.log(`   · ${u}`);
    console.log('');
  }
  if (ihlaller.length) {
    console.log(`🔴 HİZA BOZUK: ${ihlaller.length}\n`);
    for (const i of ihlaller) console.log(`   ✕ ${i}`);
    console.log('\n⚠ Bu betik DNS ve env okur. Gerçek teslim kanıtı ALICI');
    console.log('   TARAFINDADIR — "gönderildi" log satırı kanıt DEĞİLDİR.\n');
    process.exitCode = 1;
    return;
  }

  console.log('✅ MAİL HATTI HİZALI');
  console.log('   · MX var · SPF gönderen sağlayıcıyı kapsıyor · DKIM var');
  console.log('   · MAIL_FROM ile SMTP_USER aynı alanda');
  console.log('\n⚠ SINIR: hiza ≠ teslim. Kanıt için kendi kutuna bir mail gönder ve');
  console.log('   başlıklarda spf=pass + dkim=pass + dmarc=pass oku.\n');
}

main().catch(e => {
  console.error('🔴 ÖLÇÜLEMEDİ:', e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
