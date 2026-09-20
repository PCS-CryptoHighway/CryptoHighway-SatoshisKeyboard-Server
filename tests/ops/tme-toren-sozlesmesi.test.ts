/**
 * 🥇 TME TÖREN SÖZLEŞMESİ — oturuş sonu adlandırması (2026-08-31).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * V5 §769 isimlendirme yerlerini adıyla veriyor: *"oturuş sonu →
 * `LFAOmegatsuResultHost` modalı + ark şeridi"*, §952 de ne ekleneceğini:
 * *"`namingLine` + ark şeridi"*. **Hiçbiri inşa edilmemişti** — TME'nin tören
 * anı BOŞTU. Oyunun geri kalanında item drop'ta tören, PnL'de kutlama,
 * Forge'da animasyon vardı; oyuncu **zihnini eğitirken hiçbir şey
 * hissetmiyordu**. Reader'ın sorusu buydu: *"oyuncu gözünden deneyimi
 * yaşatabiliyor musun?"*
 *
 * ═══ NE ÇİVİLER — ÜÇ MÜHÜRLÜ KISIT ══════════════════════════════════════
 * 1. **ZAMANLAMAYA DOKUNULMAZ.** Host altı kez *"tören zamanlamasına dokunmak
 *    YASAK"* yazıyor. Eklenen blok kendi `withAnimation`/`asyncAfter`/spring'ini
 *    KURMAZ; mevcut `titleStampVisible` fazına biner.
 * 2. **YENİ KAYNAK YOK.** Dosya başlığı *"kaynak eklemek YASAK (AttributeGraph
 *    / cihaz donması)"* diyor. Değerler `@AppStorage` köprüsünden gelir —
 *    emsal `identityAmbienceLine` (~30 yüzey aynı desende okur).
 * 3. **GÜNDE EN FAZLA BİR** (§1042). Satır gösterilince günü işaretler.
 *
 * ⚠ KAPSAM SINIRI: bu nöbet KODUN ŞEKLİNİ ölçer — ekranda gerçekten
 * göründüğünü değil. O, cihaz karesinin işi ([[feedback_nobet_sadakati]]).
 */
import fs from 'fs';
import path from 'path';

const IOS = `${(process.env.CHW_IOS_KOK ?? (process.env.CHW_IOS_KOK ?? '/Users/ustareader/Documents/CryptoHighwayIOS'))}/CryptoHighway`;
const HOST = path.join(IOS, 'Components/LFAGame/LFAOmegatsuResultHost.swift');
const VM = path.join(IOS, 'ViewModel/TrueMindViewModel.swift');

const iosVar = fs.existsSync(HOST) && fs.existsSync(VM);

function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const host = iosVar ? koduAyikla(fs.readFileSync(HOST, 'utf-8')) : '';
const vm = iosVar ? koduAyikla(fs.readFileSync(VM, 'utf-8')) : '';

/** Törene eklenen TME bloğu — iddialar YALNIZ onun üstünde kurulur. */
function tmeBloku(): string {
  const bas = host.indexOf('tmeAdlandirmaGorunur {');
  expect(bas).toBeGreaterThan(-1); // vakum: blok gerçekten bulundu
  const son = host.indexOf('onAppear { tmeGorulenGun', bas);
  expect(son).toBeGreaterThan(bas); // vakum: blok kapanışı bulundu
  return host.slice(bas, son);
}

describe('TME · tören sözleşmesi (oturuş sonu)', () => {
  (iosVar ? it : it.skip)('VAKUM — host ve VM okunuyor', () => {
    expect(host.length).toBeGreaterThan(10_000);
    expect(vm.length).toBeGreaterThan(1_000);
  });

  (iosVar ? it : it.skip)('🔴 TÖREN TME`Yİ KONUŞUYOR — adlandırma satırı var', () => {
    expect(host).toContain('tmeNamingLine');
    expect(host).toContain('tmeAdlandirmaGorunur');
  });

  /**
   * 🪞 BU İDDİA MUTASYONLA DÜZELDİ — ilk yazımı `toContain` kullanıyordu ve
   * M1 (`…namingLine` → `…namingLineX`) **YEŞİL KALDI**: substring araması
   * anahtarın SONUNU görmez ([[feedback_mutasyon_yesil_kalirsa]] · teşhis 2:
   * *iddia yanlış bloğu eşleştiriyor*).
   *
   * 🔴 VE KAÇIRDIĞI KUSUR TAM OLARAK BU KÖPRÜNÜN EN SESSİZ ARIZASI: iki uç
   * ayrışırsa derleyici **hiçbir şey söylemez**, `@AppStorage` boş dizeye
   * düşer, `tmeAdlandirmaGorunur` daima `false` olur ve **tören sessizce
   * konuşmaz**. Hiçbir test kırılmaz, hiçbir log kırmızı yanmaz —
   * [[feedback_vakum_basari]]'nin birebir şekli.
   *
   * ⇒ Artık iki uçtaki adlar ÇIKARILIR ve **eşitliği** ölçülür.
   */
  (iosVar ? it : it.skip)('🔴 KÖPRÜNÜN İKİ UCU AYNI ADI TAŞIR (sessiz ayrışma kapısı)', () => {
    expect(vm).toContain('yayinlaTorenKopru');

    // VM'in yazdığı adlar: `static let …Key = "…"`
    const vmAdlari = [...vm.matchAll(/static let ceremony\w+Key = "([^"]+)"/g)].map(m => m[1]);
    // 🪞 CIRCIR — ve bir kez zaten işini yaptı: ark eklenince 4'ten 6'ya
    // çıktı ve kapı bunu KIRILARAK söyledi. Sabit sayı bilerek: köprü
    // büyüdüğünde bilinçli bir güncelleme ister, sessizce kaymaz.
    // naming · dayKey · standRun · standLifetime · arcPhase · arcNotches
    expect(vmAdlari.length).toBe(6);

    // Host'un okuduğu adlar: `@AppStorage("…")`
    const hostAdlari = [...host.matchAll(/@AppStorage\("(tme\.ceremony\.[^"]+)"\)/g)].map(m => m[1]);

    // Her yazılan ad, host'ta AYNEN okunuyor olmalı (tam eşleşme — substring değil).
    for (const ad of vmAdlari) expect(hostAdlari).toContain(ad);

    // Ve VM her adı gerçekten YAZIYOR olmalı (tanımlayıp kullanmamak da sessiz kusur).
    for (const ad of vmAdlari) {
      const sabit = vm.match(new RegExp(`static let (ceremony\\w+Key) = "${ad.replace(/\./g, '\\.')}"`));
      expect(sabit).not.toBeNull();
      expect(vm).toContain(`forKey: Self.${sabit![1]}`);
    }
  });

  /**
   * 🪞 BU İDDİA İLK YAZIMDA YANLIŞTI — ve mutasyon değil M0 yakaladı.
   * *"Host'ta `@EnvironmentObject` OLMAMALI"* demiştim; host'ta **zaten dördü
   * vardı** (`lfaStore`·`userVM`·`signalVM`·`marketplaceVM`, satır 22-25) ve
   * onları ben eklemedim (`git diff`: **+68 · −0**). Yani kapı KODU değil
   * KENDİ VARSAYIMIMI ölçüyordu ([[feedback_yokluk_iddiasi]]: "YOK" demek
   * KAPSAM kanıtı ister).
   *
   * ⇒ Doğru ölçü bir YOKLUK değil bir CIRCIR: mevcut dört kaynak korunur,
   * **beşincisi doğamaz**. Bu, dosyanın kendi yasağının ölçülebilir hâli.
   */
  (iosVar ? it : it.skip)('🔒 KAYNAK CIRCIRI — dört gözlem TABANI aşılamaz', () => {
    const kaynaklar = host.match(/@EnvironmentObject/g) ?? [];
    expect(kaynaklar.length).toBe(4); // taban: lfaStore · userVM · signalVM · marketplaceVM
    // Ve TME **hiçbiri değil** — köprüden okunur, VM istenmez.
    expect(host).not.toContain('TrueMindViewModel');
  });

  (iosVar ? it : it.skip)('🔒 ZAMANLAMAYA DOKUNULMADI — blok kendi animasyonunu kurmaz', () => {
    const b = tmeBloku();
    expect(b).not.toContain('withAnimation');
    expect(b).not.toContain('asyncAfter');
    expect(b).not.toContain('.animation(');
    expect(b).not.toContain('repeatForever');
    // Mevcut faza BİNER — kendi bayrağını icat etmez.
    expect(host).toMatch(/titleStampVisible,\s*tmeAdlandirmaGorunur/);
  });

  (iosVar ? it : it.skip)('🔒 GÜNDE EN FAZLA BİR — gösterilen gün işaretlenir', () => {
    expect(host).toMatch(/tmeGorulenGun\s*!==?\s*tmeGunKey|tmeGorulenGun != tmeGunKey/);
    expect(host).toContain('onAppear { tmeGorulenGun = tmeGunKey }');
  });

  (iosVar ? it : it.skip)('🔴 `standRun` RAKAM OLARAK BASILMAZ — daima ŞEKİL (§7)', () => {
    const b = tmeBloku();
    // Şerit `sittingPips` grameriyle çizilir; ham sayı yazımı yok.
    expect(b).toContain('sittingPips');
    expect(b).not.toMatch(/Text\(verbatim:\s*"\\\(tmeStandRun\)/);
    expect(b).not.toMatch(/\\\(tmeStandRun\)/);
  });

  (iosVar ? it : it.skip)('🔴 `lifetime == 0` iken ŞERİT HİÇ DOĞMAZ (§6b.9)', () => {
    expect(tmeBloku()).toMatch(/tmeStandLifetime\s*>=\s*1/);
  });

  // ═══ MAKRO ARK (V5 §769'un "ark şeridi" yarısı) ═══════════════════════

  (iosVar ? it : it.skip)('🔴 TÖREN ARKI DA BASAR — §769 iki şey istiyordu', () => {
    expect(tmeBloku()).toContain('TrueMind.standArc');
  });

  /**
   * 🔴 EN DEĞERLİ İDDİA: `notchCount` SUNUCUDAN GELİR, İSTEMCİ TÜRETMEZ.
   *
   * `standLifetime >= 1 ? 5 : 4` kuralı iki katmanda birden yaşarsa bir gün
   * sessizce ayrışır — ve ayrışmanın sonucu görünmez: yay yanlış sayıda
   * çentik çizer, hiçbir test kırılmaz. Bu deponun en pahalı kusur ailesi
   * ([[feedback_muhur_kapsami_tiptir]]: kural GEÇTİĞİ YERDE çivilenir).
   *
   * ⇒ İstemci yalnız BASAR: `notchCount` `@AppStorage` köprüsünden okunur.
   */
  (iosVar ? it : it.skip)('🔒 `notchCount` İSTEMCİDE TÜRETİLMEZ — tek eşik sunucuda', () => {
    const model = koduAyikla(fs.readFileSync(path.join(IOS, 'Model/TrueMind.swift'), 'utf-8'));
    expect(model).toContain('static func standArc'); // vakum: fonksiyon var
    const bas = model.indexOf('static func standArc');
    const govde = model.slice(bas, model.indexOf('\n    }', bas));
    // Eşik yeniden hesaplanmaz: gövdede `standLifetime` HİÇ geçmez.
    expect(govde).not.toContain('standLifetime');
    // Ve host da türetmez — köprüden okur.
    expect(host).toMatch(/@AppStorage\("tme\.ceremony\.arcNotches"\)/);
    expect(tmeBloku()).toMatch(/notchCount:\s*tmeArkCentik/);
  });

  (iosVar ? it : it.skip)('🔴 FAZ RAKAM OLARAK BASILMAZ — ark da ŞEKİLDİR (§7)', () => {
    const b = tmeBloku();
    expect(b).not.toMatch(/\\\(tmeArkFazi\)/);
    // Ve yay hiçbir zaman boş değildir: taban 1 çentik.
    const model = koduAyikla(fs.readFileSync(path.join(IOS, 'Model/TrueMind.swift'), 'utf-8'));
    const bas = model.indexOf('static func standArc');
    const govde = model.slice(bas, model.indexOf('\n    }', bas));
    expect(govde).toMatch(/max\(1,\s*phase\)/);
  });
});
