"""falta.py: toda linha do PDF, entre a primeira e a última questão, tem de estar em alguma questão ou apoio. Lista as que não estão -> falta.json"""
from base import BASE,DADOS
import json,re,sys,glob,unicodedata,collections
import pymupdf as fitz
import figs
from multiprocessing import Pool
fitz.TOOLS.mupdf_display_errors(False)
nz=lambda t:re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',t).encode('ascii','ignore').decode().lower())
pl=lambda t:t if isinstance(t,str) else ''.join(x if isinstance(x,str) else x['t'] for x in t)
def um(i):
    j=json.load(open(f'{BASE}/out/{i}.json'));T=[]
    def b(bs):
        for x in bs:
            if x['tipo']=='tabela':
                for l in ([x['cabecalho']] if x.get('cabecalho') else [])+x['linhas']: T.extend(pl(c) for c in l)
            elif x['tipo']=='figura': T.append(x.get('txt',''))
            else: T.append(pl(x['texto']))
    P=set()
    for a in j['apoios'].values(): b(a['blocos'])
    figs=[]
    for q in j['res'].values():
        b(q.get('enun',[]))
        for o in q.get('ops',[]): b(o['conteudo'])
        for r in q.get('reg',[]): P.add(r[0])
    for a in j['apoios'].values():
        for x in a['blocos']:
            if x['tipo']=='figura': figs.append(x['rect'])
    for q in j['res'].values():
        for x in q.get('enun',[])+[y for o in q.get('ops',[]) for y in o['conteudo']]:
            if x['tipo']=='figura': figs.append(x['rect'])
    if not P: return []
    S=nz(' '.join(T));d=fitz.open(f'{BASE}/pdf/{i}.bin',filetype='pdf');out=[];cont=collections.Counter()
    for p in range(min(P),max(P)+1):
        pg=d[p-1];H=pg.rect.height
        for bl in pg.get_text('dict',flags=fitz.TEXTFLAGS_TEXT)['blocks']:
            for l in bl.get('lines',[]):
                t=''.join(s['text'] for s in l['spans']);k=nz(t)
                if len(k)<12: continue
                x0,y0,x1,y1=l['bbox']
                if any(f[0]==p and f[1]-5<(x0+x1)/2<f[3]+5 and f[2]-5<(y0+y1)/2<f[4]+5 for f in figs): continue
                k2=re.sub(r'^(questao)?\d{1,3}','',k)
                if k in S or k2 in S or k2[1:] in S or k2[1:-1] in S: continue
                m=len(k2)//2
                cont[re.sub(r'\d','',k)]+=1
                out.append((i,p,round(y0/H,2),round(x0),round(y0),t.strip()[:110],re.sub(r'\d','',k),k2[:m] in S or k2[m:] in S))
    return [o[:6]+(o[7],) for o in out if cont[o[6]]<3]
if __name__=='__main__':
    ids=[g.split('/')[-1][:-5] for g in glob.glob(BASE+'/out/*.json')]
    with Pool(4) as p: r=[x for y in p.imap_unordered(um,ids,4) for x in y]
    json.dump(r,open(BASE+'/falta.json','w'),ensure_ascii=False);print(len(r),sum(not x[6] for x in r))
    L=figs.L;F=r;G={}
    for x in F: G.setdefault(x[0],[]).append(x)
    o=[]
    for i,fx in G.items():
        j=json.load(open(f'{BASE}/out/{i}.json'));R=[];ap=set()
        for n,q in j['res'].items():
            if set(q['av'])-L or not q.get('ops'): continue
            for r in q['reg']: R.append((n,r))
            for k in q['apoio']:
                if k not in ap:
                    ap.add(k)
                    for r in j['apoios'][k]['reg']: R.append((k,r))
        for x in fx:
            _,p,_,x0,y0,t,m=x;d=[]
            for n,r in R:
                if r[0]==p and r[2]-3<=x0<=r[4]:
                    if r[3]-1<=y0<r[5]-3: d.append((0,n))
                    elif r[3]-18<y0<r[3]: d.append((1,n))
            if d: o.append((i,p,min(d)[0],min(d)[1],x0,y0,t,m))
    json.dump(o,open(BASE+'/falta2.json','w'),ensure_ascii=False)
    print(len(o),len({(a[0],a[3]) for a in o}))
    for a in sorted(o,key=lambda a:(a[2],a[7],a[0])): print(a[0][:5],a[1],a[3],'topo' if a[2] else 'DENTRO','meio' if a[7] else '',a[5],a[6][:75])
