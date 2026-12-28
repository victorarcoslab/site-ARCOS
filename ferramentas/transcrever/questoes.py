"""Separa questões, alternativas e textos de apoio a partir das linhas de um caderno."""
import re,collections,statistics
from leitura import *
MARCAS=[('par',r'\(\s*([A-Ea-e])\s*\)\s*'),('parvazio',r'([A-E])\s*\(\s*\)\s*'),('fecha',r'([A-Ea-e])\s*\)\s*'),('ponto',r'([A-Ea-e])\s*\.\s*(?=\S)'),('traco',r'([A-Ea-e])\s*[-–—]\s*'),('so',r'([A-Ea-e])(?=\s|$)\s*')]
def tira(ch,n):
    """remove os n primeiros caracteres do texto visível"""
    k=0
    for i,c in enumerate(ch):
        if k+(1 if c.sp and i else 0)>=n: return ch[i:]
        k+=1+(1 if c.sp and i else 0)
    return []
def inicios(doc,ref):
    """linha inicial de cada questão. Usa a página do catálogo e um estilo de numeração único."""
    pag={}
    for k,q in ref['questoes'].items():
        if not k.endswith('-es'): pag[int(k)]=q['pagina']
    maxn=max(pag)+1
    cand=[]
    for i,l in enumerate(doc.linhas):
        t=l.t
        m=re.match(r'(QUEST[ÃA]O|Quest[ãa]o)\s*(?:N[º°o.]*\s*)?0*(\d{1,3})\b\s*[.:)–-]?\s*_*\s*',t)
        tipo='q'
        if not m:
            m=re.match(r'()0*(\d{1,3})(?!\d)(?:\s*[.)]|\s*[–-](?=\s)|(?=\s|$)|(?=[A-ZÀ-Ú“"]))\s*',t);tipo='n'
            if m: tipo+=re.sub(r'[\s\d]','',m[0])
        if not m or not 0<int(m[2])<=maxn: continue
        c=l.ch[0]
        cand.append((i,int(m[2]),(tipo,c.font,round(c.s)),l.x0-l.cl,len(m[0]),c.bold))
    est=collections.defaultdict(set)
    for i,n,sig,x,_,b in cand:
        if n in pag and (pag[n] is None or pag[n]==doc.linhas[i].p): est[sig].add(n)
    if not est: return {},{}
    ordem=sorted(est,key=lambda s:-len(est[s])-(5 if s[0]=='q' else 0))
    ok=set(ordem[:1])
    cob=set(est[ordem[0]])
    for s in ordem[1:]:
        novo=est[s]-cob
        if s[0][0]==ordem[0][0][0] and len(novo)>=3 and len(novo)>.6*len(est[s]) or s[0]=='q': ok.add(s);cob|=est[s]
    # posição horizontal dominante por coluna
    xs=collections.Counter()
    for i,n,sig,x,_,b in cand:
        if sig in ok and n in pag and pag[n]==doc.linhas[i].p: xs[(doc.linhas[i].col,doc.linhas[i].p%2,round(x/4))]+=1
    c2=[]
    for i,n,sig,x,k,b in cand:
        if sig not in ok: continue
        p=doc.linhas[i].p
        if n in pag and pag[n] is not None and pag[n]!=p: continue
        c2.append((i,n,k,sum(xs[(doc.linhas[i].col,p%2,round(x/4)+d)] for d in(-1,0,1))))
    # maior cadeia crescente
    c2.sort();best=[];
    for a,(i,n,k,w) in enumerate(c2):
        val=(1+min(w,20)/25+(1 if pag.get(n) else 0),None)
        for b in range(a-1,-1,-1):
            if c2[b][1]<n and best[b][0]>val[0]-(1+min(w,20)/25+(1 if pag.get(n) else 0)):
                v=best[b][0]+1+min(w,20)/25+(1 if pag.get(n) else 0)+(.5 if c2[b][1]==n-1 else 0)
                if v>val[0]: val=(v,b)
        best.append(val)
    if not best: return {},{}
    a=max(range(len(best)),key=lambda a:best[a][0]);res={};tam={}
    while a is not None:
        res[c2[a][1]]=c2[a][0];tam[c2[a][1]]=c2[a][2];a=best[a][1]
    return res,tam
def alternativas(corpo,letras,estilo=None):
    """índices e marcas das alternativas dentro das linhas da questão"""
    achados=[]
    for nome,rx in MARCAS:
        seq=[];alvo=0;L=letras
        for j,l in enumerate(corpo):
            m=re.match(rx,l.t)
            if not m: continue
            if m[1].upper()==L[alvo] and (not seq or m[1].isupper()==seq[0][2]):
                seq.append((j,len(m[0]),m[1].isupper(),l.x0));alvo+=1
                if alvo==len(L): break
            elif m[1].upper()=='A' and alvo>0 and (m[1].isupper()):  # recomeço: a última sequência vale
                seq=[(j,len(m[0]),True,l.x0)];alvo=1
        if alvo==len(L): achados.append((nome,seq))
    return achados
JUNTA={'Navo-na':'Navona','Hoff-mann':'Hoffmann','intercomplemen-taridade':'','lipossolu-bilidade':'','trans-luminal':'','Microcontos-de-Hu-mor':'','espe-cifci':'','miudos-que-falam-brasi-leiro-em-portugal':''}
MANTEM=set('tailandesa-americana prático-profissionais sócio-ocupacionais ético-políticos pré-existentes pré-requisito falso-negativos jurídico-administrativos universidade-empresa-financiador operatório-formal recém-abatidos mésio-distal branco-amareladas afro-atlânticas firmar-se-á pós-sinápticas ântero-medial analítico-combinatórios elasticidade-preço sono-vigília não-estacionário pós-graduados pré-determinada físico-acústicos pós-traumática quase-disciplina funções-chave político-institucional autor-título técnico-estéticas guardas-costeiras caminhões-tanques humano-genéricos técnico-operativa bico-de-papagaio açucenas-brancas azul-esverdeado sul-sudaneses co-founded second-hand seca-relâmpago marxista-leninista íon-dipolo mão-cheia top-of-the-line over-the-counter IT-monitoring b-a-l-a-n-ç-o'.split())
CLIT=set('se lo la los las lhe lhes me te nos vos o a os as no na lo ia ão'.split())
def fluxo(ls,avisos,vocab):
    """linhas -> parágrafos. Devolve lista de [chars, linhas]"""
    out=[];ant=None
    if not ls: return out
    dy=[b.b-a.b for a,b in zip(ls,ls[1:]) if a.p==b.p and a.col==b.col and 0<b.b-a.b<40]
    passo=min(statistics.median(dy),(2.6 if len(dy)>4 else 1.6)*statistics.median(l.s for l in ls)) if dy else 12
    dir_={}
    for l in ls: dir_.setdefault((l.p,l.col),[]).append(l)
    for l in ls:
        novo=ant is None
        if not novo:
            mesma=l.p==ant.p and l.col==ant.col
            if mesma and l.b-ant.b>passo*1.32+1: novo=True
            g=dir_[(ant.p,ant.col)];R=max(max(k.x1 for k in g),ant.direita);E=min(k.x0 for k in g)
            pal=0;first=l.ch[0].x0
            for i,c in enumerate(l.ch):
                if i and c.sp: break
                pal=c.x1-first
            t=l.t;larg=R-E
            pri=len(out)==1 and len(out[0][1])==1
            direita=ant.x0>E+.12*larg and ant.x1>R-.06*larg and not pri
            livre=(R-ant.x1) if not direita else (ant.x0-E)
            centr=ant.x0>E+.06*larg and abs((ant.x0-E)-(R-ant.x1))<.06*larg
            if pri: centr=centr and ant.x1<R-.12*larg
            if centr: livre*=2
            if livre>pal+.35*l.s+.05*larg+3: novo=True
            if re.match(r'(?:\(?[IVX]{1,5}\s*[.)–—-]|\(\s*[VFvf]?\s*\)|[•●▪■➢\u2022✓]|[–—-]\s|\d{1,2}\s*[.)]\s|\d{1,2}\s*[-–]\s|[a-e]\)\s|Coluna\b|\(\s*\d\s*\))',t): 
                if re.match(r'[–—-]\s|\d{1,2}\s*[-–]',t) and not re.search(r'[.:;?!”"»)]$',out[-1][2]): pass
                elif not re.search(r'\b(?:e|ou|itens?|n[oa]s?|d[oa]s?|art\.|,)$',out[-1][2]) or livre>pal: novo=True
            if re.match(r'[•●▪■➢\u2022✓]',t): novo=True
            if re.match(r'[IVX]{1,4}\s+\S',t) and re.search(r'[;.:]$|[;,]\s*e$',out[-1][2]) and re.match(r'(?:[IVX]{1,4}\s|.*:$)',out[-1][2]): novo=True
            if re.search(r'Acesso em:?[^.]{0,30}\d{4}[.)\]>]*$',out[-1][2]) and t[:1].isupper(): novo=True
            if mesma and re.search(r'[→⇌⟶]',t) and re.search(r'[→⇌⟶]',ant.t) and not re.search(r'[¬∧∨↔]',t+ant.t): novo=True
            if mesma and len(t)<60 and len(ant.t)<60 and re.match(r'\W*\S{1,12}\s*=\s*\S',t) and re.match(r'\W*\S{1,12}\s*=\s*\S',ant.t) and ant.x1<R-.03*larg: novo=True
            q0=out[-1][1][0]
            if mesma and re.match(r'(?:[•●▪■➢\u2022✓]|[IVX]{1,4}\s*[.)–—-]|\d{1,2}\s*[.)])',q0.t) and l.x0<=q0.x0+2 and re.search(r'[.:;?!]$',ant.t) and t[:1].isupper(): novo=True
            if mesma and l.x0>ant.x0+7 and l.x0<E+.2*larg and re.search(r'[.:;!?”"\)]$',ant.t) and l.x0>E+6: novo=True
            if abs(l.s-ant.s)>.12*max(l.s,ant.s) and mesma: novo=True
        if novo: out.append([list(l.ch),[l],l.t])
        else:
            p=out[-1];u=p[0][-1]
            ult=texto(p[0]).split(' ')[-1];url=bool(re.search(r'https?:|www\.|\.(?:com|org|gov|net|edu)\b.*/',ult))
            if url and u.c not in '>).,;':
                pr=l.t.split(' ')[0];k=list(l.ch)
                k[0].sp=not(u.c in '/-_=?&%.' or re.search(r'[/.\-_=%&]',pr) and not re.match(r'(?:Acesso|Dispon)',pr));p[0].extend(k)
            elif u.c in '-\u00ad\u2010\u2011' and len(p[0])>1 and p[0][-2].c.isalpha() and not u.sp and l.ch[0].c.isalpha():
                a=re.search(r'([^\W\d_]+(?:-[^\W\d_]+)*)[-\u00ad\u2010\u2011]$',texto(p[0]));b=re.match(r'([^\W\d_]+(?:-[^\W\d_]+)*)',l.t)
                a1=a[1] if a else '';b1=b[1] if b else ''
                j=(a1+b1).lower();h=(a1+'-'+b1).lower()
                nj,nh=vocab.get(j,0),vocab.get(h,0)
                if u.c=='\u00ad' or not l.ch[0].c.isupper() and (nj>0 and nj>=nh or (nj==0 and nh==0 and vocab.valida(j) and not vocab.valida(h))): p[0].pop()
                elif a1+'-'+b1 in JUNTA: p[0].pop()
                elif a1+'-'+b1 in MANTEM: pass
                elif nh>0 or l.ch[0].c.isupper(): pass
                elif b1.lower() in CLIT and vocab.valida(a1.lower()): pass
                elif vocab.valida(j): p[0].pop()
                else:
                    avisos.append('hifen:'+a1+'-'+b1);
                k=list(l.ch);p[0].extend(k)
            elif u.c=='-' and l.ch[0].c=='-' and len(l.ch)>1 and l.ch[1].c.isalpha() and p[0][-2].c.isalpha(): p[0].extend(list(l.ch)[1:])
            elif u.c=='_' and len(p[0])>1 and p[0][-2].c.isalnum() and l.ch[0].c.isalnum(): k=list(l.ch);k[0].sp=False;p[0].extend(k)
            else:
                k=list(l.ch);k[0].sp=not(u.c in '/' and re.search(r'https?:|www',p[2][-80:]+texto(p[0])[-60:])) ;p[0].extend(k)
            p[1].append(l);p[2]=texto(p[0])
        l.direita=l.x1;ant=l
        if not novo and False: pass
        ant.direita=max(k.x1 for k in dir_[(l.p,l.col)])
    return out
