// ASSUNTO: CRM — quem contatou quantas pessoas, quem não começou, ligações, WhatsApp e quem fechou.
// A conta é a mesma do Painel do CRM e do Panorama da unidade (resumoCrm): pessoas DIFERENTES no dia, meta 150 por
// recepcionista, e a compra automática não conta. Só recepcionista ativa da Equipe. Visitantes atrasados, carteiras
// e listas ainda não (ver futuros.js).
import { plural } from '../motor/texto.js';
import { iso, deIso } from '../motor/periodos.js';
import { bloco, item, medalhas, tituloPeriodo } from '../motor/cartao.js';
import { resumoCrm } from '../../CadastroGeral/panorama/contasPanorama.js';
import { mesmoNome, ehMudancaPorCompra } from '../../CrmVisitantes/utils.js';
import { mesmaUnidade, nomeUnidade } from './comum.js';
import { DO_CRM } from './palavras.js';

const META = 150; // pessoas diferentes por dia, por recepcionista
const HORA_NOITE = 13; // quem é da noite só é cobrado depois disto, de segunda a sexta
const DIAS_NO_MAXIMO = 62;
const ehRecepcao = (c) => String(c.role || c.setor || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().includes('RECEP');
const semWhats = (canal) => !!canal && canal !== 'WHATSAPP' && canal !== 'LIGACAO';
const curto = (nome) => String(nome || '').trim().split(/\s+/).slice(0, 2).join(' ');

export const ASSUNTO_CRM = {
    id: 'crm',
    nome: 'CRM',
    permitido: (ctx) => ctx.pode('005') && ctx.pode('502'),
    telaDaPermissao: 'CRM',
    palavras: DO_CRM,
    porPessoa: true,
    semCategoria: true, // também não separa por plano, produto ou serviço
    aceitaSetor: (s) => s.chave === 'RECEPCAO',
    semItem: 'O CRM não separa',
    avisoDeFora: (pessoa) => `${pessoa.nome} é da equipe de ${pessoa.unidade || 'outra unidade'}.`,
    prefixo: () => 'crm',
    perguntaDaPessoa: (quem, artigo, resto) => `quantos contatos ${artigo ? `${artigo} ` : ''}${quem} fez no crm ${resto}?`,
    serve: (p) => p.tem(/\b(crm|contat\w+|contatos?|ligac\w+|ligou|ligaram|whats\w*|zaps?|mensage(m|ns))\b/),
    modelos: ['quantas pessoas a recepção contatou hoje?', 'quem não fez o crm hoje?', 'quantas ligações fizeram {periodo}?', 'quantos whatsapp mandaram {periodo}?', 'quantos contatos {pessoa} fez {periodo}?'],
    grupo: { emoji: '📞', nome: 'CRM' },
    exemplos: () => [
        ['📞', 'Quantas pessoas a recepção contatou hoje?'],
        ['😴', 'Quem não fez o CRM hoje?'],
    ],

    responder: async (p, ctx, escopo) => {
        const { unidades, onde, pessoa } = escopo;
        const hoje = iso(ctx.agora);
        const periodo = escopo.periodoDito ? escopo.periodo : escopo.hoje;
        const fim = periodo.fim > hoje ? hoje : periodo.fim;
        const dias = Math.round((deIso(fim) - deIso(periodo.inicio)) / 86400000) + 1;
        if (dias > DIAS_NO_MAXIMO) return { texto: 'No CRM eu respondo até 2 meses de cada vez. Pergunte um período menor.', periodoMostrado: true };
        const umDia = periodo.inicio === fim;
        const faixa = { inicio: periodo.inicio, fim };

        const recepcionistas = ctx.equipe.filter(c => c.ativo !== false && ehRecepcao(c) && unidades.some(u => mesmaUnidade(u, c.unidade)));
        if (pessoa && !recepcionistas.some(r => mesmoNome(r.nome, pessoa.nome))) return { texto: `${pessoa.nome} não aparece no CRM ${onde}: lá só entra recepcionista ativa da Equipe.`, periodoMostrado: true };
        if (!recepcionistas.length) return { texto: `Não achei recepcionista ativa na Equipe ${onde}.`, periodoMostrado: true };

        const { historico, feitos } = await ctx.ler.crm({ inicio: periodo.inicio, fim });
        const diaDe = (quando) => (quando ? iso(new Date(quando)) : '');
        const daUnidade = (u) => {
            const equipe = recepcionistas.filter(r => mesmaUnidade(r.unidade, u));
            const feitosDaqui = feitos.filter(f => !f.unidade || mesmaUnidade(f.unidade, u));
            const resumo = resumoCrm({ historico, feitosHoje: umDia ? feitosDaqui.filter(f => diaDe(f.criado_em) === fim) : [], recepcionistas: equipe, hojeIso: fim, faixa, mesmoNome, ehMudancaPorCompra });
            const porPessoa = resumo.porPessoa.map(x => ({ ...x, semWhats: feitosDaqui.filter(f => semWhats(f.canal) && mesmoNome(f.consultor, x.nome) && diaDe(f.criado_em) >= faixa.inicio && diaDe(f.criado_em) <= faixa.fim).length, unidade: nomeUnidade(u) }));
            return { ...resumo, porPessoa, nome: nomeUnidade(u), qtd: equipe.length, semWhats: porPessoa.reduce((s, x) => s + x.semWhats, 0) };
        };
        const resumos = unidades.map(daUnidade).filter(r => r.qtd);
        let pessoas = resumos.flatMap(r => r.porPessoa);
        if (pessoa) pessoas = pessoas.filter(x => mesmoNome(x.nome, pessoa.nome));
        const soma = (campo) => pessoas.reduce((s, x) => s + x[campo], 0);

        // "ligações e WhatsApp" juntos: a conta geral, que mostra os dois em cada linha
        const liga = p.tem(/\b(ligac\w+|ligou|ligaram)\b/);
        const zap = p.tem(/\b(whats\w*|zaps?|mensagens?)\b/) && !p.tem(/\bsem (o )?whats\w*/);
        const medida = liga && !zap ? ['ligacoes', 'ligação', 'ligações']
            : zap && !liga ? ['whatsapp', 'WhatsApp', 'WhatsApps']
                : p.tem(/\bsem (o )?whats\w*/) ? ['semWhats', 'contato sem WhatsApp', 'contatos sem WhatsApp']
                    : p.tem(/\b(fechou|fecharam|fechados?)\b/) ? ['fechados', 'contato fechado', 'contatos fechados']
                        : umDia ? ['pessoasHoje', 'pessoa contatada', 'pessoas contatadas'] : ['acoes', 'contato', 'contatos'];
        const [campo, um, varios] = medida;
        const total = soma(campo);
        const quem = pessoa ? curto(pessoa.nome) : '';
        const varias = resumos.length > 1;
        const titulo = `CRM${quem ? ` – ${quem.toUpperCase()}` : ''} – ${tituloPeriodo(periodo, ctx.agora)}${varias ? '' : ` – ${resumos[0].nome}`}`;
        const regra = 'A mesma conta do Painel do CRM: pessoas diferentes contatadas no dia (meta 150 por recepcionista). Contato de quem não é recepcionista ativa não entra.';
        const sub = (x) => [`${x.ligacoes} lig`, `${x.whatsapp} zap`, x.fechados && `${x.fechados} fechou`, x.semWhats && `${x.semWhats} sem WhatsApp`].filter(Boolean).join(' · ');
        const marcaDaMeta = (n) => (n >= META ? '✅' : n >= META / 2 ? '🟡' : n > 0 ? '🟠' : '🔴');
        const linhaPessoa = (x) => (campo === 'pessoasHoje'
            ? item(marcaDaMeta(x.pessoasHoje), curto(x.nome), `${x.pessoasHoje}/${META}`, { sub: sub(x), barra: Math.min(1, x.pessoasHoje / META) })
            : item(x[campo] ? '▫️' : '🔴', curto(x.nome), x[campo], { sub: sub(x) }));

        // ---- Quem não fez ----
        const naoFez = p.tem(/\b(nao (fez|fizeram|comecou|comecaram|contatou|contataram|ligou|ligaram|mandou|mandaram|usou|usaram)|ninguem|sem contato|zerad\w+|parad\w+)\b/);
        if (naoFez && !pessoa) {
            const diaUtil = ![0, 6].includes(deIso(fim).getDay());
            const ehNoite = (x) => umDia && fim === hoje && diaUtil && x.turno === 'NOITE' && ctx.agora.getHours() < HORA_NOITE;
            const zerados = pessoas.filter(x => !(umDia ? x.pessoasHoje : x.acoes));
            const parados = zerados.filter(x => !ehNoite(x));
            const noite = zerados.filter(ehNoite);
            const nomeDe = (x) => `${curto(x.nome)}${varias ? ` · ${x.unidade}` : ''}`;
            const quando = periodo.frase;
            return {
                texto: parados.length ? `${plural(parados.length, 'recepcionista não fez', 'recepcionistas não fizeram')} nenhum contato ${quando} ${onde}, de ${pessoas.length}.` : `Toda a recepção que já devia ter começado fez contato ${quando} ${onde}.`,
                emoji: parados.length ? '😴' : '✅', titulo: `CRM – SEM CONTATO – ${tituloPeriodo(periodo, ctx.agora)}${varias ? '' : ` – ${resumos[0].nome}`}`,
                blocos: [
                    bloco('🔴', 'NÃO COMEÇARAM', parados.map(x => item('🔴', nomeDe(x)))),
                    bloco('🌙', 'NOITE (começa às 13h)', noite.map(x => item('🌙', nomeDe(x)))),
                ].filter(b => b.itens.length),
                avisos: ['O sistema não sabe quem está de folga.'], periodoMostrado: true, periodoDaTela: periodo,
                detalhe: { regra, vendas: [] },
            };
        }

        let texto;
        const quando = periodo.frase;
        if (campo === 'pessoasHoje') texto = pessoa ? `${quem} contatou ${plural(total, 'pessoa', 'pessoas')} ${quando} (meta ${META}).` : `${plural(total, um, varios)} ${quando} ${onde}, de uma meta de ${(META * pessoas.length).toLocaleString('pt-BR')} (${plural(pessoas.length, 'recepcionista', 'recepcionistas')}).`;
        else texto = `${quem ? `${quem}: ` : ''}${plural(total, um, varios)} ${quando}${pessoa ? '' : ` ${onde}`}.`;

        let blocos;
        if (varias && !pessoa) {
            const linhas = resumos.map(r => ({ nome: r.nome, n: r[campo] ?? 0, meta: r.metaHoje })).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'));
            blocos = [bloco('🏢', 'POR UNIDADE', linhas.map((l, i) => item(medalhas(linhas.map(x => x.n))[i], l.nome, campo === 'pessoasHoje' ? `${l.n}/${l.meta}` : l.n, { barra: campo === 'pessoasHoje' ? Math.min(1, l.n / (l.meta || 1)) : l.n / (linhas[0].n || 1) })), `total ${total.toLocaleString('pt-BR')}`)];
        } else {
            blocos = [bloco('👤', pessoa ? '' : 'POR RECEPCIONISTA', [...pessoas].sort((a, b) => b[campo] - a[campo] || a.nome.localeCompare(b.nome, 'pt-BR')).map(linhaPessoa), pessoa ? '' : `total ${total.toLocaleString('pt-BR')}`)];
        }
        return { texto, emoji: '📞', titulo, blocos, periodoMostrado: true, periodoDaTela: periodo, considerei: [periodo.rotulo], detalhe: { regra, vendas: [] } };
    },
};
