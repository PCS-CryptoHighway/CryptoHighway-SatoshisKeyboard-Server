#!/usr/bin/env python3
"""X42 · Prisma AI onay kapısı nöbeti (`tests/ops/prisma-onay-kapisi.test.ts`) — elle mutasyon: her mutant tek tek uygulanır,
nöbet `npm run test:file` ile koşar (DB'ye dokunmaz; reset YOK), dosya geri yazılır (yeni dosya mutantı silinir).
Karne: `tools/nobet/prisma-onay-mutasyon-karnesi.txt`.
Kullanım: python3 tools/nobet/prisma_onay_mutasyon.py <Server kökü> [mutant-adı ...]
⚠ Server tam süit kilidi (`~/sk-data/log/server-tam-suit.lock`) çağıranın elinde olmalı; koşarken bu dosyalarda düzenleme yapma."""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
IZ = 'scripts/test-izole.sh'
RIZA = '_'.join(['PRISMA', 'USER', 'CONSENT', 'FOR', 'DANGEROUS', 'AI', 'ACTION'])
NOBET = ['tests/ops/prisma-onay-kapisi.test.ts']
# Mutant metinleri parçalı: bu betiğin kendisi P2'yi (reset çağrısı yok) kırmasın.
RESET = 'npx prisma migrate ' + 'reset'
RESET_LISTE = "'migrate', " + "'reset'"
YENI = 'tools/nobet/_x42_mutant_gecici.py'

# (ad, dosya, çapa, mutant) — çapa None: yeni dosya yaz (mutant içerik)
MUTANTLAR = [
    ('p01-riza-dizesi-geri', IZ, 'DATABASE_URL="$IZOLE_URL" \\\n  npx dotenv -e .env.test -- npx prisma migrate deploy',
     f'DATABASE_URL="$IZOLE_URL" {RIZA}="betik" \\\n  npx dotenv -e .env.test -- npx prisma migrate deploy'),
    ('p02-deploy-yerine-reset', IZ, 'npx prisma migrate deploy >', RESET + ' --force --skip-seed >'),
    ('p03-kutu-varsa-5b-hatasi-yok', IZ, 'reset Reader onayı ister, CLAUDE.md 5b)', 'tekrar dene)'),
    ('p04-createdb-yok', IZ, 'pg_kutu createdb \\\n', 'true \\\n'),
    ('p05-dusurme-onek-denetimi-yok', IZ, 'if (!db.startsWith("chw-test-"))', 'if (false)'),
    ('p06-araçta-reset-cagrisi', YENI, None, "import subprocess\nsubprocess.run(['npx', 'prisma', " + RESET_LISTE + ", '--force'])\n"),
    ('p07-belgede-riza-adi', 'DURUM.md', '# DURUM — Server\n', f'# DURUM — Server\n<!-- {RIZA}=evet -->\n'),
    ('p08-hook-reset-cagrisi', 'tools/hooks/pre-push', '\nset -uo pipefail\n', '\nset -uo pipefail\n' + RESET + ' --force\n'),
]


def kos() -> bool:
    r = subprocess.run(['npm', 'run', '-s', 'test:file', '--', *NOBET], capture_output=True, text=True)
    return r.returncode != 0


def main() -> int:
    os.chdir(KOK)
    if kos():
        print('TABAN KIRMIZI — mutasyon koşulmadı')
        return 1
    sonuc = []
    for ad, dosya, capa, mutant in MUTANTLAR:
        if SEC and ad not in SEC:
            continue
        if capa is None:
            try:
                open(dosya, 'w', encoding='utf-8').write(mutant)
                subprocess.run(['git', 'add', '-N', dosya], check=True)  # git ls-files görsün
                olu = kos()
            finally:
                subprocess.run(['git', 'rm', '-q', '--cached', '-f', dosya], capture_output=True)
                if os.path.exists(dosya):
                    os.remove(dosya)
        else:
            asil = open(dosya, encoding='utf-8').read()
            if asil.count(capa) != 1:
                print(f'{ad}\tÇAPA {asil.count(capa)}', flush=True)
                sonuc.append(False)
                continue
            try:
                open(dosya, 'w', encoding='utf-8').write(asil.replace(capa, mutant, 1))
                olu = kos()
            finally:
                open(dosya, 'w', encoding='utf-8').write(asil)
        print(f"{ad}\t{'ÖLDÜ' if olu else 'YAŞADI'}", flush=True)
        sonuc.append(olu)
    print(f'öldü {sum(sonuc)} / {len(sonuc)}')
    return 0 if all(sonuc) else 1


if __name__ == '__main__':
    sys.exit(main())
