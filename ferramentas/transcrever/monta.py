from base import BASE,DADOS
import json,re,sys,os,collections,statistics,subprocess,unicodedata,difflib,csv
from leitura import *
import questoes as Q
from figuras import *
from questoes import inicios,alternativas,fluxo,tira
class Vocab:
    def __init__(s): s.v=json.load(open(DADOS+'/vocab.json'));s.c={};s.h=None
    def get(s,k,d=0): return s.v.get(k,d)
    def valida(s,w):
        if w in s.c: return s.c[w]
        if s.h is None: s.h=subprocess.Popen(['hunspell','-d','pt_BR','-i','utf-8','-a'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1);s.h.stdout.readline()
        s.h.stdin.write('^'+w+'\n');s.h.stdin.flush();ok=True
        while True:
            l=s.h.stdout.readline()
            if l.strip()=='': break
            if l[0] in '&#?': ok=False
        s.c[w]=ok;return ok
SIMB={'\uf0b7':'•','\uf0a7':'▪','\uf0d8':'➢','\uf0fc':'✓','\uf02d':'−','\uf02b':'+','\uf03d':'=','\uf0b0':'°','\uf0b4':'×','\uf0a3':'≤','\uf0b3':'≥','\uf0b1':'±','\uf070':'π','\uf061':'α','\uf062':'β','\uf071':'θ','\uf044':'Δ','\uf06d':'μ','\uf0ae':'→','\uf0e0':'→','\uf0b9':'≠','\uf0d9':'∧','\uf0da':'∨','\uf0ab':'↔','\uf057':'Ω','\uf0c4':'⊗','\uf0c5':'⊕','\uf067':'γ','\uf073':'σ','\uf064':'δ','\uf077':'ω','\uf06c':'λ','\uf072':'ρ','\uf065':'ε','\uf053':'Σ','\uf0de':'⇒','\uf0db':'⇔','\uf0d7':'⋅','\uf0b2':'″','\uf0a2':'′','\uf0a5':'∞','\uf0ce':'∈','\uf0c7':'∩','\uf0c8':'∪','\uf06a':'φ','\uf046':'Φ','\uf0f0':'➢','\uf076':'❖','\uf0a8':'▪','\uf06e':'▪','\uf0f1':'➢','\uf02a':'*','\uf028':'(','\uf029':')','\uf02f':'/','\uf0bb':'≈','\uf0a4':'⁄'}
CAB=re.compile(r'^(?:\W*(?:conhecimentos?|conteúdos?|língua|linguagens?|matemática|racioc[íi]nio|legislação|noções|informática|português|direito|administração|atualidades|prova|área livre|espaço|rascunho|continua|quest[õo]es|parte|bloco|eixo|módulo|disciplina|cargo|ciências|história|geografia|física|química|biologia|inglês|espanhol|ética|nível|gestão|realidade|interpretação|específic\w+|caderno|objetiva|texto\s*\w{0,4}$))',re.I)
DROP=[]
AJUSTES=json.load(open(DADOS+'/ajustes.json'))
def cabecalho(par,ls):
    t=texto(par)
    if re.search(r'rascunho|área livre|espaço livre|^\W*continua\W*$|^\W*$',t,re.I) and len(t)<60: return True
    if len(t)>110 or re.search(r'quest(ões|ão)\s+(de\s|n|\d)|leia|texto|responda|considere|observe|analise|julgue',t,re.I): return False
    let=[c for c in t if c.isalpha()]
    if not let: return True
    maius=sum(c.isupper() for c in let)/len(let)
    neg=sum(c.bold for c in par)/len(par)
    return maius>.85 or bool(CAB.match(t)) and (neg>.8 or len(t)<60) and not t.rstrip().endswith('.') or neg>.9 and len(t)<70 and not re.search(r'[.:?]$',t)
LIXO=re.compile(r'^\W*(?:(?:[-–]\s*)?rascunho|r a s c u n h o|área livre|espaço livre|espaço para|continua|anotações|cálculos|nº de inscrição|assinale a resposta correta)|^\W*$|_(?:NM|NS)_D[MT]\b|\| CADERNO \d',re.I)
DISC=re.compile(r'^\W*(?:\d+ )?(?:provas?\b(?! d[ao] )|p r o v a|conhecimentos?\b|língua\b|linguagem,|linguagens,|literatura brasileira|matemática\b|racioc[íi]nio\b|legislação\b|noções\b|informática\b|português\b|direito\b|administração pública$|atualidades\b|parte [IVX]+\b|bloco\b|eixo\b|cargo:|ciências\b|história$|história e geo|geografia\b|física$|química$|biologia$|ética e\b|gestão pública,|auditoria$|contabilidade\b|economia e fin|fundamentos d|realidade (?:bras|muni)|saúde(?: pública)?$|políticas públicas d|normas d|regulação e|e (?:regulação|biológicas|administração pública))',re.I)
def limpa(pars,cad,n):
    """tira títulos de disciplina, rascunho e rodapé do trecho entre duas questões. Títulos de textos ficam"""
    CAB1=re.compile(r'\W*(?:R A S C U N H O|rascunho|anotações|[áa]rea livre|espaço livre|(?:--|–)\s*[A-ZÀ-Ú ]{8,60}\s*(?:--|–)|(?:(?-i:[A-ZÀ-Ú, ]{8,60})\s+)?Questões de \d+ a \d+(?: \(opção inglês\))?|(?-i:LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS))\W*',re.I)
    novos=[]
    for p in pars:
        ls=list(p[1])
        while ls and CAB1.fullmatch(ls[0].t): ls.pop(0)
        if not ls: continue
        if len(ls)<len(p[1]):
            novos+=fluxo(ls,[],V)
        else: novos.append(p)
    pars=[p for p in novos if not re.match(r'\W*(?:Cada um dos itens das provas|Nos itens que avaliam|Eventuais espaços livres|Nas questões a seguir, marque|Prezad[oa]\(a\)|Coloque seu número|Nº de Inscrição)',texto(p[0]))]
    for p in pars:
        m=re.match(r'(?:(?:R A S C U N H O|rascunho|anotações|[áa]rea livre|espaço livre)\s+)+(?=(?:leia|para|texto|conforme|considere|observe)\b)',texto(p[0]),re.I)
        if m:
            p[0]=tira(p[0],len(m[0]));
            if p[0]: p[0][0].sp=False
            p[2]=texto(p[0])
        m=re.match(r'(?:--?|–)\s*(?:CONHECIMENTOS|PROVA|BLOCO|PARTE)[^a-z]{3,60}?(?:--?|–)\s+(?=\S)',texto(p[0]))
        if m and len(texto(p[0]))>len(m[0]):
            p[0]=tira(p[0],len(m[0]))
            if p[0]: p[0][0].sp=False
            p[2]=texto(p[0])
    def fora(p): 
        t=texto(p[0]);return bool(LIXO.search(t)) and len(t)<90 and not re.search(r'\[\W*\.\.\W*\]|\ufffd|responder|disponível',t,re.I)
    def disc(p):
        t=texto(p[0]);let=[c for c in t if c.isalpha()]
        return cabecalho(p[0],p[1]) and bool(DISC.match(t)) and len(t)<90 and bool(let)
    o=[p for p in pars if not fora(p)]
    perde=False
    while o and cabecalho(o[-1][0],o[-1][1]):
        u=texto(o.pop()[0]);let=[c for c in u if c.isalpha()]
        if not (re.fullmatch(r'\W*\d{0,3}\W*',u) and '}' not in u and '%' not in u) and (len(let)<4 or re.search(r'\ufffd|\d,\d|[\[\]={}]|\bNULL\b',u) or not (DISC.match(u) or re.search(r'PROFESSOR|TÉCNICO',u))): perde=u
    while o and (disc(o[0]) or re.fullmatch(r'[\d\W]*',texto(o[0][0])) and len(o)>1 and len(texto(o[0][0]))<4): o.pop(0)
    o=[p for p in o if not disc(p)]
    m={id(p) for p in o}
    for p in pars:
        if id(p) not in m: DROP.append((cad,n,texto(p[0]),'',''))
        elif cabecalho(p[0],p[1]): DROP.append((cad,n,'MANTIDO '+texto(p[0]),'',''))
    if perde: DROP.append((cad,n,'PERDE '+perde,'',''))
    return o,perde
NUMS=dict(duas=2,dois=2,três=3,quatro=4,cinco=5,seis=6,sete=7,oito=8,nove=9,dez=10)
def proximas(t):
    m=re.search(r'\b(?:'+'|'.join(NUMS)+r')\s+(?:próximas|seguintes)?\s*quest(?:ões|oes)(?:\s+(?:seguintes|a seguir|próximas))?|próximas\s+(?:'+'|'.join(NUMS)+r')\s+quest',t,re.I)
    if m and re.search(r'próxim|seguinte|seguir',m[0],re.I): return NUMS[next(w for w in re.findall(r'\w+',m[0].lower()) if w in NUMS)]
def faixa(t):
    m=re.search(r'\b(?:quest(?:ões|ão|oes|ions?)|itens|item)\b(?:[^.;]{0,45}?)(?<!\d)0*(\d{1,3})(?!\d|º|ª)(?:,\s*\d{1,3})*\s*(?:a|à|e|até|ao|to|and|-|–|—)\s*(?:a\s+)?(?:quest(?:ão|ao)\s+)?(?:de\s+)?(?:n\S*\s+)?0*(\d{1,3})(?!\d)',t,re.I)
    if m and int(m[1])<int(m[2])<=int(m[1])+25: return int(m[1]),int(m[2])
    m=re.search(r'(?<!\d)0*(\d{1,3})\s*(?:a|à|e|até|-|–)\s*0*(\d{1,3})\W*(?:$|\b)',t) if re.search(r'quest',t,re.I) else None
    if m and int(m[1])<int(m[2])<=int(m[1])+15: return int(m[1]),int(m[2])
    m=re.search(r'\bquestão\s+(?:de\s+número\s+|n\S*\s*)?0*(\d{1,3})\b',t,re.I)
    if m: return int(m[1]),int(m[1])
def estilos(ch,semneg=False):
    out=[]
    for i,c in enumerate(ch):
        e='sup' if c.pos=='sup' else 'sub' if c.pos=='sub' else 'u' if c.und and c.c!='_' else 'b' if c.bold and not semneg else 'i' if c.ital else ''
        t=SIMB.get(c.c,c.c)
        if 0x1d400<=ord(t[0])<=0x1d7ff: t=unicodedata.normalize('NFKC',t);e=e or 'i'
        if c.sp and i:
            if out and out[-1][1]==e and e not in('sup','sub'): t=' '+t
            elif out and out[-1][1]=='' : out[-1][0]+=' '
            elif e=='': t=' '+t
            else: out.append([' ',''])
        if out and out[-1][1]==e: out[-1][0]+=t
        else: out.append([t,e])
    # pontuação isolada não carrega negrito ou itálico
    for a in out:
        if a[1] in('b','i') and not any(x.isalnum() for x in a[0]): a[1]=''
    f=[]
    for t,e in out:
        t=unicodedata.normalize('NFC',t).replace('\u00ad','')
        if not t: continue
        if f and f[-1][1]==e: f[-1][0]+=t
        else: f.append([t,e])
    if not f: return ''
    if len(f)==1 and f[0][1]=='': return f[0][0]
    return [t if not e else {'t':t,'estilo':e} for t,e in f]
def pb(b): return plano(b['texto']) if 'texto' in b else ' '.join(plano(c) for l in ([b['cabecalho']] if b.get('cabecalho') else [])+b['linhas'] for c in l) if b['tipo']=='tabela' else ''
def plano(t): return t if isinstance(t,str) else ''.join(x if isinstance(x,str) else x['t'] for x in t)
def blocos(pars,apoio=False,corpo=None):
    out=[];n=sum(len(p[0]) for p in pars) or 1
    tudo=sum(c.bold for p in pars for c in p[0])/n>.8
    for ch,ls,_ in pars:
        t=texto(ch);b=sum(c.bold for c in ch)/len(ch)
        med=statistics.median(c.s for c in ch)
        tipo='p'
        if re.search(r'dispon[íi]vel em|acesso em|adaptado\W*$|https?://|^\(?Fonte\b',t,re.I) and len(t)<420 and (apoio or med<.95*(corpo or med) or ls[0].x0>ls[0].cl+60 or re.match(r'\(?(?:Fonte|Dispon)',t)): tipo='fonte'
        elif apoio and b>.9 and len(t)<110 and not re.search(r'[.:;,]$',t): tipo='titulo'
        out.append({'tipo':tipo,'texto':estilos(ch,tudo or tipo=='titulo' )})
    return out
def regiao(doc,a,b):
    """retângulos por coluna entre as linhas de índice a e b (exclusivo)"""
    r={}
    for l in doc.linhas[a:b]:
        k=(l.p,l.col);x=r.setdefault(k,[l.cl,l.y0,l.cr,l.y1,l.x0,l.x1]);x[1]=min(x[1],l.y0);x[3]=max(x[3],l.y1);x[4]=min(x[4],l.x0);x[5]=max(x[5],l.x1)
    # estende até o próximo texto, para achar figuras no fim
    for (p,c),x in r.items():
        P=doc.P[p-1];ys=[l.y0 for l in P['linhas'] if (l.col==c or 2 in(l.col,c)) and l.y0>=x[3]-1]
        x[3]=max(x[3],min(ys+[P['pe'] if P['pe']>x[3] else P['H']*.95])-1)
    if a<len(doc.linhas):
        l0=doc.linhas[a]
        ks=list(r)
        for (p,c) in ks[1:]:   # começo de coluna seguinte: tudo acima também conta
            P=doc.P[p-1];y=[l.y1 for l in P['linhas'] if (l.col==c or 2 in(l.col,c)) and l.y1<=r[(p,c)][1]+1]
            r[(p,c)][1]=max(y+[P['topo'],P['H']*.04])
    return r
def graficos(doc,r):
    out=[]
    for (p,c),(x0,y0,x1,y1,tx0,tx1) in r.items():
        g=doc.P[p-1]['g'];us=g.get('usados',set());W=x1-x0;P=doc.P[p-1]
        L=[l for l in P['linhas'] if (l.col==c or 2 in (l.col,c))]
        d=lambda q,m=1: q[0]>=x0-4 and q[2]<=x1+4 and q[1]>=y0-m and q[1]<y1-1 and q[3]<=P['H']
        for i in g['img']:
            if (min(i[2],x1)-max(i[0],x0))>4 and min(i[3],y1)-max(i[1],y0)>3 and (i[2]-i[0])*(i[3]-i[1])>50 and (i[2]-i[0])<.97*P['W']: out.append(('img',p,i[:4]))
        for v in g['v']:
            if d(v) and v[3]-v[1]>6 and x0+.08*W<v[0]<x1-.06*W and abs(v[0]-(P['x'] or -99))>14: out.append(('v',p,v))
        for b in g['box']:
            if not d(b,3): 
                continue
            w,h=b[2]-b[0],b[3]-b[1]
            if w>.8*(tx1-tx0) and any(l.b>b[1] and l.b<b[3]+2 for l in L): continue
            if any(l.b>b[1]-1 and l.b<b[3]+2 and l.x0>=b[0]-3 and l.x1<=b[2]+3 and h<2.2*l.s for l in L) and h<25 and False: continue
            if w<4 and h<4: continue
            if any(l.y0-2<b[1] and b[3]<l.y1+3 and any(b[0]-1<=k.x0 and k.x1<=b[2]+1 for k in l.ch) for l in L): continue # realce atrás do texto
            out.append(('box',p,b))
        for o in g['outros']:
            if d(o) and (o[2]-o[0]>5 or o[3]-o[1]>5) and not (o[2]-o[0]>.9*W and o[3]-o[1]>.5*P['H']): out.append(('curva',p,o))
        for h in g['h']:
            if h in us or not d(h) or h[2]-h[0]>.55*W or h[2]-h[0]<4: continue
            out.append(('h',p,h))
    return out
MATE=re.compile(r'symbol|math|mt.?extra|euclid|cmmi|cmsy|cmex',re.I)
def ruins(ls):
    f=set()
    for l in ls:
        for c in l.ch:
            o=ord(c.c)
            if c.c in SIMB: continue
            if o==0xfffd or 0xe000<=o<=0xf8ff or o<32 or 0x80<=o<0xa0 or o==0x25a1: f.add('simbolo')
        if any(c.font=='FRAC' for c in l.ch): f.add('FRACAO')
        if any(MATE.search(c.font) for c in l.ch) or '√' in l.t:
            f.add('MATEMATICA')
            if re.search(r'√(?!\d+(?:,\d+)?(?![\d,]*\s*[+\-−^\w]))|[\u0300-\u036f∑∫∏⎡⎢⎣⎤⎥⎦⎧⎨⎩|˙̂]|[A-Za-z0-9]!\w',unicodedata.normalize('NFKC',l.t)): f.add('formula-fonte')
            if re.search(r'mt.?extra|cmex',' '.join({c.font for c in l.ch}),re.I): f.add('formula-fonte')
    for a,b in zip(ls,ls[1:]):
        if a.p==b.p and a.col==b.col and b.b-a.b<.8*min(a.s,b.s): f.add('linhas-sobrepostas')
        if a.p==b.p and a.col==b.col and b.b<a.b-1: f.add('ordem')
    return f
def ordem(l): return (l.p,l.col if l.col!=2 else 0)
def conteudo(doc,ls,cls,av,vocab,fimop=False,**k):
    """blocos de texto, figuras e tabelas na ordem da página. cls: grupos gráficos já atribuídos a este trecho"""
    out=[];cls=list(cls)
    def tabular(l,k):
        g=[(b.x0-a.x1)/l.s for a,b in zip(l.ch,l.ch[1:]) if b.sp and a.c!='_' and b.c!='_'];p=next((i for i,c in enumerate(l.ch) if i and c.sp),len(l.ch))
        if g and re.fullmatch(r'\W*(?:\d{0,2}|[IVX]{0,4}|[a-e])\W*',''.join(c.c for c in l.ch[:p])): g=g[1:]
        if not g or max(g)<k: return False
        h=sorted(g);return len(h)==1 or h[-1]>2.2*h[len(h)//2-(0 if len(h)%2 else 1)] or (h[0]>k)
    vao=[l for l in ls if tabular(l,2.6)]
    if vao:
        for a,b in zip(ls,ls[1:]):
            for x,y in((a,b),(b,a)):
                if x in vao and y not in vao and tabular(y,1.4) and abs(a.b-b.b)<2.4*a.s: vao.append(y)
    _=[l for l in () if any(b.sp and b.x0-a.x1>2.6*l.s and a.c!='_' and b.c!='_' for a,b in zip(l.ch,l.ch[1:]))]
    soltas=[l for l in vao if not any(c[0]==l.p and c[2]-2<=l.b-.3*l.s<=c[4]+2 for c in cls)]
    if soltas:
        def corte(l):
            g=max(((b.x0-a.x1,b.x0) for a,b in list(zip(l.ch,l.ch[1:]))[1:] if b.sp),default=(0,0));return g[1]
        def alinh(v,k=5): return max(sum(abs(a-b)<k for b in v) for a in v)/len(v)
        num=all(re.search(r'\d[\d.,%]*\W*$',l.t) for l in soltas)
        if not(alinh([corte(l) for l in soltas])>=.6 and len(soltas)>1) and not(num and len(soltas)>1 and alinh([l.x1 for l in soltas])>.7): 
            R=max(l.x1 for l in ls)
            if any(l.x1<R-8 for l in soltas) and len(soltas)>1: av.append('vao-na-linha')
            soltas=[]
    if soltas:
        if len(soltas)>=2:
            # tabela sem moldura: une as linhas com vãos e os traços horizontais próximos
            for p,col in {(l.p,l.col) for l in soltas}:
                q=[l for l in soltas if (l.p,l.col)==(p,col)];y0=min(l.y0 for l in q);y1=max(l.y1 for l in q)
                perto=[c for c in cls if c[0]==p and c[4]>=y0-16 and c[2]<=y1+16 and set(c[5])<={'h'}]
                for c in perto: cls.remove(c)
                cls.append([p,min([l.x0 for l in q]+[c[1] for c in perto]),min([y0]+[c[2] for c in perto]),max([l.x1 for l in q]+[c[3] for c in perto]),max([y1]+[c[4] for c in perto]),['t'],0 if col in(0,2) else 1])
        else: av.append('vao-na-linha')
    seq=[('l',l) for l in ls];figs=[]
    # une grupos que passam a se cruzar quando incluem os rótulos
    mud=True
    while mud:
        mud=False
        for c in cls:
            d=list(c);absorve(d,ls)
            for e in cls:
                if e is not c and e[0]==c[0] and e[6]==c[6] and {'img','curva','t','hv'}&(set(c[5])|set(e[5])):
                    f=list(e);absorve(f,ls)
                    if min(d[3],f[3])-max(d[1],f[1])>2 and min(d[4],f[4])-max(d[2],f[2])>2:
                        cls.remove(c);cls.remove(e);cls.append([c[0],min(c[1],e[1]),min(c[2],e[2]),max(c[3],e[3]),max(c[4],e[4]),c[5]+e[5],c[6]]);mud=True;break
            if mud: break
    for c in sorted(cls,key=lambda c:(c[0],c[6],c[2])):
        dentro_t=any(l.p==c[0] and c[2]-1<l.b-.3*l.s<c[4]+1 and l.x0<c[3] and l.x1>c[1] for l in ls)
        if set(c[5])=={'box'} and (dentro_t or c[4]-c[2]<26): continue   # realce atrás do texto
        if set(c[5])<={'v','box'} and not dentro_t and 'v' in c[5] : continue
        g=doc.P[c[0]-1]['g'];W=doc.P[c[0]-1]['W']/2 if doc.P[c[0]-1]['x'] else doc.P[c[0]-1]['W']
        if 'v' in c[5] or 'box' in c[5]: completa(c,g,W)
        if set(c[5])<={'v','h','box'} and 'v' in c[5]:
            vs=[v for v in g['v'] if c[1]+9<v[0]<c[3]-9 and v[1]<c[4]-2 and v[3]>c[2]+2]
            if not vs and any(l.p==c[0] and c[2]<l.b<c[4]+1 for l in ls) and not any(l in vao for l in ls if l.p==c[0] and c[2]<l.b<c[4]): continue  # moldura de texto
        dentro,prob=absorve(c,ls,vao=vao)
        if prob: av.append(prob);continue
        tb=None
        dl=[l for l in ls if id(l) in dentro]
        if not({'img','curva'}&set(c[5])) and ('v' in c[5] or 'box' in c[5]):
            av2=[]
            def cel(x):
                p=fluxo(x,av2,vocab);o=[]
                for a in p:
                    e=estilos(a[0]);e=[e] if isinstance(e,str) else e
                    if o: o.append(' ')
                    o+=e
                return ''.join(o) if all(isinstance(z,str) for z in o) else o
            tb=tabela(doc,c,dl,cel)
            if tb: av+=av2
        w,h=c[3]-c[1],c[4]-c[2]
        if fimop and not tb and c[2]>max((l.y1 for l in ls if l.p==c[0] and id(l) not in dentro),default=0)-3 and (c[2]>.84*doc.P[c[0]-1]['H'] or re.search(r'Continua',' '.join(l.t for l in dl))): continue
        if not tb and set(c[5])=={'h'}: av.append('traco-solto');continue
        if not tb and w<12 and h<12: av.append('grafico-pequeno');continue
        b=tb or {'tipo':'figura','rect':[c[0],*[round(v,1) for v in c[1:5]]],'txt':' '.join(l.t for l in dl)[:400],'k':''.join(sorted(set(c[5])))}
        # posição: depois da última linha acima, na mesma coluna
        n=[]
        for q in seq:
            if q[0]=='l' and id(q[1]) in dentro: continue
            n.append(q)
        seq=n;pos=0
        for i,q in enumerate(seq):
            if q[0]=='l': a=(q[1].p,c[6] if q[1].col==2 else q[1].col,q[1].b)
            else: a=q[2]
            if a<(c[0],c[6],c[2]+4): pos=i+1
        seq.insert(pos,('f',b,(c[0],c[6],c[2])))
    buf=[]
    def solta():
        if buf: out.extend(blocos(fluxo(list(buf),av,vocab),**k));buf.clear()
    for q in seq:
        if q[0]=='l': buf.append(q[1])
        else: solta();out.append(q[1])
    solta()
    return out
def numeradas(L):
    """texto com número em cada linha: preserva as linhas, porque as questões citam os números"""
    k=[(i,int(m[1])) for i,l in enumerate(L) if (m:=re.match(r'0?(\d{1,3})\s',l.t))]
    # maior sequência contínua de números
    mel=[];cur=[]
    for x in k:
        if cur and x[1]==cur[-1][1]+1: cur.append(x)
        elif cur and x[1]<=cur[-1][1]: continue
        else: cur=[x]
        if len(cur)>len(mel): mel=list(cur)
    k=mel
    if len(k)<6: return None
    a=k[0][0];z=k[-1][0]
    if len(k)<.75*(z-a+1): return None
    livre=lambda x:blocos(fluxo(list(x),[],V),apoio=True) if x else []
    # o fim da última linha numerada pode seguir em linhas sem número
    v=[]
    for l in L[a:z+1]:
        e=estilos(l.ch);v+=([e] if isinstance(e,str) else e)+['\n']
    v.pop()
    return livre(L[:a])+[{'tipo':'verso','texto':''.join(v) if all(isinstance(x,str) for x in v) else v}]+livre(L[z+1:])
def larg_col(l): return l.cr-l.cl
def processa(caderno,ref,vocab):
    doc=Doc(f'{BASE}/pdf/{caderno}.bin');ini,tam=inicios(doc,ref);letras=ref['letras'];res={};apoios={}
    nums=sorted(ini);corpo_s=statistics.median([l.s for l in doc.linhas]) if doc.linhas else 10
    alvos=[int(k) for k in ref['questoes'] if not k.endswith('-es')]
    info={}
    for z,n in enumerate(nums):
        a=ini[n];b=ini[nums[z+1]] if z+1<len(nums) else None
        av=[]
        if b is None:
            b=a+1
            while b<len(doc.linhas) and doc.linhas[b].p<=doc.linhas[a].p+ (1 if letras!='CE' else 0): b+=1
        elif nums[z+1]!=n+1: av.append('seguinte-ausente')
        info[n]=dict(a=a,b=b,av=av)
    estl=collections.Counter();cands={}
    if letras!='CE':
        for n,i in info.items():
            ls=doc.linhas[i['a']:i['b']];cands[n]=alternativas(ls,letras)
            for nome,s in cands[n]: estl[(nome,s[0][2])]+=1
    dom=estl.most_common(1)[0][0] if estl else None
    # recuo da continuação: posição do texto das alternativas em relação à marca
    rec=collections.Counter()
    for n,cs in cands.items():
        for nome,s in cs:
            if (nome,s[0][2])!=dom: continue
            ls=doc.linhas[info[n]['a']:info[n]['b']]
            for (j,*_ ),(k,*_) in zip(s,s[1:]):
                for l in ls[j+1:k]: 
                    if l.p==ls[j].p and l.col==ls[j].col: rec[l.x0>ls[j].x0+3]+=1
    pend=rec[True]>4*rec[False]
    entre={};quebra=set()
    for z,n in enumerate(nums):
        i=info[n];ls=doc.linhas[i['a']:i['b']];av=i['av'];i['ls']=ls
        l0=ls[0];ch=tira(l0.ch,tam[n]);corte=len(ls)
        prim=L();[setattr(prim,k,getattr(l0,k)) for k in('p','col','x1','y0','y1','b','s','cl','cr','direita','lac')];prim.ch=ch;prim.x0=ch[0].x0 if ch else l0.x0
        if ch:ch[0].sp=False
        if letras=='CE':
            fim=len(ls)
            for j in range(1,len(ls)):
                l=ls[j];mx=l0.x0-l0.cl if l.col==l0.col else None
                x=l.x0-l.cl
                base=(l0.x0-l0.cl) if l.col==l0.col else min(k.x0-k.cl for k in doc.linhas if k.p==l.p and k.col==l.col)
                if x<base+6 or re.search(r'CEBRASPE\s+[–-].*[–-]\s+Edital|^\W*CEBRASPE\b',l.t): fim=j;break
                # início do texto seguinte: linha com recuo maior que o do item, título centralizado ou BLOCO
                if ch and x>base+(prim.x0-l0.x0)+6:
                    prox=ls[j+1] if j+1<len(ls) else None
                    if prox is not None and prox.x0-prox.cl>=base+6 and prox.p==l.p and prox.col==l.col and not re.match(r'BLOCO|CARGO|--|\W*(?:PARTE|EIXO)\b',l.t): av.append('recuo');quebra.add(n)
                    if not re.search(r'[.;:?!)”"]\s*$',ls[j-1].t if j>1 else texto(ch)): av.append('recuo');quebra.add(n)
                    fim=j;break
                if ls[j-1].p==l.p and ls[j-1].col==l.col and l.b-ls[j-1].b>2.2*l.s: fim=j;break
                if re.match(r'(?:Espaço livre|RASCUNHO|--)',l.t): fim=j;break
            if fim<len(ls) and not re.search(r'[.;:?!)”"]\s*$',ls[fim-1].t if fim>1 else texto(ch)): av.append('recuo');quebra.add(n)
            corpo=([prim] if ch else [])+ls[1:fim];i['enun']=corpo;i['ops']=None;corte=fim
            if any(l.x0-l.cl<l0.x0-l0.cl+4 for l in ls[1:fim] if l.col==l0.col): av.append('recuo')
        else:
            cs=[s for nome,s in cands[n] if (nome,s[0][2])==dom] or [s for _,s in cands[n]]
            if not cs: av.append('sem-alternativas');i['enun']=([prim] if ch else [])+ls[1:];i['ops']=None;i['fim']=len(ls);continue
            s=cs[0]
            if (cands[n][0][0],s[0][2])!=dom and not any((nome,q[0][2])==dom for nome,q in cands[n]): av.append('estilo-alternativa')
            i['enun']=([prim] if ch else [])+ls[1:s[0][0]] if s[0][0]>0 else []
            if s[0][0]==0: av.append('enunciado-vazio')
            ops=[]
            for q,(j,k,_,x) in enumerate(s):
                f=s[q+1][0] if q+1<len(s) else len(ls)
                lo=ls[j];c2=tira(lo.ch,k);bl=ls[j+1:f]
                if q+1==len(s):
                    f2=j+1
                    while f2<f:
                        l,ant=ls[f2],ls[f2-1]
                        if l.p==ant.p and l.col==ant.col:
                            if l.b-ant.b>1.55*l.s or l.b<ant.b or (pend and l.x0<=lo.x0+3) or abs(l.s-ant.s)>.1*l.s: break
                        else:
                            if l.p>ant.p+1 : break
                            if re.search(r'[.;?!]$',ant.t) and l.t[:1].isupper(): break
                            mi=min(z.x0 for z in doc.linhas if z.p==l.p and z.col==l.col)
                            if pend and l.x0<=mi+3: break
                        # linha anterior curta encerra
                        R=max(z.x1 for z in doc.P[ant.p-1]['linhas'] if z.col==ant.col)
                        w=l.ch[0].x0;pal=0
                        for y,c in enumerate(l.ch):
                            if y and c.sp: break
                            pal=c.x1-w
                        if R-ant.x1>pal+.35*l.s+.05*larg_col(l)+3: break
                        f2+=1
                    corte=f2;bl=ls[j+1:f2]
                h=L();[setattr(h,z,getattr(lo,z)) for z in('p','col','x1','y0','y1','b','s','cl','cr','direita','lac')];h.ch=c2
                if c2: c2[0].sp=False;h.x0=c2[0].x0
                else: h=None
                while q+1==len(s) and bl and re.fullmatch(r'\W*(?:CONHECIMENTOS|LÍNGUA|NOÇÕES|MATEMÁTICA|RACIOCÍNIO|LEGISLAÇÃO|INFORMÁTICA|PROVA|PORTUGUÊS)\b[^a-z]*',bl[-1].t): bl=bl[:-1]
                ops.append((letras[q],([h] if h else [])+bl))
            i['ops']=ops;i['oplin']=[ls[q[0]] for q in s];i['marc']={id(l) for l in i['oplin']}
        i['fim']=corte
        if corte<len(ls) and z+1<len(nums): entre[nums[z+1]]=(i['a']+corte,i['b'])
        elif corte<len(ls): i['b']=i['a']+corte
        i['b2']=i['a']+corte
    # antes da primeira
    if nums:
        a=ini[nums[0]];p=doc.linhas[a].p;q=ref['questoes'].get(str(nums[0]),{});pa=min(p,q.get('apoio') or p);b=a
        while b>0 and doc.linhas[b-1].p>=pa: b-=1
        if b<a: entre[nums[0]]=(b,a)
    # textos entre questões
    segs=[];ap_de=collections.defaultdict(list);ultimo=None
    for n in nums:
        if n not in entre: continue
        a,b=entre[n];ls=doc.linhas[a:b];av=[]
        pars=fluxo(ls,av,vocab)
        resto,perde=limpa(pars,caderno,n)
        if perde:
            ant=[k for k in nums if k<n]
            if ant: info[ant[-1]]['av'].append('sobra-descartada')
        r=regiao(doc,a,b)
        if not resto:
            continue
        tx=' '.join(p[2] if False else texto(p[0]) for p in resto)
        if re.search(r'quest(?:ões|ão)[^.]{0,30}\(?op[çc][ãa]o:? espanhol',tx[:120],re.I): continue  # bloco da outra língua
        s=dict(n=n,pars=resto,ls=ls,av=av,t=tx,pag={l.p for p in resto for l in p[1]},reg=r,graf=graficos(doc,r));segs.append(s)
        av+=sorted(ruins([l for p in resto for l in p[1]]))
        fx=None
        for p in resto:
            fx=fx or faixa(texto(p[0]))
        if not fx:
            for p in resto:
                k=proximas(texto(p[0]))
                if k: fx=(n,n+k-1);break
        if not fx and re.search(r'próxima questão|questão (?:seguinte|a seguir)',tx,re.I): fx=(n,n)
        s['faixa']=fx
        if any(k in quebra for k in nums[max(0,nums.index(n)-1):nums.index(n)]): s['av'].append('recuo')
    segn={s['n']:s for s in segs}
    if letras=='CE':
        atual=[];longo=None
        for n in nums:
            if n in segn:
                s=segn[n];s['id']='t%d'%n
                k=next((j for j,p in enumerate(s['pars']) if re.search(r'\bjulgue|\bjulguem|\bavalie',texto(p[0]),re.I)),None)
                if k is None: s['av'].append('sem-comando')
                temtexto=sum(len(p[0]) for p in s['pars'][:k if k is not None else None])>250
                cmd=texto(s['pars'][k][0]) if k is not None else ''
                cita=re.search(r'\btexto\b|\banterior|precedente|\bainda\b|apresentad|\bacima\b|hipot[ée]tic|situaç',cmd,re.I)
                if temtexto: atual=[s];longo=s
                elif cita and longo and re.search(r'\btexto\b',cmd,re.I): atual=[longo,s]
                elif cita and re.search(r'\banterior|precedente|\bacima\b|\bainda\b|apresentad',cmd,re.I) and len(s['pars'])==1: atual=[s];s['av'].append('comando-remete')
                else: atual=[s]
            ap_de[n]=list(atual)
            if not atual: info[n]['av'].append('sem-comando')
    else:
        for j,s in enumerate(segs):
            s['id']='t%d'%s['n'];n=s['n'];fx=s['faixa']
            if fx and fx[0]<=n<=fx[1] or fx and fx[0]==n:
                for m in range(fx[0],fx[1]+1): ap_de[m].append(s)
                if fx[0]!=n: s['av'].append('faixa-deslocada')
            else:
                # usa o catálogo: questões seguidas cuja página de apoio é a do texto
                m=n;u=[]
                while str(m) in ref['questoes'] and (ref['questoes'][str(m)].get('apoio') in s['pag'] and ref['questoes'][str(m)].get('apoio')) and (m==n or m not in segn): u.append(m);m+=1
                prox=next((k for k in nums if k>n and k in entre),n+20)
                if not u and len(s['t'])>380: u=[k for k in nums if n<=k<min(prox,n+20)];s['_c']=1;s['av'].append('PALPITE')
                if u and len(s['t'])>200:
                    for m in u: ap_de[m].append(s)
                    pass
                else:
                    s['av'].append('entre-sem-faixa');info[n]['av'].append('entre-sem-faixa')
                    ant=[k for k in nums if k<n]
                    if ant: info[ant[-1]]['av'].append('entre-sem-faixa')
    AJ=AJUSTES.get(caderno,{});aj=AJ.get('apoio',{})
    for s in segs:
        r=aj.get(s['id'])
        if '_c' not in s and r!='fora': continue
        if r=='ok': s['av'].remove('PALPITE')
        elif r=='fora':
            for m in ap_de: ap_de[m]=[z for z in ap_de[m] if z is not s]
            s['descartado']=True
    segs=[s for s in segs if 'descartado' not in s]
    for s in segs:
        cls=junta([g for g in s['graf'] if not(g[2][1]>doc.P[g[1]-1]['H']*.935 and g[2][3]-g[2][1]<40)])
        for c in cls:
            x=doc.P[c[0]-1]['x'];c.append(0 if x is None or (c[1]+c[3])/2<x else 1)
        LL=[l for p in s['pars'] for l in p[1]];s['av']=[x for x in s['av'] if x not in('grafico','linhas-sobrepostas','formula-fonte','simbolo','ordem') and not x.startswith('hifen')]
        num=numeradas(LL)
        if num and not any('img' in c[5] for c in cls): s['bl']=num;s['numerado']=True;fora=LL
        else:
            s['bl']=conteudo(doc,LL,cls,s['av'],vocab,apoio=len(s['t'])>250,corpo=corpo_s)
            if any(b['tipo'] in('p','titulo') and re.fullmatch(r'\W*\d{1,3}\W*',pb(b)) for b in s['bl']): s['av'].append('numero-solto')
            figs=[b['rect'] for b in s['bl'] if b['tipo']=='figura']
            fora=[l for l in LL if not any(l.p==f[0] and f[1]-2<=l.x0 and l.x1<=f[3]+2 and f[2]-2<=l.b-.3*l.s<=f[4]+2 for f in figs)]
        s['av']+=sorted(ruins(fora));s['lin']=[[l.p,round(l.x0,1),round(l.x1,1),round(l.b,1),round(l.s,1),l.t] for l in fora]
        if any(b['tipo']=='figura' for b in s['bl']): s['av'].append('FIGURA')
        if any(b['tipo']=='tabela' for b in s['bl']): s['av'].append('TABELA')
    # enfeites repetidos em cada questão ou alternativa
    base={}
    for n,i in info.items():
        r=regiao(doc,i['a'],i['a']+max(1,i.get('fim',1)));i['reg']=r;i['g']=graficos(doc,r)
        marc=[doc.linhas[i['a']]]+([doc.linhas[i['b']]] if i['b']<len(doc.linhas) else [])+[l for l in doc.linhas[i['a']:i['a']+i.get('fim',1)] if i.get('marc') and id(l) in i['marc']]
        i['bs']=[(l.p,l.b) for l in marc];i['x']={}
        for l in doc.linhas[i['a']:i['a']+i.get('fim',1)]: i['x'].setdefault((l.p),l.cl)
        i['xc']={}
    enf=deco([(i['g'],i['x'],i['bs']) for i in info.values()])
    enf2=deco([(i['g'],{},[(p,b) for p,b in i['bs']]) for i in info.values()])
    for i in info.values(): i['g']=[g for g in i['g'] if not enf(g,i['x'],i['bs']) and not enf2(g,{},i['bs']) and not(g[2][1]>doc.P[g[1]-1]['H']*.935 and g[2][3]-g[2][1]<40)]
    for s in segs: s['graf']=[g for g in s['graf'] if not(g[2][1]>doc.P[g[1]-1]['H']*.935 and g[2][3]-g[2][1]<40)]
    def coluna(c):
        x=doc.P[c[0]-1]['x'];return 0 if x is None or (c[1]+c[3])/2<x else 1
    for n in alvos:
        o=ref['questoes'][str(n)]
        if n not in info: res[n]=dict(n=n,av=['nao-localizada'],q=None);continue
        i=info[n];av=i['av'];pj=AJ.get('pendente',{})
        if '*' in pj or str(n) in pj: av.append('ajuste-pendente')
        ls=doc.linhas[i['a']:i['a']+max(1,i.get('fim',1))]
        r=i['reg'];g=i['g'];cls=junta(g)
        for c in cls: c.append(coluna(c))
        # divide os gráficos entre enunciado e alternativas
        doen=[];daop=collections.defaultdict(list)
        if i['ops']:
            M=[(l,m) for l,m in zip(i['oplin'],letras)]
            for c in cls:
                bate=[m for l,m in M if l.p==c[0] and coluna([c[0],l.x0,0,l.x0+20])==c[6] and c[2]-2<=l.b-.3*l.s<=c[4]+2]
                if len(bate)>1: av.append('figura-nas-alternativas');continue
                if bate:
                    l=next(l for l,m in M if m==bate[0])
                    if c[1]<l.x0+4: av.append('figura-nas-alternativas');continue
                    daop[bate[0]].append(c);continue
                ant=[m for l,m in M if (l.p,l.col if l.col!=2 else c[6],l.b)<(c[0],c[6],c[2]+4)]
                if ant: daop[ant[-1]].append(c)
                else: doen.append(c)
        else: doen=cls
        enb=conteudo(doc,i['enun'],doen,av,vocab,corpo=corpo_s);ops=[]
        usadas=[l for l in i['enun']]
        if i['ops']:
            for letra,l in i['ops']:
                p=conteudo(doc,l,daop[letra],av,vocab,fimop=letra==letras[-1]);usadas+=l
                ops.append({'id':letra,'conteudo':p})
                if letra==letras[-1] and len(p)>1 and p[-1]['tipo']=='figura' and p[0]['tipo']!='figura': av.append('fig-apos-alternativas')
                if not p: av.append('alternativa-vazia')
                if len(p)>1: av.append('PARTES')
        elif letras=='CE': ops=[{'id':'C','conteudo':[]},{'id':'E','conteudo':[]}]
        temfig=any(b['tipo']=='figura' for b in enb+sum((x['conteudo'] for x in ops),[]))
        figs=[b['rect'] for b in enb+sum((x['conteudo'] for x in ops),[]) if b['tipo']=='figura']
        fora=[l for l in ls if not any(l.p==f[0] and f[1]-2<=l.x0 and l.x1<=f[3]+2 and f[2]-2<=l.b-.3*l.s<=f[4]+2 for f in figs)]
        av+=sorted(ruins(fora))
        if temfig: av.append('FIGURA')
        if any(b['tipo']=='tabela' for b in enb+sum((x['conteudo'] for x in ops),[])): av.append('TABELA')
        if letras!='CE' and any(re.match(r'\(?[A-E]\s*\)',pb(b)) for b in enb+sum((x['conteudo'] for x in ops),[])): av.append('marca-no-texto')
        for c in ([] if letras=='CE' else [ops]):
            q=[sum(len(pb(b)) for b in x['conteudo']) for x in c]
            if q and max(q)>6*max(60,sorted(q)[len(q)//2]): av.append('alternativa-longa')
        tq=' '.join(pb(b) for b in enb)
        if len(tq)<12: av.append('enunciado-curto')
        if tq[:1].islower() and letras!='CE': av.append('inicio-minusculo')
        # nada se perde: letras do resultado = letras das linhas usadas fora das figuras
        so=lambda t:re.sub(r'[\W_]','',''.join(SIMB.get(c,c) for c in unicodedata.normalize('NFC',t)))
        A=collections.Counter(so(tq+' '.join(pb(b) for x in ops for b in x['conteudo'])));B=collections.Counter(so(' '.join(texto(l.ch) for l in usadas if l in fora or not any(l.p==f[0] and f[1]-2<=l.x0 and l.x1<=f[3]+2 and f[2]-2<=l.b-.3*l.s<=f[4]+2 for f in figs))))
        if A!=B: av.append('texto-perdido')
        S=ap_de.get(n,[])
        for s in S: av+=['apoio:'+x for x in s['av']]
        if letras!='CE' and not S:
            if o.get('apoio'): av.append('apoio-ausente')
            if re.search(r'\b(?:(?:no|do|ao|o|pelo|este|esse|neste|nesse|desse|deste) (?:primeiro |segundo |último )?(?:texto|poema|parágrafo|trecho|fragmento|autor|narrador)|texto\s+(?:acima|anterior|I+\b|\d)|linhas? \d)',tq,re.I) and len(tq)<330 and not (len(tq)>140 and re.search(r'(?:leia|considere|observe|analise|texto|trecho|fragmento)[^.]{0,60}(?:a seguir|abaixo|seguinte)|alinhamento|editor',tq,re.I)): av.append('cita-texto')
        if letras!='CE' and not S and len(tq)<260 and (re.search(r'personagem|narrador|\bversos?\b|estrofe|crônica|\bpoeta|parágrafo|eu lírico|\bautora?\b (?:do|da|usa|emprega|afirma|defende)',tq,re.I) or re.search(r'Interpreta|Compreens',o.get('tema') or '')): av.append('sem-texto')
        if S and re.search(r'(?:\(|\b)(?:l|ℓ|linhas?|lin)\.?\s*\d',tq) and not any(s.get('numerado') for s in S): av.append('cita-linha')
        if re.search(r'\b(figura|gráfico|imagem|charge|tirinha|tira|mapa|croqui|esquema|ilustra|desenho|planta)\w*\b[^.]{0,40}\b(?:abaixo|a seguir|seguinte|ao lado|acima|apresentad)|\bobserve (?:a|o) (?:figura|imagem|gráfico|mapa|charge)',tq,re.I) and not temfig and not any(b['tipo']=='figura' for s in S for b in s['bl']): av.append('cita-figura')
        res[n]=dict(n=n,lin=[[l.p,round(l.x0,1),round(l.x1,1),round(l.b,1),round(l.s,1),l.t] for l in fora],pag=doc.linhas[i['a']].p,av=av,reg=r,graf=g,enun=enb,ops=ops,apoio=[s['id'] for s in S])
    for s in segs:
        apoios[s['id']]=dict(lin=s['lin'],blocos=s['bl'],reg=s['reg'],av=s['av'],graf=s['graf'])
    return dict(id=caderno,res=res,apoios=apoios,dom=dom,doc=doc,info=info)
LEVES={a+b for a in('','apoio:') for b in('FIGURA','TABELA','FRACAO','MATEMATICA','PARTES')}
def salva(id,ref,vocab):
    try: r=processa(id,ref,vocab)
    except Exception as e:
        import traceback;return dict(id=id,erro=traceback.format_exc()[-700:],n=len(ref['questoes']))
    lib=AJUSTES.get(id,{}).get('libera',{})   # avisos revistos a olho, lado a lado com o original
    for n,q in r['res'].items():
        fora=set(lib.get(str(n),[]))|{'apoio:'+x for k in q.get('apoio',[]) for x in lib.get(k,[])}
        q['av']=[x for x in q['av'] if x not in fora]
    j={k:r[k] for k in('id','dom')};f=lambda reg:[[*k,*[round(z,1) for z in v]] for k,v in reg.items()]
    j['res']={str(n):{**q,'reg':f(q['reg']) if q.get('reg') else []} for n,q in r['res'].items()};j['apoios']={k:{**v,'reg':f(v['reg'])} for k,v in r['apoios'].items()}
    json.dump(j,open(f'{BASE}/out/{id}.json','w'),ensure_ascii=False)
    return dict(id=id,n=len(r['res']),ok=sum(not (set(q['av'])-LEVES) for q in r['res'].values()),av=[(n,q['av']) for n,q in r['res'].items() if set(q['av'])-LEVES],fig=sum(bool({'FIGURA','apoio:FIGURA'}&set(q['av'])) and not (set(q['av'])-LEVES) for q in r['res'].values()),dom=str(r['dom']))
V=None
def tarefa(a):
    global V
    V=V or Vocab();return salva(a[0],a[1],V)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(BASE+'/out',exist_ok=True);cat=json.load(open(BASE+'/cat.json'))
    ids=sys.argv[1:] or [i for i in cat if i not in('v0','894cbc08f319','e9f8f7bfb163')]
    tot=ok=fg=0;C_=collections.Counter();por=collections.defaultdict(lambda:[0,0])
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(tarefa,[(i,cat[i]) for i in ids]):
            if 'erro' in r: print(r['id'],cat[r['id']]['titulo'][:40],'ERRO',r['erro'][-300:]);continue
            tot+=r['n'];fg+=r['fig'];ok+=r['ok'];b=cat[r['id']]['banca'];por[b][0]+=r['ok'];por[b][1]+=r['n']
            c=collections.Counter(x.split(':')[0]+(':'+x.split(':')[1] if x.startswith('apoio:') else '') for _,a in r['av'] for x in set(a));C_+=c
            print(r['id'],cat[r['id']]['titulo'][:44],r['dom'],r['ok'],'/',r['n'],dict(c.most_common(5)))
            if len(ids)<4:
                for x in r['av']:print('  ',x)
    print(ok,tot,'com figura',fg);print(C_.most_common(40));print({k:tuple(v) for k,v in por.items()})
