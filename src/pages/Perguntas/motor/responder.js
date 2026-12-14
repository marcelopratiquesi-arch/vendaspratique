// ==========================================
// ABA PERGUNTAS — porta de entrada: pergunta → resposta
// Ordem: dicionário → o que o Admin ensinou → (manual, etapa 2) → dados → "não entendi".
// Só lê. Nunca lança, edita, confere ou apaga nada.
//
// ctx = {
//   agora, papel, ehLoginDaUnidade, nomeUsuario, pode(codigo), verComissao,
//   unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo (null = "Todas"),
//   equipe, pessoas (prepararPessoas), catalogo (prepararCatalogo), planos, produtos, servicos,
//   ler: { vendas({inicio,fim}), movimento({inicio,fim}), metas({ano,mes}), semPersonal() }
// }
// Resposta = { texto, linhas, considerei, avisos, detalhe, opcoes, entendeu, duvida, ensinada, assunto }
//   entendeu: false = vai para a fila do Ensinar. duvida: true = precisa de um toque num botão para continuar.
// ==========================================
import { limpar, palavras, parecida, normalizarNome } from './texto.js';
import { entender, comoEscreveu } from './entender.js';
import { acharEnsinada, aplicarDicionario, lacunasDe } from './ensino.js';
import { iso, periodoEsteMes, ddmmaaaa } from './periodos.js';
import { ASSUNTOS } from '../assuntos/index.js';
import { SEM_FICHA, PEDE_DADO_PESSOAL } from '../assuntos/futuros.js';
import { INICIO_VENDAS, mesmaUnidade, nomeUnidade, perguntaQuemNaoVendeu, querPessoas } from '../assuntos/comum.js';

// IA PAGA COMO RESERVA: DESLIGADA. O dono ainda não autorizou (docs/modelo-perguntas.md, parte 8).
// Se um dia autorizar, o único lugar dela é dentro de naoEntendi(), e ela só reescreve a pergunta: quem calcula é o sistema.

const base = (r) => ({ linhas: [], considerei: [], avisos: [], detalhe: null, opcoes: [], entendeu: true, duvida: false, ensinada: false, ...r });

// "hoje (14/12/2026)" → "hoje"; "novembro/2026" → "em novembro/2026"
const comFrase = (p) => ({ ...p, frase: / \(/.test(p.rotulo) && !p.rotulo.startsWith('de ') ? p.rotulo.replace(/ \(.*$/, '') : p.tipo === 'periodo' ? p.rotulo : `em ${p.tipo === 'dia' ? ddmmaaaa(p.inicio) : p.rotulo}` });

// ---------- "VOCÊ QUIS DIZER...?" (ideia 1) ----------
// As perguntas-modelo dos assuntos, preenchidas com o que a pessoa disse (período, item, pessoa), da mais parecida para a menos
const sugestoes = (p, ctx, ensino, quantas = 3) => {
    const pecas = { periodo: p.periodos[0]?.trecho || 'este mês', item: p.itens[0] && comoEscreveu(p.itens[0].trecho, p.original), pessoa: p.pessoas[0] && comoEscreveu(p.pessoas[0].trecho, p.original) };
    const modelos = ASSUNTOS.filter(a => a.permitido(ctx)).flatMap(a => a.modelos.map(m => ({ m, a })));
    const ensinadas = (ensino?.respostas || []).filter(r => !lacunasDe(r.pergunta).length).map(r => ({ m: r.pergunta, a: null }));
    const ditas = palavras(p.ditado).filter(x => x.length > 2);
    const nota = (m) => {
        const ps = palavras(m.replace(/\{\w+\}/g, ''));
        const uteis = ps.filter(x => x.length > 3 && !['quanto', 'quantos', 'quantas', 'qual', 'para', 'mais'].includes(x));
        const iguais = uteis.filter(x => ditas.some(d => d === x || parecida(d, x) || (x.length > 4 && d.length > 4 && d.slice(0, 5) === x.slice(0, 5)))).length;
        return iguais * 2 + ps.filter(x => ditas.includes(x)).length * 0.3 + (m.includes('{pessoa}') && pecas.pessoa ? 2 : 0) + (m.includes('{item}') && pecas.item ? 2 : 0);
    };
    return [...ensinadas, ...modelos]
        .filter(({ m }) => [...m.matchAll(/\{(\w+)\}/g)].every(x => pecas[x[1]]))
        .map(({ m }) => ({ pergunta: m.replace(/\{(\w+)\}/g, (_, k) => pecas[k]), nota: nota(m) }))
        .filter(x => x.nota >= 1.5).sort((a, b) => b.nota - a.nota)
        .filter((x, i, l) => l.findIndex(y => y.pergunta === x.pergunta) === i)
        .slice(0, quantas).map(x => ({ rotulo: x.pergunta.charAt(0).toUpperCase() + x.pergunta.slice(1), pergunta: x.pergunta, sugestao: true }));
};

const naoEntendi = (p, ctx, ensino, texto) => {
    const opcoes = sugestoes(p, ctx, ensino);
    return base({ texto: `${texto || 'Não entendi essa pergunta.'}${opcoes.length ? ' Você quis dizer:' : ' Guardei para o Admin me ensinar.'}`, opcoes, entendeu: false });
};

// Duas peças do mesmo tipo: uma pergunta de cada vez (as duas juntas chegam na etapa 2)
const umaPorVez = (p, pecas, oQue) => base({
    texto: `Entendi ${oQue} na mesma pergunta. Por enquanto respondo um de cada vez. Qual você quer?`,
    opcoes: pecas.map(quero => {
        const outras = pecas.filter(x => x !== quero).map(x => comoEscreveu(x.trecho, p.original));
        let frase = outras.every(x => p.original.includes(x)) ? p.original : p.ditado;
        // Tira a outra peça junto com a ligação dela ("Plus e quantos Fit" → "Plus")
        const artigo = (quantos) => `(?:\\b(?:${quantos ? 'quant[oa]s|' : ''}da|do|de|das|dos|a|o|em|no|na)\\s+)*`;
        outras.forEach(x => {
            frase = frase.replace(frase === p.ditado ? limpar(x) : x, '§');
            const antes = new RegExp(`(?:\\s(?:e|ou)\\s+|,\\s*)${artigo(true)}§`, 'i');
            frase = antes.test(frase) ? frase.replace(antes, ' ') : frase.replace(new RegExp(`${artigo(false)}§\\s*(?:(?:e|ou)\\s+|,\\s*)?`, 'i'), '');
        });
        frase = frase.replace(/quant[oa]s\s+(?=quant[oa]s)/i, '').replace(/\s+([?!.])/g, '$1').replace(/\s+/g, ' ').trim();
        return { rotulo: frase.charAt(0).toUpperCase() + frase.slice(1), pergunta: frase };
    }),
    duvida: true,
});

const nomeComUnidade = (c, varias) => `${c.nome}${varias ? ` (${c.unidade || 'sem unidade'})` : ''}${c.ativo === false ? ' · desligado(a)' : ''}`;

const responderDados = async (pergunta, ctx, ensino, escolhas) => {
    const p = entender(pergunta, ctx);
    if (!palavras(pergunta).length) return base({ texto: 'Escreva a pergunta.', duvida: true });
    if (PEDE_DADO_PESSOAL.test(p.limpo)) return base({ texto: 'CPF, telefone, e-mail e dados de banco eu não mostro. Procure na ficha da pessoa, na tela dela.' });
    const semFicha = SEM_FICHA.find(s => s.r.test(p.limpo) && !s.exceto?.test(p.limpo));
    if (semFicha) {
        const opcoes = sugestoes(p, ctx, ensino);
        return base({ texto: `Ainda não sei responder sobre ${semFicha.nome}. Por enquanto respondo sobre vendas, metas e movimentação. Guardei a sua pergunta.`, opcoes, entendeu: false });
    }
    if (p.pronome && !escolhas.pessoa) return base({ texto: `Ainda não ligo "${p.pronome}" à pergunta de antes. Escreva de novo com o nome da pessoa.`, entendeu: false });
    if (p.periodos.some(x => x.invalida)) return base({ texto: `Essa data não existe: "${p.periodos.find(x => x.invalida).trecho}".` });

    const assunto = ASSUNTOS.find(a => a.serve(p));
    if (p.sobraram.length) {
        // Parece nome? ("quanto a Fulana vendeu") → "não achei", nunca o total de todo mundo
        const nomes = p.sobraram.map(x => `"${x}"`).join(', ');
        return naoEntendi(p, ctx, ensino, assunto ? `Não achei ${nomes} na equipe, no catálogo nem nas unidades${ctx.unidadeTopo ? ` de ${nomeUnidade(ctx.unidadeTopo)}` : ''}, então não vou arriscar um número.` : `Não entendi ${nomes}.`);
    }
    if (!assunto) return naoEntendi(p, ctx, ensino, p.continuacao ? 'Ainda não lembro da pergunta de antes. Escreva a pergunta inteira.' : '');
    if (!assunto.permitido(ctx)) return base({ texto: `Seu acesso não mostra ${assunto.nome}, então também não posso responder aqui.`, assunto: assunto.id });

    // ---- Período ----
    const distintos = p.periodos.filter((x, i, l) => l.findIndex(y => y.inicio === x.inicio && y.fim === x.fim) === i);
    if (distintos.length > 1) return umaPorVez(p, distintos, 'dois períodos');
    const hoje = iso(ctx.agora);
    const dito = distintos[0] || null;
    const periodo = comFrase(dito || periodoEsteMes(ctx.agora));
    if (periodo.inicio > hoje) return base({ texto: `Esse período ainda não chegou: ${periodo.rotulo}.`, assunto: assunto.id });
    if (periodo.fim < INICIO_VENDAS) return base({ texto: `O sistema só tem dados a partir de ${ddmmaaaa(INICIO_VENDAS)}. Não tenho nada de ${periodo.rotulo}.`, assunto: assunto.id });

    // ---- Unidade: vale o seletor do topo (regra 6) ----
    let citadas = [];
    for (const u of p.unidades) {
        const opcoes = escolhas.unidade ? u.unidades.filter(x => mesmaUnidade(x, escolhas.unidade)) : u.unidades;
        if (opcoes.length > 1) {
            // "Santa Inês" com o topo em SANTA INES 2 já diz qual é
            const doTopo = ctx.unidadeTopo && opcoes.find(x => mesmaUnidade(x, ctx.unidadeTopo));
            const permitidas = opcoes.filter(x => ctx.unidadesPermitidas.some(y => mesmaUnidade(x, y)));
            if (doTopo) citadas.push(doTopo);
            else if (permitidas.length === 1) citadas.push(permitidas[0]);
            else return base({ texto: `Qual unidade?`, opcoes: (permitidas.length ? permitidas : opcoes).map(x => ({ rotulo: nomeUnidade(x), escolhas: { ...escolhas, unidade: x } })), duvida: true });
        } else citadas.push(opcoes[0] || u.unidades[0]);
    }
    citadas = [...new Set(citadas)];
    const fora = citadas.filter(u => !ctx.unidadesPermitidas.some(x => mesmaUnidade(x, u)));
    if (fora.length) return base({ texto: `Você não tem acesso aos dados de ${fora.map(nomeUnidade).join(' e ')}.`, assunto: assunto.id });
    // "Quem não vendeu?" para quem tem várias unidades = as UNIDADES que não venderam, mesmo com o topo numa só
    // (decisão do dono, 14/12/2026). "Quais pessoas não venderam?" e quem tem uma unidade só: pessoas, como antes.
    const ativas = ctx.unidadesPermitidas.filter(u => !(ctx.unidadesDesativadas || []).some(x => mesmaUnidade(x, u)));
    const porUnidade = assunto.id === 'vendas' && ativas.length > 1 && !citadas.length && !p.pessoas.length && !p.setores.length && !p.eu
        && perguntaQuemNaoVendeu(p) && !querPessoas(p);
    const outra = ctx.unidadeTopo ? citadas.filter(u => !mesmaUnidade(u, ctx.unidadeTopo)) : [];
    if (outra.length) return base({ texto: `O seletor do topo está em ${nomeUnidade(ctx.unidadeTopo)}. Para eu responder sobre ${outra.map(nomeUnidade).join(' e ')}, troque a unidade lá em cima (ou escolha "Todas").`, assunto: assunto.id });
    const unidades = porUnidade ? ativas : ctx.unidadeTopo ? [ctx.unidadeTopo] : citadas.length ? citadas : ctx.unidadesPermitidas;
    if (!unidades.length) return base({ texto: 'Seu acesso não tem nenhuma unidade vinculada.' });
    const todas = porUnidade || (unidades.length === ctx.unidadesPermitidas.length && unidades.length > 1);
    const onde = unidades.length === 1 ? `em ${nomeUnidade(unidades[0])}` : todas ? (ctx.papel === 'ADMIN' ? 'em todas as unidades' : 'nas suas unidades') : `em ${unidades.map(nomeUnidade).join(' e ')}`;

    if (p.itens.length > 1) return umaPorVez(p, p.itens, 'mais de um item');
    if (p.setores.length > 1) return umaPorVez(p, p.setores.map(s => ({ ...s, trecho: p.ditado.match(/\b(recepcao|recepcionistas?|savers?|musculacao|professor\w*|bem-estar|lider\w*)\b/g)?.[p.setores.indexOf(s)] || s.rotulo })), 'mais de um setor');

    // ---- Pessoa ----
    let pessoa = null;
    let pessoaDeFora = false;
    if (assunto.id === 'vendas') {
        const daTela = (c) => unidades.some(u => mesmaUnidade(u, c.unidade)) || c.foraDaEquipe;
        if (p.pessoas.length > 1 && !escolhas.pessoa) return umaPorVez(p, p.pessoas, 'duas pessoas');
        if (escolhas.pessoa) pessoa = ctx.pessoas.find(x => String(x.id ?? x.nome) === String(escolhas.pessoa)) || null;
        else if (p.pessoas.length) {
            const todos = p.pessoas[0].candidatos;
            const aqui = todos.filter(daTela);
            const candidatos = (aqui.length ? aqui : todos).filter((c, i, l) => l.findIndex(x => normalizarNome(x.nome) === normalizarNome(c.nome) && mesmaUnidade(x.unidade, c.unidade)) === i);
            if (candidatos.length > 1) {
                const ordem = [...candidatos].sort((a, b) => (a.ativo === false) - (b.ativo === false) || a.nome.localeCompare(b.nome, 'pt-BR'));
                return base({
                    texto: ordem.length > 10 ? `Achei ${ordem.length} pessoas com "${p.pessoas[0].trecho}". Escreva também o sobrenome. Algumas delas:` : `Achei ${ordem.length} pessoas com "${p.pessoas[0].trecho}". Qual delas?`,
                    opcoes: ordem.slice(0, 10).map(c => ({ rotulo: nomeComUnidade(c, ctx.unidadesPermitidas.length > 1), escolhas: { ...escolhas, pessoa: c.id ?? c.nome } })), duvida: true,
                });
            }
            pessoa = candidatos[0];
        } else if (p.eu) {
            // O login da Recepção é da unidade, não da pessoa: pergunta quem é
            const eu = !ctx.ehLoginDaUnidade && ctx.pessoas.find(x => normalizarNome(x.nome) === normalizarNome(ctx.nomeUsuario));
            if (eu) pessoa = eu;
            else {
                const opcoes = ctx.pessoas.filter(c => c.ativo !== false && !c.foraDaEquipe && daTela(c)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
                if (unidades.length > 1 || !opcoes.length) return base({ texto: 'Não achei o seu nome na Equipe. Pergunte com o nome da pessoa.', duvida: true });
                return base({ texto: 'Quem é você?', opcoes: opcoes.slice(0, 40).map(c => ({ rotulo: c.nome, escolhas: { ...escolhas, pessoa: c.id ?? c.nome } })), duvida: true });
            }
        }
        pessoaDeFora = !!pessoa && !daTela(pessoa);
    } else if (p.pessoas.length) {
        return base({ texto: `${assunto.nome} é da unidade, não de cada pessoa. Pergunte sem o nome, ou pergunte quanto ${p.pessoas[0].candidatos[0].nome.split(' ')[0]} vendeu.`, assunto: assunto.id });
    }

    const escopo = { periodo, periodoDito: !!dito, hoje: { tipo: 'dia', inicio: hoje, fim: hoje, rotulo: `hoje (${ddmmaaaa(hoje)})`, frase: 'hoje' }, unidades, onde, pessoa, pessoaDeFora, porUnidade };
    const r = await assunto.responder(p, ctx, escopo);
    const avisos = [...(r.avisos || [])];
    if (pessoaDeFora) avisos.unshift(`${pessoa.nome} é da equipe de ${pessoa.unidade || 'outra unidade'}. Aqui entram só as vendas feitas ${onde}.`);
    if (periodo.inicio < INICIO_VENDAS) avisos.push(`O sistema só tem dados a partir de ${ddmmaaaa(INICIO_VENDAS)}.`);
    const considerei = [!r.periodoMostrado && `${periodo.rotulo}${dito ? '' : ' (você não disse o período)'}`, onde.replace(/^(em|nas) /, ''), pessoa && pessoa.nome, ...(r.considerei || [])].filter(Boolean);
    return base({ ...r, avisos, considerei, assunto: assunto.id });
};

// Quando a leitura dos dados falha, diz que falhou: nunca responde com um pedaço como se fosse tudo
const comErro = async (fn) => {
    try { return await fn(); } catch (e) {
        console.error('Perguntas: não deu para ler os dados', e);
        return base({ texto: 'Não consegui ler os dados agora, então não vou arriscar um número. Tente de novo em instantes.', falhou: true });
    }
};

export const responder = (pergunta, ctx, ensino = {}, escolhas = {}) => comErro(async () => {
    const ensinada = acharEnsinada(pergunta, ensino, ctx);
    if (ensinada?.resposta.modo === 'texto') return base({ texto: ensinada.valor, ensinada: true });
    const r = await responderDados(aplicarDicionario(ensinada ? ensinada.valor : pergunta, ensino.apelidos), ctx, ensino, escolhas);
    return { ...r, ensinada: !!ensinada };
});

export const EXEMPLOS = (ctx) => ASSUNTOS.filter(a => a.permitido(ctx)).flatMap(a => a.exemplos.map(e => e));
