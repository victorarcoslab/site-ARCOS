"""revisa.py saida.png id:n ... -> original à esquerda, transcrição à direita"""
from base import BASE,DADOS
import os,sys,json,html,base64,io,subprocess
import pymupdf as fitz
from PIL import Image
fitz.TOOLS.mupdf_display_errors(False)
cd={}
def pdf(i):
    if i not in cd: cd[i]=fitz.open(f'{BASE}/pdf/{i}.bin',filetype='pdf')
    return cd[i]
def uri(i,p,r,dpi):
    pm=pdf(i)[p-1].get_pixmap(dpi=dpi,clip=fitz.Rect(*r));b=io.BytesIO();Image.frombytes('RGB',(pm.width,pm.height),pm.samples).save(b,'JPEG',quality=80);return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
def tx(t):
    if isinstance(t,str): return html.escape(t)
    return ''.join(html.escape(x) if isinstance(x,str) else f"<{x['estilo']}>{html.escape(x['t'])}</{x['estilo']}>" for x in t)
def bl(i,b):
    if b['tipo']=='figura':
        r=b['rect'];return f'<img class=f src="{uri(i,r[0],(r[1]-3,r[2]-3,r[3]+3,r[4]+3),70)}">'
    if b['tipo']=='tabela': return '<table>'+''.join('<tr>'+''.join(f'<td>{tx(c)}</td>' for c in l)+'</tr>' for l in ([b['cabecalho']] if b.get('cabecalho') else [])+b['linhas'])+'</table>'
    return f"<p class={b['tipo']}>{tx(b['texto'])}</p>"
def bloco(a,sup=True):
    i,n=a.split(':');j=json.load(open(f'{BASE}/out/{i}.json'));q=j['res'][n];L=''
    def imgs(reg):
        o=''
        for r in reg:
            p,c,x0,y0,x1,y1=r[:6]
            if y1-y0>3: o+=f'<img src="{uri(i,p,(x0,y0-2,x1,min(y1+2,pdf(i)[p-1].rect.height)),88)}">'
        return o
    R=''
    for k in q.get('apoio',[]):
        s=j['apoios'][k]
        if sup: L+=imgs(s['reg']);R+='<div class=a>'+''.join(bl(i,b) for b in s['blocos'])+'</div>'
        else: R+=f'<div class=a>[{k}]</div>'
    L+=imgs(q['reg']);R+=''.join(bl(i,b) for b in q['enun'])
    for o in q['ops']: R+=f"<div class=o><b>{o['id']}</b> "+''.join(bl(i,b) for b in o['conteudo'])+'</div>'
    return f'<section><h4>{a} {" ".join(sorted(set(q["av"])))[:90]}</h4><div class=l>{L}</div><div class=r>{R}</div></section>'
if __name__=='__main__':
    os.makedirs(BASE+'/img',exist_ok=True);sup='-s' not in sys.argv;A=[a for a in sys.argv[2:] if a!='-s']
    h='''<!doctype html><meta charset=utf-8><style>body{margin:4px;font:12px/1.25 Arial;width:1940px;columns:3;column-gap:8px}section{break-inside:avoid;border:1px solid #999;margin:0 0 6px;display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:3px}h4{grid-column:1/3;margin:0;color:#c00;font-size:11px}img{max-width:100%;display:block}p{margin:2px 0 5px}.fonte{font-size:10px;color:#555}.titulo{font-weight:bold}.verso{white-space:pre-line}.o{border:1px solid #ccc;margin:2px 0;padding:1px 3px}.o p{display:inline}.a{background:#eef6ee}td{border:1px solid #888;padding:1px 3px}</style>'''+''.join(bloco(a,sup) for a in A)
    open(BASE+'/img/r%d.html'%os.getpid(),'w').write(h)
    subprocess.run(['node','-e',"const{chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1960,height:900}});await p.goto('file://'+process.argv[2]);await p.screenshot({path:process.argv[1],fullPage:true});await b.close()})()",sys.argv[1],BASE+'/img/r%d.html'%os.getpid()],check=True)
