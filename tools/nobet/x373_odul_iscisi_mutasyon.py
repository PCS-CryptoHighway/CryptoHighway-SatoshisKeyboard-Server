#!/usr/bin/env python3
"""X373 · ödül işçisi «kampanya yok ≠ yarış» elle mutasyon (x309_zil_dili_mutasyon.py kalıbı): her
mutant tek tek uygulanır, tsc derler, hedef test izole DB'de koşar, dosya `finally` ile geri yazılır.
Kullanım: python3 tools/nobet/x373_odul_iscisi_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası 'DERLENMEDİ' sayılır, öldü sayılmaz).
Süre aşımı: jest kendi oturum grubunda başlar, aşımda yalnız o grup kapatılır (os.killpg).
Koşarken ağaç düzenlenmez (betik okuduğu hâli geri yazar)."""
import os, signal, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SURE_SN = 900  # izole kutu (createdb + migrate deploy) + jest, yüklü makinede

RS = 'src/features/reward/reward.service.ts'
T = ['tests/reward/kampanyasiz-olay-x373.test.ts', '--forceExit']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('m01-yokluk-dali-yok (eski davranis: hep yeniden dene)', RS,
     "    const neden = await kampanyaninYoklukNedeni(userId);",
     "    const neden = (await kampanyaninYoklukNedeni(userId)) && null;", T),
    ('m02-pencere-bitti-kurali-yok', RS,
     "  if (gunlukSatiri > 0) return 'CAMPAIGN_WINDOW_CLOSED';",
     "  if (gunlukSatiri > 0 && false) return 'CAMPAIGN_WINDOW_CLOSED';", T),
    ('m03-misafir-kurali-yok', RS,
     "  if (user.isGuest === true) return 'GUEST';",
     "  if (user.isGuest === true && false) return 'GUEST';", T),
    ('m04-kullanici-yok-kurali-yok', RS,
     "  if (!user) return 'USER_NOT_FOUND';\n  if (user.isGuest === true) return 'GUEST';",
     "  if (user?.isGuest === true) return 'GUEST';", T),
    ('m05-aktif-kampanya-yok-kurali-yok', RS,
     "  if (!(await findActiveNewUserRewardCampaign())) return 'NO_ACTIVE_CAMPAIGN';",
     "  if (!(await findActiveNewUserRewardCampaign()) && false) return 'NO_ACTIVE_CAMPAIGN';", T),
    ('m06-yaris-de-yutulur', RS,
     "  if (!(await findActiveNewUserRewardCampaign())) return 'NO_ACTIVE_CAMPAIGN';\n\n  return null;",
     "  if (!(await findActiveNewUserRewardCampaign())) return 'NO_ACTIVE_CAMPAIGN';\n\n  return 'NO_ACTIVE_CAMPAIGN';", T),
    ('m07-kayit-uyari-degil-debug', RS,
     "      logger.warn('reward.process.no_campaign_for_user', {",
     "      logger.debug('reward.process.no_campaign_for_user', {", T),
    ('m08-pencere-kurali-her-satira-bakar', RS,
     "    where: { userId, campaign: { type: RewardCampaignType.NEW_USER_DAILY } },",
     "    where: { userId, campaign: { type: { in: [RewardCampaignType.NEW_USER_DAILY, RewardCampaignType.FIRST_N_USERS] } } },", T),
    ('m09-yaris-hatasi-yeniden-denenmez', RS,
     "    throw new Error('User campaign not found yet, retrying...');",
     "    return;", T),
]


def kos(testler):
    cmd = ['bash', 'scripts/test-izole.sh'] + testler
    p = subprocess.Popen(cmd, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         stdin=subprocess.DEVNULL, text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SN)
        return p.returncode, cikti[-1500:]
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return None, 'SÜRE AŞIMI'


def tsc():
    p = subprocess.Popen(['node', 'node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'], cwd=KOK,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                         text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SN)
        return p.returncode, cikti[-600:]
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return None, 'SÜRE AŞIMI'


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
    if SEC and ad.split(' ')[0] not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = tsc()
        if rc != 0:
            hk = 'DERLENMEDİ' if rc is not None else 'SÜRE AŞIMI (tsc)'
            print(ad, hk, cikti, flush=True)
        else:
            rc, cikti = kos(hedef)
            hk = 'SÜRE AŞIMI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
            print(ad, hk, flush=True)
            if rc == 0:
                print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
