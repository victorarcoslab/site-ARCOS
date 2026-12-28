"""descrições das figuras, escritas olhando cada uma: [caderno, página, x0, y0, x1, y1, texto].
Texto "X" = enfeite, sai da questão. Texto "!" = figura incompleta, a questão fica pendente"""
import json
from base import DADOS
def carrega(): return [(x[:6],x[6]) for x in json.load(open(DADOS+'/figuras.json'))]
def acha(o,i,r):
    p,x0,y0,x1,y1=r;b=(0,None)
    for (j,q,a0,b0,a1,b1),t in o:
        if j!=i or q!=p: continue
        s=max(0,min(x1,a1)-max(x0,a0))*max(0,min(y1,b1)-max(y0,b0));u=(x1-x0)*(y1-y0)+(a1-a0)*(b1-b0)-s
        if s/u>b[0]: b=(s/u,t)
    return b[1] if b[0]>.6 else None
