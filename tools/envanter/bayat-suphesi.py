#!/usr/bin/env python3
"""
ENVANTER BAYAT ŞÜPHESİ TARAYICISI (2026-08-28)

═══ NEDEN VAR ══════════════════════════════════════════════════════════════
`autenticity-envanter-2026-08-16.json`in `ACIK` listesi 471 kalem taşıyor ve
hepsi **12 gün önceki iddialar**. Bu deponun kayıtlı en pahalı kusuru
*"bayat kalem kovalamak"*: plan bir HİPOTEZ kaydıdır, kanıt koddadır.

Bugün ağırlık-1 (sessiz kayıp) kovasındaki 6 kalem elle ölçüldü ve **6/6
BAYAT** çıktı — altısı da çoktan inmişti. 471 kalemi elle ölçmek
ölçeklenmiyor; hatırlamak da bir mekanizma değildir
([[feedback_hatirlamak_mekanizma_degil]]).

═══ NE YAPAR ═══════════════════════════════════════════════════════════════
Her `ACIK` kalemin `claim` + `remainingWork` metninden ADAY SEMBOLLER çıkarır
(dosya adları, CamelCase tipler, backtick'li tokenlar) ve iki depoda arar.
Sembollerin kaçının BUGÜN kodda karşılığı olduğuna göre bir **şüphe skoru**
basar.

═══ 🔴 NE YAPMAZ — VE BU SINIR TESTLE ÇİVİLİ ═══════════════════════════════
**Sembolün VAR OLMASI, kalemin BİTTİĞİ anlamına GELMEZ.** Bu deponun iki
kayıtlı dersi tam bunu söylüyor:
  · [[feedback_var_olmak_anlamli_olmak_degil]] — `first(where:)` BULDU diye
    "veri var" sanma.
  · [[feedback_ham_sayi_yaniltir]] — bugün bu aracı yazarken bile yaşandı:
    `CreateStoreItem`de `grep -c emptyState` **0** verdi ve ben "boş durum
    yok" sandım; oysa İKİ tam boş durum vardı, yalnız satır içi çizilmişti.

⇒ Çıktı bir HÜKÜM DEĞİL, bir TRİYAJ SIRASIDIR: hangi kalemin önce
ölçüleceğini söyler, hangisinin bittiğini değil. Damga elle vurulur.
"""
import json
import pathlib
import re
import subprocess
import sys

KOK = pathlib.Path(__file__).resolve().parents[2]
IOS = KOK.parent.parent / 'CryptoHighwayIOS'
ENVANTER = pathlib.Path.home() / '.claude/plans/autenticity-envanter-2026-08-16.json'

# Aday sembol desenleri — metinden koda köprü kurabilecek tokenlar.
DESENLER = [
    re.compile(r'`([A-Za-z_][A-Za-z0-9_.]{3,})`'),          # `sembol`
    re.compile(r'\b([A-Z][a-zA-Z0-9]{4,}(?:View|Service|ViewModel|Guard|Host|Sheet|Card))\b'),
    re.compile(r'\b([a-zA-Z][a-zA-Z0-9_-]{3,}\.(?:ts|swift|tsx))\b'),
]
# Gürültü: her yerde geçen genel kelimeler köprü kurmaz.
GURULTU = {'true', 'false', 'null', 'undefined', 'string', 'number', 'boolean',
           'prisma', 'swift', 'react', 'index', 'value', 'error', 'status'}


def semboller(metin: str) -> list[str]:
    out: list[str] = []
    for d in DESENLER:
        for m in d.findall(metin):
            s = m.strip('.`')
            if len(s) >= 4 and s.lower() not in GURULTU and s not in out:
                out.append(s)
    return out[:6]


def kodda_var(sembol: str) -> bool:
    """İki depoda da arar. ⚠ Yalnız VARLIK ölçer, ANLAM değil."""
    for kok in (KOK / 'src', KOK / 'tests', IOS / 'CryptoHighway'):
        if not kok.exists():
            continue
        r = subprocess.run(['grep', '-rqF', '--', sembol, str(kok)],
                           capture_output=True)
        if r.returncode == 0:
            return True
    return False


def main() -> int:
    if not ENVANTER.exists():
        print(f'🔴 ÖLÇÜLEMEDİ: envanter yok — {ENVANTER}')
        return 1  # ⚠ Ölçemeyen kapı başarı kodu DÖNDÜREMEZ ([[feedback_vakum_basari]]).
    d = json.loads(ENVANTER.read_text(encoding='utf-8'))
    acik = d.get('ACIK', [])
    if not acik:
        print('🔴 ÖLÇÜLEMEDİ: ACIK listesi boş — envanter şekli değişmiş olabilir')
        return 1

    sinir = int(sys.argv[1]) if len(sys.argv) > 1 else 40
    satirlar = []
    for i, x in enumerate(acik):
        metin = f"{x.get('claim', '')} {x.get('remainingWork', '')}"
        sem = semboller(metin)
        if not sem:
            continue
        bulunan = [s for s in sem if kodda_var(s)]
        if not bulunan:
            continue
        skor = len(bulunan) / len(sem)
        satirlar.append((skor, len(bulunan), len(sem), i, x, bulunan))
        if len(satirlar) >= sinir:
            break

    satirlar.sort(key=lambda t: (-t[0], -t[1]))
    print(f'ENVANTER BAYAT ŞÜPHESİ — {len(satirlar)} kalem (tarama sınırı {sinir})\n')
    print('⚠ BU BİR HÜKÜM DEĞİL, TRİYAJ SIRASI. Sembolün var olması kalemin')
    print('  bittiği anlamına GELMEZ; damga elle, koda bakılarak vurulur.\n')
    for skor, b, t, i, x, bulunan in satirlar[:20]:
        print(f'  [{skor:.0%}  {b}/{t}]  #{i}  {x.get("src", "")[:48]}')
        print(f'        {x.get("claim", "")[:110]}')
        print(f'        kodda: {", ".join(bulunan[:4])}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
