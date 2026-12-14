// ==========================================
// ABA PERGUNTAS — entende datas e períodos escritos em português (ideia 5)
// Cada regra acha um trecho da frase, tira da frase e devolve { tipo, inicio, fim, rotulo, trecho }.
//   tipo 'mes'     = um mês inteiro (dia 1 ao último dia, igual ao "Este mês" do Dashboard)
//   tipo 'dia'     = um dia só
//   tipo 'periodo' = de um dia até outro (os dois incluídos)
// Sem ano escrito = a última vez que aquela data passou. A resposta sempre mostra a data entendida.
// ==========================================
import { limpar } from './texto.js';

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NOMES_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS_SEMANA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const NOMES_DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const NUMEROS = { primeiro: 1, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30 };
const N = `(\\d{1,2}|${Object.keys(NUMEROS).join('|')})`;
const MES = `(${MESES.join('|')}|mesmarco)`;
const numero = (t) => (NUMEROS[t] ?? Number(t));

const dois = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
export const deIso = (s) => new Date(`${s}T12:00:00`);
export const somarDias = (s, n) => { const d = deIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const ddmm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const ddmmaaaa = (s) => `${ddmm(s)}/${s.slice(0, 4)}`;
const ultimoDia = (a, m) => new Date(a, m, 0).getDate();
const diaExiste = (a, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= ultimoDia(a, m);

export const periodoMes = (ano, mes, prefixo = '') => ({
    tipo: 'mes', ano: String(ano), mes: dois(mes),
    inicio: `${ano}-${dois(mes)}-01`, fim: `${ano}-${dois(mes)}-${dois(ultimoDia(ano, mes))}`,
    rotulo: prefixo ? `${prefixo} (${NOMES_MESES[mes - 1]}/${ano})` : `${NOMES_MESES[mes - 1]}/${ano}`,
});
const periodoDia = (dia, prefixo = '') => ({
    tipo: 'dia', inicio: dia, fim: dia,
    rotulo: prefixo ? `${prefixo} (${ddmmaaaa(dia)})` : `${NOMES_DIAS[deIso(dia).getDay()]}, ${ddmmaaaa(dia)}`,
});
const periodoFaixa = (a, b, prefixo = '') => {
    if (a > b) [a, b] = [b, a];
    if (a === b) return periodoDia(a, prefixo);
    const texto = `${a.slice(0, 4) === b.slice(0, 4) ? ddmm(a) : ddmmaaaa(a)} a ${ddmmaaaa(b)}`;
    return { tipo: 'periodo', inicio: a, fim: b, rotulo: prefixo ? `${prefixo} (${texto})` : `de ${texto}` };
};
export const periodoEsteMes = (agora) => periodoMes(agora.getFullYear(), agora.getMonth() + 1, 'este mês');

const invalida = { invalida: true };
const anoCheio = (t) => (t.length === 2 ? 2000 + Number(t) : Number(t));

// dd/mm sem ano → a última vez que essa data passou
const montarDia = (hoje, d, m, anoTxt) => {
    const anoHoje = Number(hoje.slice(0, 4));
    if (anoTxt) return diaExiste(anoCheio(anoTxt), m, d) ? `${anoCheio(anoTxt)}-${dois(m)}-${dois(d)}` : null;
    const deste = diaExiste(anoHoje, m, d) ? `${anoHoje}-${dois(m)}-${dois(d)}` : null;
    if (deste && deste <= hoje) return deste;
    return diaExiste(anoHoje - 1, m, d) ? `${anoHoje - 1}-${dois(m)}-${dois(d)}` : deste;
};
// "dia 20" sozinho → a última vez que houve esse dia (deste mês; se ainda não chegou ou não existe, volta um mês)
const montarDiaDoMes = (hoje, d) => {
    if (d < 1 || d > 31) return null;
    let a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7));
    while (!diaExiste(a, m, d) || `${a}-${dois(m)}-${dois(d)}` > hoje) { m -= 1; if (!m) { m = 12; a -= 1; } }
    return `${a}-${dois(m)}-${dois(d)}`;
};
const anoDoMes = (hoje, mes) => (mes > Number(hoje.slice(5, 7)) ? Number(hoje.slice(0, 4)) - 1 : Number(hoje.slice(0, 4)));
const numeroDoMes = (nome) => (nome === 'mesmarco' ? 3 : MESES.indexOf(nome) + 1);
const mesAntes = (hoje, quantos) => { const d = new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1 - quantos, 1); return [d.getFullYear(), d.getMonth() + 1]; };
const segundaDaSemana = (dia) => somarDias(dia, -((deIso(dia).getDay() + 6) % 7));

const DATA = '(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{4}|\\d{2}))?';
const ANTES = '(?:(?:no|do|em|na|da|de|para o|pro) )?';

// [expressão, função(grupos, hoje)] — a ordem importa: o mais específico primeiro
const REGRAS = [
    ['(?:n?o |do )?mesmo periodo (?:do|no) mes (?:passado|anterior)', (g, h) => {
        const [a, m] = mesAntes(h, 1);
        return periodoFaixa(`${a}-${dois(m)}-01`, `${a}-${dois(m)}-${dois(Math.min(Number(h.slice(8, 10)), ultimoDia(a, m)))}`, 'mesmo período do mês passado');
    }],
    [`(?:de |do |entre |entre o )?(?:dia )?${DATA} (?:a|ate|ao|ate o|e) (?:o )?(?:dia )?${DATA}`, (g, h) => {
        const b = montarDia(h, Number(g[3]), Number(g[4]), g[5]);
        const a = montarDia(h, Number(g[0]), Number(g[1]), g[2] || (b ? b.slice(0, 4) : undefined));
        return a && b ? periodoFaixa(a, b) : invalida;
    }],
    [`(?:do |de |entre |entre o )(?:dia )?${N} (?:a|ate|ao|ate o|e) (?:o )?(?:dia )?${N}(?: de ${MES}(?: de (\\d{4}))?| (do mes passado)| deste mes| desse mes)?`, (g, h) => {
        const [d1, d2] = [numero(g[0]), numero(g[1])];
        let a = Number(h.slice(0, 4)), m = Number(h.slice(5, 7));
        if (g[2]) { m = numeroDoMes(g[2]); a = g[3] ? Number(g[3]) : anoDoMes(h, m); }
        else if (g[4]) [a, m] = mesAntes(h, 1);
        else if (d1 > Number(h.slice(8, 10))) [a, m] = mesAntes(h, 1);
        return diaExiste(a, m, d1) && diaExiste(a, m, d2) ? periodoFaixa(`${a}-${dois(m)}-${dois(d1)}`, `${a}-${dois(m)}-${dois(d2)}`) : invalida;
    }],
    [`${ANTES}(?:dia )?${DATA}`, (g, h) => { const d = montarDia(h, Number(g[0]), Number(g[1]), g[2]); return d ? periodoDia(d) : invalida; }],
    [`${ANTES}(?:dia )?${N} de ${MES}(?: (?:de )?(\\d{4}))?`, (g, h) => { const d = montarDia(h, numero(g[0]), numeroDoMes(g[1]), g[2]); return d ? periodoDia(d) : invalida; }],
    [`${ANTES}(primeira|segunda) quinzena(?: (?:de|do mes de) ${MES}| (do mes passado)| do mes| deste mes)?`, (g, h) => {
        let a = Number(h.slice(0, 4)), m = Number(h.slice(5, 7));
        if (g[1]) { m = numeroDoMes(g[1]); a = anoDoMes(h, m); } else if (g[2]) [a, m] = mesAntes(h, 1);
        const base = `${a}-${dois(m)}-`;
        return g[0] === 'primeira' ? periodoFaixa(`${base}01`, `${base}15`, 'primeira quinzena') : periodoFaixa(`${base}16`, `${base}${dois(ultimoDia(a, m))}`, 'segunda quinzena');
    }],
    [`${ANTES}(?:n?os |n?as )?ultim[oa]s ${N} (dia|semana|mes)(?:e?s)?`, (g, h) => {
        const n = numero(g[0]);
        if (!n) return invalida;
        if (g[1] === 'mes') { const [a, m] = mesAntes(h, n - 1); return periodoFaixa(`${a}-${dois(m)}-01`, h, `últimos ${n} meses`); }
        const dias = g[1] === 'semana' ? n * 7 : n;
        return periodoFaixa(somarDias(h, -(dias - 1)), h, `últimos ${dias} dias`);
    }],
    [`(?:n?a )?ultima semana`, (g, h) => periodoFaixa(somarDias(h, -6), h, 'últimos 7 dias')],
    [`(?:n?esse |n?este |n?o |do |deste |desse )?(?:fim|final) de semana(?: passado)?`, (g, h) => {
        const dia = deIso(h).getDay();
        const sabado = somarDias(h, dia === 6 ? 0 : -(dia + 1));
        return periodoFaixa(sabado, somarDias(sabado, 1), 'fim de semana');
    }],
    [`${ANTES}semana (?:passada|anterior)`, (g, h) => { const s = somarDias(segundaDaSemana(h), -7); return periodoFaixa(s, somarDias(s, 6), 'semana passada'); }],
    [`${ANTES}semana retrasada`, (g, h) => { const s = somarDias(segundaDaSemana(h), -14); return periodoFaixa(s, somarDias(s, 6), 'semana retrasada'); }],
    [`(?:n?esta |n?essa |desta |dessa |n?a |da )?semana(?: atual)?`, (g, h) => periodoFaixa(segundaDaSemana(h), h, 'esta semana')],
    ['(?:do mes )?ate ontem', (g, h) => { const o = somarDias(h, -1); return periodoFaixa(`${o.slice(0, 8)}01`, o, 'do dia 1 até ontem'); }],
    [`ate (?:o )?dia ${N}`, (g, h) => { const d = montarDiaDoMes(h, numero(g[0])); return d ? periodoFaixa(`${d.slice(0, 8)}01`, d) : invalida; }],
    [`(?:desde|a partir do|a partir de) (?:o )?(?:dia )?${N}(?: ate (?:hoje|agora))?`, (g, h) => { const d = montarDiaDoMes(h, numero(g[0])); return d ? periodoFaixa(d, h) : invalida; }],
    ['(?:de )?anteontem|antes de ontem', (g, h) => periodoDia(somarDias(h, -2), 'anteontem')],
    ['(?:n?o |de |do )?(?:dia de )?ontem', (g, h) => periodoDia(somarDias(h, -1), 'ontem')],
    ['(?:n?o |de |do |ate )?(?:dia de )?(?:hoje|hj)', (g, h) => periodoDia(h, 'hoje')],
    [`${ANTES}(?:ultimo mes|mes (?:passado|anterior))`, (g, h) => periodoMes(...mesAntes(h, 1), 'mês passado')],
    [`${ANTES}mes retrasado`, (g, h) => periodoMes(...mesAntes(h, 2), 'mês retrasado')],
    [`${ANTES}(?:mes de )?${MES}(?: (?:de )?(\\d{4}))?`, (g, h) => { const m = numeroDoMes(g[0]); return periodoMes(g[1] ? Number(g[1]) : anoDoMes(h, m), m); }],
    ['(?:n?este |n?esse |deste |desse |n?o |do )?mes(?: atual| corrente)?', (g, h) => periodoMes(Number(h.slice(0, 4)), Number(h.slice(5, 7)), 'este mês')],
    [`${ANTES}ano passado`, (g, h) => { const a = Number(h.slice(0, 4)) - 1; return periodoFaixa(`${a}-01-01`, `${a}-12-31`, 'ano passado'); }],
    ['(?:n?este |n?esse |deste |desse |n?o |do )?ano(?: atual)?', (g, h) => periodoFaixa(`${h.slice(0, 4)}-01-01`, h, 'este ano')],
    [`${ANTES}(?:ano de )?(20\\d{2})`, (g) => periodoFaixa(`${g[0]}-01-01`, `${g[0]}-12-31`, `ano de ${g[0]}`)],
    [`${ANTES}(?:ultim[oa] )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[ -]feira)?( passad[oa])?`, (g, h) => {
        const atras = (deIso(h).getDay() - DIAS_SEMANA[g[0]] + 7) % 7;
        return periodoDia(somarDias(h, -(atras === 0 && g[1] ? 7 : atras)));
    }],
    [`${ANTES}dia ${N}`, (g, h) => { const d = montarDiaDoMes(h, numero(g[0])); return d ? periodoDia(d) : invalida; }],
].map(([expressao, montar]) => [new RegExp(`(^|[^a-z0-9/])(?:${expressao})(?![a-z0-9/])`), montar]);

// Frase → { periodos, resto }. `nomeMarco` = existe alguém chamado Marco na equipe (aí "Marco" sem acento só é o mês com "em" ou "mês de").
export const lerPeriodos = (textoOriginal, agora, { nomeMarco = false } = {}) => {
    const hoje = iso(agora);
    let resto = limpar(String(textoOriginal ?? '').replace(/mar[çÇ]o/gi, 'mesmarco'));
    if (nomeMarco) resto = resto.replace(/(^|[^a-z0-9])marco(?![a-z0-9])/g, (tudo, antes, pos) => (/(?:\bem|\bmes de|\d de)\s*$/.test(resto.slice(0, pos + antes.length)) ? `${antes}mesmarco` : `${antes}pessoamarco`));
    const periodos = [];
    REGRAS.forEach(([expressao, montar]) => {
        for (let i = 0; i < 4; i++) {
            const m = resto.match(expressao);
            if (!m) break;
            const trecho = m[0].slice(m[1].length);
            periodos.push({ ...montar(m.slice(2), hoje), trecho: trecho.replace('mesmarco', 'março'), pos: m.index });
            // "|" segura a posição e separa as palavras dos dois lados
            resto = `${resto.slice(0, m.index + m[1].length)} | ${resto.slice(m.index + m[0].length)}`.replace(/ +/g, ' ');
        }
    });
    return { periodos, resto: resto.replace(/pessoamarco/g, 'marco').replace(/mesmarco/g, 'marco').trim() };
};
