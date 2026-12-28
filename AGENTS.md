# Publicação do Arcos Lab

- O Cloudflare Pages publica a branch migracao-cloudflare. A branch preparacao oferece prévia pública em https://preparacao.arcoslab.pages.dev, sem contas de produção. Não envie segredos, dados pessoais ou questões ainda não liberadas para publicação.
- Para alterar o site, comece na versão atual de migracao-cloudflare. Confira se preparacao tem mudanças pendentes antes de atualizar essa branch. Execute npm test com dependências instaladas ou confira o resultado da compilação no Pages.
- Teste as páginas afetadas na prévia. Promova apenas a revisão testada para migracao-cloudflare por avanço direto, sem forçar e conferindo a revisão anterior. Se a produção mudou, integre as mudanças e teste novamente.
- Confirme /versao.json, a navegação e o comportamento afetado no domínio público. Em caso de falha, use Rollback na publicação anterior do Pages e reverta o commit correspondente no Git antes da próxima publicação.
- Os coletores trabalham em acervo-questoes. Revise fontes, direitos, gabaritos e comentários antes de integrar conteúdo. Não publique a branch inteira.
- A API de contas e a confirmação de e-mail ainda dependem do Netlify em main. Não troque o banco por tabelas vazias. Mantenha o Google Workspace e os demais caminhos do domínio.
- A prova que o aluno escolhe ao entrar mora em prova.js. Leia por window.arcosProva e não guarde uma segunda cópia. A constante provaNaEntrada liga ou desliga essa primeira tela.
- Gere public/ pelo build. Não edite o resultado manualmente. Ao incluir sites, ajuste a lista em publicar.cjs e as rotas testadas em cloudflare/build.cjs.

O redirecionamento HTTPS de www para o domínio principal fica em Rules → Redirect Rules na zona Cloudflare. Preserve os caminhos e os parâmetros. O arquivo _redirects na raiz é a fonte das rotas dos PDFs e não deve ser publicado diretamente no Pages.
