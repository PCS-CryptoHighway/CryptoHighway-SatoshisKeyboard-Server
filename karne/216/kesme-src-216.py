# Blok 216 (d) süpürme aracı: KARAR 91, TS dize literallerinde harf arası ’ → ' (yorum + regex dokunulmaz).
# Kullanım: python3 karne/216/kesme-src-216.py <dosya.ts>...  — import edilirse hiçbir dosyaya yazmaz.
# KARAR 91: TS dize literallerinde harf arası ’ → ' ; yorumlar ve regex'e dokunmaz.
import re, sys
HARF = re.compile(r"(?<=[^\W\d_])’(?=[^\W\d_])")
KORU = {"'don’t worry'", "'it’s okay'"}  # gun-defteri YASAK_SAKINLESTIRME algılayıcıları
def donustur(src):
    out = []; i = 0; n = len(src); onceki = ''  # son anlamlı karakter (regex tespiti)
    while i < n:
        c = src[i]
        if src.startswith('//', i):
            j = src.find('\n', i); j = n if j < 0 else j; out.append(src[i:j]); i = j; continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2); j = n if j < 0 else j + 2; out.append(src[i:j]); i = j; continue
        if c == '/' and (onceki == '' or onceki in '(,=:[!&|?{};+-*%<>~^'):
            j = i + 1; sinif = False
            while j < n and src[j] != '\n':
                if src[j] == '\\': j += 2; continue
                if src[j] == '[': sinif = True
                elif src[j] == ']': sinif = False
                elif src[j] == '/' and not sinif: break
                j += 1
            j += 1
            while j < n and src[j].isalpha(): j += 1
            out.append(src[i:j]); onceki = '/'; i = j; continue
        if c in '\'"`':
            j = i + 1; derin = 0
            while j < n:
                if src[j] == '\\': j += 2; continue
                if c == '`' and src.startswith('${', j):
                    # şablon içi ifade: kapanan } bulunana dek (iç dizeleri kaba atlar)
                    d = 1; j += 2
                    while j < n and d:
                        if src[j] == '{': d += 1
                        elif src[j] == '}': d -= 1
                        j += 1
                    continue
                if src[j] == c: break
                j += 1
            lit = src[i:j + 1]
            if lit not in KORU and HARF.search(lit):
                ic = HARF.sub("'", lit[1:-1])
                if c == "'":
                    # ic içinde kaçışsız ' var artık
                    if '"' not in ic and '\\' not in ic: lit = '"' + ic + '"'
                    else: lit = "'" + re.sub(r"(?<!\\)'", "\\'", ic) + "'"
                else:
                    lit = c + ic + c
            out.append(lit); onceki = c; i = j + 1; continue
        out.append(c)
        if not c.isspace(): onceki = c
        i += 1
    return ''.join(out)
if __name__ == "__main__":
  for p in sys.argv[1:]:
      s = open(p, encoding='utf8').read(); t = donustur(s)
      if s != t: open(p, 'w', encoding='utf8').write(t); print('değişti', p)
