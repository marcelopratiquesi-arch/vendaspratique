// ==========================================
// ABA PERGUNTAS — MANUAL: "como faço...?" (decisão do dono, 14/12/2026; textos aprovados em docs/manual-perguntas.md)
// Não lê dado nenhum: é o passo a passo das telas. Só responde quando a frase PEDE um jeito de fazer
// ("como lanço...", "onde cadastro...", "apaguei sem querer") e um dos itens daqui combina; senão a
// pergunta segue para os dados. Item novo ou tela mudada = atualizar aqui E no docs/manual-perguntas.md.
// ==========================================
import { limpar } from '../motor/texto.js';
import { bloco, item } from '../motor/cartao.js';

const TELA = {
    alunos: { tela: 'alunos', rotulo: 'Abrir os Alunos', precisa: ['006'] },
    importar: { tela: 'alunos', aba: 'importar', rotulo: 'Abrir o Smart Paste', precisa: ['006', '801'] },
    venda: { tela: 'lancamento', rotulo: 'Abrir a Nova Venda', precisa: ['001'] },
    historico: { tela: 'assinaturas', aba: 'registros', rotulo: 'Abrir o Histórico', precisa: ['002'] },
    lixeira: { tela: 'assinaturas', aba: 'lixeira', rotulo: 'Abrir a Lixeira', precisa: ['002', '203'] },
    conferencia: { tela: 'fechamento', aba: 'conferencia', rotulo: 'Abrir a Conferência', precisa: ['004'] },
    comissoes: { tela: 'fechamento', aba: 'comissoes', rotulo: 'Abrir as Comissões', precisa: ['004', '402'] },
    metas: { tela: 'analise', aba: 'visaoGeral', rotulo: 'Abrir nas Metas', precisa: ['003', '302'] },
    relatorios: { tela: 'analise', aba: 'relatorio', rotulo: 'Abrir os Relatórios', precisa: ['003', '303'] },
    crm: { tela: 'crm', rotulo: 'Abrir o CRM', precisa: ['005'] },
    avaliacao: { tela: 'avaliacao', rotulo: 'Abrir a Avaliação', precisa: ['007'] },
    cadastros: { tela: 'cadastros', rotulo: 'Abrir os Cadastros', precisa: ['008'] },
};

const LIDER = 'Fale com o seu líder.';
// A ordem é a prioridade: o caso mais específico vem antes ("apaguei sem querer" antes de "apagar")
// { id, emoji, pergunta (o botão), precisa (permissões), negado, texto, passos | opcoes, depois, cuidado, tela, veja, serve(t) }
export const MANUAL = [
    {
        id: 'restaurar', emoji: '♻️', pergunta: 'Apaguei uma venda sem querer. Como trago de volta?', precisa: ['207'], negado: 'Quem traz a venda de volta é o Mentor ou o Admin. Peça a um deles.',
        texto: 'Calma, nada se perde. Faça assim:', passos: ['Abra Histórico e a aba Lixeira.', 'Ache a venda e toque em Restaurar.'], depois: 'Ela volta com o mesmo número.', tela: 'lixeira', veja: ['apagar', 'corrigir'],
        serve: (t) => /\b(restaur\w*|recuper\w*|desapag\w*|desfa\w+ a exclus\w+)\b|\btra(?:go|zer|z) (?:a venda )?de volta\b|\b(apag\w*|exclu\w*)\b.*\bsem querer\b|\bsem querer\b.*\b(apag\w*|exclu\w*)\b/.test(t),
    },
    {
        id: 'numero', emoji: '🚫', pergunta: 'O aluno pediu para não ligar. O que eu faço?', precisa: [],
        texto: 'Depende do que aconteceu:',
        opcoes: ['Pediu para não receber contato: abra o contato no CRM, toque em Não contatar e escreva o motivo.', 'Número errado: toque em Corrigir número, digite com DDD e toque em Salvar número.'],
        cuidado: 'O "Não contatar" bloqueia na rede toda. Só Líder, Mentor e Admin tiram da lista.', tela: 'crm', veja: ['crm'],
        serve: (t) => /nao contatar|pediu (?:para|pra) nao|nao quer(?:em)? (?:mais )?(?:receber|contato|ligac\w+|mensagem)|\b(?:numero|telefone)\b.*\b(?:errad[oa]|nao existe|nao funciona)\b|\b(?:corrij\w*|corrig\w*|troc\w*|mud\w*|atualiz\w*)\b.*\b(?:numero|telefone)\b/.test(t),
    },
    {
        id: 'apagar', emoji: '🗑️', pergunta: 'Como apago uma venda?', precisa: ['205'], negado: `Seu acesso não apaga venda. ${LIDER}`,
        texto: 'Faça assim:', passos: ['Abra Histórico e ache a venda.', 'Toque na lixeira (Excluir Registro).', 'Escreva o motivo.'], depois: 'Ela sai das comissões e vai para a aba Lixeira. Nada se perde.', tela: 'historico', veja: ['restaurar', 'corrigir'],
        serve: (t) => /\b(apag\w*|exclu\w*|delet\w*|remov\w*)\b/.test(t) && /\b(vendas?|lancamento|lancei|plano|produto|servico)\b/.test(t),
    },
    {
        id: 'cpf', emoji: '🪪', pergunta: 'Como corrijo o CPF de um aluno?', precisa: ['607'], negado: `Seu acesso não muda o cadastro do aluno. ${LIDER}`,
        texto: 'Dá para corrigir sim:', passos: ['Abra Alunos, ache o aluno e toque em Editar.', 'Troque o CPF e salve.', 'Na janela Corrigir o CPF, confira, escreva o motivo e toque em Corrigir CPF e salvar.'],
        depois: 'Vendas, avaliações e CRM vão junto. A comissão não muda.', tela: 'alunos', veja: ['aluno'],
        serve: (t) => /\bcpf\b/.test(t) && /\b(corrig\w*|corrij\w*|errad\w*|errei|troc\w*|mud\w*|alter\w*|consert\w*|edit\w*|arrum\w*)\b/.test(t),
    },
    {
        id: 'incompleto', emoji: '⚠️', pergunta: 'O aluno está com cadastro incompleto. E agora?', precisa: [],
        texto: 'É só completar na hora:', passos: ['Na própria Nova Venda (ou na Avaliação), toque em Completar cadastro.', 'Preencha o que falta: CPF, nome, nascimento, telefone ou e-mail.', 'Salve. O lançamento é liberado.'], tela: 'venda', veja: ['venda'],
        serve: (t) => /\bincomplet\w+/.test(t),
    },
    {
        id: 'faturamento', emoji: '💰', pergunta: 'Como coloco o faturamento na Central de Alunos?', precisa: ['801'], negado: `Seu acesso não importa a planilha do Tecace. ${LIDER}`,
        texto: 'É a planilha do Tecace. Faça assim:',
        passos: ['No Tecace, baixe a planilha de Faturamento (Relatórios → Pagamentos).', 'No sistema, abra Alunos.', 'Toque em Smart Paste.', 'Toque em Escolher o arquivo (ou copie as colunas do Excel e cole na caixa).', 'Toque em Auditar Dados. Se perguntar de qual unidade é o nome da planilha, escolha e continue.', 'Olhe o quadro Ação necessária e resolva o que aparecer na linha.', 'Toque em APLICAR ATUALIZAÇÕES.'],
        depois: 'Os pagamentos ficam guardados e a coluna "Plano (Tecace)" aparece na Central de Alunos.', cuidado: 'Isso não lança venda nem comissão. Importar a mesma planilha duas vezes não repete nada.', tela: 'importar', veja: ['movimento', 'conferir'],
        serve: (t) => !/\b(crm|contatos?|visitantes?|confer\w*|confir[oa])\b/.test(t)
            && (/\b(smart paste|tecace)\b/.test(t) || /\bimport\w*\b/.test(t) || (/\bplanilha\b/.test(t) && /\b(faturamento|alunos?)\b/.test(t)) || (/\bfaturamento\b/.test(t) && /\b(alunos?|central)\b/.test(t))),
    },
    {
        id: 'visitante', emoji: '🙋', pergunta: 'Como cadastro um visitante?', precisa: ['102'], negado: `Seu acesso não cadastra visitante. ${LIDER}`,
        texto: 'É rapidinho:', passos: ['Abra Nova Venda.', 'Toque em Novo Visitante.', 'Digite o nome e o telefone.', 'Confira a mensagem de boas-vindas.', 'Toque em Salvar e enviar no WhatsApp.'],
        depois: 'O WhatsApp abre com as boas-vindas e o visitante entra no CRM, em "Em Contato".', tela: 'venda', veja: ['crm', 'venda'],
        serve: (t) => /\bvisitantes?\b/.test(t) && !/\bpux\w*/.test(t),
    },
    {
        id: 'colaborador', emoji: '👥', pergunta: 'Como cadastro ou desligo um colaborador?', precisa: ['807'], negado: `Seu acesso não mexe na Equipe. ${LIDER}`,
        texto: 'Os dois são na Equipe:',
        opcoes: ['Cadastrar: Cadastros → Equipe → Novo Colaborador. Preencha nome, CPF, telefone, setor, turno e conta Inter.', 'Desligar: na mesma tela, toque em Desligar na pessoa e informe a data e o motivo.'], tela: 'cadastros', veja: ['pagamento'],
        serve: (t) => /\b(colaborador\w*|funcionari\w*|deslig\w*|demit\w*)\b/.test(t)
            || (/\b(cadastr\w*|contrat\w*|inclu\w*|adicion\w*)\b/.test(t) && /\b(professor\w*|recepcionista|consultor\w*|saver|lider|equipe)\b/.test(t)),
    },
    {
        id: 'transferir', emoji: '🔁', pergunta: 'Como transfiro um aluno para a minha unidade?', precisa: ['608'], negado: `Seu acesso não transfere aluno. ${LIDER}`,
        texto: 'Depende se ele comprou:',
        opcoes: ['Se ele comprou: lance a venda. Ele muda sozinho.', 'Sem venda: em Alunos, toque em Editar, depois em Transferir para minha unidade, informe a matrícula e toque em Salvar e Transferir.'], tela: 'alunos', veja: ['venda'],
        serve: (t) => /\btransfer\w*|\btransfir\w*|\balun[oa]\b.*\boutra unidade\b|\bmud\w* de unidade\b/.test(t),
    },
    {
        id: 'pagamento', emoji: '💳', pergunta: 'Como aprovo o pagamento das comissões?', precisa: ['407'], negado: 'Quem aprova o pagamento é o Mentor ou o Admin.',
        texto: 'Faça assim:', passos: ['Abra Fechamento, aba Comissões.', 'Escolha uma unidade e um mês já terminado.', 'Confira se não falta nenhuma venda para conferir.', 'Toque em Aprovar pagamento.'],
        cuidado: 'Depois de aprovado, as vendas ficam travadas. Só o Admin reabre.', tela: 'comissoes', veja: ['conferir'],
        serve: (t) => /\b(aprov\w*)\b.*\b(pagament\w*|comiss\w*)\b|\b(pagament\w*)\b.*\b(aprov\w*|comiss\w*)\b|\bpag\w* (?:a |as )?comiss\w*/.test(t),
    },
    {
        id: 'relatorio', emoji: '📤', pergunta: 'Como envio o relatório de fechamento?', precisa: ['303'], negado: `Seu acesso não abre os Relatórios. ${LIDER}`,
        texto: 'Quem envia é o login da Recepção:', passos: ['Abra Dashboard, aba Relatórios, com o período Hoje.', 'Toque em WhatsApp Fechamento.', 'Toque em Copiar ou Enviar e mande no grupo de vendas.'],
        cuidado: 'Segunda a sexta: manhã 13h30 às 15h, noite 21h30 às 23h. Sábado, domingo e feriado: 12h às 13h.', tela: 'relatorios', veja: ['movimento'],
        serve: (t) => /\brelatorios?\b|\bwhatsapp fechamento\b|\bfechamento (?:do dia|no grupo)\b/.test(t),
    },
    {
        id: 'conferir', emoji: '🧾', pergunta: 'Como confiro as vendas?', precisa: ['405'], negado: `Seu acesso não confere venda. ${LIDER}`,
        texto: 'É no Fechamento:', passos: ['Abra Fechamento, aba Conferência.', 'Confira cada venda e toque em PENDENTE para virar OK.', 'Para várias de uma vez: Conferir as ✓ (as que o Tecace confirmou) ou Conferir Tela.'],
        cuidado: 'Venda com alerta do Tecace é conferida uma por uma, com o motivo. O prazo é toda sexta-feira.', tela: 'conferencia', veja: ['pagamento', 'corrigir'],
        serve: (t) => /\bconfer\w*|\bconfir[oa]\b|\bconferencia\b/.test(t),
    },
    {
        id: 'puxar', emoji: '🧲', pergunta: 'Como puxo contatos no CRM?', precisa: ['005'], negado: `Seu acesso não abre o CRM. ${LIDER}`,
        texto: 'É dentro do seu CRM:', passos: ['No seu CRM, abra Migração. Resgate e Renovação ficam no mesmo CRM (a Renovação está em Mais).', 'Escolha a quantidade e toque em Puxar.', 'Os alunos vão para o seu funil, na coluna Novo.'],
        cuidado: 'O limite é de 300 contatos em atendimento.', tela: 'crm', veja: ['crm'],
        serve: (t) => /\bpux\w*|\bmigracao\b|\bresgate\b|\brenovacao\b|\bpeg\w* (?:mais )?contatos\b/.test(t),
    },
    {
        id: 'avaliacao', emoji: '💪', pergunta: 'Como faço uma avaliação física?', precisa: ['007', '701'], negado: `Seu acesso não faz avaliação. ${LIDER}`,
        texto: 'Faça assim:', passos: ['Abra Avaliação.', 'No cartão do avaliador, toque em Nova Avaliação.', 'Busque o aluno e preencha a anamnese e a bioimpedância (dá para anexar o exame).', 'Toque em Salvar Avaliação Física.'], tela: 'avaliacao', veja: ['incompleto'],
        serve: (t) => /\bavaliac\w*|\bavaliar\b|\bbioimped\w*|\binbody\b/.test(t),
    },
    {
        id: 'crm', emoji: '📞', pergunta: 'Como faço o CRM do dia?', precisa: ['005'], negado: `Seu acesso não abre o CRM. ${LIDER}`,
        texto: 'Todo dia é assim:', passos: ['Abra CRM e clique no seu nome.', 'Comece pela aba Hoje (atrasados, agendados e visitantes).', 'Toque em WhatsApp ou Ligar.', 'Responda "Como foi o contato?".'],
        depois: 'Meta: 150 pessoas diferentes por dia.', tela: 'crm', veja: ['puxar', 'numero'],
        serve: (t) => /\bcrm\b|\bcontatar\b|\bligar (?:para|pra) (?:os )?(?:alunos|visitantes)\b|\bmeta de (?:contatos|pessoas)\b/.test(t),
    },
    {
        id: 'aluno', emoji: '🎓', pergunta: 'Como cadastro um aluno?', precisa: ['607'], negado: `Seu acesso não cadastra aluno. ${LIDER}`,
        texto: 'É rapidinho:', passos: ['Abra Alunos.', 'Busque pelo nome ou CPF antes: ele pode já existir em outra unidade.', 'Toque em Novo Aluno.', 'Preencha CPF, nome completo, data de nascimento, telefone, e-mail e matrícula.', 'Toque em Salvar Cliente.'],
        cuidado: 'CPF, telefone e e-mail não podem repetir. Aluno de fora do Brasil: escolha o país na frente do CPF.', tela: 'alunos', veja: ['venda', 'visitante'],
        serve: (t) => /\b(cadastr\w*|inclu\w*|registr\w*|adicion\w*|coloc\w*|cri\w+|abr\w+)\b.*\balun[oa]s?\b|\balun[oa] nov[oa]\b|\bnov[oa] alun[oa]\b|\bcadastro de alun[oa]\b/.test(t),
    },
    {
        id: 'corrigir', emoji: '✏️', pergunta: 'Como corrijo uma venda errada?', precisa: ['204'], negado: `Seu acesso não corrige venda. ${LIDER}`,
        texto: 'Faça assim:', passos: ['Abra Histórico.', 'Busque pelo nome, CPF ou matrícula.', 'Toque no lápis (Editar Registro).', 'Mude o que está errado e toque em Salvar Alterações.'],
        cuidado: 'Venda de mês com pagamento já aprovado não muda.', tela: 'historico', veja: ['apagar', 'conferir'],
        serve: (t) => /\b(corrig\w*|corrij\w*|errad\w*|errei|edit\w*|alter\w*|mud\w*|troc\w*|arrum\w*|consert\w*)\b/.test(t) && /\b(vendas?|lancamento|lancei|consultor|vendedor|plano)\b/.test(t),
    },
    {
        id: 'metas', emoji: '🎯', pergunta: 'Como preencho as metas do mês?', precisa: ['307'], negado: `Seu acesso só vê as metas, não preenche. ${LIDER}`,
        texto: 'É na tela de Metas:', passos: ['Abra Dashboard, aba Metas da unidade.', 'Preencha todos os campos da Meta Start e toque em Gravar Meta Start.', 'Preencha a Meta Mensal e toque em Gravar Meta Mensal.'],
        cuidado: 'A Mensal tem que ser maior que a Start em Nutri e Personal. Prazo: até o dia 3.', tela: 'metas', veja: ['movimento'],
        serve: (t) => /\bmetas?\b/.test(t) && /\b(preench\w*|coloc\w*|cadastr\w*|lanc\w*|defin\w*|grav\w*|mud\w*|alter\w*|edit\w*|digit\w*|salv\w*|bot[oa]r?|ajust\w*|corrig\w*|corrij\w*|poe|ponho)\b/.test(t),
    },
    {
        id: 'movimento', emoji: '📊', pergunta: 'Como lanço a movimentação do dia?', precisa: ['308'], negado: `Seu acesso só vê a movimentação, não lança. ${LIDER}`,
        texto: 'Faça assim:', passos: ['Abra Dashboard, aba Metas da unidade.', 'No card Movimentação, preencha Ativos, Nutri, Cancelamentos e Faturamento.', 'Toque em Gravar movimentação.'],
        cuidado: 'Cancelamentos, faturamento e Nutri são o total do mês até a data, não só o do dia. Se não teve, digite 0.', tela: 'metas', veja: ['metas', 'faturamento'],
        serve: (t) => /\bmovimentac\w*|\bcancelamentos?\b|\bativos\b/.test(t) || (/\b(lanc\w*|coloc\w*|preench\w*|digit\w*|grav\w*|bot[oa]r?)\b/.test(t) && /\b(faturamento|entradas?)\b/.test(t)),
    },
    {
        id: 'venda', emoji: '🛒', pergunta: 'Como lanço uma venda?', precisa: ['101'], negado: `Seu acesso não lança venda. ${LIDER}`,
        texto: 'É na Nova Venda:', passos: ['Abra Nova Venda e toque em Venda Financeira.', 'Digite o CPF completo do aluno. A busca é só pelo CPF.', 'Se ele não existir, toque em Cadastrar Cliente Rápido.', 'Confira a data da venda.', 'Em cada item escolha categoria, item e consultor.', 'Toque em Confirmar venda.'],
        cuidado: 'Se avisar "plano repetido", escolha o motivo antes de confirmar.', tela: 'venda', veja: ['corrigir', 'aluno'],
        serve: (t) => /\b(lanc\w*|registr\w*|faz\w*|fac\w*|coloc\w*|pass\w+)\b.*\b(vendas?|planos?|produtos?|servicos?|diarias?|whey|energy|reavaliac\w*)\b|\bcomo (?:eu )?(?:vendo|vender)\b|\bnova venda\b/.test(t),
    },
];

const porId = (id) => MANUAL.find(x => x.id === id);
// Na lista de temas, na ordem do docs/manual-perguntas.md (a do MANUAL é a de prioridade para entender a frase)
const NA_LISTA = ['faturamento', 'aluno', 'incompleto', 'visitante', 'venda', 'corrigir', 'apagar', 'restaurar', 'conferir', 'movimento', 'metas', 'relatorio', 'crm', 'puxar', 'numero', 'cpf', 'transferir', 'avaliacao', 'colaborador', 'pagamento'];
export const manualDe = (ctx) => NA_LISTA.map(porId).filter(x => x.precisa.every(c => ctx.pode(c)));

// A frase pede um jeito de fazer? "como foi a venda", "quantos..." e "quem..." pedem número, não passo a passo
const PEDE_JEITO = new RegExp([
    '\\bpasso a passo\\b', '\\bme ensina\\b', '\\bensina\\b', '\\bme explica\\b',
    '\\bcomo\\b(?! (?:foi|foram|esta|estao|estamos|estava|ta|tao|anda|andam|vai|vao|vem|ficou|ficaram|assim)\\b)',
    '\\bonde (?:eu |que eu )?(?:faco|fazer|lanco|lancar|cadastro|cadastrar|coloco|colocar|corrijo|corrigir|apago|apagar|confiro|conferir|puxo|puxar|preencho|preencher|envio|enviar|importo|importar|transfiro|transferir|aprovo|aprovar)\\b',
    '\\bo que (?:eu )?(?:faco|fazer)\\b',
    '\\b(?:quero|preciso|tenho que|tem como|da para|da pra|consigo|posso) (?:\\w+ )?(?:cadastrar|lancar|corrigir|apagar|excluir|restaurar|recuperar|conferir|importar|transferir|desligar|aprovar|puxar|preencher|enviar|mandar|colocar|trocar|mudar|editar|fazer)\\b',
    '^(?:cadastrar|lancar|corrigir|apagar|excluir|restaurar|conferir|importar|transferir|desligar|aprovar|puxar|preencher)\\b',
    '\\berrei\\b', '\\berrad[oa]\\b', '\\bsem querer\\b', '\\bpediu (?:para|pra) nao\\b', '\\bcadastro (?:esta |ta )?incompleto\\b', '\\bincompleto\\b.*\\be agora\\b',
].join('|'));
const PEDE_NUMERO = /^(?:e )?(?:quant[oa]s?|quanto|quem|quais|qual(?! (?:e )?o passo))\b/;
const ehPedidoDeJeito = (t) => !PEDE_NUMERO.test(t) && PEDE_JEITO.test(t);

const NUMEROS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

const podeAbrir = (ctx, nome) => {
    const { precisa, ...tela } = TELA[nome];
    return precisa.every(c => ctx.pode(c)) ? [tela] : [];
};

const responderItem = (x, ctx) => {
    if (!x.precisa.every(c => ctx.pode(c))) return { emoji: '🔒', texto: x.negado, assunto: 'manual', semZap: true };
    const itens = (x.passos || x.opcoes).map((s, i) => item(x.passos ? NUMEROS[i] : '👉', s));
    if (x.depois) itens.push(item('✅', x.depois));
    return {
        emoji: x.emoji, titulo: x.pergunta, texto: x.texto, blocos: [bloco('', '', itens)], assunto: 'manual',
        avisos: x.cuidado ? [x.cuidado] : [], avisosZap: x.cuidado ? [x.cuidado] : [],
        telas: podeAbrir(ctx, x.tela),
        proximas: (x.veja || []).map(porId).filter(y => y.precisa.every(c => ctx.pode(c))).slice(0, 2).map(y => ({ rotulo: y.pergunta, pergunta: y.pergunta })),
    };
};

// "como coloco o faturamento" (ou "o nutri") pode ser duas tarefas: pergunta qual, em vez de chutar
const duvidaEntre = (ctx, texto, pares) => {
    const opcoes = pares.map(([id, rotulo]) => [porId(id), rotulo]).filter(([x]) => x.precisa.every(c => ctx.pode(c)));
    if (opcoes.length < 2) return opcoes.length ? responderItem(opcoes[0][0], ctx) : null;
    return { texto, opcoes: opcoes.map(([x, rotulo]) => ({ rotulo, pergunta: x.pergunta })), duvida: true, assunto: 'manual' };
};

const umaFrase = (frase, ctx) => {
    const t = limpar(frase).replace(/^(?:e|mas|entao) /, '');
    if (!ehPedidoDeJeito(t)) return null;
    const lancar = /\b(lanc\w*|coloc\w*|registr\w*)\b/.test(t);
    if (/\bfaturamento\b/.test(t) && lancar && !/\b(alunos?|central|tecace|planilha|smart|import\w*|movimentac\w*|total|digit\w*)\b/.test(t)) {
        return duvidaEntre(ctx, 'O faturamento vai em dois lugares. Qual você quer?', [['faturamento', 'Importar a planilha do Tecace (Central de Alunos)'], ['movimento', 'Digitar o total na Movimentação']]);
    }
    if (/\bnutri\b/.test(t) && lancar && !/\b(movimentac\w*|total|tecace)\b/.test(t)) {
        return duvidaEntre(ctx, 'É lançar uma venda ou o total do mês?', [['venda', 'Lançar a venda de um Nutri'], ['movimento', 'Digitar o total de Nutri na Movimentação']]);
    }
    const achado = MANUAL.find(x => x.serve(t));
    return achado ? responderItem(achado, ctx) : null;
};

/** null = não é pergunta de "como faço" (ou não tenho esse passo a passo): segue o caminho normal. Senão, uma lista de respostas */
export const responderManual = (pergunta, ctx) => {
    const frases = String(pergunta).split(/\?\s*|\s+e (?=como\b)/i).map(s => s.trim()).filter(Boolean);
    if (frases.length > 1 && frases.length <= 3) {
        const partes = frases.map(f => umaFrase(f, ctx));
        if (partes.every(Boolean)) return partes;
    }
    const uma = umaFrase(pergunta, ctx);
    return uma ? [uma] : null;
};
