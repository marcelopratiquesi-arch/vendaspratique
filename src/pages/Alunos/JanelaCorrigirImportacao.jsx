// ==========================================
// CORRIGIR UMA LINHA DO SMART PASTE NA PRÓPRIA TELA (decisões do dono, 10/12/2026)
// 1-A "Conferir documento": documento que não é CPF válido → escolher o país (SSN, DNI, passaporte) ou corrigir o CPF.
// 2-A "Corrigir o CPF do cadastro": mesmo nome + e-mail/telefone de um cadastro nosso com outro CPF →
//     o CPF do nosso cadastro vira o do TECACE (função segura corrigir_cpf_aluno: leva vendas, avaliações e CRM, pede motivo).
// 3-C "Dado de outro aluno": importar sem o e-mail/telefone OU digitar o certo.
// Só quem tem a permissão 611 (padrão Admin, Mentor e Líder).
// A janela não grava a importação: devolve a correção e a tela audita a lista de novo.
// ==========================================
import React, { useEffect, useState } from 'react';
import { FileSearch, UserCheck, Mail, Loader2, AlertTriangle } from 'lucide-react';
import Janela from '../../components/celular/Janela.jsx';
import BotoesPaisDocumento from '../../components/BotoesPaisDocumento.jsx';
import { chaveDocumento, documentoValido, mascararNumeroDocumento, dadosDoPais, documentoParaMostrar, paisDoDocumento } from '../../components/documento.js';
import { normalizarEmail, validarEmail, emailFalso, telefoneSem55, telefoneFalso, formatarTelefone, validarTelefone } from '../CadastroGeral/utilsAlunos.js';
import { previaCorrecaoCpf, corrigirCpfAluno, resumoDoQueVaiJunto } from './corrigirCpf.js';
import { tx } from '../../i18n/traduzir.js';
import { avisar } from '../../components/avisar.js';

const MOTIVOS_CPF = ['CPF do TECACE é o certo (cadastro estava com outro CPF)', 'Aluno de fora do Brasil (documento do país dele)', 'Erro de digitação no cadastro'];

const rotulo = 'block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-1.5';
const campo = 'w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:border-slate-700 dark:text-white';
const btnPrincipal = 'px-5 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-widest disabled:opacity-50 flex items-center justify-center gap-2';
const btnSecundario = 'px-5 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-black uppercase tracking-widest dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';

// Sugestão de país para o número que veio: 9 números que formam um SSN válido = EUA
const paisSugerido = (cpf) => {
    const d = String(cpf || '').replace(/\D/g, '');
    if (d.length === 9 && documentoValido('US' + d)) return 'US';
    return paisDoDocumento(cpf);
};

// ---------- 1-A: conferir documento ----------
const ConferirDocumento = ({ linha, onAplicar, onFechar }) => {
    const [pais, setPais] = useState(() => paisSugerido(linha.cpf));
    const [numero, setNumero] = useState(() => mascararNumeroDocumento(paisSugerido(linha.cpf), String(linha.cpf || '').replace(/^(US|AR|PP)/, '')));
    const chave = chaveDocumento(numero, pais);
    const valido = Boolean(chave) && documentoValido(chave);
    const dados = dadosDoPais(pais);

    const trocarPais = (p) => { setPais(p); setNumero(mascararNumeroDocumento(p, numero)); };
    const aplicar = () => { if (valido) onAplicar(chave); };

    return (
        <Janela titulo={tx('Conferir documento')} subtitulo={linha.nome} icone={FileSearch} onFechar={onFechar} camada="z-[260]" fecharNoFundo={false}
            rodape={<div className="flex justify-end gap-2 w-full">
                <button type="button" onClick={onFechar} className={btnSecundario}>{tx('Cancelar')}</button>
                <button type="button" onClick={aplicar} disabled={!valido} className={btnPrincipal}>{tx('Usar este documento')}</button>
            </div>}>
            <div className="space-y-4">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {tx('Na planilha veio {numero}, que não é um CPF válido. É um documento de fora do Brasil ou o CPF está com número errado?', { numero: linha.cpf_mascarado || linha.cpf || '—' })}
                </p>
                <div>
                    <span className={rotulo}>{tx('País do documento')}</span>
                    <BotoesPaisDocumento pais={pais} onChange={trocarPais} />
                </div>
                <div>
                    <label className={rotulo}>{tx('{doc} do aluno', { doc: tx(dados.rotulo) })}</label>
                    <input autoFocus value={numero} onChange={(e) => setNumero(mascararNumeroDocumento(pais, e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') aplicar(); }}
                        inputMode={pais === 'PP' ? 'text' : 'numeric'} placeholder={dados.exemplo} className={`${campo} font-mono ${numero && !valido ? 'border-rose-400 dark:border-rose-500/60' : ''}`} />
                    {numero && !valido && <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1.5">{pais === 'BR' ? tx('CPF inválido: confira os números.') : tx('O {doc} informado não está no formato certo. Exemplo: {exemplo}', { doc: tx(dados.rotulo), exemplo: dados.exemplo })}</p>}
                    {valido && pais !== 'BR' && <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400 mt-1.5">{tx('Vai ficar no campo do CPF como {doc}.', { doc: documentoParaMostrar(chave) })}</p>}
                </div>
            </div>
        </Janela>
    );
};

// ---------- 2-A: corrigir o CPF do cadastro (e 3-C, se não for a mesma pessoa) ----------
const CorrigirCpfCadastro = ({ linha, onCorrigido, onSemCampo, onFechar }) => {
    const antigo = linha.cadastroAntigo || {};
    const [previa, setPrevia] = useState(null);
    const [erro, setErro] = useState('');
    const [motivo, setMotivo] = useState(MOTIVOS_CPF[0]);
    const [outro, setOutro] = useState('');
    const [gravando, setGravando] = useState(false);

    useEffect(() => {
        let vivo = true;
        previaCorrecaoCpf(antigo.id, linha.cpf).then(r => {
            if (!vivo) return;
            if (r.ok) setPrevia(r.previa || { jaCorrigido: true });
            else setErro(r.erro);
        });
        return () => { vivo = false; };
    }, [antigo.id, linha.cpf]);

    const motivoFinal = motivo === 'OUTRO' ? outro.trim() : motivo; // gravado em português (histórico)
    const corrigir = async () => {
        if (!motivoFinal) return avisar(tx('Escreva o motivo.'), 'atencao');
        setGravando(true);
        const r = await corrigirCpfAluno(antigo.id, linha.cpf, `${motivoFinal} (Smart Paste)`);
        setGravando(false);
        if (!r.ok) { setErro(r.erro); return; }
        avisar(tx('CPF do cadastro corrigido: {antes} → {depois}.', { antes: documentoParaMostrar(antigo.cpf), depois: documentoParaMostrar(linha.cpf) }), 'sucesso');
        onCorrigido();
    };

    return (
        <Janela titulo={tx('Corrigir o CPF do cadastro')} subtitulo={linha.nome} icone={UserCheck} onFechar={onFechar} camada="z-[260]" fecharNoFundo={false} largura={640}
            rodape={<div className="flex flex-wrap justify-end gap-2 w-full">
                <button type="button" onClick={onFechar} className={btnSecundario}>{tx('Cancelar')}</button>
                <button type="button" onClick={corrigir} disabled={gravando || !previa || Boolean(erro)} className={btnPrincipal}>
                    {gravando && <Loader2 className="w-4 h-4 animate-spin" />}{tx('Corrigir o CPF')}
                </button>
            </div>}>
            <div className="space-y-4">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{tx('Mesmo nome e mesmo e-mail ou telefone: é a mesma pessoa, com o CPF diferente no nosso cadastro. O TECACE é a referência.')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                        <p className={rotulo}>{tx('No nosso cadastro hoje')}</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white uppercase">{antigo.nome}</p>
                        <p className="text-sm font-mono font-bold text-rose-600 line-through dark:text-rose-400">{documentoParaMostrar(antigo.cpf)}</p>
                        <p className="text-[11px] font-bold text-slate-500 mt-1 dark:text-slate-400">
                            {previa ? tx('Vai junto: {lista}', { lista: resumoDoQueVaiJunto(previa) }) : erro ? '' : tx('Conferindo...')}
                        </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                        <p className={rotulo}>{tx('Na planilha do TECACE')}</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white uppercase">{linha.nome}</p>
                        <p className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400">{documentoParaMostrar(linha.cpf)}</p>
                        <p className="text-[11px] font-bold text-slate-500 mt-1 dark:text-slate-400">{tx('Passa a ser o CPF do cadastro.')}</p>
                    </div>
                </div>
                {erro && (
                    <p className="flex gap-2 items-start text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-3 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400">
                        <AlertTriangle className="w-4 h-4 shrink-0" />{erro}
                    </p>
                )}
                <div>
                    <label className={rotulo}>{tx('Motivo (obrigatório)')}</label>
                    <select value={motivo} onChange={(e) => setMotivo(e.target.value)} className={campo}>
                        {MOTIVOS_CPF.map(m => <option key={m} value={m}>{tx(m)}</option>)}
                        <option value="OUTRO">{tx('Outro')}</option>
                    </select>
                    {motivo === 'OUTRO' && <input value={outro} onChange={(e) => setOutro(e.target.value)} placeholder={tx('Escreva o motivo')} className={`${campo} mt-2`} />}
                </div>
                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2">{tx('Não é a mesma pessoa (ex.: mãe e filha com o mesmo e-mail)?')}</p>
                    <button type="button" onClick={onSemCampo} className="text-[11px] font-black uppercase tracking-widest text-blue-600 hover:underline dark:text-blue-400">
                        {linha.campoConflito === 'telefone' ? tx('Importar sem o telefone') : tx('Importar sem o e-mail')}
                    </button>
                </div>
            </div>
        </Janela>
    );
};

// ---------- 3-C: dado de outro aluno ----------
const CorrigirDado = ({ linha, onSemCampo, onDigitado, onFechar }) => {
    const ehTel = linha.campoConflito === 'telefone';
    const [valor, setValor] = useState('');
    const limpo = ehTel ? telefoneSem55(valor) : normalizarEmail(valor);
    const valido = ehTel ? (validarTelefone(limpo) && !telefoneFalso(limpo)) : (validarEmail(limpo) && !emailFalso(limpo));
    const atual = ehTel ? formatarTelefone(linha.telefone) : linha.email;
    const aplicar = () => { if (valido) onDigitado(limpo); };

    return (
        <Janela titulo={ehTel ? tx('Telefone de outro aluno') : tx('E-mail de outro aluno')} subtitulo={linha.nome} icone={Mail} onFechar={onFechar} camada="z-[260]" fecharNoFundo={false}
            rodape={<div className="flex flex-wrap justify-end gap-2 w-full">
                <button type="button" onClick={onFechar} className={btnSecundario}>{tx('Cancelar')}</button>
                <button type="button" onClick={onSemCampo} className={btnSecundario}>{ehTel ? tx('Importar sem o telefone') : tx('Importar sem o e-mail')}</button>
                <button type="button" onClick={aplicar} disabled={!valido} className={btnPrincipal}>{tx('Usar o novo')}</button>
            </div>}>
            <div className="space-y-4">
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{linha.conflitoMsg}</p>
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {tx('Na planilha: {valor}. Se for outra pessoa usando o mesmo dado, digite o certo ou importe sem ele (o cadastro fica incompleto e o sistema cobra na próxima venda).', { valor: atual || '—' })}
                </p>
                <div>
                    <label className={rotulo}>{ehTel ? tx('Telefone certo') : tx('E-mail certo')}</label>
                    <input autoFocus value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') aplicar(); }}
                        inputMode={ehTel ? 'tel' : 'email'} placeholder={ehTel ? '(00) 00000-0000' : 'aluno@email.com'} className={campo} />
                    {valor && !valido && <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1.5">{ehTel ? tx('Telefone inválido: DDD e número.') : tx('O formato do e-mail é inválido.')}</p>}
                </div>
            </div>
        </Janela>
    );
};

export default function JanelaCorrigirImportacao({ modo, linha, onDocumento, onCpfCorrigido, onSemCampo, onCampo, onFechar }) {
    if (!linha) return null;
    if (modo === 'documento') return <ConferirDocumento linha={linha} onAplicar={onDocumento} onFechar={onFechar} />;
    if (modo === 'cpf') return <CorrigirCpfCadastro linha={linha} onCorrigido={onCpfCorrigido} onSemCampo={onSemCampo} onFechar={onFechar} />;
    return <CorrigirDado linha={linha} onSemCampo={onSemCampo} onDigitado={onCampo} onFechar={onFechar} />;
}
