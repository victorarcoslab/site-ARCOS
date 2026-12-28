"""Lê um caderno em PDF: linhas em ordem de leitura, com estilo, colunas e elementos gráficos."""
import collections,re,statistics,unicodedata
import pymupdf as fitz
fitz.TOOLS.mupdf_display_errors(False)
FLAGS=fitz.TEXT_PRESERVE_WHITESPACE|fitz.TEXT_MEDIABOX_CLIP
class C:
    __slots__=('c','x0','x1','y0','y1','b','s','bold','ital','und','pos','font','sp')
class L:
    __slots__=('p','col','x0','x1','y0','y1','b','s','ch','cl','cr','direita','lac')
    @property
    def t(self): return texto(self.ch)
def texto(ch):
    return ''.join((' ' if c.sp and i else '')+c.c for i,c in enumerate(ch))
def chars(page):
    out=[];vistos={}
    for b in page.get_text('rawdict',flags=FLAGS)['blocks']:
        for l in b.get('lines',()):
            if abs(l['dir'][0]-1)>.01: continue
            for s in l['spans']:
                f=s['font'];bold=bool(s['flags']&16) or bool(re.search(r'bold|black|heavy|negrit',f,re.I));ital=bool(s['flags']&2) or bool(re.search(r'ital|obliq',f,re.I))
                if s.get('alpha',255)==0: continue
                xa=None
                for c in s['chars']:
                    # ligadura (fi, fl): o PDF dá as letras sobrepostas. Mantém a ordem
                    bx=c['bbox']
                    if xa is not None and c['c'].isalpha() and xa[2].isalpha() and bx[2]-bx[0]<.3: c['bbox']=((xa[0]+xa[1])/2,bx[1],xa[1],bx[3])
                    elif xa is not None and c['c'] in 'fil' and xa[2] in 'f' and (bx[2]-bx[0]<.3 or bx[0]<xa[0]+.35*(xa[1]-xa[0]) and bx[0]>=xa[0]-.1): c['bbox']=((xa[0]+xa[1])/2,bx[1],xa[1],bx[3])
                    xa=(c['bbox'][0],c['bbox'][2],c['c'])
                    if c['c'] in('\u200b','','\x07','\ufeff','\u2060') or (ord(c['c'])<32 and c['c'] not in '\t\n\r'): continue
                    if c['c']=='\uf020': c['c']=' '
                    if re.search(r'symbol',f,re.I) and not re.search(r'segoe',f,re.I) and c['c'].isalpha() and c['c'].isascii(): c['c']={'p':'π'}.get(c['c'],'\ufffd')
                    k=C();k.c=c['c'];k.x0,k.y0,k.x1,k.y1=c['bbox'];k.b=c['origin'][1];k.s=s['size'];k.bold=bold;k.ital=ital;k.und=False;k.pos='';k.font=f;k.sp=False
                    if k.c.isspace(): k.c=' '
                    else:
                        q=(k.c,round(k.b));d=vistos.setdefault(q,[])
                        if any(abs(x-k.x0)<.8 for x in d): continue
                        d.append(k.x0)
                    out.append(k)
    return out
def grupos(cs):
    """agrupa por linha de base e anexa sobrescritos e subscritos"""
    cs=sorted((c for c in cs),key=lambda c:c.b);g=[]
    for c in cs:
        if g and abs(c.b-g[-1][0])<=1.1: g[-1][1].append(c)
        else: g.append([c.b,[c]])
    g=[x for x in g if any(c.c!=' ' for c in x[1])]
    info=[]
    for b,l in g:
        v=[c for c in l if c.c!=' '];S=statistics.median(c.s for c in v);bm=statistics.median(c.b for c in v if c.s>.8*S) if any(c.s>.8*S for c in v) else b
        for c in v:
            if c.s<=.8*S and abs(c.b-bm)>.25 and not c.pos: c.pos='sub' if c.b>bm else 'sup'
        info.append(dict(b=b,l=l,s=statistics.median(c.s for c in v),n=len(v),x0=min(c.x0 for c in v),x1=max(c.x1 for c in v),v=v))
    usados=set()
    for i in sorted(range(len(info)),key=lambda i:info[i]['n']):
        a=info[i];best=None
        for j in (i-2,i-1,i+1,i+2):
            if j<0 or j>=len(info) or j in usados or info[j]['n']<a['n'] : continue
            m=info[j];d=m['b']-a['b'];S=m['s']
            peq=a['s']<=.86*S
            if not (( -0.45*S<d<0.72*S) if peq else abs(d)<.33*S): continue
            if a['x0']>m['x1']+S*1.2 or a['x1']<m['x0']-S*1.2: continue
            # não pode sobrepor tinta da linha principal
            if any(min(c.x1,k.x1)-max(c.x0,k.x0)>.45*min(c.x1-c.x0+.01,k.x1-k.x0+.01) for c in a['v'] for k in m['v'] if k.x1>a['x0'] and k.x0<a['x1']): continue
            if best is None or abs(d)<abs(best[1]): best=(j,d)
        if best:
            j,d=best;m=info[j]
            for c in a['l']:
                if abs(d)>.09*m['s'] and c.pos=='' : c.pos='sup' if d>0 else 'sub'
            m['l']+=a['l'];m['v']+=a['v'];m['x0']=min(m['x0'],a['x0']);m['x1']=max(m['x1'],a['x1']);usados.add(i)
    return [info[i] for i in range(len(info)) if i not in usados]
def linha(info,p,col,cl,cr):
    cs=sorted(info['l'],key=lambda c:(c.x0,c.c!=' '));ch=[];esp=False
    for c in cs:
        if c.c==' ':
            if ch and c.x1-c.x0>.4: esp=True
            continue
        if ch:
            gap=c.x0-ch[-1].x1
            c.sp=c.sp or (esp and gap>.05*c.s) or gap>.24*info['s']
            if c.sp and not esp and gap<.5*c.s and len(ch)>1 and c.c.isdigit() and ch[-1].c==',' and ch[-2].c.isdigit(): c.sp=False
        esp=False;ch.append(c)
    l=L();l.p=p;l.col=col;l.ch=ch;l.x0=ch[0].x0;l.x1=max(c.x1 for c in ch);l.b=info['b'];l.s=info['s']
    m=[c for c in ch if not c.pos] or ch
    l.y0=info['b']-.8*l.s;l.y1=info['b']+.25*l.s;l.cl=cl;l.cr=cr;l.direita=l.x1;l.lac=0
    return l
def calha(cs,W,H):
    cs=[c for c in cs if c.c!=' ' and H*.07<c.b<H*.93]
    if len(cs)<30: return None,0
    rows=collections.defaultdict(list)
    for c in cs: rows[round(c.b/2)].append(c)
    n=len(rows);best=(9e9,0)
    x=W*.42
    while x<W*.58:
        k=sum(any(c.x0<x+3 and c.x1>x-3 for c in r) for r in rows.values())
        best=min(best,(k+abs(x-W/2)/W,x));x+=1.5
    # centro da faixa livre
    k,x=best;dirs=sum(any(c.x0>x for c in r) for r in rows.values());esq=sum(any(c.x1<x for c in r) for r in rows.values())
    if k/n>.30: return None,k/n
    return x,k/n
class Doc:
    def __init__(s,path):
        s.d=fitz.open(path,filetype='pdf');s.P=[]
        for i,pg in enumerate(s.d): s.P.append(s.pagina(pg,i+1))
        s.repetidos()
        s.linhas=[l for p in s.P for l in p['linhas']]
    def pagina(s,pg,n):
        W,H=pg.rect.width,pg.rect.height;cs=chars(pg);g=s.graficos(pg,W,H)
        cs=[c for c in cs if c.c==' ' or (-2<c.x0<W+2 and 0<c.b<H)]
        fracoes(cs,g)
        x,_=calha(cs,W,H)
        # linha vertical divisória
        v=[((a+b)/2,c,d) for a,c,b,d in g['v'] if W*.42<(a+b)/2<W*.58]
        L=[]
        def corpo(c,lado): return [k for k in c if (k.x0+k.x1)/2<x] if lado==0 else [k for k in c if (k.x0+k.x1)/2>=x]
        if x is None: L=[linha(i,n,0,0,W) for i in grupos(cs)]
        else:
            rows=[];
            for c in sorted((c for c in cs if c.c!=' '),key=lambda c:c.b):
                if rows and abs(rows[-1][0]-c.b)<=1.1: rows[-1][1].append(c)
                else: rows.append([c.b,[c]])
            cheias=[]
            for b,r in rows:
                e=[c.x1 for c in r if (c.x0+c.x1)/2<x];d=[c.x0 for c in r if (c.x0+c.x1)/2>=x]
                if e and d and min(d)-max(e)<7 and (min(d)-max(e)<.5*r[0].s or not any(abs(q-x)<14 and max(e)-1<=q<=min(d)+1 and y0-3<=b<=y1+9 for q,y0,y1 in v)): cheias.append((b,min(c.b-c.s for c in r)))
            zonas=[];ini=-1
            def zona(a,b):
                z=[c for c in cs if a<c.b<b]
                for lado in(0,1):
                    q=corpo(z,lado)
                    if any(c.c!=' ' for c in q): L.extend(linha(i,n,lado,0 if lado==0 else x,x if lado==0 else W) for i in grupos(q))
            for b,_ in cheias:
                zona(ini,b-1.2)
                q=[c for c in cs if abs(c.b-b)<=1.2]
                L.extend(linha(i,n,2,0,W) for i in grupos(q));ini=b+1.2
            zona(ini,1e9)
        for l in L: sublinha(l,g)
        lacunas(L,g)
        return dict(n=n,W=W,H=H,x=x,linhas=L,g=g)
    def graficos(s,pg,W,H):
        g=dict(h=[],v=[],box=[],outros=[],img=[])
        for i in pg.get_image_info(xrefs=True):
            r=i['bbox']
            if r[2]<0 or r[0]>W or r[3]<0 or r[1]>H: continue
            g['img'].append((max(r[0],0),max(r[1],0),min(r[2],W),min(r[3],H),i.get('xref',0) or i.get('digest',b'').hex() if False else i.get('xref',0),i['width'],i['height']))
        for d in pg.get_cdrawings():
            if d.get('type')=='clip' or d.get('type')=='group': continue
            op=d.get('fill_opacity',1);cor=d.get('fill');
            branco=cor is not None and min(cor)>.985 and d.get('color') is None
            if branco: continue
            its=d['items']
            if all(i[0] in('re','l','qu') for i in its):
                for i in its:
                    if i[0]=='l': a,b=i[1],i[2];r=(min(a[0],b[0]),min(a[1],b[1]),max(a[0],b[0]),max(a[1],b[1]));diag=min(r[2]-r[0],r[3]-r[1])>2.5
                    elif i[0]=='re': r=tuple(i[1]);diag=False
                    else: q=i[1];xs=[p[0] for p in q];ys=[p[1] for p in q];r=(min(xs),min(ys),max(xs),max(ys));diag=False
                    w,h=r[2]-r[0],r[3]-r[1]
                    if r[2]<0 or r[0]>W or r[3]<0 or r[1]>H: continue
                    if diag: g['outros'].append(r)
                    elif h<=2.5 and w>2.5: g['h'].append(r)
                    elif w<=2.5 and h>2.5: g['v'].append(r)
                    elif w<=2.5 and h<=2.5: continue
                    elif h<=4.5 and w>60: g['h'].append(r)
                    else: g['box'].append(r)
            else:
                r=tuple(d['rect'])
                if r[2]<0 or r[0]>W or r[3]<0 or r[1]>H: continue
                g['outros'].append(r)
        return g
    def repetidos(s):
        """remove cabeçalhos e rodapés que se repetem e marca imagens decorativas"""
        N=len(s.P);cont=collections.defaultdict(set)
        ch=lambda l:re.sub(r'\d+','#',re.sub(r'\W+','',l.t.lower()))
        for p in s.P:
            for l in p['linhas']:
                if l.b<p['H']*.13 or l.b>p['H']*.89: cont[(ch(l),l.b<p['H']/2)].add(p['n'])
        lim=max(3,min(6,N*.25)) if N>4 else 2
        for p in s.P:
            fora=[l for l in p['linhas'] if re.search(r'^\W*\d*\s*(?:SPTR\d|pcam\d|[A-Z]{3,}\d{3,}/\d)|Confidencial até o momento|_(?:Superior|M[ée]dio|Fundamental)\S*\s*$|Página \d+ de \d+',l.t) or (l.b<p['H']*.13 or l.b>p['H']*.89) and len(cont[(ch(l),l.b<p['H']/2)])>=lim and not re.match(r'\W*(quest|[A-E]\b)',l.t,re.I) and not(re.fullmatch(r'\d{1,3}\W*',l.t) and p['H']*.045<l.b<p['H']*.955 and l.ch[0].bold)]
            fora=[l for l in fora if not re.match(r'\W*(?:texto|seguir|leia|observe|analise|considere|assinale|com base|de acordo|a figura|o texto|quest|est[áã]|julgue|marque|avalie|sobre|em rela)\b',l.t,re.I) and not re.match(r'\(?[A-E]\)',l.t) and not re.fullmatch(r'\d+(?: \d+){3,}',l.t)]
            s.removidas=getattr(s,'removidas',[])+[(p['n'],l.t,l.b) for l in fora]
            ids={id(l) for l in fora}
            p['topo']=max([l.y1 for l in fora if l.b<p['H']/2],default=0);p['pe']=min([l.y0 for l in fora if l.b>p['H']/2],default=p['H'])
            p['linhas']=[l for l in p['linhas'] if id(l) not in ids]
        im=collections.defaultdict(set)
        for p in s.P:
            for i in p['g']['img']:im[(i[5],i[6],round(i[1]/8),round(i[0]/8))].add(p['n'])
        for p in s.P:
            p['g']['img']=[i for i in p['g']['img'] if len(im[(i[5],i[6],round(i[1]/8),round(i[0]/8))])<max(3,N*.2) or p['H']*.13<i[1]<p['H']*.85 and (i[2]-i[0])<30]
def ligado(r,g):
    y=(r[1]+r[3])/2
    return any((abs(q[0]-r[0])<2 or abs(q[0]-r[2])<2) and q[1]<y+2 and q[3]>y-2 for q in g['v']+[z for b in g['box'] for z in((b[0],b[1],b[0],b[3]),(b[2],b[1],b[2],b[3]))])
def sublinha(l,g):
    usados=g.setdefault('usados',set())
    for r in g['h']:
        if ligado(r,g): continue
        if l.b-.02*l.s<=r[1]<=l.b+.32*l.s and r[0]<l.x1+80 and r[2]>l.x0-80 and r[2]-r[0]>2.5:
            q=[c for c in l.ch if min(c.x1,r[2])-max(c.x0,r[0])>.5*(c.x1-c.x0)]
            if q and r[2]-r[0]<(l.x1-l.x0)*1.04+3 and max(c.x1 for c in q)-min(c.x0 for c in q)>.7*(r[2]-r[0]):
                for c in q:c.und=True
                usados.add(r)

def lacunas(L,g):
    """linhas desenhadas para preencher viram ______ no ponto certo"""
    us=g.setdefault('usados',set())
    for r in sorted(set(g['h'])):
        w=r[2]-r[0]
        if r in us or w<14 or ligado(r,g): continue
        for l in L:
            if not(l.b-.15*l.s<=r[1]<=l.b+.4*l.s) or r[0]<l.cl-2 or r[2]>l.cr+4 or w>.75*(l.cr-l.cl): continue
            if any(min(c.x1,r[2])-max(c.x0,r[0])>1.5 for c in l.ch): continue
            if r[0]>l.x1+30 or r[2]<l.x0-30: continue
            k=next((i for i,c in enumerate(l.ch) if c.x0>=r[2]-2),len(l.ch));ref=l.ch[min(k,len(l.ch)-1)];novo=[]
            for j in range(6):
                c=C();c.c='_';c.x0=r[0]+w*j/6;c.x1=r[0]+w*(j+1)/6;c.y0=ref.y0;c.y1=ref.y1;c.b=l.b;c.s=l.s;c.bold=c.ital=c.und=False;c.pos='';c.font=ref.font;c.sp=(j==0 and k>0);novo.append(c)
            l.ch[k:k]=novo
            if k+6<len(l.ch): l.ch[k+6].sp=l.ch[k+6].c not in '.,;:?!)'
            l.x0=min(l.x0,r[0]);l.x1=max(l.x1,r[2]);l.lac=1;us.add(r);break

def fracoes(cs,g):
    """fração empilhada simples vira a/b na linha. Marca fonte 'FRAC' para revisão visual"""
    us=g.setdefault('usados',set());v=[c for c in cs if c.c!=' ']
    for r in sorted(set(g['h']),key=lambda r:r[2]-r[0]):
        w=r[2]-r[0]
        if not 3<w<70 or r in us: continue
        y=(r[1]+r[3])/2
        if any((abs(q[0]-r[0])<2 or abs(q[0]-r[2])<2) and q[1]<y+2 and q[3]>y-2 for q in g['v']+[(b[0],b[1],b[0],b[3]) for b in g['box']]): continue
        if any(q!=r and abs(q[1]-r[1])<1.5 and (abs(q[0]-r[2])<2 or abs(q[2]-r[0])<2) for q in g['h']): continue
        perto=[c for c in v if c.x1>r[0]-14 and c.x0<r[2]+14 and abs(c.b-y)<22]
        def lado(cond):
            q=[c for c in perto if cond(c) and r[0]-1.5<=(c.x0+c.x1)/2<=r[2]+1.5]
            if not q: return None
            b=min(q,key=lambda c:abs(c.b-y)).b;s=max(c.s for c in q);q=[c for c in q if abs(c.b-b)<=1.1]
            if any(abs(c.b-b)<=1.1 and c not in q for c in perto): return None
            return sorted(q,key=lambda c:c.x0)
        a=lado(lambda c:0<y-c.b<.75*c.s);d=lado(lambda c:.55*c.s<c.b-y<1.45*c.s)
        if not a or not d: continue
        if any(c.pos for c in a+d) or any(c not in a and c not in d and r[0]-1<(c.x0+c.x1)/2<r[2]+1 and abs(c.b-y)<1.5*c.s and (y-1.7*a[0].s<c.b<y+1.5*c.s) for c in perto): continue
        if w>1.35*max(a[-1].x1-a[0].x0,d[-1].x1-d[0].x0)+7: continue
        ta=''.join(c.c for c in a);td=''.join(c.c for c in d)
        if not all(re.fullmatch(r'[\d.,]{1,9}[a-zA-Zπ]?|\w{1,3}|[A-Za-z]{3,12}',z) for z in(ta,td)): continue
        viz=[c for c in perto if c not in a and c not in d and -.1*c.s<c.b-y<.6*c.s]
        s=max((c.s for c in viz),default=max(c.s for c in a));b=min((c.b for c in viz),key=lambda z:abs(z-y),default=y+.28*s)
        if viz and not .08*s<b-y<.5*s: continue
        if not viz and any(c not in a and c not in d and abs(c.b-y)<1.2*s for c in perto): continue
        def par(q,t):
            return q
            o=[]
            for ch,ref in(('(',q[0]),*((None,z) for z in q),(')',q[-1])):
                if ch is None: o.append(ref);continue
                k=C();[setattr(k,m,getattr(ref,m)) for m in C.__slots__];k.c=ch;o.append(k)
            return o
        bar=C();[setattr(bar,m,getattr(a[0],m)) for m in C.__slots__];bar.c='/'
        seq=par(a,ta)+[bar]+par(d,td)
        ant=[c for c in v if c not in a and c not in d and abs(c.b-b)<1.5 and c.x1<=r[0]+1]
        if ant and max(ant,key=lambda c:c.x1).c.isdigit() and r[0]-max(c.x1 for c in ant)<6: seq[0].sp=True;seq[0].font='MISTA'
        for c in a+d: cs.remove(c);v.remove(c)
        for c in [c for c in cs if c.c==' ' and r[0]-1<(c.x0+c.x1)/2<r[2]+1 and abs(c.b-y)<1.5*s]: cs.remove(c)
        for i,c in enumerate(seq):
            c.x0=r[0]+w*i/len(seq);c.x1=r[0]+w*(i+1)/len(seq)-.01;c.b=b;c.s=s;c.font='FRAC';c.pos='';c.sp=c is seq[0] and c.sp;c.y0=b-s*.8;c.y1=b+s*.2;cs.append(c);v.append(c)
        us.add(r)
