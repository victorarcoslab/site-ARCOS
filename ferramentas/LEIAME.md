# Questões em texto

O aluno lê e responde na tela quando a questão está em `questoes/`. Sem texto conferido, o site mantém o caderno original e as letras.

## Do caderno ao site

1. Baixe o caderno oficial e confira edição, versão, cor e gabarito definitivo.
2. Gere o rascunho: `PDFJS=/caminho/pdfjs-dist node ferramentas/extrair.mjs <lote> caderno.pdf rascunho.json`. O lote é o ID do caderno em `books` ou `v` seguido do índice em `vCatalog`.
3. Compare cada questão com a página original. A ausência de avisos não substitui a conferência. Resolva colunas, hífens, fórmulas, tabelas, figuras e textos de apoio.
4. Grave só as questões completas em `questoes/<lote>.json`. As outras continuam pendentes.
5. Rode `node ferramentas/validar.cjs` e `node ferramentas/cobertura.cjs [pasta banco da branch acervo-questoes]`.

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

## Teste

`node publicar.cjs && PDFJS=/caminho/pdfjs-dist node testes/leitor.cjs capturas`. As amostras do teste não são questões de prova e não vão para `public/`.
