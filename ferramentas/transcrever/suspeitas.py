"""lista as linhas em que o OCR discorda do texto extraído, só nas questões sem aviso -> susp.json"""
from base import BASE,DADOS
import json,collections,sys,re
L={a+b for a in('','apoio:') for b in('FIGURA','TABELA','FRACAO','MATEMATICA','PARTES')}
ids=open(BASE+'/ids.txt').read().split();ok=lim=0;S=[];C=collections.Counter()
for i in ids:
    j=json.load(open(f'{BASE}/out/{i}.json'));c=json.load(open(f'{BASE}/conf/{i}.json'))
    for n,q in j['res'].items():
        if set(q['av'])-L: continue
        ok+=1;s=[(n,x) for x in c.get(n,[])]+[('a:'+a,x) for a in q['apoio'] for x in c.get('a:'+a,[])]
        if not s: lim+=1
        else: S.append((i,n,s))
D={}
for i,n,s in S:
    for k,x in s: D[(i,k,json.dumps(x,ensure_ascii=False))]=x
for x in D.values():
    if isinstance(x,str): C[x]+=1
    else:
        for r in x[1]: C[r[0]]+=1
print(ok,'sem suspeita',lim,'com',len(S),'linhas',len(D),C)
json.dump([[*k[:2],v] for k,v in D.items()],open(BASE+'/susp.json','w'),ensure_ascii=False)
