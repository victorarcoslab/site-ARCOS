from base import BASE,DADOS
import json,glob,sys
L={a+b for a in('','apoio:') for b in('FIGURA','TABELA','FRACAO','MATEMATICA','PARTES')}
def lista():
    o=[]
    for f in sorted(glob.glob(BASE+'/out/*.json')):
        j=json.load(open(f));ap=set()
        for n,q in j['res'].items():
            if set(q['av'])-L or not q.get('ops'): continue
            for k in q['apoio']:
                if k not in ap:
                    ap.add(k)
                    for i,b in enumerate(j['apoios'][k]['blocos']):
                        if b['tipo']=='figura':o.append((j['id'],k,'a',i,b))
            for w,bs in [('e',q['enun'])]+[(x['id'],x['conteudo']) for x in q['ops']]:
                for i,b in enumerate(bs):
                    if b['tipo']=='figura': o.append((j['id'],n,w,i,b))
    return o
if __name__=='__main__':
    l=lista();print(len(l));import collections;print(collections.Counter(x[2] for x in l));print(collections.Counter(x[4]['k'] for x in l));print(collections.Counter(x[0] for x in l).most_common(12))
