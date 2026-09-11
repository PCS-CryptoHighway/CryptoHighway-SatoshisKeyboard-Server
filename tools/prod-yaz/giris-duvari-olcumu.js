// GİRİŞ DUVARI ÖLÇÜMÜ (salt-okur) — "oyuna varamayan oturum SON NEREDE görüldü?"
//
// Neden: başlatma ölçümü (tools/prod-yaz/acilis-olcumu.js) deliği buldu ama YERİNİ
// bulmadı — ilk kez açanın %35'i oyuna varamıyor ve kayıpların çoğu giriş adımını
// GÖRMÜŞ. "Giriş duvarı" bir yer değil bir KOR ALAN: hangi adım, hangi sebep?
//
// Bu okuyucu her oturumun olay dizisini sırayla açar ve oyuna VARMAYANLARIN
// SON adımını sayar. İki küme AYRI tutulur — ilk açılış (`first=1`) ile dönen
// oyuncunun duvarı aynı duvar olmayabilir ve ortalama ikisini de saklar.
//
// Sır basmaz: yalnız adım adı, sayı ve saat.
const { PrismaClient } = require('@prisma/client');

function meta(o) {
  try {
    const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {});
    return m && typeof m === 'object' ? m : {};
  } catch (_) {
    return {};
  }
}

// Bir olayın "adım adı": funnel mesajı + meta'daki ayırt edici alanlar.
// Hangi alanların ayırt edici olduğunu İDDİA etmiyorum — hepsini basıyorum.
function adimAdi(o) {
  const m = meta(o);
  const taban = o.message.replace('funnel ', '');
  const ek = [];
  for (const k of ['step', 'out', 'adim', 'stage', 'name', 'screen', 'ekran', 'method', 'provider', 'result', 'reason', 'err', 'code']) {
    if (m[k] !== undefined && m[k] !== null && m[k] !== '') ek.push(k + '=' + m[k]);
  }
  return taban + (ek.length ? ' [' + ek.join(' ') + ']' : '');
}

(async () => {
  const p = new PrismaClient();
  try {
    const gun = Number(process.env.GUN || 7);
    const sinir = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);
    // TÜM funnel olayları — yalnız üç tanesine bakmak duvarı gizleyebilir.
    const olaylar = await p.uiErrorLog.findMany({
      where: { message: { startsWith: 'funnel ' }, createdAt: { gte: sinir } },
      orderBy: { createdAt: 'asc' },
      take: 12000,
    });
    if (!olaylar.length) {
      console.log('SESSİZ: son ' + gun + ' günde funnel olayı YOK (vakum).');
      return;
    }

    const mesajlar = new Map();
    for (const o of olaylar) mesajlar.set(o.message, (mesajlar.get(o.message) || 0) + 1);
    console.log('PENCERE son ' + gun + ' gün · funnel olayı ' + olaylar.length);
    console.log('OLAY TÜRLERİ:');
    for (const e of [...mesajlar.entries()].sort((a, b) => b[1] - a[1])) {
      console.log('    ' + e[0].padEnd(34) + String(e[1]).padStart(6));
    }

    // auth_step'in TAŞIDIĞI alanlar — duvarın adı oradaysa görelim.
    const authOrnek = olaylar.filter((o) => o.message === 'funnel auth_step').slice(-3);
    console.log('\nauth_step ÖRNEKLERİ (' + authOrnek.length + '):');
    for (const o of authOrnek) console.log('    ' + JSON.stringify(meta(o)).slice(0, 260));

    // ── Oturumlara böl ───────────────────────────────────────────────────
    const oturumlar = new Map();
    let anahtarsiz = 0;
    for (const o of olaylar) {
      const m = meta(o);
      const k = m.sid ? 'sid:' + m.sid : (m.install_id ? 'inst:' + m.install_id : null);
      if (!k) { anahtarsiz++; continue; }
      if (!oturumlar.has(k)) oturumlar.set(k, []);
      oturumlar.get(k).push(o);
    }
    console.log('\nAKIŞ: ayrık oturum ' + oturumlar.size + ' · anahtarsız ' + anahtarsiz);
    if (oturumlar.size < 2 || anahtarsiz > olaylar.length * 0.2) {
      console.log('🔴 ÖLÇÜM REDDEDİLDİ — oturum ayrımı yok.');
      return;
    }

    // ── Oyuna varmayan oturumların SON adımı ─────────────────────────────
    const sonAdim = { ilk: new Map(), donen: new Map() };
    const sonSure = { ilk: [], donen: [] };
    let toplamIlk = 0, toplamDonen = 0, kayipIlk = 0, kayipDonen = 0;

    for (const dizi of oturumlar.values()) {
      // Oturum içinde her `app_launch` yeni bir deneme başlatır.
      let acilis = null, ilkMi = false, son = null;
      const kapat = () => {
        if (!acilis) return;
        const kume = ilkMi ? 'ilk' : 'donen';
        if (ilkMi) kayipIlk++; else kayipDonen++;
        const ad = son ? adimAdi(son) : '(açılıştan sonra HİÇBİR olay)';
        sonAdim[kume].set(ad, (sonAdim[kume].get(ad) || 0) + 1);
        if (son) sonSure[kume].push((son.createdAt - acilis.createdAt) / 1000);
        acilis = null; son = null;
      };
      for (const o of dizi) {
        const m = meta(o);
        if (o.message === 'funnel app_launch') {
          kapat();
          acilis = o; son = null;
          ilkMi = String(m.first || '0') === '1';
          if (ilkMi) toplamIlk++; else toplamDonen++;
        } else if (o.message === 'funnel reached_game') {
          acilis = null; son = null;
        } else if (acilis) {
          son = o;
        }
      }
      kapat();
    }

    for (const [ad, kume] of [['İLK AÇILIŞ', 'ilk'], ['DÖNEN OYUNCU', 'donen']]) {
      const toplam = kume === 'ilk' ? toplamIlk : toplamDonen;
      const kayip = kume === 'ilk' ? kayipIlk : kayipDonen;
      console.log('\n── ' + ad + ' — açılış ' + toplam + ' · varamayan ' + kayip
        + (toplam ? ' (' + ((kayip / toplam) * 100).toFixed(1) + '%)' : ''));
      const satirlar = [...sonAdim[kume].entries()].sort((a, b) => b[1] - a[1]);
      if (!satirlar.length) { console.log('    (kayıp yok)'); continue; }
      console.log('   VARAMAYANIN SON GÖRÜLDÜĞÜ ADIM:');
      for (const e of satirlar) {
        console.log('     ' + String(e[1]).padStart(4) + '  ' + e[0]);
      }
      const s = sonSure[kume];
      if (s.length) {
        const sirali = [...s].sort((a, b) => a - b);
        console.log('   açılıştan SON olaya kadar geçen: medyan '
          + sirali[Math.floor(sirali.length / 2)].toFixed(1) + 's · en uzun '
          + sirali[sirali.length - 1].toFixed(1) + 's');
      }
    }
  } catch (e) {
    console.log('HATA ' + String(e && e.message ? e.message : e).slice(0, 300));
  } finally {
    await p.$disconnect();
  }
})();
