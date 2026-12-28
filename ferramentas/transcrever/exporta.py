"""exporta.py pasta-questoes: grava os lotes só com as questões aprovadas e pendencias.json com o motivo das demais"""
from base import BASE,DADOS
import collections,hashlib,io,json,os,re,sys,time,unicodedata
from concurrent.futures import ProcessPoolExecutor
import pymupdf as fitz
from PIL import Image
import alt
from figs import L as LEVES
fitz.TOOLS.mupdf_display_errors(False)
AJ=json.load(open(DADOS+'/ajustes.json'))
VISTAS={tuple(x) for x in json.load(open(DADOS+'/vistas.json'))}   # divergências do OCR já olhadas no original
DATA=time.strftime('%Y-%m-%d')
BASE_DIREITO='Decisão do responsável pelo site em 28/12/2026: reproduzir o texto de todas as provas do catálogo conforme forem conferidas'
METODO='Texto extraído do PDF oficial, comparado linha a linha com uma segunda leitura por OCR da página'
plano=lambda t:t if isinstance(t,str) else ''.join(x if isinstance(x,str) else x['t'] for x in t)
def limpa(t):
    """tira hífen opcional e espaços repetidos sem mudar o texto"""
    f=lambda s:re.sub(r'[ \u00a0\t]+',' ',s.replace('\u00ad','').replace('\u200b',''))
    if isinstance(t,str): return f(t).strip()
    o=[f(x) if isinstance(x,str) else {'t':f(x['t']),'estilo':x['estilo']} for x in t]
    o=[x for x in o if (x if isinstance(x,str) else x['t'])]
    if o and isinstance(o[0],str): o[0]=o[0].lstrip()
    if o and isinstance(o[-1],str): o[-1]=o[-1].rstrip()
    o=[x for x in o if x]
    return o[0] if len(o)==1 and isinstance(o[0],str) else o
def lote(a):
    i,cat,destino,figs=a;j=json.load(open(f'{BASE}/out/{i}.json'));doc=fitz.open(f'{BASE}/pdf/{i}.bin',filetype='pdf')
    feitas={};novas={}
    linha=lambda x:x if isinstance(x,str) else x[0]
    conf=json.load(open(f'{BASE}/conf/{i}.json'));diverge={k for k,v in conf.items() for x in v if (i,k,linha(x)) not in VISTAS}
    class Falta(Exception): pass
    def figura(b):
        p,x0,y0,x1,y1=b['rect'];t=alt.acha(figs,i,b['rect'])
        if t is None:
            if not b.get('txt'): raise Falta('figura-sem-descricao')
            raise Falta('figura-sem-descricao')
        t=t.strip()
        if t[:1]=='X': return None
        if t[:1]=='!': raise Falta('figura-incompleta')
        k=(p,x0,y0,x1,y1)
        if k not in novas:
            pg=doc[p-1];r=fitz.Rect(x0-1.5,y0-1.5,x1+1.5,y1+1.5)&pg.rect
            z=min(200/72,1400/r.width);pm=pg.get_pixmap(matrix=fitz.Matrix(z,z),clip=r,alpha=False)
            im=Image.frombytes('RGB',(pm.width,pm.height),pm.samples);f=io.BytesIO();im.save(f,'WEBP',quality=80,method=4)
            nome=f'{i}-p{p}-{hashlib.md5(f.getvalue()).hexdigest()[:8]}.webp';open(f'{destino}/img/{nome}','wb').write(f.getvalue())
            novas[k]=dict(tipo='figura',src='/questoes/img/'+nome,alt=t,largura=round(pm.width/2),altura=round(pm.height/2))
        return novas[k]
    def blocos(bs):
        o=[]
        for b in bs:
            if b['tipo']=='figura':
                f=figura(b)
                if f: o.append(f)
            elif b['tipo']=='tabela':
                o.append({**({'cabecalho':[limpa(c) for c in b['cabecalho']]} if b.get('cabecalho') else {}),'tipo':'tabela','linhas':[[limpa(c) or '' for c in l] for l in b['linhas']]})
            else:
                t=limpa(b['texto'])
                if plano(t).strip(): o.append({'tipo':b['tipo'],'texto':t})
        if '\ufffd' in json.dumps(o,ensure_ascii=False): raise Falta('simbolo')
        return o
    apoios={};qs=[];pend={}
    for n,o in cat['questoes'].items():
        q=j['res'].get(n)
        if n.endswith('-es'): pend[n]='versao-em-espanhol';continue
        if not q or 'nao-localizada' in q['av']: pend[n]='nao-localizada';continue
        duro=[x for x in q['av'] if x not in LEVES]
        if not duro and ({n}|{'a:'+k for k in q['apoio']})&diverge: duro=['leitura-divergente']
        if duro or not q.get('ops'): pend[n]=(duro or ['sem-alternativas'])[0];continue
        try:
            ap=[]
            for k in q['apoio']:
                if k not in feitas:
                    try: feitas[k]=blocos(j['apoios'][k]['blocos'])
                    except Falta as e: feitas[k]=e
                if isinstance(feitas[k],Falta): raise feitas[k]
                if feitas[k]: ap.append(k)
            en=blocos(q['enun']);ops=[{'id':x['id'],'conteudo':blocos(x['conteudo'])} for x in q['ops']]
            corta=AJ.get(i,{}).get('tira_inicio',{}).get(n)
            if corta:
                x=en[0]['texto'];y=x if isinstance(x,str) else x[0]
                if not y.startswith(corta): raise Falta('ajuste-pendente')
                en[0]={**en[0],'texto':y[len(corta):] if isinstance(x,str) else [y[len(corta):],*x[1:]]}
            ce=cat['letras']=='CE'
            if not en or not ce and not all(x['conteudo'] for x in ops): raise Falta('alternativa-vazia')
            if ''.join(x['id'] for x in ops)!=cat['letras']: raise Falta('sem-alternativas')
        except Falta as e: pend[n]=str(e);continue
        for k in ap: apoios[k]=feitas[k]
        def chave(bs): return ' '.join(plano(b['texto']) if 'texto' in b else b.get('src') or json.dumps(b['linhas'],ensure_ascii=False) for b in bs)
        c=re.sub(r'\W+','',unicodedata.normalize('NFKC','|'.join([chave(en)]+[chave(x['conteudo']) for x in ops]+[chave(apoios[k]) for k in ap])).lower())
        qs.append(dict(id=f'{i}-{n}',canonico='q'+hashlib.sha1(c.encode()).hexdigest()[:14],n=int(n),**({'apoio':ap} if ap else {}),enunciado=en,opcoes=ops,resposta=o['resposta'],
            direitos={'exibir':True,'base':BASE_DIREITO},status='conferida',revisao={'em':DATA,'fonte':f"{cat['prova'].split('#')[0]}#page={(q.get('reg') or [[o['pagina']]])[0][0]}",'metodo':METODO}))
    if qs: json.dump({'apoios':apoios,'questoes':qs},open(f'{destino}/{i}.json','w'),ensure_ascii=False,separators=(',',':'))
    return i,len(qs),len(cat['questoes']),pend
if __name__=='__main__':
    destino=sys.argv[1];cat=json.load(open(BASE+'/cat.json'));figs=alt.carrega();os.makedirs(destino+'/img',exist_ok=True)
    ids=[i for i in cat if os.path.exists(f'{BASE}/out/{i}.json')];P={i:{n:'caderno-inacessivel' for n in c['questoes']} for i,c in cat.items() if i not in ids};tot=0
    with ProcessPoolExecutor(4) as ex:
        for i,a,b,p in ex.map(lote,[(i,cat[i],destino,figs) for i in ids]): tot+=a;P[i]=p
    P={i:p for i,p in P.items() if p};json.dump(P,open(BASE+'/pendencias.json','w'),ensure_ascii=False)
    c=collections.Counter(m for p in P.values() for m in p.values());print(tot,sum(c.values()),c.most_common())
