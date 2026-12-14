# Aba Perguntas: modelo para o Pratique Vendas

Escrito em 14/12/2026, a pedido do dono, a partir da aba Perguntas que já funciona no sistema Gestão Prática (Cofre Master > Loja & Eventos > Perguntas).

**Objetivo:** o Pratique Vendas ter a mesma aba, na mesma linha, e mais inteligente.

**Para quem for construir:** nada disto existe ainda no Pratique Vendas. Leia o CLAUDE.md, mostre o plano em português simples e espere o "pode fazer" (regra 3).

**Como ler:**

| Parte | O que é | Peso |
|---|---|---|
| 1 | O que o dono pediu e decidiu | Seguir |
| 2 | O que a aba faz hoje no Gestão Prática | Copiar o comportamento |
| 3 | Erros já encontrados e limites | Não repetir |
| 4 | Como adaptar para vendas | Seguir, conferindo no código |
| 5 | Como ficar mais inteligente | Ideias 1 a 17 aprovadas |
| 6 | Decisões do dono para vendas (14/12/2026) | Seguir |
| 7 | Ordem de construção e o que é "pronto" | Proposta, entra no plano |
| 8 | IA paga como reserva | Desligada. O dono ainda vai decidir |

> Este repositório é público. Nunca escrever aqui, na prova ou nos testes: nome de aluno ou de funcionário, CPF, telefone ou valor real.

---

## 1. O que o dono pediu e decidiu

### Os pedidos dele

1. **Um "chatzinho" dentro do sistema:** uma aba onde ele pergunta e o sistema responde. Exemplos dele: "quantos workshops tem?", "quem foi o professor do dia 12/5?", "quanto gastou no workshop tal?", "quanto o professor fulano ganha?", "tá faltando alguma notinha?".
2. **Responder tudo sobre o sistema**, não só um assunto.
3. **Aprender com os erros** e ficar inteligente a partir das perguntas que as pessoas forem fazendo.
4. **Servir de ajuda:** "como eu cadastro um professor?" responde com o passo a passo.
5. **Lembrar da conversa:** perguntar "quanto gastou no Power Core?" e depois só "e em SC?".
6. **Fazer uma prova de 50 perguntas** a cada melhoria, para não desaprender.
7. Para o sistema de vendas: **seguir a mesma linha e ser ainda mais inteligente.**

### As decisões dele

| Assunto | Decisão no Gestão Prática | No Pratique Vendas |
|---|---|---|
| Inteligência artificial paga | **Não. Custo zero.** "Eu não quero ter que pagar nada." Ele usaria IA se fosse de graça. | Manter. A IA como reserva está na parte 8 e fica desligada até ele autorizar. |
| Quem usa primeiro | Só ele (Admin) | **Todos**, cada um dentro da sua permissão (parte 6) |
| Quem ensina | Só o Admin, e só vale depois que ele salva | Manter |
| Dado sensível | Quem não pode ver na tela não pode ver pela pergunta. O banco bloqueia, não só a tela. | Manter |
| Por onde começar | Caderno, botões "ajudou / não ajudou", Ensinar e dicionário | Manter |

### O jeito dele de perguntar

Ele dita por voz. A pergunta chega com palavra trocada, sem acento, sem pontuação e com nome escrito de outro jeito. A aba **interpreta e segue, sem corrigir a pessoa**. A resposta vem em português simples, com o resultado primeiro.

---

## 2. O que a aba faz hoje no Gestão Prática

### 2.1 A ideia central

**Não é inteligência artificial.** O programa reconhece palavras-chave, monta os filtros e **faz a conta com os dados do próprio sistema**. Por isso não inventa número, não custa nada e nenhum dado sai do sistema.

Caminho de cada pergunta:

1. Limpa o texto (tira acento, deixa minúsculo, separa as palavras).
2. Troca os apelidos do dicionário pelo nome certo.
3. Procura se o Admin já **ensinou** essa pergunta.
4. Se não, procura no **manual** ("como eu faço...").
5. Se não, responde com os **dados**.
6. Se ainda não entendeu, diz que não entendeu, mostra exemplos e guarda a pergunta para ensinar.

### 2.2 O que ela entende

- **Datas:** "12/07", "12/07/2026", "20 de setembro", "primeiro de maio", "em dezembro", "2025", "este ano", "ano passado", "este mês", "mês passado".
- **Nomes com erro:** aceita uma letra trocada, sobrando ou faltando em palavra de 5 letras ou mais. Há também uma lista fixa de trocas do ditado.
- **Assuntos, com várias palavras para cada um:** gasto, receita, lucro, quanto a pessoa ganhou, ranking (maior, menor, mais caro, prejuízo), quantidade, quem, quando, lista, pendência, nota faltando.
- **Filtros juntos:** produto + estado + ano + pessoa na mesma pergunta.

### 2.3 Como ela responde

- A resposta direta vem em negrito. O detalhe vem em linhas embaixo: 12 por vez, com "Ver mais".
- **"Considerei: ..."** mostra o que ela entendeu (ano, estado, pessoa), para a pessoa conferir.
- Etiquetas pequenas dizem de onde veio: do manual, ensinada pelo Admin, ou continuação da conversa.
- **Avisa quando o número está incompleto.** Ex.: "Pode faltar algum: 19 estão sem professor cadastrado."
- **Nome que não existe = "não achei".** Nunca responde com o total de todo mundo.
- A tela vazia mostra perguntas de exemplo que funcionam com um toque.

### 2.4 Caderno de perguntas

Cada pergunta fica guardada com: texto, começo da resposta (até 500 letras), se entendeu, voto, o que a pessoa esperava, se já foi resolvida, quem perguntou e quando. A tela mostra as últimas 100. A resposta aparece na hora, sem esperar a gravação. Se a gravação falhar, a resposta continua na tela.

### 2.5 "Ajudou" e "Não ajudou"

Ficam embaixo de cada resposta. No "Não ajudou" abre o campo "O que você esperava de resposta?". A pergunta vai para a fila do Ensinar.

### 2.6 Tela Ensinar

Só o Admin. Um número amarelo no botão mostra quantas perguntas esperam.

- **Fila:** entram as que ela não entendeu e as marcadas "não ajudou". As repetidas se juntam ("perguntada 4 vezes"). Sai da fila sozinha a que ela passou a entender. A marcada "não ajudou" só sai quando o Admin resolve.
- **Dois jeitos de ensinar:**
  - **"Igual a outra pergunta"** (o principal, para números): "como tá o caixa?" passa a valer como "quanto sobrou de lucro em 2026?". A conta é refeita toda vez. Antes de salvar, mostra a resposta de hoje. Se ela também não entende a outra pergunta, não deixa salvar.
  - **"Resposta escrita"** (só para regras e explicações). A tela avisa para não usar com valores, porque o texto não muda sozinho.
- **Pergunta ensinada vale** com outra ordem de palavras, sem acento, sem pontuação e com palavrinhas a mais. **Não vale** para outra data, outra unidade ou outra pessoa.
- Dá para editar, apagar e "deixar de lado".

### 2.7 Dicionário

"Quando eu falar X, entenda como Y." Troca só a palavra inteira, nunca um pedaço. Tudo é trocado de uma vez, para um apelido não mexer no resultado do outro.

### 2.8 Manual do sistema

Pouco mais de 40 assuntos com passo a passo escrito à mão. Cada um é achado por **ação** (cadastrar, excluir, mudar) + **tema** (professor, unidade). Os nomes entre aspas são iguais aos da tela. Sem o assunto, ela diz "Ainda não tenho esse passo a passo", lista os que tem e guarda a pergunta na fila.

### 2.9 Memória da conversa

- O que a pergunta nova não diz vem da anterior. O que ela diz troca.
- Ex.: "Quanto gastou no Power Core?" → "E em SC?" → "E quem foi o professor?".
- Funciona no manual: "Como cadastro um professor?" → "e um líder?".
- "E no total?" limpa os filtros. Pergunta completa começa assunto novo.
- No caderno, a continuação fica ligada à pergunta de antes, para o Admin entender o que falhou.

### 2.10 Prova

50 perguntas com resposta conhecida, sobre **dados inventados**. Roda em dois lugares:

- **Antes de publicar**, nos testes.
- **Na tela Ensinar.** Se uma palavra nova no dicionário vai estragar respostas certas, avisa **antes de salvar**, com a quantidade e um exemplo.

**Regra fixa:** todo erro corrigido vira mais uma pergunta na prova.

### 2.11 Onde está o código

Repositório `GestaoPratique`, ramo `main`. Nesta máquina a pasta `C:\Users\Micro\Documents\GitHub\GestaoPratique` pode estar num ramo antigo, então ler pela versão publicada:
`git -C "C:\Users\Micro\Documents\GitHub\GestaoPratique" show origin/main:src/utils/ensinoPerguntas.js`

| Arquivo | O que faz | Aproveita? |
|---|---|---|
| `src/utils/textoPerguntas.js` | Limpa o texto | Igual |
| `src/utils/ensinoPerguntas.js` | Dicionário, ensinadas, fila e a ordem ensino → manual → dados | Quase igual |
| `src/utils/manualSistema.js` | Manual e a busca nele | A busca sim, os textos não |
| `src/utils/perguntasEventos.js` | Entende a pergunta e faz as contas de workshops | Datas, nomes e memória sim; as contas não |
| `src/utils/provaPerguntas.js` | A prova | A estrutura sim, as perguntas não |
| `src/services/perguntasService.js` | Grava no banco (Firebase) | Refazer para o Supabase |
| `src/app/Workshops/PerguntasEventos.jsx` e `EnsinarPerguntas.jsx` | As telas | O comportamento sim, o visual é o daqui (regra 7) |
| `tests/unit/` (`ensinoPerguntas`, `manualEProva`, `perguntasEventos`) | Testes | Servem de guia |

---

## 3. Erros já encontrados e limites

### Erros que já aconteceram (colocar na prova desde o primeiro dia)

| O que aconteceu | Como deve ser |
|---|---|
| "Este ano" e "ano passado" eram ignorados e ela somava tudo | Toda data relativa vira filtro |
| Nome que não existe trazia a soma de tudo | "Não achei", e vai para a fila |
| Valor de uma dupla entrava inteiro para uma pessoa só | Sem a divisão, fica fora da soma e a resposta avisa |
| Faltava dado e o total parecia completo | Dizer o que ficou de fora |
| Pergunta que ela já entendia continuava na fila | Refazer a pergunta antes de mostrar a fila |
| "Como foi o Power Dance?" abria o manual | "Como foi" pede resultado; "como eu faço" pede passo a passo |
| "É verdade que..." era lido como "E ..." | Conferir o acento antes de limpar o texto |

### Limites de hoje (a parte 5 ataca cada um)

- Não entende "ele" e "ela".
- Ensinar vale para aquela pergunta, não para as parecidas.
- Só responde com dados de workshops. O resto é manual ou texto ensinado.
- Uma pergunta por vez.
- O manual fica velho se um botão mudar de nome.

---

## 4. Como adaptar para o Pratique Vendas

### 4.1 Regras da casa que mudam a resposta

Aqui está o maior risco: o número sair certo na conta e errado no sentido.

| Palavra na pergunta | O que responder | Regra |
|---|---|---|
| "quanto vendeu" | **Quantidade e comissão, as duas, com o nome.** Nunca dizer "faturou". | 5 |
| "faturamento", "quanto entrou" | Só o `movimento_diario`. É digitado e **acumulado no mês**: não somar os dias. Sempre dizer "até o dia X". | 5 e 16 |
| "quanto vai receber de comissão" | Separar vendida, **conferida** e paga. O Fechamento só soma venda conferida. | 12 e 17 |
| "planos" | Nutri é adicional, não plano. Usar `contarPlanosDoCard`. | 14 |
| "Nutri do mês" | No mês fechado, usar o consolidado com o Tecace. Em dia ou semana, só as vendas. | 25 |
| "doses", "meta de produtos" | Na meta contam até 10 doses únicas por unidade no mês. Mostrar as que contam e as vendidas. | 15 |
| "reavaliação" | É serviço, nunca plano. | 12 |
| "bateu a meta" | Dizer qual: Start ou Mensal, e de qual item. | 16 |
| "atrasado" | Conferência vence na sexta. | 17 |
| "não achei no Tecace" | Nunca parar no "não achei": dar o motivo e o caminho. | 35 |

**Regra principal: não refazer conta.** A resposta tem que ser igual ao número da tela. Chamar as funções que já existem:

- `getCategoriaItem`, `decomporPlano`, `contarPlanosDoCard` (`AnaliseVendas/utils.js`)
- `aplicarLimiteDoses` (`limiteDoses.js`), `consolidarNutri` (`nutriTecace.js`)
- `derivarMovimento`, `entradasPorDia` (`movimentoDiario.js`)
- `vendaAtrasada` (`cobrancaAuditoria.js`), `usePendencias` (`pendencias.js`)
- `conferirVendas` (`HistoricoVendas/tecace/conferenciaTecace.js`)

### 4.2 Quem vê o quê

- **Unidade:** vale o seletor do topo (regra 6). Se ele está em uma unidade e a pergunta cita outra, explicar que precisa trocar o topo. Nunca misturar.
- **Mentor:** só as unidades dele (regra 13). **Líder e Recepção:** só a própria.
- **Permissão:** criar número novo no catálogo (regra 20) e usar `podeFazer`. Em 14/12/2026, `014` era o próximo livre no menu; conferir antes.
- **Cada assunto obedece à permissão da tela dele.** Quem não abre o Fechamento não recebe comissão da equipe pela pergunta.
- **O banco garante.** Ler com o login da pessoa, pelas mesmas regras de acesso. Nunca criar função que devolve mais do que ela veria na tela.
- **CPF, telefone, e-mail e dados de banco não aparecem em resposta.** Pergunta sobre aluno leva à ficha dele.
- **Só leitura.** A aba nunca lança, edita, confere ou apaga nada. No máximo abre a tela certa.

### 4.3 Banco (Supabase)

Duas tabelas novas, com SQL na pasta padrão (`1` criar, `9_desfazer`), para o dono rodar:

- **`perguntas_feitas`**: pergunta, resposta (até 500 letras), respondida, voto, esperado, resolvida, quem, unidade, criado em.
- **`perguntas_ensino`**: tipo (apelido ou resposta), de, para, pergunta, modo (igual ou texto), valor, quem, criado em.

Cuidados:

- **RLS ligado desde a criação.** Cada pessoa grava a própria pergunta e vota nela. Só o Admin lê o caderno inteiro, ensina e apaga. Todos leem o que foi ensinado.
- **Resposta escrita ensinada aparece para todos.** A tela Ensinar avisa isso antes de salvar, e o Admin pode marcar "só gestão" ou "só Admin".
- **Caderno de 12 meses:** pergunta mais antiga é apagada. O que foi ensinado fica.
- **Esconder antes de gravar** o que parecer CPF, telefone ou e-mail na pergunta e na resposta.
- **Sem o SQL rodado, a aba responde** e avisa que não está guardando.
- **Banco leve:** usar primeiro o que o App já carregou. O App só tem as vendas dos **últimos 90 dias**. Pergunta mais antiga busca no banco só o período pedido, de 1.000 em 1.000. Se não der para buscar, dizer. Nunca responder com o pedaço como se fosse tudo.
- Não ligar tempo real nessas tabelas.

### 4.4 Assuntos (todos entram; a coluna é só a ordem de construção)

| Ordem | Assunto | Exemplos para a prova |
|---|---|---|
| 1 | Vendas | "quantos planos vendeu hoje?", "quem vendeu mais este mês?", "quanto a fulana vendeu ontem?", "quantos Whey saíram na semana?", "qual plano vende mais?" |
| 1 | Metas | "quanto falta para a meta de Plus?", "como está a meta de Nutri?", "vou bater a meta?" |
| 1 | Movimento | "quantos cancelamentos este mês?", "quantos ativos tem?", "já lançou o faturamento de hoje?" |
| 2 | Comissão e conferência | "quanto a fulana tem de comissão?", "tem venda sem conferir?", "qual a mais antiga?" |
| 2 | Pendências | "o que está faltando hoje?", "a recepção mandou o relatório?" |
| 3 | CRM | "quantas ligações fizeram hoje?", "quem não começou o CRM?", "quantos visitantes estão atrasados?" |
| 3 | Tecace | "tem pago no Tecace sem venda?", "quem renova este mês?" |
| 3 | Equipe e avaliações | "quem é da recepção à noite?", "quantas avaliações este mês?" |
| Todas | Manual | "como lanço uma venda?", "como corrijo um CPF?", "como confiro o Tecace?", "como puxo contato no CRM?" |

Para o manual, escrever o passo a passo **abrindo a tela de verdade**, com o nome do botão igual ao que aparece.

### 4.5 Visual e idioma

- Padrão daqui: azul como principal, topo compacto, modo escuro, versão de celular, `avisar()` em vez de `alert()`.
- Textos de tela nos 3 idiomas. **As perguntas são entendidas em português.** Se outra língua for pedida, é outra etapa.

### 4.6 Como organizar o código

Separar o **motor** (entender o texto, memória, ensino, prova) dos **assuntos**. Cada assunto é uma ficha à parte: palavras que o acionam, permissão que exige, dados de que precisa, como responde e as perguntas dele na prova. Assunto novo = ficha nova, sem mexer no motor.

O motor e as contas precisam rodar fora da tela, para a prova funcionar com `node scripts/teste-perguntas.mjs`, como os outros testes.

---

## 5. Como ficar mais inteligente, sem custo

O dono aprovou as ideias de 1 a 17 em 14/12/2026. Na **primeira versão** entram 1, 2, 3, 5, 9 e 17, que evitam resposta errada. As outras entram nas etapas seguintes. A 18 não foi pedida.

### Entender melhor

1. **"Você quis dizer...?"** Quando não entende, mostra as 3 perguntas mais parecidas que sabe responder. Um toque responde e já sugere ao Admin guardar a ligação.
2. **Perguntar quando tem dúvida.** Duas pessoas com o mesmo nome: mostra os nomes em botões, em vez de escolher sozinha.
3. **Ensinar com lacuna.** Ensina uma vez "como foi a [pessoa] em [mês]?" e vale para qualquer pessoa e mês. Resolve o maior limite de hoje.
4. **Entender "ele", "ela", "dela", "lá".** Usa a última pessoa ou unidade da conversa. Se houver duas, pergunta.
5. **Mais períodos:** "ontem", "sábado passado", "esta semana", "últimos 7 dias", "do dia 1 ao 10", "mesmo período do mês passado".
6. **Duas perguntas numa frase:** "quantos Plus e quantos Fit?" responde as duas.

### Responder melhor

7. **Comparar:** "vendi mais que no mês passado?", "qual unidade está na frente?". Comparar sempre com o mesmo número de dias.
8. **Mostrar o porquê:** "por que caiu?" responde com a diferença por item, pessoa e dia. Mostra onde mudou, sem inventar a causa.
9. **"Como cheguei nesse número":** um botão abre as vendas somadas e a regra usada.
10. **"Abrir na tela":** leva ao Histórico, Dashboard ou Pendências já com os filtros.
11. **Próximas perguntas em botões:** depois de "quanto vendeu hoje?", oferece "quem vendeu mais?" e "e ontem?".
12. **Previsão com a conta aberta:** "no ritmo de hoje, fecha o mês com 42 de 50". Sempre escrito como estimativa.
13. **Copiar a resposta** num formato pronto para o WhatsApp. Só copia, nunca envia.

### Aprender melhor

14. **Sugestão de apelido:** se uma palavra desconhecida aparece várias vezes e parece um nome do sistema, oferece ao Admin "ligar as duas?". Só vale depois do sim.
15. **Resumo do aprendizado:** perguntas no mês, quantas entendeu, o que mais perguntam e quais assuntos faltam. Ajuda a decidir o próximo assunto com dado real.
16. **Prova por assunto**, com nota separada ("Vendas 20 de 20, Metas 11 de 12"). A nota nunca pode cair para publicar.
17. **Conferência com a tela:** um teste compara a resposta com o número do Dashboard, nos mesmos dados. Diferente = não publica.
18. **Perguntas favoritas:** fixar as do dia a dia e ver todas respondidas ao abrir a aba.

### O que não fazer

- Aprender sozinha, sem o Admin aprovar. Ela aprenderia o erro também.
- Chutar. "Não entendi" é melhor que número errado.
- Ligar IA paga sem autorização escrita do dono (parte 8).

---

## 6. Decisões do dono para vendas (14/12/2026)

| Nº | Assunto | Decisão |
|---|---|---|
| 1 | Quem usa | **Todos, desde o começo**, cada um dentro da sua permissão: Admin, Mentor, Líder e Recepção. |
| 2 | Onde fica | **Botão grande no menu lateral, embaixo de Acessos**, com nome e um símbolo bonito. Mais um **atalho na barra do topo, ao lado do sino de comunicados**, um pouco maior que os outros ícones. |
| 3 | Assuntos | **Todos.** Tudo que tem informação no sistema vira conversa. |
| 4 | Ideias da parte 5 | **1 a 17.** Na primeira versão: 1, 2, 3, 5, 9 e 17. |
| 5 | Microfone | **Os dois:** o do teclado e um botão próprio. Ele aceita que a voz passe pelo serviço do navegador. |
| 6 | Tempo do caderno | **12 meses.** O que foi ensinado fica. |

Detalhes para quem constrói:

- **Nem todos veem Acessos** (permissão `013`, padrão Admin e Mentor). Para Líder e Recepção, o botão fica no fim do menu, no mesmo lugar visual.
- **O número novo no catálogo de permissões** sai ligado para os 4 níveis, e o Admin pode desligar por nível ou por pessoa. O Ensinar é só do Admin.
- **Recomendação:** abrir como janela por cima da tela atual, para a pessoa não perder o que estava fazendo. Confirmar no plano.
- **Microfone próprio:** o texto falado cai no campo para a pessoa conferir antes de enviar. Onde o navegador não tiver o recurso, o botão não aparece.

---

## 7. Ordem de construção

Todos os assuntos entram. A divisão em etapas serve para testar cada conta antes de liberar.

1. **Etapa 1:** motor, caderno, "ajudou / não ajudou", Ensinar, dicionário, prova, os dois botões, o microfone e as ideias 1, 2, 3, 5, 9 e 17. Assuntos: Vendas, Metas e Movimento.
2. **Etapa 2:** manual do sistema inteiro e memória da conversa, com as ideias 4, 6, 10 e 11.
3. **Etapa 3:** Comissão, Conferência e Pendências, com as ideias 7, 8, 12 e 13.
4. **Etapa 4:** CRM, Tecace, Equipe e Avaliações, com as ideias 14, 15 e 16.

Enquanto um assunto não chega, a aba diz "ainda não sei responder sobre isso" e guarda a pergunta. Nunca chuta.

### Uma etapa só está pronta quando

- [ ] A prova passa inteira, com pelo menos 50 perguntas a partir da etapa 2, e as anteriores continuam certas.
- [ ] As respostas batem com a tela em hoje, mês atual e mês passado.
- [ ] Nome que não existe responde "não achei".
- [ ] A mesma pergunta foi testada com os 4 níveis. Líder, Mentor e Recepção não veem nada além das telas deles, testado no banco e não só na tela.
- [ ] Nenhuma resposta nem o caderno mostram CPF, telefone ou e-mail.
- [ ] Vendas, comissões e conferências não mudaram: a aba só lê.
- [ ] `npm run build` e `npm run lint` sem erro novo, e testado no computador e no celular.
- [ ] O dono recebeu o que mudou, o que não foi testado e o que ficou pendente.

---

## 8. IA paga como reserva (desligada)

O dono perguntou o custo em 14/12/2026 e **ainda não autorizou**. Não criar conta, não instalar e não ligar. Só deixar no motor um ponto único de "não entendi", onde ela poderia entrar depois.

Se um dia ele autorizar:

- **Entra só quando o sistema não entendeu**, depois do ensino, do manual e dos dados.
- **A IA não responde nem faz conta.** Ela reescreve a pergunta num formato que o sistema conhece. Quem calcula é o sistema, com a permissão da pessoa.
- **Vai para fora só o texto da pergunta**, com os nomes conhecidos trocados por etiquetas, mais a lista de assuntos. Nunca vão vendas, alunos, CPF ou telefone.
- **A chave fica no servidor** (pasta `api/`), nunca na tela. Só aceita quem está logado, com limite por pessoa.
- **Teto de gasto por mês.** Chegou no teto, a aba volta ao "não entendi".
- **O acerto vira sugestão no Ensinar.** O Admin aprova e a próxima pergunta igual sai de graça.
- O modelo é escolhido pela prova: o mais barato que passar.

### Custo estimado

Conta: cerca de 4.000 tokens de entrada e 400 de saída por pergunta (token = pedaço de palavra). Preços de tabela da Anthropic, consultados em cópia de 03/11/2026. Conferir antes de contratar.

| Modelo | Preço por milhão (entrada / saída) | 1.000 perguntas que chegam na IA |
|---|---|---|
| Haiku 5.5 | US$ 0,10 / US$ 0,50 | US$ 0,60 |
| Sonnet 5.5 | US$ 2,00 / US$ 10,00 | US$ 12 |
| Opus 5.5 | US$ 4,00 / US$ 20,00 | US$ 24 |
