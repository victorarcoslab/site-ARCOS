import re
"""Agrupa imagens e desenhos em figuras, decide o que é enfeite e tenta ler tabelas como texto."""
import collections,re,statistics
import pymupdf as fitz
from leitura import *
def deco(infos):
    """infos: lista de (graf, x_col, bases) por questão. Devolve teste de enfeite repetido."""
    cont=collections.Counter()
    def sig(g,x,bs):
        t,p,r=g;y=(r[1]+r[3])/2;b=min((b for q,b in bs if q==p),key=lambda b:abs(b-y),default=None)
        if b is None or abs(b-y)>26: return None
        return (t,round((r[2]-r[0])/5),round((r[3]-r[1])/3),round((r[0]-x.get(p,0))/5) if True else 0,round((b-y)/3))
    for k,(gs,x,bs) in enumerate(infos):
        for s in {sig(g,x,bs) for g in gs}-{None}: cont[s]+=1
    lim=max(4,.1*len(infos))
    def ok(g,x,bs):
        s=sig(g,x,bs)
        if s is None: return False
        n=max(cont[(s[0],s[1]+a,s[2]+c,s[3]+b,s[4]+d)] for a in(-1,0,1) for b in(-1,0,1) for c in(-1,0,1) for d in(-1,0,1))
        r=g[2];return n>=lim and (r[2]-r[0])*(r[3]-r[1])<4000 and r[3]-r[1]<30
    return ok
def junta(gs,m=9):
    cl=[]
    for t,p,r in gs:
        r=list(r);novo=[p,*r,[t]]
        while True:
            for c in cl:
                if c[0]==p and c[1]<=novo[3]+m and c[3]>=novo[1]-m and c[2]<=novo[4]+m and c[4]>=novo[2]-m:
                    cl.remove(c);novo=[p,min(c[1],novo[1]),min(c[2],novo[2]),max(c[3],novo[3]),max(c[4],novo[4]),c[5]+novo[5]];break
            else: break
        cl.append(novo)
    return cl
def completa(cl,g,W):
    """molduras da tabela que ficaram fora do agrupamento"""
    for _ in range(2):
        for r in g['h']+g['v']+g['box']:
            if r[2]-r[0]>.62*W*2 or r[3]-r[1]>600: continue
            if r[0]<=cl[3]+4 and r[2]>=cl[1]-4 and r[1]<=cl[4]+4 and r[3]>=cl[2]-4 and r[2]-r[0]<=1.6*(cl[3]-cl[1])+30:
                cl[1]=min(cl[1],r[0]);cl[2]=min(cl[2],r[1]);cl[3]=max(cl[3],r[2]);cl[4]=max(cl[4],r[3])
def absorve(cl,linhas,protegidas=(),vao=()):
    """linhas de texto que pertencem à figura. Devolve (conjunto de ids, problema)"""
    dentro=set();prob=None
    for _ in range(6):
        mudou=False
        for l in linhas:
            if id(l) in dentro or l.p!=cl[0]: continue
            yc=l.b-.3*l.s
            m=8 if len(l.ch)<=5 and not l.t.startswith('(') and l.x1<cl[3]+12 and l.x0>cl[1]-12 else 15 if l in vao and ('h' in cl[5] or 't' in cl[5]) else 1
            if not cl[2]-m<=yc<=cl[4]+m: continue
            if l.x1<cl[1]-14 or l.x0>cl[3]+14: prob=prob or ('texto-ao-lado' if (l.x1-l.x0)>30 else None);continue
            fora=max(0,cl[1]-l.x0)+max(0,l.x1-cl[3])
            if fora>.5*(l.x1-l.x0) and l.x1-l.x0>45: prob='formula-em-linha' if cl[4]-cl[2]<40 else 'texto-ao-lado';continue
            if id(l) in protegidas: prob='alternativa-na-figura';continue
            dentro.add(id(l));mudou=True
            cl[1]=min(cl[1],l.x0-1);cl[2]=min(cl[2],l.y0-1);cl[3]=max(cl[3],l.x1+1);cl[4]=max(cl[4],l.y1+1)
        if not mudou: break
    return dentro,prob
def tabela(doc,cl,linhas,celula):
    """tabela com grade regular vira texto. Senão, None"""
    pg=doc.d[cl[0]-1]
    t=None
    for modo in('lines','lines_strict'):
        try: ts=pg.find_tables(clip=fitz.Rect(cl[1]-3,cl[2]-3,cl[3]+3,cl[4]+3),strategy=modo).tables
        except Exception: continue
        dist=lambda c:sum(abs(a-b) for a,b in zip(c.bbox,cl[1:5]))
        for c in sorted(ts,key=dist)[:1]:
            if dist(c)>60: continue
            if c.row_count<2 or not 2<=c.col_count<=9 or any(x is None for r in c.rows for x in r.cells): continue
            t=c;break
        if t: break
    if not t: return None
    chs=[c for l in linhas for c in l.ch];usado=0;lins=[];neg=[]
    for r in t.rows:
        lin=[];b=[]
        for x0,y0,x1,y1 in r.cells:
            q=[c for c in chs if x0-1<=(c.x0+c.x1)/2<=x1+1 and y0-1<=c.b-.3*c.s<=y1+1]
            usado+=len(q)
            if not q: lin.append('');b.append(True);continue
            ls=[linha(i,cl[0],0,x0,x1) for i in grupos(q)]
            if len(ls)>1 and sum(bool(re.fullmatch(r'\S{1,9}(?: ?\d[\d.,]*)?',l.t)) and any(k.isdigit() for k in l.t) for l in ls)>1: return None
            for a,z in zip(ls,ls[1:]):
                if z.b-a.b<.8*min(a.s,z.s): return None
            lin.append(celula(ls));b.append(all(c.bold for c in q))
        lins.append(lin);neg.append(all(b) and any(lin))
    if usado!=len(chs) or not usado: return None
    if any(not any(l[j] for l in lins) and t.rows[0].cells[j][2]-t.rows[0].cells[j][0]>=2 for j in range(len(lins[0]))) and any(re.search(r'\w \S*\d',''.join(str(x) for x in l[0]) ) for l in lins): return None
    larg=[r[2]-r[0] for r in t.rows[0].cells];vz=[j for j in range(len(larg)) if larg[j]<13 and not any(l[j] for l in lins)]
    lins=[[c for j,c in enumerate(l) if j not in vz] for l in lins]
    ok=[any(l) for l in lins];neg=[n for n,k in zip(neg,ok) if k];lins=[l for l,k in zip(lins,ok) if k]
    if len(lins[0])<2: return None
    if len(lins)<2: return None
    o={'tipo':'tabela'}
    pl=lambda t:t if isinstance(t,str) else ''.join(x if isinstance(x,str) else x['t'] for x in t)
    if neg[0] and not all(neg) and all(lins[0]): o['cabecalho']=[pl(c) for c in lins[0]];lins=lins[1:]
    o['linhas']=lins;return o
