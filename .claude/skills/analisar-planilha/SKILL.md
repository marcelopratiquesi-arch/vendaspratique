---
name: analisar-planilha
description: Segunda opinião do Admin sobre planilhas que entram no sistema de vendas. Hoje faz a conferência do Tecace (planilha "Faturamento" x vendas lançadas, comissão); depois Smart Paste de alunos e do CRM. Use quando o dono mandar uma planilha do Tecace, pedir "analisa a planilha", "confere o Tecace", "segunda opinião" ou mandar o resultado/print da conferência do Fechamento.
---

# Analisar planilha (segunda opinião do Admin)

Decisão do dono (04/12/2026): **só para o Admin, aqui no Claude, sem custo**. Não existe IA dentro do site (a equipe usa só as regras do sistema; dados pessoais não saem). Começa pelo **Tecace**; alunos e CRM vêm depois (seções no fim).

## Regras que nunca mudam
- **Só leitura.** Nunca conferir, editar, excluir venda nem rodar SQL que altera. Quem corrige é o dono, pela tela (Fechamento → Conferência → Tecace). Vendas são intocáveis (regra 12 do CLAUDE.md).
- **Valor ≠ preço:** no sistema `valor` é a COMISSÃO; no Tecace é o preço pago. Nunca comparar os dois.
- **Dados pessoais:** relatórios com CPF ficam FORA do repositório (padrão `C:\Users\Micro\Desktop\SISTEMA DE VENDAS\conferencias-tecace\AAAA-MM\`). No chat, CPF mascarado (`***.123.***-45`), nome pode aparecer (é para o próprio dono). Nada disso vai para GitHub, Telegram ou WhatsApp.
- **Não inventar.** O que não deu para saber vira pergunta.

## Passo a passo: Tecace

1. **Pegar as duas pontas**
   - Planilha do Tecace: o `.xlsx` "Faturamento" (normalmente em `C:\Users\Micro\Downloads\faturamento_*.xlsx`; pegar o mais novo e confirmar com o dono). Precisa cobrir o mês inteiro.
   - Vendas do sistema, de um destes jeitos:
     - **Supabase MCP (só leitura)**, se estiver carregado: `select id, data, unidade, cpf, nome_aluno, produto, quantidade, vendedor, conferiu, conferido_por from vendas where unidade = 'X' and data >= 'AAAA-MM-01' and data < 'mês seguinte'` → salvar como JSON fora do repositório. Catálogo: `select nome, ativo, categoria from catalogo` (JSON para `--catalogo`).
     - **Sem MCP:** pedir ao dono: Fechamento → Conferência → unidade no topo, período = o mês (Escolher um mês), sem outros filtros → botão **Exportar** → me dizer onde salvou (o CSV `Auditoria_Fechamento_*.csv`).
2. **Rodar a análise** (mesmas regras da tela, para comparar com o que ele viu):
   `node .claude/skills/analisar-planilha/analisar-tecace.mjs --tecace "<xlsx>" --vendas "<csv ou json>" --mes AAAA-MM --unidade "SANTA INES 2" [--catalogo "<json>"]`
   Ler o `resumo.txt` gerado (e o `analise.json` se precisar de detalhe).
3. **Conferir a leitura antes de julgar:** quantas linhas vieram, de que dia a que dia, unidade certa. Se a planilha não cobre o mês, parar e avisar.
4. **Ligar os nomes (de → para)** em `tecace-depara.json`: o que tiver certeza, preencher; o que não tiver, perguntar ao dono (ver "Nomes a confirmar"). Rodar de novo depois.
5. **Julgar caso a caso** (é aqui que a skill vale mais que a tela):
   - **Plano diferente:** é troca de verdade ou o mesmo plano com outro nome (SLIM, 2027, MENSALIDADE)? Combinado sem NUTRI: o NUTRI foi pago em outro dia ou com outro CPF?
   - **Data diferente:** o pagamento longe é a mesma compra (lançou atrasado) ou outra compra?
   - **É mensalidade:** confirmar pela parcela (2 a 12) e pelo histórico do aluno na planilha (já pagava antes?).
   - **Não achei:** procurar o aluno pelo nome e pela matrícula na planilha inteira (inclusive outros meses e outras unidades); CPF com dígito trocado; venda de produto pago em dinheiro fora do Tecace?
   - **Pagou e ninguém lançou:** separar **renovação** (aluno já pagava o mesmo item antes: o script marca "PODE SER RENOVAÇÃO") de venda nova esquecida. Renovação automática não é venda de ninguém.
   - **Cortesia (R$ 0 / SEM COBRANÇA):** só apontar; quem decide se gera comissão é o dono.
   - **Confirmadas:** olhar por amostra (5 a 10) se não há erro de regra.
6. **Comparar com a tela:** se o dono mandou print/placar da tela, dizer onde a tela e a análise concordam e onde divergem (e por quê).
7. **Relatório para o dono** (português simples, resultado primeiro):
   - Placar: vendas do mês, confirmadas (%), problemas por grupo, pagou sem venda.
   - Tabela por grupo: aluno, o que foi lançado, o que o Tecace mostra, **o que fazer na tela** (ex.: "Trocar para FIT PATRÃO", "Corrigir data para 01/11", "Excluir: é mensalidade") e o nível de certeza (certo / provável / conferir).
   - O que eu não consegui saber.
8. **Aprendizado (decisão do dono):** todo erro que se repete (3 vezes ou mais, ou em 2 meses diferentes) vai para `aprendizados.md` e é mostrado ao dono **um por vez**, explicado em detalhe (o que acontece, exemplo real, por que se repete, o que a regra no sistema faria, risco, recomendação) com a pergunta "vira regra no sistema?". Só vira código depois do "pode fazer" (e publicar só quando ele mandar).

## Nomes a confirmar com o dono (Tecace → catálogo)
Ver `tecace-depara.json`. Dúvidas abertas em 04/12/2026: **SSP SLIN 2027**, **# PROMO | CAMPANHA 1200**, **3º IDADE SLIM 2027**, **MENSALIDADE PREFEITURA 2027**, **MENSALIDADE PLUS PATRÃO 2027**, **DIÁRIA SLIM**, **MED + NUTRI** (pela regra 24 pode ser "Só Nutri adicional"), **INSTITUTO**, **CLASS TESTE**, **RETENTION** (é vendido no sistema: NÃO ignorar), créditos do PERSONAL CLASS (8/12/20/30). Perguntas gerais: o Tecace reinicia na parcela 1 ao renovar? Cortesia gera comissão?

## Próximas planilhas (ainda não montadas)
- **Smart Paste de alunos** (menu Alunos; regras em `src/pages/CadastroGeral/importacaoAlunos.js` e regra 11 do CLAUDE.md): duplicados, homônimos, aluno de outra unidade, telefone/e-mail de preenchimento, CPF sem o zero.
- **Smart Paste do CRM** (Base; regra 10): já é aluno, Não contatar, número errado, já comprou plano, Wellhub.
Montar cada uma só quando o dono pedir, seguindo o mesmo modelo: script com as regras do próprio sistema + julgamento + aprendizado.
