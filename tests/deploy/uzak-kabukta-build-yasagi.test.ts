import * as fs from 'fs';
import * as path from 'path';

/**
 * UZAK KABUKTA BUILD YASAĞI — deploy betiklerinin nöbeti.
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
 * Bu depoda AYNI SINIF kusur ÜÇ kez üretimi düşürdü (2026-07-20 · 2026-07-25 ·
 * 2026-08-09; son ikisi ~2 saat oyun offline). Mekanizma her seferinde aynıydı:
 * bir deploy betiği derlemeyi UZAK kabuğa string olarak gönderiyor, 911MB'lık
 * üretim makinesi 6144MB heap isteyen tsc'yi kaldıramıyor, SSH kopunca yetim
 * derleme + yeniden başlatılan ikincisi OOM sarmalı üretiyor.
 *
 * Ders her seferinde bir YORUMA yazıldı, ama hiçbir zaman bir ÇIKIŞ KODUNA
 * bağlanmadı. 2026-08-22'de ölçüldü: `scripts/deploy-prod.sh` hâlâ diskte,
 * çalıştırılabilir ve tam bu mekanizmayı taşıyordu — kanonik `deploy.sh`
 * dersi öğrenmişken ikizi öğrenmemişti. Yorum bir nöbet değildir.
 *
 * İKİNCİ KUSUR SINIFI, AYNI KÖKTEN: komut uzak kabuğa string gittiğinde
 * çağıran betiğin `set -euo pipefail` satırı ORADA GEÇERSİZDİR. `<komut> |
 * tail -N` kalıbının çıkış kodu `tail`indir → BAŞARISIZ bir `npm ci` ya da
 * `prisma migrate deploy` exit 0 döner. Aracın başarısızlığı başarısıyla aynı
 * şekle sahiptir.
 *
 * ═══ NEDEN "AYNI SATIRDA ssh" ÖLÇÜTÜ YETMEZ ═════════════════════════════════
 * Planlanan ölçüt buydu ve ÖLÇÜLDÜ Kİ ASIL KUSURU KAÇIRIYOR. deploy-prod.sh'ın
 * derleme adımı ters-bölü ile devam eden çok satırlı bir komuttu:
 *
 *     ssh_run "cd $APP_DIR && rm -rf dist.prev && … && \
 *       if npm run build 2>&1 | tail -5 && test -f dist/server.js; then \
 *
 * `ssh_run` 1. satırda, `npm run build` 2. satırda. Satır-satır bakan bir grep
 * yalnız `npm ci` ve `prisma migrate` satırlarını görür, PROD'U DÜŞÜREN
 * `npm run build`i GÖREMEZ. Bu yüzden nöbet MANTIKSAL SATIR okur: ters-bölü
 * devamları önce birleştirilir, tarama sonra yapılır.
 *
 * ═══ NEDEN YANLIŞ ALARM ÜRETMEZ ═════════════════════════════════════════════
 * Bu depoda "yanlış alarm kapıyı öldürür" dersi iki kez yaşandı. Ölçüt DAR:
 * ihlal ancak komut UZAK KABUĞA GİDİYORSA vardır. `deploy.sh --server` dalı
 * `npx prisma migrate deploy` koşar ama o AYNI süreçte, yerel kabukta çalışır
 * (pipefail geçerli, tsc yok) — nöbet onu görmezden gelir ve bu ayrımın
 * kendisi ayrı bir testle çivilenmiştir ("ayrım" bloğu).
 */

const REPO_KOK = path.resolve(__dirname, '..', '..');
const SCRIPTS_DIZINI = path.join(REPO_KOK, 'scripts');

/** Uzak kabuğa komut gönderen çağırıcılar. `ssh_run` gibi sarmalayıcılar
 *  dosyadan KEŞFEDİLİR (elle liste bayatlar), `ssh`/`scp` her zaman sayılır. */
const SABIT_CAGIRICILAR = ['ssh', 'scp'];

/**
 * Uzak kabukta ASLA koşmaması gereken komutlar.
 *  · derleme (npm run build / tsc)  → OOM sarmalı, prod-down mekanizması
 *  · npm ci / prisma migrate        → uzakta pipefail yok, `| tail` exit 0 gizler
 */
const YASAK_KOMUTLAR: Array<{ ad: string; kural: RegExp }> = [
  { ad: 'npm run build', kural: /\bnpm\s+run\s+build\b/ },
  { ad: 'tsc', kural: /(^|[\s;&|"'`(])(npx\s+)?tsc\b/ },
  { ad: 'npm ci', kural: /\bnpm\s+ci\b/ },
  { ad: 'npm install', kural: /\bnpm\s+(i|install)\b/ },
  { ad: 'prisma migrate', kural: /\bprisma\s+migrate\b/ },
];

interface MantiksalSatir {
  /** Ters-bölü devamları birleştirilmiş komut metni. */
  metin: string;
  /** Devamın BAŞLADIĞI fiziksel satır (1 tabanlı) — teşhis buraya çapalanır. */
  satir: number;
}

interface Ihlal {
  dosya: string;
  satir: number;
  komut: string;
  cagirici: string;
  metin: string;
}

/**
 * Ters-bölü ile devam eden fiziksel satırları TEK mantıksal satıra indirger.
 * Kusurun saklandığı yer tam burasıydı; birleştirme yapılmazsa nöbet kördür.
 */
export function mantiksalSatirlar(kaynak: string): MantiksalSatir[] {
  const fiziksel = kaynak.split('\n');
  const sonuc: MantiksalSatir[] = [];
  let tampon: string | null = null;
  let baslangic = 0;

  for (let i = 0; i < fiziksel.length; i++) {
    const ham = fiziksel[i];
    const devamEdiyor = /\\\s*$/.test(ham);
    const govde = ham.replace(/\\\s*$/, '');

    if (tampon === null) {
      tampon = govde;
      baslangic = i + 1;
    } else {
      tampon += ' ' + govde.trim();
    }

    if (!devamEdiyor) {
      sonuc.push({ metin: tampon, satir: baslangic });
      tampon = null;
    }
  }
  if (tampon !== null) sonuc.push({ metin: tampon, satir: baslangic });
  return sonuc;
}

/**
 * `ssh` çağıran kabuk fonksiyonlarının adlarını dosyadan keşfeder.
 * deploy-prod.sh'ta çağırıcı `ssh` DEĞİL `ssh_run` idi; elle yazılmış bir
 * çağırıcı listesi bir sonraki sarmalayıcıda sessizce körleşirdi.
 */
export function sarmalayiciCagiricilar(kaynak: string): string[] {
  const satirlar = kaynak.split('\n');
  const adlar: string[] = [];
  let aktif: string | null = null;
  let govde: string[] = [];

  for (const satir of satirlar) {
    const acilis = satir.match(/^\s*(?:function\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(\)\s*\{/);
    if (acilis && aktif === null) {
      aktif = acilis[1];
      govde = [];
      continue;
    }
    if (aktif !== null) {
      if (/^\}/.test(satir)) {
        if (/\bssh\b/.test(govde.join('\n'))) adlar.push(aktif);
        aktif = null;
        govde = [];
      } else {
        govde.push(satir);
      }
    }
  }
  return adlar;
}

/** Tek bir betiği tarar. Yorum satırları (ilk karakteri `#`) atlanır —
 *  çalışmayan metin ihlal değildir; deploy.sh başlığı tuzakları ADIYLA anlatır. */
export function betigiTara(dosyaAdi: string, kaynak: string): Ihlal[] {
  const cagiricilar = [...SABIT_CAGIRICILAR, ...sarmalayiciCagiricilar(kaynak)];
  const ihlaller: Ihlal[] = [];

  for (const { metin, satir } of mantiksalSatirlar(kaynak)) {
    const kirpik = metin.trim();
    if (kirpik === '' || kirpik.startsWith('#')) continue;

    const cagirici = cagiricilar.find((c) =>
      new RegExp(`(^|[\\s;&|(\`"'])${c}(?=[\\s"'\`]|$)`).test(metin),
    );
    if (!cagirici) continue;

    for (const { ad, kural } of YASAK_KOMUTLAR) {
      if (kural.test(metin)) {
        ihlaller.push({ dosya: dosyaAdi, satir, komut: ad, cagirici, metin: kirpik.slice(0, 160) });
      }
    }
  }
  return ihlaller;
}

const betikDosyalari = fs
  .readdirSync(SCRIPTS_DIZINI)
  .filter((ad) => ad.endsWith('.sh'))
  .sort();

const betikler = betikDosyalari.map((ad) => ({
  ad,
  kaynak: fs.readFileSync(path.join(SCRIPTS_DIZINI, ad), 'utf8'),
}));

describe('deploy betikleri — uzak kabukta build YOK', () => {
  /* ═══ VAKUM KORUMASI — bu bloğun İLK işi ═══════════════════════════════════
   * "İhlal yok" ile "hiçbir şeye bakmadım" AYNI ŞEKLE sahiptir: readdir boş
   * dönerse ihlal listesi de boş döner ve nöbet SEVİNEREK geçer (`all([])`
   * tuzağı). Taramanın gerçekten malzeme bulduğu ÖNCE kanıtlanır. */
  describe('vakum koruması — nöbet gerçekten bakıyor mu', () => {
    it('scripts/ altında en az 5 kabuk betiği bulunur', () => {
      expect(betikDosyalari.length).toBeGreaterThanOrEqual(5);
    });

    it('taranan betiklerde en az bir uzak kabuk çağrısı vardır', () => {
      const uzakCagriliDosyalar = betikler.filter(({ kaynak }) =>
        mantiksalSatirlar(kaynak).some(
          (l) => !l.metin.trim().startsWith('#') && /(^|[\s;&|(`"'])ssh(?=[\s_"'`]|$)/.test(l.metin),
        ),
      );
      expect(uzakCagriliDosyalar.length).toBeGreaterThanOrEqual(1);
    });

    it('kanonik deploy.sh taranan dosyalar arasındadır', () => {
      expect(betikDosyalari).toContain('deploy.sh');
    });
  });

  /* ═══ NÖBETİN KENDİ DUYARLILIĞI ════════════════════════════════════════════
   * Kapı kendi kurulumunu ölçmemeli: aşağıdaki iki test SENTETİK girdi
   * kullanır (gerçek dosyalardan türetilmez) ve dedektörün kusuru GÖRDÜĞÜNÜ
   * kanıtlar. Gerçek tarama ayrı blokta, gerçek dosyalar üzerinde koşar. */
  describe('dedektör duyarlılığı — sentetik girdi', () => {
    it('ters-bölü ile DEVAM EDEN satırdaki uzak build yakalanır (asıl kusur buydu)', () => {
      const sentetik = [
        'ssh_run() {',
        '  ssh -i "$PEM" "$USER@$HOST" "$@"',
        '}',
        'ssh_run "cd $APP_DIR && rm -rf dist.prev && \\',
        '  if npm run build 2>&1 | tail -5; then echo ok; fi"',
      ].join('\n');

      const ihlaller = betigiTara('sentetik.sh', sentetik);
      expect(ihlaller.map((i) => i.komut)).toContain('npm run build');
      expect(ihlaller[0].cagirici).toBe('ssh_run');
    });

    it('tek satırdaki uzak npm ci / prisma migrate de yakalanır', () => {
      const sentetik = [
        'ssh_run() {',
        '  ssh -i "$PEM" "$USER@$HOST" "$@"',
        '}',
        'ssh_run "cd $APP_DIR && npm ci 2>&1 | tail -3"',
        'ssh_run "cd $APP_DIR && npx prisma migrate deploy 2>&1 | tail -6"',
      ].join('\n');

      const komutlar = betigiTara('sentetik.sh', sentetik).map((i) => i.komut);
      expect(komutlar).toContain('npm ci');
      expect(komutlar).toContain('prisma migrate');
    });

    it('YEREL build ihlal DEĞİLDİR — ölçüt "uzak kabuğa gidiyor mu"dur', () => {
      const sentetik = ['rm -rf dist', 'npm run build > /tmp/build.log 2>&1', 'npx prisma migrate deploy'].join('\n');
      expect(betigiTara('sentetik.sh', sentetik)).toEqual([]);
    });

    it('YORUM satırındaki build ihlal DEĞİLDİR (deploy.sh tuzakları adıyla anlatır)', () => {
      const sentetik = ['# ssh_run "cd /x && npm run build"  ← bu yol kapatıldı', 'echo ok'].join('\n');
      expect(betigiTara('sentetik.sh', sentetik)).toEqual([]);
    });
  });

  /* ═══ GERÇEK TARAMA ════════════════════════════════════════════════════════ */
  describe('gerçek betikler', () => {
    it('hiçbir betik uzak kabukta derleme/kurulum/migration koşturmaz', () => {
      const ihlaller = betikler.flatMap(({ ad, kaynak }) => betigiTara(ad, kaynak));

      const rapor = ihlaller
        .map((i) => `  ${i.dosya}:${i.satir}  [${i.cagirici} → ${i.komut}]  ${i.metin}`)
        .join('\n');

      expect(
        ihlaller.length === 0
          ? ''
          : `Uzak kabukta koşan yasak komut(lar):\n${rapor}\n` +
              'Build DAİMA Mac"te yapılır ve sunucuya rsync ile gider (bkz. scripts/deploy.sh).',
      ).toBe('');
    });

    it('AYRIM: deploy.sh --server dalındaki YEREL prisma migrate yanlış alarm üretmez', () => {
      const deploy = betikler.find((b) => b.ad === 'deploy.sh');
      expect(deploy).toBeDefined();
      // Dal gerçekten orada mı? (Yoksa "alarm yok" boş bir iddia olurdu.)
      expect(deploy!.kaynak).toMatch(/npx prisma migrate deploy/);
      expect(betigiTara('deploy.sh', deploy!.kaynak)).toEqual([]);
    });
  });

  /* ═══ KURTARILAN BİLGİ ═════════════════════════════════════════════════════
   * deploy-prod.sh mühürlenirken başlığındaki beş tuzak ve iki ön-koşul
   * denetimi kanonik deploy.sh'a taşındı. Taşıma bir kereye mahsus bir el
   * hareketiydi; sessizce geri silinebilir. Bu yüzden çivilenir. */
  describe('kurtarılan bilgi deploy.sh başlığında yaşıyor', () => {
    const deployKaynak = () => betikler.find((b) => b.ad === 'deploy.sh')!.kaynak;

    it.each([
      ['ön koşul: underwater denetimi', 'audit-underwater-positions.ts'],
      ['ön koşul: harvested denetimi', 'audit-harvested-open-positions.ts'],
      ['T4: devDeps olmadan derleme patlar', '--omit=dev'],
      ['özgün gövdenin git çapası', '6e6b4cd'],
    ])('%s deploy.sh başlığında adıyla geçer', (_ad, capa) => {
      expect(deployKaynak()).toContain(capa);
    });
  });

  /* ═══ MÜHÜR ════════════════════════════════════════════════════════════════
   * deploy-prod.sh SİLİNMEDİ, DÖNÜŞTÜRÜLDÜ ([[feedback_transform_dont_delete]]):
   * ölü ama çalıştırılabilir bir ayak kapanıydı; artık nedenini basıp exit 1
   * veren bir mühür. Mührün çalıştırılabilirliği geri gelirse bu test kızarır. */
  describe('scripts/deploy-prod.sh mührü', () => {
    const yol = path.join(SCRIPTS_DIZINI, 'deploy-prod.sh');

    it('dosya durur ama mühürlüdür ve kendini çalıştırmaz', () => {
      expect(fs.existsSync(yol)).toBe(true);
      const kaynak = fs.readFileSync(yol, 'utf8');
      expect(kaynak).toContain('MÜHÜRLENDİ');
      expect(kaynak).toMatch(/^exit 1\s*$/m);
    });

    it('mühürlü dosyada uzak kabuk çağrısı KALMAMIŞTIR', () => {
      const kaynak = fs.readFileSync(yol, 'utf8');
      expect(betigiTara('deploy-prod.sh', kaynak)).toEqual([]);
    });
  });
});
