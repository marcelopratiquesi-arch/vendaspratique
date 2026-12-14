// ASSUNTO: PENDÊNCIAS — o que está faltando AGORA em cada unidade. A conta é a mesma da aba Pendências
// (montarPendencias): conferência atrasada, movimentação do dia, metas do mês, relatório da recepção e importação
// do Faturamento. Se uma leitura falhar, avisa e nunca diz que está "em dia" naquilo.
import { plural } from '../motor/texto.js';
import { ddmm, iso } from '../motor/periodos.js';
import { bloco, item } from '../motor/cartao.js';
import { montarPendencias, textoMetaCard, textoImportacao, textoRelatorioTurno, textoUltimoLancamento } from '../../Pendencias/pendencias.js';
import { mesmaUnidade, nomeUnidade } from './comum.js';
import { DAS_PENDENCIAS } from './palavras.js';

// [chave, nome, o que precisa ter sido lido, a pergunta pede só ele?, linha da unidade (null = em dia)]
const TIPOS = [
    ['conferencia', '🧾 Conferência', 'vendas', /\bconfer\w+/, (u) => (u.conferencia?.atrasado ? `${plural(u.conferencia.qtd, 'venda', 'vendas')} sem conferir desde a semana de ${ddmm(u.conferencia.atrasadas[0].inicio)}` : null)],
    ['movimento', '📊 Movimentação', 'movimento', /\b(movimenta\w*|movimento|lanc\w+)/, (u, agora) => {
        const d = u.movimentoDia?.[0];
        return d ? `falta ${d.falta.join(', ')}${d.semLancamento ? ` (último lançamento: ${textoUltimoLancamento(u.ultimoLancamento, agora)})` : ''}` : null;
    }],
    ['metas', '🎯 Metas do mês', 'metas', /\bmetas?\b/, (u) => (u.metas ? [u.metas.start && `Start ${textoMetaCard(u.metas.start)}`, u.metas.mensal && `Mensal ${textoMetaCard(u.metas.mensal)}`].filter(Boolean).join(' · ') : null)],
    ['relatorio', '📤 Relatório da recepção', 'envios', /\b(relatorios?|mand\w+|envi\w+)\b/, (u) => (u.relatorio?.length ? u.relatorio.map(textoRelatorioTurno).join(' · ') : null)],
    ['importacao', '📥 Importação do Faturamento', 'importacao', /\b(import(a|e|ou|ar)\w*|tecace|planilha)\b/, (u) => (u.importacao ? textoImportacao(u.importacao) : null)],
];

export const ASSUNTO_PENDENCIAS = {
    id: 'pendencias',
    nome: 'Pendências',
    permitido: (ctx) => ctx.pode('010') || ctx.pode('902'),
    telaDaPermissao: 'Pendências',
    palavras: DAS_PENDENCIAS,
    semCategoria: true,
    aceitaSetor: (s) => s.chave === 'RECEPCAO' || s.chave === 'LIDER',
    semItem: 'As Pendências não separam',
    prefixo: () => 'pendências',
    serve: (p) => (p.tem(/\b(pendenc\w+|pendentes?|atrasad\w+|atraso|cobranc\w+|relatorios?|import(a|e|ou|ar)\w*)\b/) && !p.tem(/\b(planos?|produtos?|servicos?)\b/))
        || (p.tem(/\b(o que|que) (esta |ta )?(falt\w+|devendo)\b/) && !p.tem(/\b(metas?\b|bater|vend\w+|para)\b/))
        || (p.tem(/\bpreench\w+/) && p.tem(/\bmetas?\b/)),
    modelos: ['o que está faltando hoje?', 'qual unidade está atrasada?', 'a recepção mandou o relatório?', 'quem não importou o faturamento?', 'as metas do mês estão preenchidas?'],
    grupo: { emoji: '⏰', nome: 'Pendências' },
    exemplos: (ctx) => [
        ['⏰', 'O que está faltando hoje?'],
        ['📤', ctx.unidadeTopo ? 'A recepção mandou o relatório?' : 'Quais unidades não mandaram o relatório?'],
    ],

    responder: async (p, ctx, escopo) => {
        const hoje = iso(ctx.agora);
        if (escopo.periodoDito && !(escopo.periodo.fim >= hoje && escopo.periodo.inicio >= `${hoje.slice(0, 7)}-01`)) {
            // "ontem" do relatório: a lista já mostra ontem e hoje
            if (!p.tem(/\brelatorios?\b/)) return { texto: 'As Pendências mostram só o que está faltando agora. Pergunte sem a data.' };
        }
        const { unidades, onde } = escopo;
        const dados = await ctx.ler.pendencias();
        const lista = montarPendencias(dados, unidades.map(nomeUnidade), ctx.agora, ctx.equipe);
        const pedidos = TIPOS.filter(([, , , r]) => p.tem(r));
        const tipos = pedidos.length ? pedidos : TIPOS;
        const lido = (campo) => (campo === 'movimento' ? !!dados.movimento : dados[campo] !== null && dados[campo] !== undefined);
        const semLer = tipos.filter(([, , campo]) => !lido(campo));
        const olhar = tipos.filter(([, , campo]) => lido(campo));
        if (!olhar.length) return { texto: 'Não consegui ler esses dados agora, então não vou dizer que está em dia. Tente de novo em instantes.', falhou: true };

        const porUnidade = unidades.map(u => {
            const x = lista.find(l => mesmaUnidade(l.unidade, u)) || { unidade: nomeUnidade(u) };
            return { nome: nomeUnidade(u), dados: x, faltas: olhar.map(([chave, nome, , , linha]) => ({ chave, nome, texto: linha(x, ctx.agora) })).filter(f => f.texto) };
        }).sort((a, b) => b.faltas.length - a.faltas.length || a.nome.localeCompare(b.nome, 'pt-BR'));
        const com = porUnidade.filter(u => u.faltas.length);
        const semPendencia = porUnidade.filter(u => !u.faltas.length);
        const assunto = pedidos.length ? pedidos.map(([, nome]) => nome.replace(/^\S+ /, '').toLowerCase()).join(' e ') : '';
        const avisos = semLer.length ? [`Não consegui ler: ${semLer.map(([, n]) => n.replace(/^\S+ /, '')).join(', ')}. Isso ficou fora da resposta.`] : [];
        const varias = unidades.length > 1;

        // Relatório da recepção numa unidade: mostra todos os turnos de ontem e hoje (também os enviados)
        const soRelatorio = pedidos.length === 1 && pedidos[0][0] === 'relatorio';
        const turnos = !varias && soRelatorio ? porUnidade[0].dados.relatorioDias || [] : [];
        const SITUACAO = { enviado: ['✅', 'enviado'], enviado_atrasado: ['🟡', 'enviado com atraso'], conferido_enviado: ['✅', 'enviado (conferido no grupo)'], confirmado_nao: ['🔴', 'não enviado (confirmado)'], aguardando: ['⚪', 'ainda não é a hora'], cobrando: ['🟡', 'ainda dá tempo'], atrasado: ['🔴', 'atrasado'], nao_enviado: ['🔴', 'não enviado'] };
        const blocos = turnos.length
            ? [bloco('📤', 'ONTEM E HOJE', turnos.map(t => {
                const [marca, texto] = SITUACAO[t.situacao] || ['▫️', t.situacao];
                return item(marca, `${t.hoje ? 'Hoje' : 'Ontem'} · ${t.rotulo}`, texto, { sub: t.nomes?.length ? t.nomes.join(', ') : undefined });
            }))]
            : varias
                ? [
                    ...com.map(u => bloco('🔴', u.nome, u.faltas.map(f => item('▫️', f.nome, f.texto)))),
                    ...(semPendencia.length ? [bloco('✅', 'EM DIA', semPendencia.map(u => item('✅', u.nome)))] : []),
                ]
                : com.length ? [bloco('🔴', '', com[0].faltas.map(f => item('🔴', f.nome, f.texto)))] : [];

        let texto;
        if (!com.length) texto = `${varias ? `Nenhuma pendência${assunto ? ` de ${assunto}` : ''} agora: as ${unidades.length} unidades estão em dia.` : `${porUnidade[0].nome} está em dia${assunto ? ` em ${assunto}` : ''} agora.`}`;
        else if (varias) texto = `${plural(com.length, 'unidade com pendência', 'unidades com pendência')}${assunto ? ` de ${assunto}` : ''} agora, de ${unidades.length}.`;
        else texto = `Falta${com[0].faltas.length > 1 ? 'm' : ''} ${plural(com[0].faltas.length, 'coisa', 'coisas')} ${onde}.`;

        return {
            texto, emoji: com.length ? '🚨' : '✅', titulo: `PENDÊNCIAS${assunto ? ` – ${assunto.toUpperCase()}` : ''} – ${ddmm(hoje)}${varias ? '' : ` – ${porUnidade[0].nome}`}`,
            blocos, avisos, avisosZap: avisos, periodoMostrado: true,
            detalhe: { regra: 'A mesma regra da aba Pendências: conferência depois da sexta, movimentação do dia a partir das 7h (domingo não tem), metas do mês, relatório de ontem e hoje e a importação do Faturamento.', vendas: [] },
        };
    },
};
