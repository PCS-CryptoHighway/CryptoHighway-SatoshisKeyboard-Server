/**
 * SİNYAL PANELİ — tarayıcının GÖNDERDİĞİ gövde (#495 · #479 · 2026-11-23)
 *
 * ═══ NEDEN VAR ══════════════════════════════════════════════════════════
 * Panelden iki kez «LONG · BTC %100» yayımı denendi; DB'ye iki kez de
 * SHORT · USDT %100 düştü, araya 7 adet 400 girdi. Gövdeyi kuran JS yalnız
 * sayfanın şablon dizesindeydi ve hiçbir test onu koşturmuyordu. Bu süit
 * DB'siz koşar ve iki katmanı birden ölçer:
 *
 *   A. Sayfanın KENDİ `<script>`i (panelHtml() içinden kesilir) küçük bir
 *      sahte DOM + sahte fetch ile koşturulur: düğmeye basılır, gidecek
 *      gövde yakalanır. «Panel ne yolluyor» sorusunun cevabı buradan gelir.
 *   B. Yakalanan gövde sunucunun iki kapısından geçirilir:
 *      `panelGirdisiniDogrula` → `createSignalCommandSchema` (createSignal'in
 *      ilk satırı). «Sunucu neyi çeviriyor ya da reddediyor» buradan gelir.
 */
import * as vm from 'vm';
import { panelHtml } from '../../src/features/mission/intel-panel.html';
import { GOVDE_KURUCU_JS } from '../../src/features/mission/intel-panel.govde';
import { panelGirdisiniDogrula, type PanelGirdi } from '../../src/features/mission/intel-panel.dogrula';
import { createSignalCommandSchema, updateSignalCommandSchema } from '../../src/features/mission/mission.schema';

// ── Küçük sahte DOM: yalnız panel betiğinin dokunduğu yüzey ─────────────
type Dinleyici = (ev: { target: SahteEl }) => void;
class SahteEl {
  value = '';
  checked = false;
  textContent = '';
  className = '';
  parent: SahteEl | null = null;
  cocuklar: SahteEl[] = [];
  private html = '';
  private dinleyiciler: Record<string, Dinleyici[]> = {};
  constructor(public tag: string) {}
  addEventListener(tur: string, f: Dinleyici) { (this.dinleyiciler[tur] ??= []).push(f); }
  tetikle(tur: string) { for (const f of this.dinleyiciler[tur] ?? []) f({ target: this }); }
  click() { this.tetikle('click'); }
  appendChild(c: SahteEl) { c.parent = this; this.cocuklar.push(c); return c; }
  remove() { if (this.parent) this.parent.cocuklar = this.parent.cocuklar.filter(c => c !== this); }
  get innerHTML() { return this.html; }
  set innerHTML(h: string) {
    this.html = h;
    this.cocuklar = [];
    // Betiğin satır şablonları: <input class=".." value=".."> · <select class="..">…<option selected>… · <button class="ikincil ..">
    const re = /<(input|select|button)\s+([^>]*)>([\s\S]*?<\/select>)?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(h))) {
      const c = new SahteEl(m[1]);
      c.className = /class="([^"]*)"/.exec(m[2])?.[1] ?? '';
      if (m[1] === 'input') c.value = /value="([^"]*)"/.exec(m[2])?.[1] ?? '';
      if (m[1] === 'select') {
        const secenekler = [...(m[3] ?? '').matchAll(/<option( selected)?>([^<]*)<\/option>/g)];
        c.value = (secenekler.find(o => o[1]) ?? secenekler[0])?.[2] ?? '';
      }
      this.appendChild(c);
    }
  }
  querySelectorAll(sec: string): SahteEl[] {
    const uyar = (e: SahteEl) => (sec.startsWith('.') ? e.className.split(/\s+/).includes(sec.slice(1)) : e.tag === sec);
    const out: SahteEl[] = [];
    const gez = (e: SahteEl) => { for (const c of e.cocuklar) { if (uyar(c)) out.push(c); gez(c); } };
    gez(this);
    return out;
  }
  querySelector(sec: string) { return this.querySelectorAll(sec)[0] ?? null; }
}

type Istek = { yol: string; yontem: string; govde: Record<string, unknown> | undefined };

/** Yayındaki sinyal (DB'de ölçülen 0ddc5da3'ün biçimi: SHORT · USDT %100 · BEARISH). */
const YAYINDAKI = {
  id: '0ddc5da3-2668-42df-b833-0d8f2a4a60ee',
  truePositionLabel: 'SHORT', warningLabel: 'SHORT', reasoning: null,
  currentMarket: 'BEARISH', marketTrend: 'DOWNTREND', trendValue: -0.4,
  mediumTermProbability: 'MEDIUM', mtpiValue: -0.3, longTermProbability: 'MEDIUM', ltpiValue: -0.2,
  description: 'Risk off.', executeAllowed: true, executeRules: [],
  assets: [{ symbol: 'USDT', percentage: 100 }],
  tr: {}, updatedAt: new Date().toISOString(), executeCount: 0, reactionCount: 0,
};

function paneliAc(onay: (metin: string) => boolean = () => true, yayindaki: Record<string, unknown> = YAYINDAKI) {
  const elemanlar: Record<string, SahteEl> = {};
  const el = (id: string) => (elemanlar[id] ??= new SahteEl('div'));
  // HTML'deki açılış değerleri (intel-panel.html.ts: select ilk seçenek '', onay kutusu checked, MEDIUM selected)
  el('truePositionLabel').value = '';
  el('mediumTermProbability').value = 'MEDIUM';
  el('longTermProbability').value = 'MEDIUM';
  el('executeAllowed').checked = true;

  const istekler: Istek[] = [];
  const onayMetinleri: string[] = [];
  const fetch = (yol: string, o: { method: string; body?: string }) => {
    istekler.push({ yol, yontem: o.method, govde: o.body ? JSON.parse(o.body) : undefined });
    const veri = o.method === 'GET' ? { data: yayindaki } : { data: { id: 'yeni' } };
    return Promise.resolve({ ok: true, status: o.method === 'POST' ? 201 : 200, json: () => Promise.resolve(veri) });
  };
  const betik = /<script>([\s\S]*?)<\/script>/.exec(panelHtml())![1];
  vm.runInNewContext(betik, {
    document: { getElementById: el, createElement: (t: string) => new SahteEl(t) },
    window: { confirm: (m: string) => { onayMetinleri.push(m); return onay(m); } },
    sessionStorage: { getItem: () => null, setItem: () => undefined },
    fetch, Promise, JSON, Number, String, isNaN, Math, Date,
  });
  const bekle = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
  /** Formu bir insanın yapacağı gibi doldurur: alan değeri + o alanın olayları. */
  const doldurLongBtc = () => {
    el('truePositionLabel').value = 'LONG'; el('truePositionLabel').tetikle('change');
    for (const [id, v] of Object.entries({
      currentMarket: 'BULLISH', marketTrend: 'UPTREND', trendValue: '0.4',
      mtpiValue: '0.3', ltpiValue: '0.2', description: 'Majors lead.',
    })) { el(id).value = v; el(id).tetikle('input'); }
    const satir = el('varlikGovde').querySelector('tr')!;
    satir.querySelector('.vSembol')!.value = 'btc'; satir.querySelector('.vSembol')!.tetikle('input');
    satir.querySelector('.vYuzde')!.value = '100'; satir.querySelector('.vYuzde')!.tetikle('input');
  };
  return { el, istekler, onayMetinleri, bekle, doldurLongBtc };
}

/** Sunucunun createSignal'e kadar uyguladığı iki kapı (route: dogrula → `{tr, ...komut}` → zod). */
function sunucuYeni(govde: Record<string, unknown>) {
  const { hatalar, temiz } = panelGirdisiniDogrula(govde as PanelGirdi, 'yeni');
  const { tr: _tr, ...komut } = temiz;
  return { hatalar, temiz, zod: createSignalCommandSchema.safeParse(komut) };
}

describe('A · panel sayfasının kendi betiği — gönderilen gövde', () => {
  it('🔴 sayfa gövde kurucuyu BİREBİR gömer (test ile tarayıcı aynı baytları koşar)', () => {
    expect(panelHtml()).toContain(GOVDE_KURUCU_JS);
  });

  it('🔴 LONG + BTC %100 seçimi → POST gövdesi LONG · BTC %100; sunucu LONG · BTC olarak kabul eder', async () => {
    const p = paneliAc();
    p.doldurLongBtc();
    p.el('yayinla').click();
    await p.bekle();
    const post = p.istekler.find(i => i.yontem === 'POST')!;
    expect(post.yol).toBe('/admin/intel');
    expect(post.govde!.truePositionLabel).toBe('LONG');
    expect(post.govde!.assets).toEqual([{ symbol: 'BTC', percentage: 100 }]);
    // #479: boş Gerekçe/Uyarı/TR alanları null DEĞİL — hiç yok.
    expect('reasoning' in post.govde!).toBe(false);
    expect('warningLabel' in post.govde!).toBe(false);
    expect(post.govde!.tr).toEqual({});

    const s = sunucuYeni(post.govde!);
    expect(s.hatalar).toEqual([]);
    expect(s.zod.success).toBe(true);
    if (s.zod.success) {
      expect(s.zod.data.truePositionLabel).toBe('LONG');
      expect(s.zod.data.assets).toEqual([{ symbol: 'BTC', percentage: 100 }]);
    }
    // Onay penceresi gönderilecek gerçeği söyler.
    expect(p.onayMetinleri[0]).toContain('Yön LONG · BTC %100');
  });

  it('🔴 KÖK (#495): Bağlan formu yayındaki SHORT · USDT ile ezer → sonraki yayın onun kopyasıdır ve panel bunu SÖYLER', async () => {
    const p = paneliAc();
    p.doldurLongBtc();
    p.el('baglan').click(); // onay → true: kullanıcı yüklemeyi kabul etti
    await p.bekle();
    // Ezme artık SORULUR ve soru formdaki seçimi adıyla söyler.
    expect(p.onayMetinleri[0]).toContain('Yön LONG · BTC %100');
    expect(p.onayMetinleri[0]).toContain('YAYINDAKİ sinyal yüklenecek');
    expect(p.el('truePositionLabel').value).toBe('SHORT');
    expect(p.el('onGovdeNot').textContent).toContain('yayındaki sinyalin aynısı');

    p.el('yayinla').click();
    await p.bekle();
    expect(p.onayMetinleri[1]).toContain('Yön SHORT · USDT %100');
    expect(p.onayMetinleri[1]).toContain('YAYINDAKİ sinyalin aynısı');
    const post = p.istekler.find(i => i.yontem === 'POST')!;
    expect(post.govde!.truePositionLabel).toBe('SHORT');
    expect(post.govde!.assets).toEqual([{ symbol: 'USDT', percentage: 100 }]);
  });

  it('🔴 Bağlan reddedilirse form KORUNUR, istek gitmez', async () => {
    const p = paneliAc(m => !m.includes('YAYINDAKİ sinyal yüklenecek'));
    p.doldurLongBtc();
    p.el('baglan').click();
    await p.bekle();
    expect(p.istekler).toHaveLength(0);
    expect(p.el('truePositionLabel').value).toBe('LONG');
  });

  it('boş formda Bağlan sormaz (ezilecek seçim yok)', async () => {
    const p = paneliAc();
    p.el('baglan').click();
    await p.bekle();
    expect(p.onayMetinleri).toHaveLength(0);
    expect(p.istekler[0].yontem).toBe('GET');
  });

  it('🔴 yayın onayı reddedilirse POST gitmez', async () => {
    const p = paneliAc(() => false);
    p.doldurLongBtc();
    p.el('yayinla').click();
    await p.bekle();
    expect(p.istekler).toHaveLength(0);
  });

  it('«Hepsini sat» tek satır USDT %100 yazar (bilinçli satış sinyali — kısayol yalnız tıklanınca)', async () => {
    const p = paneliAc();
    p.doldurLongBtc();
    p.el('hepsiniSat').click();
    p.el('yayinla').click();
    await p.bekle();
    expect(p.istekler[0].govde!.assets).toEqual([{ symbol: 'USDT', percentage: 100 }]);
  });

  it('🔴 güncellemede boş Gerekçe/Yön null = temizle; şema kabul eder (eskiden Yön null → 400)', async () => {
    const p = paneliAc();
    p.el('baglan').click(); // yayındaki SHORT sinyali yüklenir (reasoning yok)
    await p.bekle();
    p.el('truePositionLabel').value = ''; p.el('truePositionLabel').tetikle('change'); // Yön boşaltılır
    // Uyarı etiketi de boşaltılır — yayındaki 'SHORT' kalsaydı «yön Uyarı etiketinde» kapısı reddederdi (B bölümü).
    p.el('warningLabel').value = ''; p.el('warningLabel').tetikle('input');
    p.el('guncelle').click();
    await p.bekle();
    const patch = p.istekler.find(i => i.yontem === 'PATCH')!;
    // #505: Gerekçe yayında zaten boştu, değişmedi ⇒ hiç gönderilmez.
    expect('reasoning' in patch.govde!).toBe(false);
    expect(patch.govde!.truePositionLabel).toBeNull();
    expect(patch.govde!.warningLabel).toBeNull();
    const { hatalar, temiz } = panelGirdisiniDogrula(patch.govde as PanelGirdi, 'guncelle');
    expect(hatalar).toEqual([]);
    const { tr: _tr, ...komut } = temiz;
    expect(updateSignalCommandSchema.safeParse(komut).success).toBe(true);
  });

  it('🔴 #505 (a): Bağlan\'sız BOŞ form değiştirilmeden «Güncelle» → istek GİTMEZ (MEDIUM/Execute/kural/TR yok)', async () => {
    const p = paneliAc();
    p.el('guncelle').click();
    await p.bekle();
    expect(p.istekler.filter(i => i.yontem === 'PATCH')).toHaveLength(0);
    expect(p.onayMetinleri).toHaveLength(0);
    expect(p.el('sonuc').innerHTML).toContain('Değişen alan yok');
  });

  it('🔴 #505 (a): Bağlan\'dan sonra hiçbir şey değiştirmeden «Güncelle» → istek GİTMEZ', async () => {
    const p = paneliAc();
    p.el('baglan').click();
    await p.bekle();
    p.el('guncelle').click();
    await p.bekle();
    expect(p.istekler.filter(i => i.yontem === 'PATCH')).toHaveLength(0);
  });

  it('🔴 #505 (b): Bağlan\'sız formda yalnız Trend değişti → PATCH gövdesi YALNIZ marketTrend; onay o alanı sayar', async () => {
    const p = paneliAc();
    p.el('marketTrend').value = 'UPTREND'; p.el('marketTrend').tetikle('input');
    p.el('guncelle').click();
    await p.bekle();
    const patch = p.istekler.find(i => i.yontem === 'PATCH')!;
    expect(patch.govde).toEqual({ marketTrend: 'UPTREND' });
    expect(p.onayMetinleri[0]).toContain('Trend: UPTREND');
    expect(p.onayMetinleri[0]).not.toContain('olasılığı');
    const { hatalar, temiz } = panelGirdisiniDogrula(patch.govde as PanelGirdi, 'guncelle');
    expect(hatalar).toEqual([]);
    expect(temiz).toEqual({ marketTrend: 'UPTREND' });
  });

  it('🔴 #505 (b): Bağlan\'dan sonra yalnız Trend değişti → yalnız marketTrend gider (yayındaki öteki alanlar gitmez)', async () => {
    const p = paneliAc();
    p.el('baglan').click();
    await p.bekle();
    p.el('marketTrend').value = 'UPTREND'; p.el('marketTrend').tetikle('input');
    p.el('guncelle').click();
    await p.bekle();
    const patch = p.istekler.find(i => i.yontem === 'PATCH')!;
    expect(patch.govde).toEqual({ marketTrend: 'UPTREND' });
  });

  it('🔴 #505 (c): Bağlan\'dan sonra dolu TR Açıklama boşaltılsa da TR gönderilmez (boş = dokunma)', async () => {
    const p = paneliAc(() => true, { ...YAYINDAKI, tr: { description: 'Riskten kaçış.', reasoning: 'Yapı bozuldu.' } });
    p.el('baglan').click();
    await p.bekle();
    expect(p.el('trDescription').value).toBe('Riskten kaçış.');
    p.el('trDescription').value = '';
    p.el('trReasoning').value = '   ';
    p.el('marketTrend').value = 'UPTREND'; p.el('marketTrend').tetikle('input');
    p.el('guncelle').click();
    await p.bekle();
    const patch = p.istekler.find(i => i.yontem === 'PATCH')!;
    expect(patch.govde).toEqual({ marketTrend: 'UPTREND' });
  });

  it('🔴 #505: Bağlan TR\'yi doldurdu, TR değişmedi → TR gönderilmez (yalnız değişen Trend gider)', async () => {
    const p = paneliAc(() => true, { ...YAYINDAKI, tr: { description: 'Riskten kaçış.' } });
    p.el('baglan').click();
    await p.bekle();
    p.el('marketTrend').value = 'UPTREND'; p.el('marketTrend').tetikle('input');
    p.el('guncelle').click();
    await p.bekle();
    expect(p.istekler.find(i => i.yontem === 'PATCH')!.govde).toEqual({ marketTrend: 'UPTREND' });
  });

  it('KONTROL (#505): değişen alanlar gider — Orta vade HIGH + Execute kapalı + TR dolu, öteki alanlar yok', async () => {
    const p = paneliAc();
    p.el('mediumTermProbability').value = 'HIGH';
    p.el('executeAllowed').checked = false;
    p.el('trDescription').value = 'Yeni TR.';
    p.el('guncelle').click();
    await p.bekle();
    const patch = p.istekler.find(i => i.yontem === 'PATCH')!;
    expect(patch.govde).toEqual({ mediumTermProbability: 'HIGH', executeAllowed: false, tr: { description: 'Yeni TR.' } });
    expect(p.onayMetinleri[0]).toContain('Orta vade olasılığı: HIGH');
    expect(p.onayMetinleri[0]).toContain('Execute açık: hayır');
    expect(p.onayMetinleri[0]).toContain('Açıklama — Türkçe: Yeni TR.');
  });

  it('KONTROL (#496): Bağlan\'dan sonra varlık değişirse «Güncelle» varlıkları gönderir; onay onu sayar', async () => {
    const p = paneliAc();
    p.el('baglan').click();
    await p.bekle();
    const satir = p.el('varlikGovde').querySelector('tr')!;
    satir.querySelector('.vSembol')!.value = 'BTC'; satir.querySelector('.vSembol')!.tetikle('input');
    p.el('guncelle').click();
    await p.bekle();
    const patch = p.istekler.find(i => i.yontem === 'PATCH')!;
    expect(patch.govde).toEqual({ assets: [{ symbol: 'BTC', percentage: 100 }] });
    expect(p.onayMetinleri[p.onayMetinleri.length - 1]).toContain('Varlıklar: BTC %100');
  });

  it('🔴 #505: güncelleme onayı reddedilirse PATCH gitmez', async () => {
    const p = paneliAc(() => false);
    p.el('marketTrend').value = 'UPTREND';
    p.el('guncelle').click();
    await p.bekle();
    expect(p.istekler).toHaveLength(0);
  });

  it('KONTROL (#505): yeni sinyal yolu aynen — boş TR/Gerekçe gönderilmez, tam gövde gider', async () => {
    const p = paneliAc();
    p.doldurLongBtc();
    p.el('yayinla').click();
    await p.bekle();
    const post = p.istekler.find(i => i.yontem === 'POST')!;
    expect(post.govde!.mediumTermProbability).toBe('MEDIUM');
    expect(post.govde!.executeAllowed).toBe(true);
    expect(post.govde!.executeRules).toEqual([]);
    expect(post.govde!.tr).toEqual({});
  });
});

describe('B · sunucu kapıları — ölçülen gövdeler', () => {
  const tam = {
    currentMarket: 'BULLISH', marketTrend: 'UPTREND', trendValue: 0.4, mediumTermProbability: 'MEDIUM',
    mtpiValue: 0.3, longTermProbability: 'MEDIUM', ltpiValue: 0.2, description: 'x',
    executeAllowed: true, executeRules: [], assets: [{ symbol: 'BTC', percentage: 100 }],
  };

  it('🔴 #479: eski panelin null gövdesi artık createSignal şemasından geçer (dogrula null\'u atar)', () => {
    const govde = { ...tam, truePositionLabel: 'LONG', warningLabel: null, reasoning: null, tr: { description: null, reasoning: null } };
    // Kontrol: dogrula OLMADAN şema bu gövdeyi «reasoning: Expected string, received null» ile reddeder.
    const ham = createSignalCommandSchema.safeParse(govde);
    expect(ham.success).toBe(false);
    expect(JSON.stringify(ham.error?.errors)).toContain('Expected string, received null');
    const s = sunucuYeni(govde);
    expect(s.hatalar).toEqual([]);
    expect(s.zod.success).toBe(true);
    expect('reasoning' in s.temiz).toBe(false);
  });

  it('🔴 günlükte ölçülen 15:11 gövdesi (Yön null, Uyarı etiketi "LONG") okunur sebeple reddedilir', () => {
    const govde = { ...tam, truePositionLabel: null, warningLabel: 'LONG', reasoning: null };
    const { hatalar } = panelGirdisiniDogrula(govde as PanelGirdi, 'yeni');
    expect(hatalar.join(' ')).toContain('Yön" kutusundan seçilir');
  });

  it('güncellemede Yön gönderilmediyse (kısmi gövde) Uyarı etiketi yön sayılmaz', () => {
    const { hatalar } = panelGirdisiniDogrula({ warningLabel: 'SHORT' }, 'guncelle');
    expect(hatalar).toEqual([]);
  });

  it('Yön dolu + Uyarı etiketi yön kelimesi (yayındaki sinyalin biçimi) geçer', () => {
    const { hatalar } = panelGirdisiniDogrula({ ...tam, truePositionLabel: 'SHORT', warningLabel: 'SHORT' }, 'yeni');
    expect(hatalar).toEqual([]);
  });
});

describe('C · #496 boş güncelleme = değiştirme (sunucu kuralı)', () => {
  it('🔴 dogrula: güncellemede boş varlık listesi ve boş Piyasa/Trend/Açıklama temiz gövdeden ATILIR, ret yok', () => {
    const { hatalar, temiz } = panelGirdisiniDogrula(
      { assets: [], currentMarket: '', marketTrend: '  ', description: '', warningLabel: 'x' }, 'guncelle');
    expect(hatalar).toEqual([]);
    expect('assets' in temiz).toBe(false);
    expect('currentMarket' in temiz).toBe(false);
    expect('marketTrend' in temiz).toBe(false);
    expect('description' in temiz).toBe(false);
    expect(temiz.warningLabel).toBe('x');
  });

  it('KONTROL: yeni sinyalde boş varlık listesi HÂLÂ reddedilir (sinyal varlıksız doğamaz)', () => {
    const { hatalar } = panelGirdisiniDogrula({ assets: [] }, 'yeni');
    expect(hatalar).toContain('assets: en az bir varlık satırı gerekir');
  });

  it('KONTROL: güncellemede dolu varlık listesi yine toplam-100 denetiminden geçer', () => {
    const { hatalar } = panelGirdisiniDogrula({ assets: [{ symbol: 'BTC', percentage: 60 }] }, 'guncelle');
    expect(hatalar.join(' ')).toContain('tam 100 olmalı');
  });

  it('🔴 güncelleme şeması boş varlık listesini kabul eder (servis onu «dokunma» sayar)', () => {
    expect(updateSignalCommandSchema.safeParse({ assets: [] }).success).toBe(true);
    expect(updateSignalCommandSchema.safeParse({ assets: [{ symbol: 'BTC', percentage: 60 }] }).success).toBe(false);
  });
});
