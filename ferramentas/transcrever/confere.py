"""Compara cada linha extraída com uma segunda leitura, feita da imagem da página (OCR)."""
from base import BASE,DADOS
import json,csv,os,re,sys,unicodedata,difflib,subprocess,collections
import pymupdf as fitz
fitz.TOOLS.mupdf_display_errors(False)
AMB=str.maketrans({'l':'1','i':'1','|':'1','o':'0','!':'1'})
def norm(t):
    t=unicodedata.normalize('NFKD',t.lower());return ''.join(c for c in t if c.isalnum()).translate(AMB)
def sim(a,b):
    if a==b: return 1.
    return difflib.SequenceMatcher(None,a,b,autojunk=False).ratio()
def palavras(id,p):
    f=f'{BASE}/ocr/{id}_{p}.tsv'
    if not os.path.exists(f): return None
    k=72/200;o=[]
    for r in csv.reader(open(f,encoding='utf8'),delimiter='\t',quoting=csv.QUOTE_NONE):
        if len(r)<12 or r[0]!='5' or not r[11].strip(): continue
        x,y,w,h=[int(v)*k for v in r[6:10]];o.append((x,y,x+w,y+h,r[11],float(r[10])))
    return o
def digitos(t): return re.sub(r'\D','',t)
ROM=re.compile(r'^[\W_]*[(]?[IVXLlJj|1!iHhMTUuNn]{1,6}[\W_]*[a-e]?$')
SP=re.compile(r'[ªº°²³\uf0b0*?\"’‘”“]')
V=None
def vale(w):
    global V
    if V is None:
        from monta import Vocab;V=Vocab()
    w=w.lower()
    return V.get(w,0)>=3 or V.valida(w)
def suspeitas(t,o,letra=False):
    """diferenças entre a extração e o OCR que o ruído comum do OCR não explica"""
    t=re.sub(r'^(?:[A-E](?=[A-ZÀ-Úa-zà-ú“"\d(])(?![A-Z]{2,}\b))',lambda m:m.group()+' ',t) if letra else t
    f=lambda s:[(x,norm(x)) for x in re.sub(r'[\uf000-\uf0ff_/–—-]+',' ',s).split() if norm(x)]
    t=re.sub(r'^\s*(\(?\s*[A-Ea-e]\s*\)|\d{1,3}(?=[A-ZÀ-Ú]))',r'\1 ',t);A,B=f(t),f(o);r=[]
    for op,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[x[1] for x in A],[x[1] for x in B],autojunk=False).get_opcodes():
        if op=='equal': continue
        a=''.join(x[1] for x in A[i1:i2]);b=''.join(x[1] for x in B[j1:j2]);ra=' '.join(x[0] for x in A[i1:i2]);rb=' '.join(x[0] for x in B[j1:j2])
        if a==b: continue
        aa=[x for x in A[i1:i2] if not ROM.match(x[0])];bb=[x for x in B[j1:j2] if not ROM.match(x[0]) or re.search(r'[1-9]',x[0])]
        if not aa and not bb: continue
        if not a:
            if re.search(r'\d',rb) or len(re.sub(r'\W','',rb))>=3: r.append(['falta',ra,rb])
            continue
        if not b:
            if sum(len(x[1]) for x in aa)>=3: r.append(['sobra',ra,rb])
            continue
        if not aa: continue
        for x,nx in aa:
            ws=re.findall(r'[^\W\d_]{2,}',x)
            ruim=[w for w in ws if not vale(w)]
            m=max((sim(nx,y[1]) for y in B[j1:j2]),default=0);m=max(m,sim(a,b))
            if ruim and (m<.99): r.append(['palavra',x,rb])
            elif not ws and re.search(r'\d',x) and m<.34 and len(nx)>=2: r.append(['numero',x,rb])
            elif ws and m<.3 and len(nx)>=4: r.append(['troca',x,rb])
            elif ws and m<.99 and any(len(y[1])>len(nx)>=1 and (y[1].startswith(nx) or y[1].endswith(nx)) and all(vale(w) for w in re.findall(r'[^\W\d_]{2,}',y[0])) for y in B[j1:j2]): r.append(['corte',x,rb])
        if len(b)>len(a)+4 and sim(a,b)<.75: r.append(['falta',ra,rb])
    return r
def confere(id):
    j=json.load(open(f'{BASE}/out/{id}.json'));pdf=fitz.open(f'{BASE}/pdf/{id}.bin',filetype='pdf');cache={};fc=f'{BASE}/ccache/{id}.json';memo={tuple(k):v for k,v in json.load(open(fc))} if os.path.exists(fc) else {};n2=0;novo=os.path.exists(fc+'.v2')
    sai={}
    def ocr(p):
        if p not in cache: cache[p]=palavras(id,p)
        return cache[p]
    def recorte(p,x0,x1,b,s,psm='7',dpi=350):
        r=fitz.Rect(x0-3,b-1.0*s-1,x1+4,b+.32*s+1);pm=pdf[p-1].get_pixmap(dpi=dpi,clip=r,colorspace='gray')
        from PIL import Image,ImageOps
        import io
        im=ImageOps.expand(Image.frombytes('L',(pm.width,pm.height),pm.samples),25,fill=255);bf=io.BytesIO();im.save(bf,'PPM')
        return subprocess.run(['tesseract','-','-','-l','por','--dpi',str(dpi),'--psm',psm],input=bf.getvalue(),capture_output=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'}).stdout.decode().strip()
    feitos=set();LET=re.compile(r'^[A-E](?=[A-ZÀ-Úa-zà-ú“"\d(])')
    def linha(l):
        nonlocal n2
        k=tuple(l)
        if k in memo and (novo or k in feitos): return memo[k]
        feitos.add(k);antes=memo.get(k,'-')
        p,x0,x1,b,s,t=l;w=ocr(p)
        if w is None: memo[k]='sem-ocr';return memo[k]
        q=sorted((x for x in w if x0-4<(x[0]+x[2])/2<x1+4 and b-.85*s<(x[1]+x[3])/2<b+.15*s),key=lambda x:x[0]);o=' '.join(x[4] for x in q)
        a=norm(re.sub('_{3,}','',t));c=norm(o);r=None
        if not a: r=None
        elif a!=c:
            r=suspeitas(re.sub('_{3,}','',t),o,colada)
            if antes is None and not any(x[0]=='corte' for x in r): r=[]
            if r:
                n2+=1
                for psm,d in(('7',300),('7',450),('6',250)):
                    r2=suspeitas(re.sub('_{3,}','',t),recorte(p,x0,x1,b,s,psm,d),colada)
                    if len(r2)<len(r): r=r2
                    if not r: break
            r=[t,r] if r else None
        memo[k]=r;return r
    for tp,D in(('q',j['res']),('a',j['apoios'])):
        for k,q in D.items():
            if tp=='q' and any(x in('nao-localizada','sem-alternativas') for x in q['av']): continue
            colada=tp=='q' and sum(bool(LET.match(l[5])) for l in q.get('lin',[]))>=3
            r=[linha(l) for l in q.get('lin',[])];
            sai[(k if tp=='q' else 'a:'+k)]=[x for x in r if x]
    open(fc+'.v2','w').close()
    json.dump([[list(k),v] for k,v in memo.items()],open(fc,'w'),ensure_ascii=False)
    json.dump(sai,open(f'{BASE}/conf/{id}.json','w'),ensure_ascii=False);return id,n2,len(memo),sum(bool(v) for v in memo.values())
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(BASE+'/conf',exist_ok=True);w=int(sys.argv[1])
    with ProcessPoolExecutor(w) as ex:
        for r in ex.map(confere,sys.argv[2:]): print(*r,flush=True)
