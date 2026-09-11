// BAŞLATMA ÖLÇÜMÜ (salt-okur) — "uygulamayı açan oyuncu OYUNA NE KADARDA varıyor,
// ve KAÇI hiç varamıyor?"
//
// Neden bu ölçüm: kare hızı ölçümü oyuncunun elini bekliyor ama AÇILIŞ her
// oturumda kendiliğinden ölçülüyor. `app_launch` → `auth_step` → `reached_game`
// hunisi zaten diskte ve huninin ilk terimi AKTİVASYONDUR: açıp giremeyen
// oyuncu ödemez.
//
// ÖLÇÜLEN ALAN — iddia değil, ölçüldü (tools/prod-yaz/meta-ornek.js):
//   satır kolonları : id · userId · message · appVersion · userAgent · meta · createdAt
//   `userId` 1865/1865 satırda NULL → kimlik oradan gelmez
//   `meta.sid`        oturum kimliği (8 hex)      ← akış anahtarı
//   `meta.install_id` cihaz kurulum kimliği       ← cihaz ayrımı
//   `meta.build`      build numarası · `meta.t` huni basamağı (0=açılış, 4=oyun)
//
// İKİ SAYI AYRI TUTULUR (ham sayı yanıltır):
//   · SÜRE   — VARANLARIN açılıştan oyuna geçen saniyesi (medyan · p75 · p90)
//   · KAYIP  — açıp HİÇ varamayan OTURUM oranı (sessiz kayıp; asıl sayı budur)
//
// 🔴 AKIŞ ANAHTARI VAKUMU: olaylar oturuma göre ayrılamazsa ölçüm ÇÖPTÜR —
// bir oyuncunun açılışı başkasının varışıyla eşlenir. Ayrık oturum sayısı
// BASILIR; 2'nin altındaysa ya da satırların beşte birinden çoğu anahtarsızsa
// ölçüm REDDEDİLİR. (İlk yazımımda tam bu oldu: `context` diye olmayan bir
// alan okudum, 1255 satır tek akışa düştü ve "medyan 4,6 sn" diye UYDURMA bir
// sayı çıktı. Vakum kapısı onu yakaladı.)
//
// Sır basmaz: yalnız sayı, build ve saat.
const { PrismaClient } = require('@prisma/client');

const ILGI = ['funnel app_launch', 'funnel auth_step', 'funnel reached_game'];

function meta(o) {
  try {
    const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {});
    return m && typeof m === 'object' ? m : {};
  } catch (_) {
    return {};
  }
}

function yuzdelik(dizi, p) {
  if (!dizi.length) return null;
  const s = [...dizi].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

(async () => {
  const p = new PrismaClient();
  try {
    const gun = Number(process.env.GUN || 7);
    const sinir = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);
    const olaylar = await p.uiErrorLog.findMany({
      where: { message: { in: ILGI }, createdAt: { gte: sinir } },
      orderBy: { createdAt: 'asc' },
      take: 8000,
    });
    if (!olaylar.length) {
      console.log('SESSİZ: son ' + gun + ' günde huni olayı YOK — ölçüm yapılamaz (vakum).');
      return;
    }

    console.log('PENCERE son ' + gun + ' gün · olay ' + olaylar.length
      + ' · ilk ' + olaylar[0].createdAt.toISOString()
      + ' · son ' + olaylar[olaylar.length - 1].createdAt.toISOString());

    // ── Akış anahtarı vakumu ─────────────────────────────────────────────
    let anahtarsiz = 0;
    const oturumlar = new Map();
    for (const o of olaylar) {
      const m = meta(o);
      const k = m.sid ? 'sid:' + m.sid : (m.install_id ? 'inst:' + m.install_id : null);
      if (!k) { anahtarsiz++; continue; }
      if (!oturumlar.has(k)) oturumlar.set(k, []);
      oturumlar.get(k).push(o);
    }
    console.log('AKIŞ ANAHTARI: meta.sid · ayrık oturum ' + oturumlar.size
      + ' · anahtarsız satır ' + anahtarsiz);
    if (oturumlar.size < 2 || anahtarsiz > olaylar.length * 0.2) {
      console.log('🔴 ÖLÇÜM REDDEDİLDİ — olaylar oturuma göre AYRILAMIYOR.');
      return;
    }

    // ── Sürüm dağılımı (telefondaki build sorusunun cevabı da burada) ────
    const buildOlay = new Map();
    const buildSon = new Map();
    const cihazlar = new Set();
    for (const o of olaylar) {
      const m = meta(o);
      const b = String(m.build || '?');
      buildOlay.set(b, (buildOlay.get(b) || 0) + 1);
      if (!buildSon.has(b) || o.createdAt > buildSon.get(b)) buildSon.set(b, o.createdAt);
      if (m.install_id) cihazlar.add(m.install_id);
    }
    console.log('CİHAZ (install_id) ' + cihazlar.size + ' · BUILD dağılımı:');
    for (const e of [...buildOlay.entries()].sort((a, b) => Number(b[0]) - Number(a[0]))) {
      console.log('    build ' + e[0].padEnd(5) + ' olay ' + String(e[1]).padStart(5)
        + '  son ' + buildSon.get(e[0]).toISOString());
    }

    // ── Açılış → oyun eşleştirmesi ───────────────────────────────────────
    // Her `app_launch`, KENDİ OTURUMUNDA kendinden sonraki ilk `reached_game`
    // ile eşlenir; araya yeni bir `app_launch` girerse önceki KAYIPTIR —
    // yeniden açmak "vardı" demek değildir.
    const sureler = [];
    const buildSure = new Map();
    let acilis = 0, varan = 0, kayip = 0, adimliKayip = 0, ilkAcilis = 0, ilkKayip = 0;
    for (const dizi of oturumlar.values()) {
      let bekleyen = null, adimGordu = false, ilkMi = false;
      const kapat = () => {
        if (!bekleyen) return;
        kayip++;
        if (adimGordu) adimliKayip++;
        if (ilkMi) ilkKayip++;
      };
      for (const o of dizi) {
        const m = meta(o);
        if (o.message === 'funnel app_launch') {
          kapat();
          bekleyen = o; adimGordu = false;
          ilkMi = String(m.first || '0') === '1';
          if (ilkMi) ilkAcilis++;
          acilis++;
        } else if (o.message === 'funnel auth_step') {
          adimGordu = true;
        } else if (o.message === 'funnel reached_game' && bekleyen) {
          const sn = (o.createdAt - bekleyen.createdAt) / 1000;
          if (sn >= 0 && sn <= 900) {
            sureler.push(sn);
            const b = String(meta(bekleyen).build || m.build || '?');
            if (!buildSure.has(b)) buildSure.set(b, []);
            buildSure.get(b).push(sn);
          }
          varan++; bekleyen = null; adimGordu = false; ilkMi = false;
        }
      }
      kapat();
    }

    console.log('\n── AÇILIŞ HUNİSİ ──');
    console.log('  açılış ' + acilis + ' · oyuna VARAN ' + varan + ' · VARAMAYAN ' + kayip
      + ' (' + (acilis ? ((kayip / acilis) * 100).toFixed(1) : '—') + '%)');
    console.log('  varamayanın ' + adimliKayip + ' tanesi giriş adımını GÖRMÜŞ (duvarda takıldı), '
      + (kayip - adimliKayip) + ' tanesi hiç görmemiş');
    console.log('  İLK açılış ' + ilkAcilis + ' · bunlardan varamayan ' + ilkKayip
      + (ilkAcilis ? ' (' + ((ilkKayip / ilkAcilis) * 100).toFixed(1) + '%)' : '')
      + '  ← yeni oyuncunun ilk teması');

    console.log('\n── AÇILIŞTAN OYUNA SÜRE (yalnız VARANLAR, n=' + sureler.length + ') ──');
    if (!sureler.length) {
      console.log('  ölçülemedi — eşleşen çift yok');
      return;
    }
    console.log('  medyan ' + yuzdelik(sureler, 50).toFixed(1) + 's'
      + ' · p75 ' + yuzdelik(sureler, 75).toFixed(1) + 's'
      + ' · p90 ' + yuzdelik(sureler, 90).toFixed(1) + 's'
      + ' · en hızlı ' + Math.min.apply(null, sureler).toFixed(1) + 's'
      + ' · en yavaş ' + Math.max.apply(null, sureler).toFixed(1) + 's');
    for (const b of [[0, 2], [2, 5], [5, 15], [15, 60], [60, 901]]) {
      const n = sureler.filter((s) => s >= b[0] && s < b[1]).length;
      console.log('    ' + (b[0] + '-' + (b[1] === 901 ? '900+' : b[1]) + ' sn').padEnd(12)
        + String(n).padStart(4) + '  ' + ((n / sureler.length) * 100).toFixed(1) + '%');
    }
    console.log('  BUILD BAZINDA:');
    for (const e of [...buildSure.entries()].sort((a, b) => b[1].length - a[1].length)) {
      console.log('    build ' + String(e[0]).padEnd(5) + ' n=' + String(e[1].length).padEnd(4)
        + ' medyan ' + yuzdelik(e[1], 50).toFixed(1) + 's · p90 ' + yuzdelik(e[1], 90).toFixed(1) + 's');
    }
  } catch (e) {
    console.log('HATA ' + String(e && e.message ? e.message : e).slice(0, 300));
  } finally {
    await p.$disconnect();
  }
})();
