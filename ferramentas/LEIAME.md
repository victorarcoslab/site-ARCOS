# Questões em texto

O aluno lê e responde na tela quando a questão está em `questoes/`. Sem texto conferido, o site mantém o caderno original e as letras.

## Do caderno ao site

1. Baixe o caderno oficial e confira edição, versão, cor e gabarito definitivo.
2. Gere o rascunho: `PDFJS=/caminho/pdfjs-dist node ferramentas/extrair.mjs <lote> caderno.pdf rascunho.json`. O lote é o ID do caderno em `books` ou `v` seguido do índice em `vCatalog`.
3. Compare cada questão com a página original. A ausência de avisos não substitui a conferência. Resolva colunas, hífens, fórmulas, tabelas, figuras e textos de apoio.
4. Grave só as questões completas em `questoes/<lote>.json`. As outras continuam pendentes.
5. Rode `node ferramentas/validar.cjs` e `node ferramentas/cobertura.cjs [pasta banco da branch acervo-questoes]`.

O passo 2 serve para um caderno avulso. Para o catálogo, use `ferramentas/transcrever/`, descrito abaixo.

Nunca complete um trecho ausente por dedução nem a partir dos comentários.

## Formato do lote

```
{"apoios": {"t1": [blocos]},
 "questoes": [{
  "id": "<lote>-<número>",          ID do histórico, não mude
  "canonico": "...",                igual em cadernos que repetem a questão
  "n": 1, "variante": "es",         variante só na versão em espanhol, com ID "<lote>-<número>-es"
  "apoio": ["t1"], "enunciado": [blocos],
  "opcoes": [{"id": "A", "conteudo": [blocos]}],
  "resposta": "B",                  igual ao catálogo
  "comentarios": {"A": "..."}, "origemComentarios": "...",
  "direitos": {"exibir": true, "base": "..."},
  "status": "conferida", "revisao": {"em": "AAAA-MM-DD", "fonte": "URL e página"}}]}
```

Em certo ou errado, as opções são `C` e `E`, com `conteudo` vazio. Blocos: `p`, `titulo`, `fonte`, `verso`, `formula` (com `texto`), `figura` (`src` em `/questoes/img/`, `alt`, `largura`, `altura`, `legenda`) e `tabela` (`legenda`, `cabecalho`, `linhas`). O texto é uma string ou uma lista com trechos `{"t": "2", "estilo": "sup"}`. Estilos: `b`, `i`, `u`, `sub`, `sup`.

`publicar.cjs` interrompe a publicação se houver questão incompleta, sem conferência, sem permissão ou com gabarito diferente do catálogo.

## Explicação de cada alternativa

As explicações novas ficam em `comentarios/<lote>.json`, fora de `questoes/`, para sobreviver a uma nova transcrição do caderno:

```
{"v7-124": {"resposta": "C", "em": "AAAA-MM-DD", "motivos": {"A": "...", "B": "...", "C": "...", "D": "...", "E": "..."}}}
```

1. Resolva a questão sem olhar o gabarito e só depois compare. Se a resposta divergir, não escreva a explicação.
2. Diga por que cada alternativa está errada, com o motivo específico dela, e por que a correta está certa. Veja a figura original, não só a descrição.
3. Confira lei, norma e regimento na fonte. O que não puder ser conferido vai para `relatorios/explicacoes-pendentes.json`, com o motivo.

A compilação junta as explicações aos lotes publicados e para se faltar alternativa, se houver texto repetido ou se o gabarito mudou.

## Página de cada questão

`ferramentas/paginas-questao.cjs` roda na compilação do Cloudflare e gera `/questao/<id>/` para cada questão conferida, mais `sitemap-questoes.xml`. O id não muda, porque é o do histórico. Questão igual em mais de um caderno tem uma página só; os outros endereços redirecionam. O visual da questão vem das regras `.qNativa` de `index.html`; a moldura fica em `pagina-questao.css`. O plano gratuito do Pages aceita 20.000 arquivos, e a compilação para em 19.500.

`node testes/paginas.cjs [pasta-das-capturas]` abre as páginas em 360, 390, 768 e 1440 px, responde e confere gabarito e explicações.

## Prova nova de vestibular

Provas que não estão em `examLists` entram em `provas-medicina.js` ou `provas-administracao.js`, uma por linha:

```
{"lote":14,"areas":["medicina"],"instituicao":"ENEM","ano":"2023","etapa":"2º dia · Amarelo 5 · Natureza",
 "descricao":"...","prova":"URL","gabarito":"URL","fonte":"URL",
 "inicio":91,"alternativas":5,           opcionais: primeira questão (padrão 1) e quantidade de letras (padrão 5)
 "respostas":"CAA...",                   uma letra por questão, X nas anuladas
 "espanhol":"...","inicioEspanhol":11,   opcionais: respostas completas com espanhol e primeira questão de idioma
 "temas":{"bio":"91-93 98"},            IDs de vNotes. Só entra no treino a questão com tema
 "paginas":[2,2,3],"paginasEspanhol":[]} página do PDF de cada questão
```

O arquivo do lote é `questoes/v<lote>.json`. O número do lote nunca muda, porque faz parte do histórico do aluno. De 0 a 13 são do catálogo original, de 14 a 99 da frente de Medicina e de 100 a 199 da frente de Administração. Um PDF pode ter dois lotes, com questões diferentes.

Lotes de Medicina já incluídos: ENEM, só Natureza (v14 a v20, v22 e v48), FUVEST 2018 a 2020 e 2023 a 2025 (v49 a v51, v53 a v55), Unicamp 2021, 2022 e 2024 a 2027 (v56 a v62) e PUC-Campinas 2027 (v64 e v65). Os números v21, v23 a v47, v52 e v63 estão reservados a provas montadas que ficaram fora do site. O tema só lista questões conferidas; as pendentes contam no gabarito da prova, mas não entram no treino.

## Prova nova de concurso

Cadernos que não estão no acervo original entram em `provas-concursos.js`, um por linha, com número, gabarito, página e matéria de cada questão. O arquivo é carregado logo depois do acervo e só acrescenta cadernos a `ArcosData`. O id do lote são os 12 primeiros caracteres do sha256 do endereço da prova. Cada caderno também precisa de uma linha em `_redirects`: `/cadernos/<id>.pdf    <endereço>    200`. Questão anulada fica fora. Depois, rode `node ferramentas/enderecos.cjs`.

## Teste

`node publicar.cjs && PDFJS=/caminho/pdfjs-dist node testes/leitor.cjs capturas`. As amostras do teste não são questões de prova e não vão para `public/`.

`node testes/questoes-reais.cjs` monta na tela todas as questões publicadas em 360, 390, 768 e 1440 px e procura rolagem lateral, alternativa vazia, imagem ausente e falta de gabarito.

## Transcrição em lote

Precisa de Python com PyMuPDF e Pillow, `tesseract` com o idioma `por`, `hunspell` com `pt_BR` e Node. A pasta de trabalho fica fora do repositório.

```
export TRANSCREVER=/pasta/de/trabalho
python3 ferramentas/transcrever/preparar.py [lotes]     baixa os cadernos e faz o OCR
sh ferramentas/transcrever/tudo.sh [pasta-questoes]     extrai, confere e, com a pasta, grava os lotes
```

1. `monta.py` lê os caracteres do PDF e monta enunciado, apoio, alternativas, tabelas e figuras. O que gera dúvida recebe um aviso e fica pendente.
2. `confere.py` compara cada linha com o OCR da página, uma leitura independente. `suspeitas.py` lista as divergências.
3. `falta.py` procura linhas do caderno que não entraram em nenhuma questão.
4. `revisa.py saida.png <lote>:<n> ...` põe o original ao lado da transcrição. Olhe assim toda divergência, fórmula, tabela, texto de apoio novo e uma amostra sorteada.
5. `exporta.py` grava só as questões aprovadas e `pendencias.json`, com o motivo das demais. Copie esse arquivo para `relatorios/`. Remova de `questoes/` o lote que deixou de ter questões.

O que a revisão decidiu fica em `transcrever/dados/`:

- `figuras.json`: descrição de cada figura, por caderno, página e posição. `X` retira um enfeite, `!` mantém a questão pendente. Figura sem descrição não passa.
- `ajustes.json`, por lote: `apoio` confirma (`ok`) ou descarta (`fora`) um texto sem faixa de questões, `pendente` segura uma questão, `libera` aceita um aviso já olhado, `tira_inicio` remove o número de página colado no texto.
- `vistas.json`: divergências do OCR já olhadas no original. Uma divergência nova deixa a questão pendente.
- `vocab.json`: palavras dos cadernos, usadas para desfazer hífen de fim de linha.

`node testes/gratis.cjs [capturas]` percorre a prova diagnóstica, as 5 questões do dia e o limite. `node testes/email-diagnostica.mjs` testa o e-mail do resultado com serviços simulados, sem enviar nada.

## Simulado de sábado

`node ferramentas/simulados.cjs [semanas]` acrescenta sábados a `simulado/semanas.json` (o padrão são 26 à frente). Rode quando a montagem avisar que restam menos de 5. Sábado já gravado nunca muda, para que todos façam a mesma prova. Uma prova nova em `PROVAS` (e em `smProvas`, no `simulado.js`) entra também nos sábados já sorteados, sem mexer nas outras. Só entram questões reais com texto conferido, e uma questão só volta depois que as outras do grupo já saíram.

`--refazer=prova,prova` sorteia de novo só os sábados que ainda não chegaram, só das provas citadas. Use para corrigir a composição ou aproveitar um banco que cresceu, e publique antes do próximo sábado.

A CDHU segue o item 7.1 do edital: de 70 questões, 15 de português, 10 de matemática, 5 de raciocínio lógico, 10 de noções de administração pública e 30 específicas. `ferramentas/cdhu.json` lista as questões de administração pública e de planejamento, escolhidas uma a uma pelo programa, e os cadernos da Vunesp que completam as outras matérias.

`simulado/cortes.json` guarda as notas de corte oficiais, com órgão, ano e endereço da fonte. As do Sisu vêm da planilha "Inscrições e notas de corte", listada em `sisu.mec.gov.br/static/pdf/json_arquivos.json`. As da CDHU e do IFSP são só o mínimo do edital: trocar quando sair o resultado das provas de 2027. Atualize a cada edição, só com o documento da banca. Sem corte publicado, a tela diz isso em vez de estimar. A tabela do Enem foi calculada com os microdados de 2024 do Inep: nota mediana e faixa de 80% dos participantes para cada proporção de acertos, por área.

`node publicar.cjs && node testes/simulado.cjs [pasta]` testa em quatro larguras. O ranking semanal está em `ranking/`, bloqueado e fora do site.

## Assunto e dificuldade

`classificacao/<lote>.json` guarda, por questão, `tema`, `assunto` e `dificuldade` (`Fácil`, `Média` ou `Difícil`). A página da questão mostra os dois últimos, e `validar.cjs` recusa classificação de questão que não existe.

A dificuldade é uma estimativa editorial, feita na leitura da questão. Não vem da banca nem do acerto dos alunos: sempre que aparecer na tela, dizer que é estimada.
