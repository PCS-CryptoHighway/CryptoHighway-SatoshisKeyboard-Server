// GİRİŞ HAM SAYIMI (salt-okur) — eşleştirmeye GÜVENMEYEN sayım.
//
// Neden ayrı bir okuyucu: eşleştirmeli ölçüm "oauth 129 enter, 0 ok" dedi. Bu
// ya bir felaket (iki haftada tek bir Google/Apple girişi başarılı olmadı) ya
// da BENİM ARACIMIN KÖRLÜĞÜ: OAuth sheet'i uygulamayı arka plana atar; dönüşte
// oturum kimliği (`sid`) yenilenirse `ok` satırı BAŞKA bir oturuma düşer ve
// eşleşmez. İki açıklama aynı şekle sahip — ayırmanın tek yolu EŞLEŞTİRMESİZ
// ham sayım.
//
// Burada hiçbir şey eşleştirilmez: her adım için `enter` · `ok` · `blocked` ·
// `auth_fail` satırları OLDUĞU GİBİ sayılır. Sonra ikisi yan yana konur.
//
// Sır basmaz: yalnız adım adı, sabit hata kodu ve sayı.
const { PrismaClient } = require('@prisma/client');

function meta(o) {
  try {
    const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {});
    return m && typeof m === 'object' ? m : {};
  } catch (_) {
    return {};
  }
}

(async () => {
  const p = new PrismaClient();
  try {
    const gun = Number(process.env.GUN || 14);
    const sinir = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);
    const olaylar = await p.uiErrorLog.findMany({
      where: { createdAt: { gte: sinir } },
      orderBy: { createdAt: 'asc' },
      take: 30000,
    });
    const auth = olaylar.filter((o) => {
      const ev = String(meta(o).event || '');
      return ev === 'auth_step' || ev === 'auth_fail';
    });
    if (!auth.length) { console.log('SESSİZ (vakum).'); return; }

    const tablo = new Map();  // step → {enter, ok, blocked, fail, kodlar:Map, sidler:Set}
    const al = (s) => {
      if (!tablo.has(s)) {
        tablo.set(s, { enter: 0, ok: 0, blocked: 0, fail: 0, kodlar: new Map(), sidler: new Set() });
      }
      return tablo.get(s);
    };
    for (const o of auth) {
      const m = meta(o);
      const k = al(String(m.step || '(adsız)'));
      if (m.sid) k.sidler.add(String(m.sid));
      if (m.event === 'auth_fail') {
        k.fail++;
        const c = String(m.code || '?');
        k.kodlar.set(c, (k.kodlar.get(c) || 0) + 1);
      } else {
        const out = String(m.out || '?');
        if (out === 'enter') k.enter++;
        else if (out === 'ok') k.ok++;
        else if (out === 'blocked') k.blocked++;
      }
    }

    console.log('PENCERE ' + gun + ' gün · auth satırı ' + auth.length);
    console.log('\n── EŞLEŞTİRMESİZ HAM SAYIM (adım başına) ──');
    for (const e of [...tablo.entries()].sort((a, b) => b[1].enter - a[1].enter)) {
      const [step, k] = e;
      const kapanan = k.ok + k.blocked + k.fail;
      const fark = k.enter - kapanan;
      console.log('  ' + step.padEnd(24)
        + ' enter ' + String(k.enter).padStart(5)
        + ' | ok ' + String(k.ok).padStart(5)
        + ' · blocked ' + String(k.blocked).padStart(3)
        + ' · fail ' + String(k.fail).padStart(4)
        + ' = ' + String(kapanan).padStart(5)
        + ' · AÇIK FARK ' + String(fark).padStart(5)
        + ' · oturum ' + String(k.sidler.size).padStart(4));
      for (const c of [...k.kodlar.entries()].sort((a, b) => b[1] - a[1])) {
        console.log('        kod ' + c[0].padEnd(22) + String(c[1]).padStart(5));
      }
    }
    console.log('\n  AÇIK FARK = enter − (ok+blocked+fail). Sıfırdan büyükse o adım');
    console.log('  SONUÇSUZ bitiyor demektir; eşleştirmeden bağımsızdır, `sid`');
    console.log('  yenilenmesi bu farkı AÇIKLAYAMAZ.');
  } catch (e) {
    console.log('HATA ' + String(e && e.message ? e.message : e).slice(0, 300));
  } finally {
    await p.$disconnect();
  }
})();
