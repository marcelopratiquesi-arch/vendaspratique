# Alunos importados vão sozinhos para o Banco Bruto do CRM

Registrado em 04/12/2026. **Aprovado pelo dono ("pode fazer tudo"). Nada foi feito ainda** (nem código, nem SQL).

## O pedido
O dono importou cerca de 22 mil linhas ou mais na Central de Alunos e quer que elas cheguem ao CRM sem usar o Smart Paste do CRM nem o "Puxar do cadastro" de 50 em 50.

## Decisões do dono (04/12/2026)
1. **Vão para o CRM:** Cancelado, Finalizado, Inativo, Trancado, Suspenso, Bloqueado, Visitante **e quem está sem situação**.
2. **Quando:** sozinho, a cada importação (e uma carga única do que já foi importado).
3. **Voltou a ficar Ativo numa importação nova:** sai do Banco Bruto sozinho; quem já está na carteira de uma recepcionista fica como está.
4. **Não vão:** ATIVO e CLIENTE.
5. **Quem fica de fora:** o dono não respondeu com clareza; assumido "manter como hoje" (sem telefone utilizável, "Não contatar", comprou plano nos últimos 30 dias, já está no CRM em qualquer unidade, está no Resgate). Confirmar em uma frase.

## O que o banco mostrou (consulta do dono, 04/12/2026)
- `crm_compras_de_plano` está instalada (não era essa a falha).
- Estimativa de quem entraria: **cerca de 28 mil** (teto; as regras de exclusão ainda reduzem). SANTA INES 1 perto de 15 mil (quase tudo Visitante); SANTA INES 2 perto de 3.900; FLAVIO perto de 2.200; VISTA ALEGRE 1.600; NEVES 1.450; ELDORADO 1.250; OIAPOQUE 1.200; GUTIERREZ 1.100; PRADO 350; CASTELINHO 200; VENEZA 200.
- Quase ninguém sem CPF; poucos sem telefone.

## Riscos (avisar o dono antes da carga)
- **Sem situação pode ser aluno ativo.** ELDORADO, GUTIERREZ, NEVES, OIAPOQUE, VISTA ALEGRE e parte de VENEZA quase só têm "sem situação". Mostrar na prévia e sugerir importar a lista com Status dessas unidades antes. O dono já decidiu que vão; ele decide de novo vendo o número.
- **Peso e cota:** hoje abrir o CRM de uma recepcionista baixa todos os contatos em aberto da unidade, **inclusive o Banco Bruto** (`listaContatosCrm.js`). Com 15 mil numa unidade fica lento e gasta Egress (o dono quer voltar ao plano grátis). **Fazer o Banco Bruto carregar em partes ANTES da carga.**
- Banco já caiu por Disk IO (26/11): carga em lotes, fora do horário de movimento.

## Ordem sugerida
1. Banco Bruto leve (contar no banco, buscar e paginar no banco). Sem tirar nada do que ele faz hoje. Publicar.
2. SQL em `sql/AAAA-MM-DD-banco-bruto-automatico/` (skill `mexer-no-banco`): cópia de `leads`, **prévia por unidade e situação**, função no banco que faz o envio (não no navegador), desfazer. Testar no pglite.
3. Carga de uma unidade (SANTA INES 2), o dono confere, depois as outras.
4. Ligar no Smart Paste de Alunos (`src/pages/Alunos/ImportarAlunos.jsx`): depois de importar, chama a função e mostra "X foram para o Banco Bruto".
5. Voltou a Ativo: contato sem dona, em Novo, origem de lista, vai para "Arquivado" (nunca apagar).
6. Atualizar CLAUDE.md (regra 10, "Puxar do cadastro").

## Pontos de código
- Regras de hoje: `src/pages/CrmVisitantes/regrasPuxarCadastro.js` (exclusões, tipo pelo status), `telefoneValido.js` (= `crm_telefone_utilizavel` no banco), `telefoneBloqueio.js` (= `nc_chave_telefone`).
- Tipo pelo status: `CLASSIFICACAO_STATUS_TECACE` em `utils.js`. **Falta definir o tipo de "sem situação"** (sugestão: INATIVO; perguntar).
- Contato novo: `origem 'CRM'`, `status 'Novo'`, sem `puxado_por`.

## Andamento
- **Etapa 1 feita no computador em 04/12/2026, publicada.** SQL rodado pelo dono (conferência = 2) e site publicado em 04/12/2026. Falta o dono testar logado.
- Efeito a lembrar nas próximas etapas: o Resgate deixa de esconder aluno que só está parado no Banco Bruto (puxar reaproveita o mesmo contato). Revisar a exclusão "está no Resgate" na etapa 2.

## Decisões novas (04/12/2026, valem sobre as de cima)
- **Sem situação (1-C):** NÃO vai agora. Quem tem situação vai já; "sem situação" só depois que o dono importar a lista com a coluna Status (aí vai pela situação que ganhar). Não precisa definir tipo para "sem situação".
- **Resgate (2-B):** fica de fora só quem uma recepcionista já pegou no Resgate. Quem está apenas listado vai para o Banco Bruto. As outras exclusões continuam.

## Regra do Nutri (04/12/2026, confirmada pelo dono)
- Quem já comprou plano (qualquer data e unidade) NÃO vai para o Banco Bruto. Isto vale na etapa 2 no lugar de "comprou nos últimos 30 dias". Quem só comprou produto ou serviço vai.
- Comprou sem Nutri e está ativo ou sem situação: aba Migração. Cancelado ou inativo: Resgate, não Migração.
- Feito em 04/12/2026: aba Migração e "Puxar do cadastro" (sem SQL). Contatos que já estavam no Banco Bruto não foram mexidos.
