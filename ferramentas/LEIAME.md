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

## Teste

`node publicar.cjs && PDFJS=/caminho/pdfjs-dist node testes/leitor.cjs capturas`. As amostras do teste não são questões de prova e não vão para `public/`.
