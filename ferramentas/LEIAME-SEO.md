# Páginas para o Google

`ferramentas/paginas.cjs` roda no fim de `cloudflare/build.cjs` e escreve em `public/`:

- `/provas/<prova>/`, `/vestibulares/<instituição>/<matéria>/`, `/concursos/{banca,orgao,cargo}/<nome>/` e `/assuntos/<assunto>/`
- `404.html`. Sem ele, o Cloudflare Pages responde a qualquer endereço com a página inicial.
- `robots.txt`, `sitemap-paginas.xml` e `sitemap.xml`, que reúne todos os arquivos `sitemap-*.xml` de `public/`

Regras:

- Só entram questões conferidas. Uma página de grupo só existe com 10 questões ou mais. Prova menor existe, mas fica com `noindex`.
- `ferramentas/enderecos.json` guarda os endereços. Prova nova recebe um endereço sozinha; rode `node ferramentas/enderecos.cjs` e inclua o arquivo no commit. Não mude um endereço já publicado sem criar um redirecionamento.
- As páginas de questão vêm de `paginas-questao.cjs`. Passe o objeto de endereços em `gerar({enderecoQuestao})`, chamando aquele gerador antes deste.
- Marca, cores e textos fixos ficam em `seo/` e em `paginas.cjs`.
- `cloudflare/seo.mjs` confere títulos repetidos, links quebrados, canonical, mapa do site e o limite de 20.000 arquivos.
- A etiqueta `google-site-verification` em `index.html` prova ao Google Search Console quem é o dono do site. Não remova, nem depois da verificação. Mantenha `<head>` e `<body>` escritos no arquivo: sem eles o Google recusa a etiqueta, mesmo que o navegador a leia.
