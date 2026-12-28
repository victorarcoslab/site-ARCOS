"""pastas: BASE guarda PDFs, OCR e saídas (fora do repositório), DADOS guarda o que foi decidido na revisão"""
import os
BASE=os.environ.get('TRANSCREVER','/tmp/transcrever')
DADOS=os.path.join(os.path.dirname(os.path.abspath(__file__)),'dados')
