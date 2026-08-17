/**
 * İLK 60 SANİYE RAPORU — SALT OKUR.
 *
 *   sunucuda:  set -a && . ./.env && set +a && npx tsx scripts/first-60s-report.ts
 *   son 7 gün: DAYS=7 npx tsx scripts/first-60s-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-17)
 *
 * `plan-authenticity-true-power-chain §2A` bu ölçümü AÇIK kalem olarak
 * taşıyordu ve hedeflerini de yazmıştı:
 *
 *     ilk gerçek dopamin ......... < 60 sn   (`first_core_action`)
 *     ilk "dünya beni tanıdı" .... < 3 dk    (`ceremony_shown`)
 *
 * Alet ZATEN yazılmıştı ve hiç okunmamıştı: `FunnelTelemetry` her olaya
 * `t` alanı koyuyor ve kodun kendi yorumu *"'Çekirdeğe süre' ve 'aha anına
 * süre' metrikleri bu alandan hesaplanır"* diyor. Bu dosya o cümlenin
 * karşılığıdır.
 *
 * ⚠ NEDEN "İLK OTURUM": soru *"oyuncu ürüne ne kadar çabuk bağlandı"*.
 * 40. oturumdaki 5 saniyelik `first_core_action` bu soruyu cevaplamaz —
 * o alışkanlıktır, ilk temas değil. Bu yüzden her kurulumun YALNIZ İLK
 * oturumu sayılır (en erken `app_launch` taşıyan `sid`).
 *
 * ⚠ KİRLİLİK: `sim=1` (simülatör) ve `dbg=1` (geliştirme build'i) DÜŞÜLÜR.
 * Bu dersin bedeli ödendi — bir kez "oturumların %70'i ölüyor" diye
 * raporlanan şey, ölçüm aletinin kendisiydi. Bayraksız eski kayıtlar
 * SESSİZCE dâhil edilmez; `sınıflanamayan` olarak AYRI basılır.
 *
 * HİÇBİR ŞEY YAZMAZ.
 */

import prisma from '../src/core/config/db';

/** Hedefler — plan §2A'dan birebir. */
const HEDEF_CEKIRDEK_SN = 60;
const HEDEF_TANINMA_SN = 180;
/** Altında karar dayanağı OLMAZ; sayı yine basılır ama işaretlenir. */
const MIN_KOHORT = 20;

type Kayit = { message: string; meta: Record<string, string> | null; createdAt: Date };

function medyan(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function yuzdelik(xs: number[], p: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

function bar(n: number, max: number): string {
  if (max <= 0) return '';
  return '█'.repeat(Math.max(1, Math.round((n / max) * 24)));
}

async function main(): Promise<void> {
  const days = process.env.DAYS ? Number(process.env.DAYS) : undefined;
  const since = days ? new Date(Date.now() - days * 86_400_000) : undefined;

  const rows = (await prisma.uiErrorLog.findMany({
    where: {
      message: { startsWith: 'funnel ' },
      ...(since ? { createdAt: { gte: since } } : {}),
    },
    select: { message: true, meta: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })) as unknown as Kayit[];

  let sim = 0;
  let dbg = 0;
  let siniflanamayan = 0;

  // install → sid → { olay: en küçük t }
  const kurulum = new Map<string, Map<string, { ilk: Date; olaylar: Map<string, number> }>>();
  const yolAdimlari = new Map<string, Set<string>>();
  const paneller = new Map<string, Map<number, number>>(); // install → panel ix → en erken t
  const bitis = new Map<string, { how: string; ix: number }>(); // install → onboarding_done

  for (const r of rows) {
    const m = r.meta ?? {};
    if (m.sim === '1') { sim++; continue; }
    if (m.dbg === '1') { dbg++; continue; }
    if (m.sim === undefined && m.dbg === undefined) siniflanamayan++;

    const install = m.install_id;
    const sid = m.sid;
    if (!install || !sid) continue;

    const olay = r.message.replace(/^funnel /, '');
    // `auth_step` olayının `s` alanı hangi adım olduğunu söyler — yol
    // ayrımının tek kanıtı budur.
    // Onboarding BİTİŞİ: `how` = skip | finish, `ix` = hangi panelde bırakıldı.
    if (olay === 'onboarding_done' && m.how && !bitis.has(install)) {
      bitis.set(install, { how: m.how, ix: Number(m.ix ?? -1) });
    }
    if (olay === 'auth_step' && m.step) {
      if (!yolAdimlari.has(install)) yolAdimlari.set(install, new Set());
      yolAdimlari.get(install)!.add(m.step);
    }
    const t = Number(m.t);
    if (!Number.isFinite(t)) continue;

    // Onboarding paneli: `ix` alanı hangi panele VARILDIĞINI söyler
    // (dedupe'lu → geri kaydırma mükerrer üretmez, "en uzağa nereye kadar").
    if (olay === 'onboarding_page_view' && m.ix !== undefined) {
      const ix = Number(m.ix);
      if (Number.isFinite(ix)) {
        if (!paneller.has(install)) paneller.set(install, new Map());
        const mevcut = paneller.get(install)!.get(ix);
        if (mevcut === undefined || t < mevcut) paneller.get(install)!.set(ix, t);
      }
    }


    if (!kurulum.has(install)) kurulum.set(install, new Map());
    const oturumlar = kurulum.get(install)!;
    if (!oturumlar.has(sid)) oturumlar.set(sid, { ilk: r.createdAt, olaylar: new Map() });
    const o = oturumlar.get(sid)!;
    if (r.createdAt < o.ilk) o.ilk = r.createdAt;
    // Aynı olay birden çok kez düşerse İLKİ sayılır — soru "ne kadar çabuk".
    const eski = o.olaylar.get(olay);
    if (eski === undefined || t < eski) o.olaylar.set(olay, t);
  }

  // 🔴 YOL AYRIMI (2026-08-17) — bu rapor iki TAMAMEN FARKLI yolu aynı
  // kovaya atıyordu ve o yüzden en pahalı soruyu cevaplayamıyordu.
  //
  // Külliyatın 21-dokunuşluk duvara verdiği KENDİ cevabı misafir girişidir
  // (AN-0: *"(a)'nın kalıcı çözümü Misafir Giriş"*), prod'da CANLI ve
  // KULLANILIYOR (36 kullanıcının 7'si `anonymous`, son 12 kaydın 6'sı).
  // Ama `GuestEntryView`/`GuestSession` içinde TEK BİR telemetri çağrısı
  // yoktu — yani "misafir gerçekten hızlı mı" sorusu ölçülemiyordu.
  // `guest_bootstrap` adımı aynı turda eklendi; bu ayrım onu okur.
  //
  // ⚠ Ayrım KANITA dayanır: `auth_step` olayının `step` alanı `guest_bootstrap`
  // ise o oturum MİSAFİR yoludur. Bayrağı olmayan eski kayıtlar "bilinmiyor"
  // kovasında kalır — sessizce kayıt yoluna sayılmaz.
  const ilkOturumlar: Map<string, number>[] = [];
  const yol: Array<'misafir' | 'kayit' | 'bilinmiyor'> = [];
  for (const [install, oturumlar] of kurulum.entries()) {
    const sirali = [...oturumlar.values()].sort((a, b) => a.ilk.getTime() - b.ilk.getTime());
    if (!sirali[0]) continue;
    ilkOturumlar.push(sirali[0].olaylar);
    const adimlar = yolAdimlari.get(install);
    if (adimlar?.has('guest_bootstrap')) yol.push('misafir');
    else if (adimlar && adimlar.size > 0) yol.push('kayit');
    else yol.push('bilinmiyor');
  }

  console.log(
    `\n═══ İLK 60 SANİYE${days ? ` — son ${days} gün` : ' — tüm zaman'}` +
      `  ·  ${ilkOturumlar.length} kurulumun İLK oturumu`,
  );
  const siniflanan = rows.length - siniflanamayan;
  console.log(
    `    🖥 dışlanan simülatör olayı: ${sim}  ·  🛠 geliştirme build'i: ${dbg}` +
      `  ·  ⚠ sınıflanamayan (eski build): ${siniflanamayan}`,
  );
  // ⚠ ALETİN KENDİ DÜRÜSTLÜĞÜ: sim/dbg bayrakları 2026-08-16'da eklendi.
  // Ondan ÖNCEKİ her olay bayraksız — yani "gerçek cihaz" olduğu KANITLI
  // değil, yalnız aksi kanıtlanmamış. Sınıflanamayan kütle sınıflanandan
  // büyükse sayılar YÖN gösterir, KARAR DAYANAĞI olmaz; bu satır o farkı
  // gizlemek yerine büyüterek basar. (Bir kez "oturumların %70'i ölüyor"
  // diye raporlanan şey ölçüm aletinin kendisiydi — bedeli ödendi.)
  if (siniflanamayan > siniflanan) {
    console.log(
      `    🔴 UYARI: olayların %${Math.round((100 * siniflanamayan) / rows.length)}'i` +
        ' BAYRAKSIZ (sim/dbg alanları 2026-08-16 öncesinde yoktu).' +
        '\n       Bu kohort simülatör/geliştirme gürültüsü İÇERİYOR OLABİLİR.' +
        '\n       Sayılar YÖN gösterir; karar dayanağı için yeni build yayılmalı.',
    );
  }

  // ── Zaman çizelgesi: hangi adıma medyan kaç saniyede varılıyor
  const ADIMLAR = [
    'app_launch',
    'onboarding_page_view',
    'onboarding_done',
    'auth_step',
    'disclaimer_view',
    'disclaimer_accept',
    'reached_game',
    'coachmark_done',
    'lfa_session_start',
    'first_core_action',
    'ceremony_shown',
  ];

  console.log('\n─── ZAMAN ÇİZELGESİ (ilk oturum · medyan saniye · kaç kurulumda görüldü)\n');
  const enBuyuk = Math.max(
    1,
    ...ADIMLAR.map(a => ilkOturumlar.filter(o => o.has(a)).length),
  );
  for (const adim of ADIMLAR) {
    const sureler = ilkOturumlar.map(o => o.get(adim)).filter((x): x is number => x !== undefined);
    if (!sureler.length) {
      console.log(`  ${adim.padEnd(22)}      —      (hiç görülmedi)`);
      continue;
    }
    const med = medyan(sureler)!;
    console.log(
      `  ${adim.padEnd(22)} ${String(med).padStart(5)} sn  ` +
        `${String(sureler.length).padStart(4)} kurulum  ${bar(sureler.length, enBuyuk)}`,
    );
  }

  // ── İKİ HEDEF
  console.log('\n─── İKİ HEDEF (plan §2A)\n');
  const olc = (olay: string, hedef: number, ad: string) => {
    const sureler = ilkOturumlar
      .map(o => o.get(olay))
      .filter((x): x is number => x !== undefined);
    const ulasan = sureler.length;
    const payda = ilkOturumlar.length;
    if (!ulasan) {
      console.log(`  ⏳ ${ad}: 0/${payda} kurulum ULAŞMADI — oran hesaplanamaz.`);
      return;
    }
    const icinde = sureler.filter(t => t <= hedef).length;
    const med = medyan(sureler)!;
    const p90 = yuzdelik(sureler, 90)!;
    const isaret = med <= hedef ? '✅' : '🔴';
    console.log(
      `  ${isaret} ${ad} (${olay}) — hedef ≤${hedef} sn\n` +
        `       ulaşan: ${ulasan}/${payda} kurulum (%${Math.round((100 * ulasan) / payda)})\n` +
        `       medyan: ${med} sn  ·  p90: ${p90} sn  ·  hedefin içinde: ${icinde}/${ulasan}`,
    );
  };
  olc('first_core_action', HEDEF_CEKIRDEK_SN, 'İLK GERÇEK DOPAMİN');

  // ── YOL KARŞILAŞTIRMASI — duvarın en pahalı sorusu
  const yolMedyan = (hedefYol: string) => {
    const s2: number[] = [];
    ilkOturumlar.forEach((o, i) => {
      if (yol[i] !== hedefYol) return;
      const t = o.get('first_core_action');
      if (t !== undefined) s2.push(t);
    });
    return { n: s2.length, med: medyan(s2), payda: yol.filter(y => y === hedefYol).length };
  };
  const mis = yolMedyan('misafir');
  const kay = yolMedyan('kayit');
  const bil = yolMedyan('bilinmiyor');
  console.log('\n  ── YOL KARŞILAŞTIRMASI (çekirdeğe süre)');
  console.log(`     misafir     ${mis.n}/${mis.payda} ulaştı · medyan ${mis.med ?? '—'} sn`);
  console.log(`     kayıt       ${kay.n}/${kay.payda} ulaştı · medyan ${kay.med ?? '—'} sn`);
  console.log(`     bilinmiyor  ${bil.n}/${bil.payda} ulaştı · medyan ${bil.med ?? '—'} sn  (guest_bootstrap öncesi build)`);
  console.log(
    '     ⓘ Bu satır duvarın EN PAHALI sorusunu cevaplar: misafir yolu' +
      '\n       gerçekten hızlı mı? Cevap gelmeden "kaydı kaldıralım mı"' +
      '\n       tartışması ölçüsüzdür.' +
      '\n  🔴 SINIR: `guest_bootstrap` 2026-08-17 build\'inde eklendi. ONDAN' +
      '\n     ÖNCEKİ misafirler bu ayrımda "kayıt" görünür (başka auth_step' +
      '\n     olayları var ama misafir işareti yok). Prod\'da 7 `anonymous`' +
      '\n     kullanıcı VAR — yani bugünkü "kayıt" sayısı ŞİŞİK. Yeni build' +
      '\n     yayıldıkça ayrım gerçekleşir; şimdiki 0 misafir bir ürün' +
      '\n     sinyali DEĞİL, aletin yaşıdır.',
  );
  olc('ceremony_shown', HEDEF_TANINMA_SN, '"DÜNYA BENİ TANIDI"');

  // ── ONBOARDING PANEL PANEL — duvarın İLK yarısı
  //
  // İlk okuma şunu göstermişti: `onboarding_page_view → onboarding_done`
  // **26 sn**, ve bu AUTH SEÇİMİNDEN ÖNCE. Yani 60 saniyelik hedefin ilk
  // yarısı, oyuncu daha "kayıt mı misafir mi" ekranını GÖRMEDEN gidiyor.
  // Panel dedupe'lu ölçülüyor (`ix`, geri kaydırma mükerrer üretmez) —
  // yani okunan şey "en uzağa nereye kadar gitti".
  const PANEL_ADI = ['welcome', 'lfa', 'streak', 'forge', 'final'];
  console.log('\n─── ONBOARDING PANEL PANEL (varan kurulum · medyan varış sn)\n');
  const panelListesi = [...paneller.values()];
  if (!panelListesi.length) {
    console.log('  (henüz onboarding_page_view verisi yok)');
  } else {
    let oncekiN: number | null = null;
    for (let ix = 0; ix < PANEL_ADI.length; ix++) {
      const sureler = panelListesi
        .map(m2 => m2.get(ix))
        .filter((x): x is number => x !== undefined);
      const n = sureler.length;
      const dusus =
        oncekiN != null && oncekiN > 0 && n < oncekiN
          ? `  ↓ %${Math.round(100 - (100 * n) / oncekiN)}`
          : '';
      console.log(
        `  ${ix} ${PANEL_ADI[ix].padEnd(8)} ${String(n).padStart(4)} kurulum` +
          `  medyan ${medyan(sureler) ?? '—'} sn${dusus}`,
      );
      oncekiN = n;
    }
    // 🔴 SKIP GERÇEĞİ — panel sayıları tek başına YANILTIYOR: panel 1'e
    // 4 kurulum varmış ama 22 kurulum onboarding'i BİTİRMİŞ. Çelişki değil:
    // çoğunluk panelleri hiç gezmeden ATLIYOR. `how` alanı bunu söylüyor
    // ve bugüne dek OKUNMAMIŞ.
    const bitisler = [...bitis.values()];
    const atlayan = bitisler.filter(b => b.how === 'skip').length;
    const gezen = bitisler.filter(b => b.how === 'finish').length;
    if (bitisler.length) {
      console.log(
        `\n  ATLAYAN ${atlayan}/${bitisler.length}` +
          ` %${Math.round((100 * atlayan) / bitisler.length)}` +
          `  ·  SONUNA KADAR GEZEN ${gezen}` +
          ` %${Math.round((100 * gezen) / bitisler.length)}`,
      );
      const nerede = new Map<number, number>();
      bitisler.filter(b => b.how === 'skip').forEach(b => nerede.set(b.ix, (nerede.get(b.ix) ?? 0) + 1));
      const sirali = [...nerede.entries()].sort((a, b) => b[1] - a[1]);
      if (sirali.length) {
        console.log(
          '  atlama paneli: ' +
            sirali.map(([ix, n]) => `${PANEL_ADI[ix] ?? ix}=${n}`).join(' · '),
        );
      }
    }

    const bitiren = ilkOturumlar.filter(o => o.has('onboarding_done')).length;
    const baslayan = panelListesi.length;
    console.log(
      `\n  BİTİREN ${bitiren}/${baslayan}  ` +
        `${baslayan > 0 ? `%${Math.round((100 * bitiren) / baslayan)}` : '—'}` +
        '  (onboarding_done)',
    );
    console.log(
      '  ⓘ En büyük düşüşün olduğu panel, duvarın İLK yarısının adresidir —' +
        '\n    ve orası auth seçiminden ÖNCEDİR.',
    );
  }

  // ── En büyük gecikme: komşu adımlar arası
  console.log('\n─── EN BÜYÜK GECİKME (komşu adımlar arası medyan fark)\n');
  const farklar: Array<{ ad: string; fark: number; n: number }> = [];
  for (let i = 1; i < ADIMLAR.length; i++) {
    const a = ADIMLAR[i - 1];
    const b = ADIMLAR[i];
    const d = ilkOturumlar
      .filter(o => o.has(a) && o.has(b))
      .map(o => o.get(b)! - o.get(a)!)
      .filter(x => x >= 0);
    const med = medyan(d);
    if (med !== null && d.length > 0) farklar.push({ ad: `${a} → ${b}`, fark: med, n: d.length });
  }
  farklar.sort((x, y) => y.fark - x.fark);
  for (const f of farklar.slice(0, 5)) {
    console.log(`  ${String(f.fark).padStart(5)} sn  ${f.ad}  (n=${f.n})`);
  }

  if (ilkOturumlar.length < MIN_KOHORT) {
    console.log(
      `\n  ⚠ Kohort ${ilkOturumlar.length} kurulum. ≥${MIN_KOHORT} olmadan bu sayılar` +
        ' KARAR DAYANAĞI değildir; yalnız hattın çalıştığını gösterir.',
    );
  }
  console.log('');
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
