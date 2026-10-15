/**
 * LFA WORKER'LARI — REDIS KAYNAK NÖBETİ
 *
 * İki kusur sınıfı ölçülür. İkisi de SESSİZDİR: kod doğru sonucu üretir,
 * yalnız üretirken kaynağı tüketir. Bu yüzden hiçbir davranış testi yakalamaz
 * ve ancak üretimde "Redis yavaşladı" diye görünür.
 *
 *   [1] BAĞLANTI ÇALKANTISI — `redisClient.duplicate()` + `connect()` ÇAĞRI
 *       BAŞINA yapılıyordu. Fire worker'da bu "aktif ateş yükü olan kullanıcı
 *       başına, 100 ms'de bir" demekti: N=100 oyuncu → saniyede 1.000 TCP
 *       connect/disconnect. Kapanan her soket 60 sn TIME_WAIT'te bekler →
 *       efemeral port havuzu tükenir.
 *
 *   [2] SERİ GİDİŞ-DÖNÜŞ — decay süpürücüsü online kullanıcı BAŞINA iki
 *       ardışık round-trip yapıyordu (decay eval + fire expiry hmGet).
 *       Darboğaz bant genişliği değil GECİKMENİN SERİLİĞİ: N=250 online
 *       oyuncu, uzak Redis'te 500 ms'lik turu tek başına doldurur.
 *
 * ÇAPALAR SENTETİKTİR, BUGÜNÜN DURUMUNA DEĞİL. Kapılar "N kullanıcı × T tur"
 * kurar ve sayının N ile BÜYÜMEMESİNİ ister. Düzeltme geri alınırsa kırılır;
 * düzeltme ilerletilirse kırılmaz.
 *
 * ⚠ VAKUM KORUMASI HER KAPIDA. Bu testlerin en kolay yalanı "hiçbir şey
 *   olmadı"dır: worker hiç çalışmazsa bağlantı sayısı da 0 olur ve `<= 1`
 *   iddiası BOŞUNA yeşil kalır. Bu yüzden her kapı ÖNCE işin gerçekten
 *   yapıldığını ölçer (combo tam olarak ne kadar arttı/azaldı) ve bağlantı
 *   iddiaları `=== 1` biçiminde kurulur — 0 da kırar.
 *
 * ⚠ LFA MEKANİĞİ DONUK. Burada kural DEĞİL erişim biçimi sınanır; ayrıca
 *   son blok kuralın kendisini (1900 · 100000 · 100 ms · 500 ms) çapalar.
 */

const mockRedisHolder: { current: FakeRedis | null } = { current: null };

// Logger susturulur. Sebep ölçüldü: `jest.resetModules()` her tazelemede YENİ
// bir winston örneği kurar ve winston `exceptionHandlers`/`rejectionHandlers`
// ile process'e dinleyici ekler → 12 tazelemeden sonra
// `MaxListenersExceededWarning`. Uyarı testi kırmaz ama gürültü bir kapıyı
// okunamaz yapar; burada logger zaten sınanan şey değil.
jest.mock('../../src/core/config/logger', () => ({
  __esModule: true,
  default: {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
    debug: () => undefined,
  },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  get default() {
    if (!mockRedisHolder.current) throw new Error('Sahte Redis kurulmadı — vakum');
    return mockRedisHolder.current;
  },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: () => Promise.resolve(1) },
  subscriber: { subscribe: () => undefined, isOpen: false },
}));

// ─────────────────────────── SAHTE REDIS ───────────────────────────
// Ölçüm aleti: ana istemciye giden HER komutu ve açılan HER bağlantıyı sayar.
// `jest.fn` KULLANILMAZ — jest.config'te `clearMocks: true` var ve sayaçların
// testin ortasında sıfırlanmasını istemiyoruz.

type Hash = Map<string, string>;

interface EvalCall {
  script: string;
  keys: string[];
  args: string[];
}

interface FakeRedis {
  hashes: Map<string, Hash>;
  sets: Map<string, Set<string>>;
  mainCommands: string[];
  evalCalls: EvalCall[];
  connects: number;
  duplicates: number;
  unrecognizedScripts: number;
  hmGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hSet(key: string, ...rest: unknown[]): Promise<number>;
  sMembers(key: string): Promise<string[]>;
  sRem(key: string, member: string): Promise<number>;
  publish(channel: string, payload: string): Promise<number>;
  eval(script: string, opts: { keys: string[]; arguments: string[] }): Promise<unknown>;
  duplicate(): IsolatedFake;
}

interface IsolatedFake {
  isOpen: boolean;
  isWatching: boolean;
  on(event: string, cb: (...a: unknown[]) => void): IsolatedFake;
  connect(): Promise<IsolatedFake>;
  destroy(): void;
  close(): Promise<void>;
  watch(key: string): Promise<string>;
  unwatch(): Promise<string>;
  hGetAll(key: string): Promise<Record<string, string>>;
  multi(): { hSet(k: string, f: string, v: string): unknown; exec(): Promise<unknown[]> };
}

/** LFA kuralının TESTE AİT, BAĞIMSIZ ifadesi. Üretim kodundan kopyalanmaz —
 *  Lua'nın ne yapması gerektiğini test kendi sözleriyle söyler ki iki taraf
 *  aynı anda yanlış olamasın. */
const DECAY_ESIGI_MS = 1900;
const ATES_OMRU_MS = 100_000;

const createFakeRedis = (): FakeRedis => {
  const hashes = new Map<string, Hash>();
  const sets = new Map<string, Set<string>>();
  const mainCommands: string[] = [];
  const evalCalls: EvalCall[] = [];
  const state = { connects: 0, duplicates: 0, unrecognizedScripts: 0 };

  const hashOf = (key: string): Hash => {
    let h = hashes.get(key);
    if (!h) {
      h = new Map();
      hashes.set(key, h);
    }
    return h;
  };

  const writePairs = (key: string, rest: unknown[]) => {
    const h = hashOf(key);
    if (rest.length === 1 && typeof rest[0] === 'object' && rest[0] !== null) {
      for (const [f, v] of Object.entries(rest[0] as Record<string, unknown>)) h.set(f, String(v));
      return;
    }
    for (let i = 0; i + 1 < rest.length; i += 2) h.set(String(rest[i]), String(rest[i + 1]));
  };

  const isolated: IsolatedFake = {
    isOpen: false,
    isWatching: false,
    on() {
      return isolated;
    },
    async connect() {
      state.connects += 1;
      isolated.isOpen = true;
      return isolated;
    },
    destroy() {
      isolated.isOpen = false;
    },
    async close() {
      isolated.isOpen = false;
    },
    async watch() {
      isolated.isWatching = true;
      return 'OK';
    },
    async unwatch() {
      isolated.isWatching = false;
      return 'OK';
    },
    async hGetAll(key: string) {
      return Object.fromEntries(hashes.get(key) ?? new Map());
    },
    multi() {
      const queued: Array<[string, string, string]> = [];
      const chain = {
        hSet(k: string, f: string, v: string) {
          queued.push([k, f, v]);
          return chain;
        },
        async exec() {
          for (const [k, f, v] of queued) hashOf(k).set(f, v);
          isolated.isWatching = false;
          return queued.map(() => 'OK');
        },
      };
      return chain;
    },
  };

  return {
    hashes,
    sets,
    mainCommands,
    evalCalls,
    get connects() {
      return state.connects;
    },
    get duplicates() {
      return state.duplicates;
    },
    get unrecognizedScripts() {
      return state.unrecognizedScripts;
    },

    async hmGet(key, fields) {
      mainCommands.push(`hmGet ${key}`);
      const h = hashes.get(key);
      return fields.map(f => h?.get(f) ?? null);
    },
    async hSet(key, ...rest) {
      mainCommands.push(`hSet ${key}`);
      writePairs(key, rest);
      return 1;
    },
    async sMembers(key) {
      mainCommands.push(`sMembers ${key}`);
      return Array.from(sets.get(key) ?? new Set<string>());
    },
    async sRem(key, member) {
      mainCommands.push(`sRem ${key}`);
      sets.get(key)?.delete(member);
      return 1;
    },
    async publish() {
      mainCommands.push('publish');
      return 1;
    },

    /**
     * Lua ÇALIŞTIRILMAZ (jest'te gerçek Redis yok) — betik SABİTİNDEN tanınır
     * ve kural testin kendi ifadesiyle uygulanır. Tanınmayan betik SESSİZCE
     * 0 dönmez, sayaca yazılır ve kapı onu kırar (vakum koruması).
     */
    async eval(script, opts) {
      mainCommands.push('eval');
      evalCalls.push({ script, keys: [...opts.keys], args: [...opts.arguments] });
      const now = Number(opts.arguments[0]);

      if (script.includes(String(DECAY_ESIGI_MS))) {
        return opts.keys.map(k => {
          const h = hashes.get(k);
          const combo = h?.get('combo');
          const last = h?.get('last_damage_ts');
          if (!combo || combo === '0' || last === undefined) return 0;
          const lastN = Number(last);
          if (!Number.isFinite(lastN)) return 0;
          return now - lastN >= DECAY_ESIGI_MS ? 1 : 0;
        });
      }

      if (script.includes(String(ATES_OMRU_MS))) {
        for (const k of opts.keys) {
          const h = hashes.get(k);
          if (!h) continue;
          const stacks = Number(h.get('fire_stacks'));
          const ts = Number(h.get('fire_last_stack_ts'));
          if (Number.isFinite(stacks) && Number.isFinite(ts) && stacks > 0 && ts > 0 && now - ts >= ATES_OMRU_MS) {
            h.set('fire_stacks', '0');
            h.set('fire_aps_accumulator', '0');
            h.set('fire_last_stack_ts', '0'); // KARAR 108 (Blok 311) — Lua'nın aynası
          }
        }
        return 1;
      }

      state.unrecognizedScripts += 1;
      return null;
    },

    duplicate() {
      state.duplicates += 1;
      return isolated;
    },
  } as FakeRedis;
};

// ───────────────────── TUR SÜRÜCÜSÜ (setInterval yakalama) ─────────────────────
// Sahte zamanlayıcı yerine callback DOĞRUDAN yakalanır: turlar sırayla ve
// `await` edilerek koşar, yani ölçüm belirlenimlidir (kararsız kapı, kapı
// olmamaktan kötüdür).

interface Tur {
  fn: () => unknown;
  ms: number;
}

const kurVeYakala = (start: () => void): Tur[] => {
  const turlar: Tur[] = [];
  const gercek = global.setInterval;
  (global as unknown as { setInterval: unknown }).setInterval = (fn: () => unknown, ms: number) => {
    turlar.push({ fn, ms });
    return 0 as unknown as NodeJS.Timeout;
  };
  try {
    start();
  } finally {
    (global as unknown as { setInterval: unknown }).setInterval = gercek;
  }
  return turlar;
};

const yeniFake = (): FakeRedis => {
  const fake = createFakeRedis();
  mockRedisHolder.current = fake;
  return fake;
};

/** Worker modüllerini TAZE yükler — kira modül düzeyinde bir tekildir, testler
 *  arasında sayaç taşımamalı. */
const tazeFire = () => {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('../../src/workers/lfa-fire.worker') as {
    startLFAFireWorker: () => void;
  };
};
const tazeDecay = () => {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('../../src/workers/lfa-decay.worker') as {
    startLFADecayWorker: () => void;
  };
};

// ══════════════════════════════════════════════════════════════════════════
describe('[1] FIRE WORKER — WATCH bağlantısı yeniden kullanılır, tur başına açılmaz', () => {
  const N = 25;
  const TUR = 6;
  const STACK = 4;

  const kurulum = (fake: FakeRedis, now: number) => {
    const aktif = new Set<string>();
    for (let i = 0; i < N; i++) {
      const uid = `u${i}`;
      aktif.add(uid);
      fake.hashes.set(
        `lfa:state:${uid}`,
        new Map([
          ['combo', '1000'],
          ['score', '5'],
          ['fire_stacks', String(STACK)],
          ['fire_last_stack_ts', String(now)],
        ]),
      );
    }
    fake.sets.set('lfa:fire_active_users', aktif);
  };

  it(`${N} kullanıcı × ${TUR} tur boyunca TEK bağlantı açar (ve iş GERÇEKTEN yapılır)`, async () => {
    const fake = yeniFake();
    const now = Date.now();
    kurulum(fake, now);

    const turlar = kurVeYakala(() => tazeFire().startLFAFireWorker());
    expect(turlar).toHaveLength(1);

    for (let t = 0; t < TUR; t++) await turlar[0].fn();

    // ── VAKUM KORUMASI ÖNCE: iş gerçekten yapıldı mı?
    // Yapılmadıysa bağlantı sayısı da 0 olurdu ve aşağıdaki iddia BOŞUNA
    // yeşil kalırdı. Combo tam olarak tur×stack kadar artmalı.
    for (let i = 0; i < N; i++) {
      expect(fake.hashes.get(`lfa:state:u${i}`)!.get('combo')).toBe(String(1000 + TUR * STACK));
    }
    expect(fake.mainCommands.filter(c => c === 'publish')).toHaveLength(N * TUR);

    // ── ASIL İDDİA: N ve TUR ne olursa olsun TEK TCP bağlantısı.
    // `=== 1` seçildi: `<= 1` olsaydı hiç çalışmayan bir worker da geçerdi.
    expect(fake.connects).toBe(1);
  });

  it('bağlantı sayısı kullanıcı sayısıyla BÜYÜMEZ (N=5 ile N=50 aynı)', async () => {
    const olc = async (kullanici: number) => {
      const fake = yeniFake();
      const now = Date.now();
      const aktif = new Set<string>();
      for (let i = 0; i < kullanici; i++) {
        aktif.add(`u${i}`);
        fake.hashes.set(
          `lfa:state:u${i}`,
          new Map([
            ['combo', '10'],
            ['fire_stacks', '2'],
            ['fire_last_stack_ts', String(now)],
          ]),
        );
      }
      fake.sets.set('lfa:fire_active_users', aktif);
      const turlar = kurVeYakala(() => tazeFire().startLFAFireWorker());
      await turlar[0].fn();
      return { connects: fake.connects, combo: fake.hashes.get('lfa:state:u0')!.get('combo') };
    };

    const az = await olc(5);
    const cok = await olc(50);

    // vakum: iki koşumda da iş yapıldı
    expect(az.combo).toBe('12');
    expect(cok.combo).toBe('12');

    expect(az.connects).toBe(1);
    expect(cok.connects).toBe(1);
    expect(cok.connects).toBe(az.connects);
  });

  it('sönmüş yük atomik yola HİÇ girmez — bağlantı AÇILMAZ', async () => {
    const fake = yeniFake();
    const now = Date.now();
    fake.hashes.set(
      'lfa:state:sonmus',
      new Map([
        ['combo', '77'],
        ['fire_stacks', '3'],
        // 100 sn'den eski → süresi dolmuş
        ['fire_last_stack_ts', String(now - 100_000)],
      ]),
    );
    fake.sets.set('lfa:fire_active_users', new Set(['sonmus']));

    const turlar = kurVeYakala(() => tazeFire().startLFAFireWorker());
    await turlar[0].fn();

    // vakum: söndürme gerçekten çalıştı
    expect(fake.hashes.get('lfa:state:sonmus')!.get('fire_stacks')).toBe('0');
    expect(fake.sets.get('lfa:fire_active_users')!.has('sonmus')).toBe(false);
    // combo'ya DOKUNULMADI (söndürme yolu combo değiştirmez)
    expect(fake.hashes.get('lfa:state:sonmus')!.get('combo')).toBe('77');

    expect(fake.connects).toBe(0);
  });
});

// ══════════════════════════════════════════════════════════════════════════
describe('[2] DECAY WORKER — tarama toplu, kullanıcı başına gidiş-dönüş yok', () => {
  /**
   * `gecikmeMs`: `last_damage_ts` ne kadar geride. 1900'ün altı = decay yok.
   * 4000 seçilince ARKA ARKAYA İKİ tur decay eder (4000 → 2100 → 200), üçüncü
   * tur etmez; bu, donmuş "her 1900 ms'de tam 1" kadansının kendisidir.
   */
  const kurOnline = (fake: FakeRedis, kullanici: number, now: number, gecikmeMs: number) => {
    const online = new Set<string>();
    for (let i = 0; i < kullanici; i++) {
      const uid = `d${i}`;
      online.add(uid);
      fake.hashes.set(
        `lfa:state:${uid}`,
        new Map([
          ['combo', '500'],
          ['score', '9'],
          ['fire_stacks', '0'],
          ['fire_last_stack_ts', '0'],
          ['last_damage_ts', String(now - gecikmeMs)],
        ]),
      );
    }
    fake.sets.set('ws:online_users', online);
  };

  it('ana istemciye giden komut sayısı ONLINE SAYISIYLA BÜYÜMEZ (N=8 ↔ N=64 aynı)', async () => {
    const olc = async (kullanici: number) => {
      const fake = yeniFake();
      const now = Date.now();
      kurOnline(fake, kullanici, now, 100); // kimse decay etmiyor → saf tarama
      const turlar = kurVeYakala(() => tazeDecay().startLFADecayWorker());
      expect(turlar[0].ms).toBe(500);
      await turlar[0].fn();
      return fake;
    };

    const az = await olc(8);
    const cok = await olc(64);

    // ── VAKUM KORUMASI: tarama gerçekten koştu ve betikler TANINDI.
    // Tanınmayan betik sessizce 0 döndürseydi "hiç iş yok" görünüp
    // komut sayısı da düşük çıkardı — o yalan burada kırılır.
    expect(az.unrecognizedScripts).toBe(0);
    expect(cok.unrecognizedScripts).toBe(0);
    expect(cok.evalCalls.length).toBeGreaterThan(0);
    expect(cok.evalCalls[0].keys).toHaveLength(64); // gerçekten 64 anahtar TEK çağrıda

    // ── ASIL İDDİA: sayı N'den BAĞIMSIZ.
    expect(az.mainCommands).toHaveLength(cok.mainCommands.length);
    // 1 × sMembers + 1 × decay taraması + 1 × ateş ömrü taraması
    expect(cok.mainCommands).toHaveLength(3);
  });

  it('200 kullanıcı parçalara bölünür ve HİÇBİRİ atlanmaz / iki kez taranmaz', async () => {
    const fake = yeniFake();
    const now = Date.now();
    kurOnline(fake, 200, now, 100);

    const turlar = kurVeYakala(() => tazeDecay().startLFADecayWorker());
    await turlar[0].fn();

    const decayTaramalari = fake.evalCalls.filter(e => e.script.includes(String(DECAY_ESIGI_MS)));
    const omurTaramalari = fake.evalCalls.filter(e => e.script.includes(String(ATES_OMRU_MS)));

    expect(fake.unrecognizedScripts).toBe(0);
    expect(decayTaramalari.length).toBeGreaterThan(1); // gerçekten parçalandı
    expect(omurTaramalari).toHaveLength(decayTaramalari.length);

    const taranan = decayTaramalari.flatMap(e => e.keys);
    const beklenen = Array.from({ length: 200 }, (_, i) => `lfa:state:d${i}`);
    expect(taranan).toEqual(beklenen); // sıra dahil: atlanan yok, tekrar yok
    expect(new Set(taranan).size).toBe(200);

    // gidiş-dönüş: 1 sMembers + 2 betik × 2 parça = 5 ≪ 200
    expect(fake.mainCommands.length).toBeLessThan(200);
  });

  it('decay eden kullanıcılar için WATCH bağlantısı YENİDEN KULLANILIR', async () => {
    const fake = yeniFake();
    const now = Date.now();
    kurOnline(fake, 30, now, 4000); // 30 kullanıcının hepsi eşiği aşmış

    const turlar = kurVeYakala(() => tazeDecay().startLFADecayWorker());
    await turlar[0].fn();
    await turlar[0].fn();

    // ── VAKUM KORUMASI: decay GERÇEKTEN uygulandı mı?
    // 4000 ms geriden başlayınca iki tur da decay eder: combo 500 → 498 ve
    // `last_damage_ts` tam 2×1900 ilerler.
    const h = fake.hashes.get('lfa:state:d0')!;
    expect(h.get('combo')).toBe('498');
    expect(Number(h.get('last_damage_ts'))).toBe(now - 4000 + 2 * DECAY_ESIGI_MS);

    // KADANS ÇAPASI: geride kalan 200 ms artık 1900'ün ALTINDA → üçüncü tur
    // decay ETMEZ. Toplu tarama "her turda decay" hâline gelseydi burası kırılır.
    await turlar[0].fn();
    expect(h.get('combo')).toBe('498');

    // ── ASIL İDDİA: 30 kullanıcı × 3 tur, ama TEK bağlantı.
    expect(fake.connects).toBe(1);
  });

  it('ateş yükü ömrü toplu taramada söner — ayrı bir gidiş-dönüş harcamadan', async () => {
    const fake = yeniFake();
    const now = Date.now();
    const online = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const uid = `f${i}`;
      online.add(uid);
      fake.hashes.set(
        `lfa:state:${uid}`,
        new Map([
          ['combo', '0'], // decay yok — yalnız ömür yolu ölçülsün
          ['last_damage_ts', String(now)],
          ['fire_stacks', '5'],
          ['fire_aps_accumulator', '7'],
          // ilk ikisi süresi dolmuş, son ikisi taze
          ['fire_last_stack_ts', String(now - (i < 2 ? ATES_OMRU_MS : 1000))],
        ]),
      );
    }
    fake.sets.set('ws:online_users', online);

    const turlar = kurVeYakala(() => tazeDecay().startLFADecayWorker());
    await turlar[0].fn();

    expect(fake.hashes.get('lfa:state:f0')!.get('fire_stacks')).toBe('0');
    expect(fake.hashes.get('lfa:state:f0')!.get('fire_aps_accumulator')).toBe('0');
    expect(fake.hashes.get('lfa:state:f1')!.get('fire_stacks')).toBe('0');
    expect(fake.hashes.get('lfa:state:f2')!.get('fire_stacks')).toBe('5');
    expect(fake.hashes.get('lfa:state:f3')!.get('fire_stacks')).toBe('5');

    // Kullanıcı başına `hmGet` YOK — eski hâlde 4 tane olurdu.
    expect(fake.mainCommands.filter(c => c.startsWith('hmGet'))).toHaveLength(0);
    expect(fake.mainCommands).toHaveLength(3);
  });
});

// ══════════════════════════════════════════════════════════════════════════
describe('LFA KURALI DONUK — erişim biçimi değişti, kural DEĞİŞMEDİ', () => {
  it('decay eşiği 1900 ms ve ateş ömrü 100000 ms betiklerde AYNEN durur', async () => {
    const fake = yeniFake();
    const now = Date.now();
    fake.sets.set('ws:online_users', new Set(['k0']));
    fake.hashes.set(
      'lfa:state:k0',
      new Map([
        ['combo', '3'],
        ['last_damage_ts', String(now)],
      ]),
    );

    const turlar = kurVeYakala(() => tazeDecay().startLFADecayWorker());
    await turlar[0].fn();

    const betikler = fake.evalCalls.map(e => e.script);
    expect(betikler.length).toBe(2); // vakum: betikler gerçekten gönderildi
    expect(betikler.some(s => />=\s*1900/.test(s))).toBe(true);
    expect(betikler.some(s => />=\s*100000/.test(s))).toBe(true);
    // "combo '0' ise decay yok" koşulu da kuraldır
    expect(betikler.some(s => /~=\s*'0'/.test(s))).toBe(true);
  });

  it('tur hızları DEĞİŞMEDİ — fire 100 ms, decay 500 ms', async () => {
    yeniFake();
    const fireTurlari = kurVeYakala(() => tazeFire().startLFAFireWorker());
    const decayTurlari = kurVeYakala(() => tazeDecay().startLFADecayWorker());
    expect(fireTurlari).toHaveLength(1);
    expect(decayTurlari).toHaveLength(1);
    expect(fireTurlari[0].ms).toBe(100);
    expect(decayTurlari[0].ms).toBe(500);
  });

  it('decay 0 TABANININ ALTINA inmez ve tam olarak 1 azaltır', async () => {
    const fake = yeniFake();
    const now = Date.now();
    fake.sets.set('ws:online_users', new Set(['z0']));
    fake.hashes.set(
      'lfa:state:z0',
      new Map([
        ['combo', '1'],
        ['last_damage_ts', String(now - 5000)],
      ]),
    );

    const turlar = kurVeYakala(() => tazeDecay().startLFADecayWorker());
    await turlar[0].fn(); // 1 → 0
    expect(fake.hashes.get('lfa:state:z0')!.get('combo')).toBe('0');
    await turlar[0].fn(); // 0'da kalır (combo '0' → decay flag 0)
    expect(fake.hashes.get('lfa:state:z0')!.get('combo')).toBe('0');
  });
});
