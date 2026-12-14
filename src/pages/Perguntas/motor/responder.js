// ==========================================
// ABA PERGUNTAS — porta de entrada: pergunta → resposta
// Ordem: dicionário → o que o Admin ensinou → manual ("como faço") → dados → "não entendi".
// Só lê. Nunca lança, edita, confere ou apaga nada.
//
// ctx = {
//   agora, papel, ehLoginDaUnidade, nomeUsuario, pode(codigo), verComissao,
//   unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo (null = "Todas"),
//   equipe, pessoas (prepararPessoas), catalogo (prepararCatalogo), planos, produtos, servicos,
//   ler: { vendas({inicio,fim}), movimento({inicio,fim}), metas({ano,mes}), semPersonal() }
// }
// Resposta = { texto, linhas, considerei, avisos, detalhe, opcoes, entendeu, duvida, ensinada, assunto,
//   pergunta (a pergunta inteira, já completada pela conversa: é ela que vai para o caderno), continuou, memoria,
//   partes (duas perguntas numa frase = uma resposta para cada), proximas (botões), telas ("Abrir no Dashboard") }
//   entendeu: false = vai para a fila do Ensinar. duvida: true = precisa de um toque num botão para continuar.
// ==========================================
import { palavras, parecida, normalizarNome } from './texto.js';
import { entender, comoEscreveu } from './entender.js';
import { acharEnsinada, aplicarDicionario, lacunasDe } from './ensino.js';
import { iso, periodoEsteMes, ddmmaaaa } from './periodos.js';
import { comecaComE, completar, nomeCurto, separarPerguntas, trocar, MINUTOS_DE_MEMORIA } from './memoria.js';
import { proximasPerguntas, telasParaAbrir } from './proximas.js';
import { responderManual } from '../assuntos/manual.js';
import { ASSUNTOS } from '../assuntos/index.js';
import { SEM_FICHA, PEDE_DADO_PESSOAL } from '../assuntos/futuros.js';
import { INICIO_VENDAS, mesmaUnidade, nomeUnidade, perguntaQuemNaoVendeu, querPessoas } from '../assuntos/comum.js';

// IA PAGA COMO RESERVA: DESLIGADA. O dono ainda não autorizou (docs/modelo-perguntas.md, parte 8).
// Se um dia autorizar, o único lugar dela é dentro de naoEntendi(), e ela só reescreve a pergunta: quem calcula é o sistema.

const ORDEM_GRUPOS = ['metas', 'vendas', 'movimento', 'pendencias', 'fechamento', 'crm'];
const RESPONDO = 'Por enquanto respondo sobre vendas, metas, movimentação, pendências, fechamento, CRM e o passo a passo das tarefas do dia a dia.';
const base = (r) => ({ emoji: '', titulo: '', blocos: [], avisosZap: [], semTextoNoZap: false, considerei: [], avisos: [], detalhe: null, opcoes: [], partes: null, proximas: [], telas: [], entendeu: true, duvida: false, ensinada: false, ...r });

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

// ---------- DUAS PERGUNTAS NUMA FRASE (ideia 6) ----------
// "quantos Plus e quantos Fit hoje?" → "quantos Plus hoje?" + "quantos Fit hoje?". grupos = [[trechos de uma], [trechos da outra]]
const frasesSeparadas = (p, grupos) => grupos.map(quero => {
    const outras = grupos.filter(g => g !== quero).flat().map(x => comoEscreveu(x, p.original));
    let frase = outras.every(x => trocar(p.original, x, '§') !== null) ? p.original : p.ditado;
    // Tira a outra peça junto com a ligação dela ("Plus e quantos Fit" → "Plus")
    const artigo = (quantos) => `(?:\\b(?:${quantos ? 'quant[oa]s|quanto|qual|quais|' : ''}da|do|de|das|dos|a|o|as|os|em|no|na)\\s+)*`;
    outras.forEach(x => {
        frase = trocar(frase, x, '§') ?? frase;
        const antes = new RegExp(`(?:\\s(?:e|ou)\\s+|,\\s*)${artigo(true)}§`, 'i');
        frase = antes.test(frase) ? frase.replace(antes, ' ') : frase.replace(new RegExp(`${artigo(false)}§\\s*(?:(?:e|ou)\\s+|,\\s*)?`, 'i'), '');
    });
    frase = frase.replace(/quant[oa]s\s+(?=(?:quant[oa]s?|qual|quais)\s)/i, '').replace(/\s+([?!.])/g, '$1').replace(/\s+/g, ' ').trim();
    return frase.charAt(0).toUpperCase() + frase.slice(1);
});

const MAX_PARTES = 6;
const juntarPartes = (partes) => base({
    texto: partes.map(r => r.texto).join('\n'), partes, entendeu: partes.every(r => r.entendeu), assunto: partes.find(r => r.assunto)?.assunto,
    pessoas: partes.flatMap(r => r.pessoas || []),
});
const comoParte = (r, pergunta) => r.partes || [{ ...r, proximas: [], opcoes: r.opcoes.map(o => ({ ...o, pergunta: o.pergunta || pergunta })) }];
// Responde cada uma. Se forem perguntas demais, ou se não deu para separar, pede para escolher
const responderCadaUma = async (frases, ctx, ensino, escolhas, nivel, limite = 4) => {
    const pedirUma = () => base({ texto: 'Entendi mais de uma pergunta. Qual você quer primeiro?', opcoes: frases.map(f => ({ rotulo: f, pergunta: f })), duvida: true });
    if (frases.length > limite || nivel > 2) return pedirUma();
    const partes = [];
    for (const f of frases) partes.push(...comoParte(await responderDados(f, ctx, ensino, escolhas, nivel + 1), f));
    return partes.length > MAX_PARTES ? pedirUma() : juntarPartes(partes);
};

// "planos e produtos", "cancelamentos e entradas", "planos e whey": medidas ligadas por "e", "ou" ou vírgula
const MEDIDA = /^(planos?|produtos?|servicos?|doses?|cancelamentos?|faturamento|ativos?|entradas?|saidas?|saldo|produtividade)$/;
const ENTRE = new Set('quantos quantas quanto qual quais o a os as de do da dos das no na'.split(' '));
const medidasJuntas = (p) => {
    const ps = p.ditado.match(/[a-z0-9]+|,/g) || [];
    const itens = p.itens.map(x => x.trecho.split(' '));
    const pecas = [];
    for (let i = 0; i < ps.length; i++) {
        const item = itens.find(t => t.every((w, k) => ps[i + k] === w));
        if (item) { pecas.push({ i, trecho: item.join(' ') }); i += item.length - 1; } else if (MEDIDA.test(ps[i])) pecas.push({ i, trecho: ps[i] });
    }
    const grupos = [];
    pecas.forEach((x, n) => {
        let j = x.i - 1;
        while (j >= 0 && ENTRE.has(ps[j])) j--;
        // ditado sem vírgula: "quantos cancelamentos quantas entradas" também são duas
        if (!n || ['e', 'ou', ','].includes(ps[j]) || /^quant[oa]s?$/.test(ps[x.i - 1] || '')) grupos.push([x.trecho]); else grupos[grupos.length - 1].push(x.trecho);
    });
    return grupos.filter((g, i, l) => l.findIndex(o => o.join() === g.join()) === i);
};

// Posição do trecho na frase (os períodos são lidos por regra, não na ordem em que foram escritos)
const onde1a = (p, trecho) => trocar(p.original, trecho, '§')?.indexOf('§') ?? 0;
const OBRIGADO = /^(?:muito |ok |beleza )?(?:obrigad[oa]|valeu|brigad[oa])(?: (?:viu|claude|demais))?[\s.!]*$/;
const nomeComUnidade = (c, varias) => `${c.nome}${varias ? ` (${c.unidade || 'sem unidade'})` : ''}${c.ativo === false ? ' · desligado(a)' : ''}`;

const responderDados = async (pergunta, ctx, ensino, escolhas, nivel = 0) => {
    const p = entender(pergunta, ctx);
    if (!palavras(pergunta).length) return base({ texto: 'Escreva a pergunta.', duvida: true });
    if (OBRIGADO.test(p.limpo)) return base({ texto: 'De nada! Pode perguntar mais.', duvida: true, semMemoria: true });
    if (PEDE_DADO_PESSOAL.test(p.limpo)) return base({ texto: 'CPF, telefone, e-mail e dados de banco eu não mostro. Procure na ficha da pessoa, na tela dela.' });
    const semFicha = SEM_FICHA.find(s => s.r.test(p.limpo) && !s.exceto?.test(p.limpo));
    if (semFicha) {
        const opcoes = sugestoes(p, ctx, ensino);
        return base({ texto: `Ainda não sei responder sobre ${semFicha.nome}. ${RESPONDO} Guardei a sua pergunta.`, opcoes, entendeu: false });
    }
    if (p.pronome && !escolhas.pessoa) return base({ texto: `Não sei de quem é "${p.pronome}". Escreva de novo com o nome da pessoa.`, duvida: true, semMemoria: true });
    if (p.periodos.some(x => x.invalida)) return base({ texto: `Essa data não existe: "${p.periodos.find(x => x.invalida).trecho}".` });

    const assunto = ASSUNTOS.find(a => a.serve(p));
    // Palavra própria de um assunto ("comissão", "relatório") só vale dentro dele
    const sobraram = assunto?.palavras ? p.sobraram.filter(x => !assunto.palavras.test(x)) : p.sobraram;
    if (sobraram.length) {
        // Parece nome? ("quanto a Fulana vendeu") → "não achei", nunca o total de todo mundo
        const nomes = sobraram.map(x => `"${x}"`).join(', ');
        return naoEntendi(p, ctx, ensino, assunto ? `Não achei ${nomes} na equipe, no catálogo nem nas unidades${ctx.unidadeTopo ? ` de ${nomeUnidade(ctx.unidadeTopo)}` : ''}, então não vou arriscar um número.` : `Não entendi ${nomes}.`);
    }
    if (!assunto && comecaComE(pergunta)) return base({ texto: `Não tenho a pergunta de antes: eu lembro da conversa por ${MINUTOS_DE_MEMORIA} minutos. Escreva a pergunta inteira.`, duvida: true, semMemoria: true });
    if (!assunto) return naoEntendi(p, ctx, ensino);
    if (!assunto.permitido(ctx)) return base({ texto: `Seu acesso não mostra ${assunto.nome}, então também não posso responder aqui.`, assunto: assunto.id });

    // ---- Duas medidas numa frase ("planos e produtos") ----
    const medidas = p.tem(/\b(lanc\w*|preench\w*)\b/) ? [] : medidasJuntas(p);
    // números juntos ("cancelamentos, entradas, nutri, plus e ativos") vão até o máximo de partes
    if (medidas.length > 1) return responderCadaUma(frasesSeparadas(p, medidas), ctx, ensino, escolhas, nivel, p.tem(/\b(cancelamentos?|entradas?|ativos?|faturamento|saidas?|saldo)\b/) ? MAX_PARTES : 4);

    // ---- Período ----
    const distintos = p.periodos.filter((x, i, l) => l.findIndex(y => y.inicio === x.inicio && y.fim === x.fim) === i)
        .sort((a, b) => onde1a(p, a.trecho) - onde1a(p, b.trecho));
    if (distintos.length > 1) return responderCadaUma(frasesSeparadas(p, distintos.map(x => [x.trecho])), ctx, ensino, escolhas, nivel);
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

    if (p.itens.length > 1) return responderCadaUma(frasesSeparadas(p, p.itens.map(x => [x.trecho])), ctx, ensino, escolhas, nivel);
    if (p.setores.length > 1) return responderCadaUma(frasesSeparadas(p, p.setores.map((s, i) => [p.ditado.match(/\b(recepcao|recepcionistas?|savers?|musculacao|professor\w*|bem-estar|lider\w*)\b/g)?.[i] || s.rotulo])), ctx, ensino, escolhas, nivel);

    // ---- Pessoa ----
    let pessoa = null;
    let pessoaDeFora = false;
    if (assunto.porPessoa) {
        const daTela = (c) => unidades.some(u => mesmaUnidade(u, c.unidade)) || c.foraDaEquipe;
        if (p.pessoas.length > 1 && !escolhas.pessoa) return responderCadaUma(frasesSeparadas(p, p.pessoas.map(x => [x.trecho])), ctx, ensino, escolhas, nivel);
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
    const setorQueNaoVale = p.setores.find(s => !assunto.aceitaSetor?.(s) && assunto.id !== 'metas');
    // "quantos serviços não foram conferidos?" não pode virar o total de tudo
    const categoria = assunto.semCategoria ? ['plano', 'produto', 'serviço', 'dose'].find(c => p.tem(new RegExp(`\\b${c.replace('ç', 'c')}s?\\b`))) : null;
    const item = p.itens[0]?.rotulo || categoria;
    if (assunto.semItem && (item || setorQueNaoVale)) return base({ texto: `${assunto.semItem} por ${item || 'setor'}. Pergunte sem ${item ? 'o item' : 'o setor'}, ou pergunte quanto vendeu.`, assunto: assunto.id });
    const r = await assunto.responder(p, ctx, escopo);
    const avisos = [...(r.avisos || [])];
    if (pessoaDeFora) avisos.unshift(assunto.avisoDeFora?.(pessoa, onde) || `${pessoa.nome} é da equipe de ${pessoa.unidade || 'outra unidade'}. Aqui entram só as vendas feitas ${onde}.`);
    if (periodo.inicio < INICIO_VENDAS) avisos.push(`O sistema só tem dados a partir de ${ddmmaaaa(INICIO_VENDAS)}.`);
    const considerei = [!r.periodoMostrado && `${periodo.rotulo}${dito ? '' : ' (você não disse o período)'}`, onde.replace(/^(em|nas) /, ''), pessoa && pessoa.nome, ...(r.considerei || [])].filter(Boolean);
    // A pergunta com a pessoa já escolhida ("Maria" → "Maria Clara"), para a conversa continuar dela
    const frase = (pessoa && p.pessoas[0] && trocar(pergunta, p.pessoas[0].trecho, nomeCurto(pessoa.nome))) || pergunta;
    const daEscolha = { ...(pessoa ? { pessoa: pessoa.id ?? pessoa.nome } : {}), ...(escolhas.unidade ? { unidade: escolhas.unidade } : {}) };
    const dados = { p, frase, escolhas: daEscolha, assunto: assunto.id, periodo: r.periodoDaTela || periodo, pessoa, unidades, citadas, porUnidade, ctx };
    return base({
        ...r, avisos, considerei, assunto: assunto.id, pergunta: frase, escolhas: daEscolha,
        pessoas: (pessoa ? [pessoa] : r.citados || []).map(c => ({ id: c.id ?? c.nome, nome: c.nome })),
        proximas: proximasPerguntas(dados), telas: telasParaAbrir(dados),
    });
};

// Quando a leitura dos dados falha, diz que falhou: nunca responde com um pedaço como se fosse tudo
const comErro = async (fn) => {
    try { return await fn(); } catch (e) {
        console.error('Perguntas: não deu para ler os dados', e);
        return base({ texto: 'Não consegui ler os dados agora, então não vou arriscar um número. Tente de novo em instantes.', falhou: true });
    }
};

// O que fica lembrado depois da resposta. O que não foi entendido não apaga a conversa
const lembrar = (r, pergunta, escolhas, antes, ctx) => {
    if (r.semMemoria || !(r.assunto || r.duvida || r.partes)) return antes;
    const pessoas = r.pessoas?.length ? r.pessoas.filter((x, i, l) => l.findIndex(y => y.id === x.id) === i) : antes?.pessoas || [];
    return { pergunta: r.pergunta || pergunta, escolhas: r.escolhas || escolhas, pessoas, quando: ctx.agora.getTime() };
};

// memoria = a da última resposta (r.memoria), ou null quando a conversa é nova ou passou dos 15 minutos
export const responder = (bruta, ctx, ensino = {}, escolhas = {}, memoria = null) => comErro(async () => {
    let ensinada = acharEnsinada(bruta, ensino, ctx);
    let pergunta = aplicarDicionario(ensinada ? ensinada.valor : bruta, ensino.apelidos);
    let continuou = false;
    // "Como faço...?": passo a passo das telas. Não lê dados e não muda o que está lembrado da conversa
    const manual = !ensinada && responderManual(pergunta, ctx);
    if (manual) {
        const partes = manual.map(x => base(x));
        return { ...(partes.length > 1 ? juntarPartes(partes) : partes[0]), pergunta: bruta, continuou, memoria };
    }
    if (!ensinada && memoria) {
        const c = completar(pergunta, memoria, ctx);
        if (c.duvida) return base({ ...c.duvida, duvida: true, pergunta: bruta, memoria });
        if (c.continuou) {
            continuou = true; pergunta = c.pergunta; escolhas = { ...c.escolhas, ...escolhas };
            ensinada = acharEnsinada(pergunta, ensino, ctx);
            if (ensinada) pergunta = aplicarDicionario(ensinada.valor, ensino.apelidos);
        }
    }
    if (ensinada?.resposta.modo === 'texto') return base({ texto: ensinada.valor, ensinada: true, pergunta: bruta, memoria });

    const separadas = separarPerguntas(pergunta, ctx);
    let r, nova = memoria;
    if (separadas) {
        // Cada pergunta é completada pela de antes: "quantos planos hoje e quem vendeu mais?"
        const partes = [];
        for (const [i, texto] of separadas.entries()) {
            const c = i ? completar(comecaComE(texto) ? texto : `e ${texto}`, nova, ctx) : { pergunta: texto, escolhas };
            const parte = c.duvida ? base({ ...c.duvida, duvida: true }) : await responderDados(c.pergunta, ctx, ensino, c.escolhas);
            if (!c.duvida) nova = lembrar(parte, c.pergunta, c.escolhas, nova, ctx);
            partes.push(...comoParte(parte, c.pergunta));
        }
        r = juntarPartes(partes);
        // "e ontem?" depois das duas vale para as duas
        nova = { pergunta, escolhas: {}, pessoas: nova?.pessoas || [], quando: ctx.agora.getTime() };
    } else {
        r = await responderDados(pergunta, ctx, ensino, escolhas);
        nova = lembrar(r, pergunta, escolhas, memoria, ctx);
    }
    return { ...r, ensinada: !!ensinada, pergunta: ensinada && !continuou ? bruta : r.pergunta || pergunta, continuou, memoria: nova };
});

// Botões de sugestão, por assunto, na ordem de ORDEM_GRUPOS
export const EXEMPLOS = (ctx) => ASSUNTOS.filter(a => a.permitido(ctx)).map(a => ({ ...a.grupo, id: a.id, itens: a.exemplos(ctx) }))
    .sort((a, b) => ORDEM_GRUPOS.indexOf(a.id) - ORDEM_GRUPOS.indexOf(b.id));
