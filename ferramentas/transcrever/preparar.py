"""preparar.py: lê o catálogo do site, baixa os cadernos para BASE/pdf e faz o OCR das páginas com questões em BASE/ocr"""
import json,os,subprocess,sys
from concurrent.futures import ProcessPoolExecutor,ThreadPoolExecutor
import pymupdf as fitz
from base import BASE
fitz.TOOLS.mupdf_display_errors(False)
AQUI=os.path.dirname(os.path.abspath(__file__))
def baixa(x):
    id,url=x;f=f'{BASE}/pdf/{id}.bin'
    if not os.path.exists(f):
        r=subprocess.run(['curl','-fsSL','--retry','2','--max-time','120','-o',f+'.t',url])
        if r.returncode or open(f+'.t','rb').read(5)!=b'%PDF-': return id,False
        os.rename(f+'.t',f)
    return id,True
def ocr(x):
    id,p=x;f=f'{BASE}/ocr/{id}_{p}.tsv'
    if os.path.exists(f): return
    pm=fitz.open(f'{BASE}/pdf/{id}.bin',filetype='pdf')[p-1].get_pixmap(dpi=200,colorspace='gray')
    r=subprocess.run(['tesseract','-','-','-l','por','--dpi','200','--psm','3','tsv'],input=pm.tobytes('pgm'),capture_output=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'})
    if not r.returncode: open(f+'.t','wb').write(r.stdout);os.rename(f+'.t',f)
if __name__=='__main__':
    for d in('pdf','ocr','out','conf','ccache','img'): os.makedirs(f'{BASE}/{d}',exist_ok=True)
    cat=json.loads(subprocess.run(['node','-e',"process.stdout.write(JSON.stringify(require('../catalogo.cjs').catalogo().lotes))"],cwd=AQUI,capture_output=True,check=True).stdout)
    json.dump(cat,open(BASE+'/cat.json','w'),ensure_ascii=False);quais=sys.argv[1:] or list(cat)
    with ThreadPoolExecutor(6) as ex: r=dict(ex.map(baixa,[(i,cat[i]['prova'].split('#')[0]) for i in quais]))
    ids=[i for i in quais if r[i]];open(BASE+'/ids.txt','w').write('\n'.join(ids)+'\n')
    print(len(ids),'cadernos baixados. Sem acesso:',[i for i in quais if not r[i]])
    pag=[]
    for i in ids:
        n=len(fitz.open(f'{BASE}/pdf/{i}.bin',filetype='pdf'));p={x for q in cat[i]['questoes'].values() for x in(q['pagina'],q.get('apoio')) if x}
        pag+=[(i,k) for k in sorted(p|{x+1 for x in p}) if k<=n]
    with ProcessPoolExecutor(os.cpu_count()) as ex: list(ex.map(ocr,pag,chunksize=4))
    print(len(pag),'páginas com OCR')
