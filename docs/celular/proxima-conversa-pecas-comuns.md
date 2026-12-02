# Próxima conversa — ajustes das peças comuns do celular

Texto para colar numa conversa nova:

> Projeto celular, ajustes das peças comuns. Leia `docs/celular/PLANO.md`, `docs/celular/feito-A.md` e `docs/celular/feito-B.md` (e os `feito-C/D/E.md` se precisar). Conserte, mexendo só nas peças comuns:
> 1. `src/components/celular/Janela.jsx`: aberta dentro da área central, ela fica por baixo da barra do topo (título e X somem e o cartão "N pendências" fica por cima). A solução já existe em `src/pages/Lancamentos/celular/camada.jsx` (`CamadaDoApp`: desenha dentro da caixa do app, fora do `<main>`, e NÃO no `<body>`, senão fica por cima do menu). Sugestão: mover essa peça para `src/components/celular/` e usá-la na Janela.
> 2. O cartão "N pendências" (`CartaoPendencias`, container no `App.jsx`) pode tapar o último botão das telas. Resolver na origem (folga no fim do `<main>` ou posição do cartão) e depois tirar as folgas que cada grupo colocou à mão (`pb-14`, `pb-16`, `pb-20` no fim de Lançar venda, Visitante, Histórico e Alunos).
> 3. Conferir se outras janelas em tela cheia dos grupos B, C, D e E têm o mesmo problema da barra do topo (ex.: `FichaAlunoPopup.jsx` do CRM).
> Não precisa pedir autorização: build + lint, commit só dos seus arquivos (há outras conversas na mesma pasta) e push no `main`. No fim, escreva `docs/celular/feito-pecas-comuns.md` e me conte o que mudou.

Se o dono já testou no celular, trazer junto: qual tela, o que apareceu e uma foto.

Dica de teste sem login: bancada temporária com Vite (banco de mentira) + Playwright em 360px/390px; apagar depois. Sempre conferir também em 1280px que o computador não mudou.
