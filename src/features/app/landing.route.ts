/**
 * cryptohighway.app AÇILIŞ SAYFASI (2026-08-15)
 *
 * ── SKILL KAYIT ZİNCİRİ (strategic-marketing v21, S0–S5) ────────────────
 * S0a HEDEF: pre-registration kaydı — App Store incelemesi sürerken ilk
 *     trafik kovası. §0 sayısı: PreRegistration count (bugün ~0).
 * S0b PARÇA: tek açılış sayfası + e-posta formu → POST /pre-registrations/
 *     request (backend HAZIR ve sunucu-sayaçlı ödüle bağlı) [KANIT].
 * S1  KİME: kripto-meraklı, trading-sim/idle oyunlardan "zahmetsiz para"
 *     vaadiyle bıkmış oyuncu [HİPOTEZ — 0 görüşme; test: form dönüşümü].
 * S2  SEVİYE/AŞAMA: pazar Aşama 5 (16 başlık ölçümü, §4.5 ADIM 2 kararı) →
 *     karşı-kutup + kimlik + yeni mekanizma (LFA). Konum cümlesi KANONİK:
 *     "Real prices. Fake money. Real discipline."
 * S3  EYLEM: e-posta bırak (düşük taahhüt). Karşılık GERÇEK ve sayılabilir
 *     kap: ilk 10.000 kurucu, sunucu-sayaçlı (early-user-reward.service)
 *     [KANIT]. Sayı EKRANDA UYDURULMAZ — canlı sayaç ucu yok; "server-
 *     counted" denir, rakam basılmaz.
 * S4/S5 ZİNCİR: dikkat (1. Kural kancası — çatışma/karşı-pozisyon ailesi)
 *     → ilgi (konum cümlesi) → arzu (kurucu ödülü) → kesinlik (mekanizma
 *     3 adım + canlı fiyat gerçeği) → güven (dürüstlük şeridi: no real
 *     money/no cash-out + Privacy/Terms) → eylem (tek CTA form).
 * §7 TARAMA: WIIFM ilk ekranda (kurucu ödülü + tek form) · karar yükü 1
 *     (tek eylem) · zahmetsizlik iması SIFIR (yasak, §4.5 ton hükmü) ·
 *     karanlık vaat yok (tarih vaadi yok; "in App Store review" [KANIT]).
 * DİL: EN birincil + TR lock-step; ?lang= her zaman Accept-Language'i
 *     yener (Y-09 resolveLocale — legal.route ile aynı sözleşme).
 *     [K] terimler çevrilmez: LFA · Terminal · Gold · FOUNDER · 1. Kural.
 * ────────────────────────────────────────────────────────────────────────
 * Servis yolu: kök domain nginx'ten AYNI node'a proxy'lenir → form ve
 * /privacy,/terms linkleri relative = aynı origin, CORS'a hiç girmez.
 */
import { Router, Request, Response } from 'express';

const router = Router();

function pickLang(req: Request): 'en' | 'tr' {
  const q = (req.query.lang as string | undefined)?.toLowerCase();
  if (q === 'tr' || q === 'en') return q;
  return req.locale ?? 'en';
}

const COPY = {
  en: {
    htmlLang: 'en',
    title: 'CryptoHighway — Real prices. Fake money. Real discipline.',
    metaDesc:
      'A focus-training game in a simulated crypto world. Live prices, 100% simulated money. First 10,000 founders arrive with 3,000 Gold + full gear.',
    ogTitle: 'CryptoHighway — It is going to hurt more.',
    rule: 'It is going to hurt more.',
    position: 'Real prices. Fake money. Real discipline.',
    sub: 'CryptoHighway is a focus-training game set in a simulated crypto world. Live BTC, ETH and SOL prices — and not a single real dollar.',
    founderHead: 'THE FIRST TEN THOUSAND',
    founderLine:
      'First 10,000 founders arrive with 3,000 Gold + full gear. Your seat is counted — on the server, not on a banner.',
    emailPlaceholder: 'your@email.com',
    cta: 'COUNT MY SEAT',
    sending: 'COUNTING…',
    ok: 'Check your inbox — verify your email to be counted.',
    verified: 'Verified — your seat is counted.',
    fail: 'That did not go through. Check the address and try again.',
    howHead: 'ONE GAME. THREE ROOMS.',
    how: [
      ['TRAIN', 'LFA — a tap-chain dōjō. Combos, drops, rank. Focus is earned, never bought.'],
      ['TEST', 'Terminal — trade simulated positions on live BTC / ETH / SOL prices. The mechanics are real; the money never is.'],
      ['FEEL', 'Then you notice the difference the real prices make. That is the whole lesson — and the First Rule above.'],
    ],
    honestHead: 'THE HONEST PART',
    honest:
      'No real money. No deposits, no withdrawals, no cash-out — nothing to invest and nothing to lose but your excuses. Every chart is live, every balance is simulated.',
    status: 'Now in App Store review.',
    links: [
      ['/privacy', 'Privacy Policy'],
      ['/terms', 'Terms of Use'],
    ],
    footer: 'CryptoHighway · a Pcs Yazılım game',
  },
  tr: {
    htmlLang: 'tr',
    title: 'CryptoHighway — Gerçek fiyatlar. Sahte para. Gerçek disiplin.',
    metaDesc:
      'Simüle bir kripto dünyasında odak antrenmanı oyunu. Canlı fiyatlar, %100 simüle para. İlk 10.000 kurucu 3.000 Gold + tam teçhizatla gelir.',
    ogTitle: 'CryptoHighway — It is going to hurt more.',
    rule: 'It is going to hurt more.',
    position: 'Gerçek fiyatlar. Sahte para. Gerçek disiplin.',
    sub: 'CryptoHighway, simüle bir kripto dünyasında geçen bir odak antrenmanı oyunu. Canlı BTC, ETH ve SOL fiyatları — ve tek bir gerçek dolar bile yok.',
    founderHead: 'THE FIRST TEN THOUSAND',
    founderLine:
      'İlk 10.000 kurucu 3.000 Gold + tam teçhizatla gelir. Koltuğun sayılıyor — bir afişte değil, sunucuda.',
    emailPlaceholder: 'eposta@adresin.com',
    cta: 'KOLTUĞUMU SAY',
    sending: 'SAYILIYOR…',
    ok: 'Gelen kutuna bak — sayılmak için e-postanı doğrula.',
    verified: 'Doğrulandı — koltuğun sayıldı.',
    fail: 'Gönderilemedi. Adresi kontrol edip yeniden dene.',
    howHead: 'TEK OYUN. ÜÇ ODA.',
    how: [
      ['ANTRENMAN', 'LFA — bir tap-chain dōjō’su. Combo, drop, sıralama. Odak kazanılır, asla satın alınmaz.'],
      ['TEST', 'Terminal — canlı BTC / ETH / SOL fiyatlarında simüle pozisyonlar. Mekanik gerçek; para asla.'],
      ['FARK', 'Sonra gerçek fiyatların yarattığı farkı hissedersin. Dersin tamamı bu — ve yukarıdaki 1. Kural.'],
    ],
    honestHead: 'DÜRÜST KISIM',
    honest:
      'Gerçek para yok. Yatırma, çekme, nakde çevirme yok — yatıracak bir şey de yok, bahanelerin dışında kaybedecek bir şey de. Her grafik canlı, her bakiye simüle.',
    status: 'Şu anda App Store incelemesinde.',
    links: [
      ['/privacy?lang=tr', 'Gizlilik Politikası'],
      ['/terms?lang=tr', 'Kullanım Şartları'],
    ],
    footer: 'CryptoHighway · bir Pcs Yazılım oyunu',
  },
} as const;

function render(lang: 'en' | 'tr'): string {
  const c = COPY[lang];
  const altHref = lang === 'tr' ? '/?lang=en' : '/?lang=tr';
  const altLabel = lang === 'tr' ? 'English' : 'Türkçe';
  const how = c.how
    .map(
      ([k, v]) => `
      <div class="room">
        <div class="room-key">${k}</div>
        <p class="room-body">${v}</p>
      </div>`
    )
    .join('');
  const links = c.links
    .map(([href, label]) => `<a href="${href}">${label}</a>`)
    .join(' · ');
  return `<!doctype html>
<html lang="${c.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${c.title}</title>
<meta name="description" content="${c.metaDesc}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='13' fill='none' stroke='%232DD4A8' stroke-width='3'/%3E%3Ccircle cx='16' cy='16' r='4' fill='%232DD4A8'/%3E%3C/svg%3E">
<meta property="og:type" content="website">
<meta property="og:url" content="https://cryptohighway.app/">
<meta property="og:site_name" content="CryptoHighway">
<meta property="og:title" content="${c.ogTitle}">
<meta property="og:description" content="${c.metaDesc}">
<meta property="og:image" content="https://cryptohighway.app/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${c.ogTitle}">
<meta name="twitter:description" content="${c.metaDesc}">
<meta name="twitter:image" content="https://cryptohighway.app/og.png">
<style>
  :root { --bg:#031822; --panel:#0a2230; --line:rgba(45,212,168,.25);
          --cyan:#2DD4A8; --amber:#FFC24B; --text:#dbe7ee; --muted:#7d95a3; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { background:var(--bg); color:var(--text);
         font-family:"SF Mono",SFMono-Regular,ui-monospace,Menlo,Consolas,monospace;
         line-height:1.6; -webkit-font-smoothing:antialiased; }
  .wrap { max-width:680px; margin:0 auto; padding:48px 24px 64px; }
  .lang { text-align:right; font-size:12px; }
  .lang a { color:var(--muted); text-decoration:none; letter-spacing:1px; }
  .rule { margin-top:56px; font-size:clamp(28px,6vw,44px); font-weight:800;
          letter-spacing:.5px; color:var(--cyan);
          text-shadow:0 0 24px rgba(45,212,168,.35); }
  .position { margin-top:16px; font-size:clamp(15px,3vw,18px); font-weight:700;
              letter-spacing:2px; text-transform:uppercase; }
  .sub { margin-top:16px; color:var(--muted); font-size:14px; max-width:56ch; }
  .card { margin-top:44px; border:1px solid var(--line); border-radius:12px;
          background:var(--panel); padding:24px; }
  .eyebrow { font-size:11px; letter-spacing:3px; color:var(--amber); font-weight:700; }
  .founder-line { margin-top:10px; font-size:14px; }
  form { margin-top:18px; display:flex; gap:10px; flex-wrap:wrap; }
  input[type=email] { flex:1 1 220px; background:#062330; border:1px solid var(--line);
          border-radius:8px; padding:12px 14px; color:var(--text); font:inherit; font-size:14px; }
  input[type=email]:focus { outline:2px solid var(--cyan); outline-offset:1px; }
  button { background:var(--cyan); color:#03231a; border:0; border-radius:8px;
           padding:12px 22px; font:inherit; font-weight:800; letter-spacing:1.5px;
           font-size:13px; cursor:pointer; }
  button:disabled { opacity:.6; cursor:default; }
  .msg { margin-top:12px; font-size:13px; min-height:1.4em; }
  .msg.ok { color:var(--cyan); } .msg.fail { color:#ff7a6b; }
  h2 { margin-top:52px; font-size:13px; letter-spacing:3px; color:var(--muted); font-weight:700; }
  .room { margin-top:18px; padding-left:16px; border-left:2px solid var(--line); }
  .room-key { font-size:12px; letter-spacing:2px; color:var(--cyan); font-weight:800; }
  .room-body { margin-top:4px; font-size:14px; color:var(--text); }
  .honest { margin-top:14px; font-size:14px; color:var(--muted); max-width:60ch; }
  .status { margin-top:44px; font-size:12px; letter-spacing:2px; color:var(--amber); }
  footer { margin-top:40px; padding-top:18px; border-top:1px solid var(--line);
           font-size:12px; color:var(--muted); }
  footer a { color:var(--muted); }
</style>
</head>
<body>
<div class="wrap">
  <div class="lang"><a href="${altHref}">${altLabel}</a></div>
  <h1 class="rule">${c.rule}</h1>
  <div class="position">${c.position}</div>
  <p class="sub">${c.sub}</p>

  <div class="card">
    <div class="eyebrow">◇ ${c.founderHead} ◇</div>
    <p class="founder-line">${c.founderLine}</p>
    <form id="prereg" novalidate>
      <input type="email" name="email" required placeholder="${c.emailPlaceholder}"
             autocomplete="email" inputmode="email" aria-label="email">
      <button type="submit" id="cta">${c.cta}</button>
    </form>
    <div class="msg" id="msg" role="status"></div>
  </div>

  <h2>${c.howHead}</h2>
  ${how}

  <h2>${c.honestHead}</h2>
  <p class="honest">${c.honest}</p>

  <div class="status">▸ ${c.status}</div>

  <footer>${links}<br>${c.footer}</footer>
</div>
<script>
  (function () {
    var form = document.getElementById('prereg');
    // verify 302 buraya döner (WEB_HOME_URL=/?verified=1) — onay görünür olsun.
    if (new URLSearchParams(location.search).get('verified') === '1') {
      var m0 = document.getElementById('msg');
      m0.className = 'msg ok'; m0.textContent = ${JSON.stringify(COPY[lang].verified)};
    }
    var btn = document.getElementById('cta');
    var msg = document.getElementById('msg');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.email.value.trim();
      if (!email) { form.email.focus(); return; }
      btn.disabled = true; btn.textContent = ${JSON.stringify(COPY[lang].sending)};
      msg.className = 'msg'; msg.textContent = '';
      // ═══ KANAL — SESSİZ YAKALAMA (2026-08-18) ═══
      // Oyuncuya SORULMAZ. Sayfanın kendi §7 hükmü "karar yükü 1 (tek
      // eylem)" diyor; bir açılır liste eklemek o hükmü çiğnerdi ve
      // dönüşümü düşürürdü. Bunun yerine bağlantının kendisi taşır:
      //   cryptohighway.app/?ref=instagram   → 'instagram'
      // '?ref=' yoksa referrer HOST'u kullanılır (yalnız host — tam URL
      // gizlilik açısından gereksiz ve '?ref' kadar da temiz değil).
      // Hiçbiri yoksa alan HİÇ GÖNDERİLMEZ; sunucu 'unknown' yazar —
      // "bilinmiyor" ile "hiç sorulmadı" ayrımı sunucuda korunur.
      var ref = new URLSearchParams(location.search).get('ref');
      if (!ref && document.referrer) {
        try { ref = new URL(document.referrer).hostname.replace(/^www\./, ''); }
        catch (_) { ref = null; }
      }
      var govde = { email: email };
      if (ref) {
        // Sunucudaki zod biçimi dar (küçük harf + rakam + -_ , <=32).
        // Uymayan karakter GÖNDERİLMEZ ki istek 400 alıp SESSİZCE düşmesin —
        // kanal uğruna kaydın kendisini kaybetmek en kötü takas olurdu.
        var temiz = ref.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
        if (temiz) govde.source = temiz;
      }
      fetch('/pre-registrations/request', {
        method: 'POST',
        // Sayfanın dili maile taşınır (?lang override'ı dahil) — doğrulama
        // maili ve dönüş sayfası oyuncunun okuduğu dilde gelir.
        headers: { 'Content-Type': 'application/json',
                   'Accept-Language': ${JSON.stringify(lang)} },
        body: JSON.stringify(govde)
      }).then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        msg.className = 'msg ok'; msg.textContent = ${JSON.stringify(COPY[lang].ok)};
        form.reset();
      }).catch(function () {
        msg.className = 'msg fail'; msg.textContent = ${JSON.stringify(COPY[lang].fail)};
      }).finally(function () {
        btn.disabled = false; btn.textContent = ${JSON.stringify(COPY[lang].cta)};
      });
    });
  })();
</script>
</body>
</html>`;
}

router.get('/', (req: Request, res: Response) => {
  const lang = pickLang(req);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(render(lang));
});

export default router;
