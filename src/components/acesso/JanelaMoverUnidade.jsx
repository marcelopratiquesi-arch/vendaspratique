import React, { useState } from 'react';
import { ArrowRightLeft, Loader2 } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { avisar } from '../avisar.js';
import Janela from '../celular/Janela.jsx';
import { moverUnidade, responderMudanca } from './acessoBanco.js';
import { telefoneValido, postoDe } from './regrasAcesso.js';
import { NOME_FUNCAO, perguntasDoDestino } from './regrasFuncoes.js';
import { EscolhaPrazo, LinhaPrevia } from './AbaTemporarios.jsx';
import { usePrevia } from './usePrevia.js';

// Mover de unidade (03/12/2026, etapa 3). Dois usos: mover/pedir (unidade + pessoa) ou aprovar um pedido (pedido).
// Admin move direto; Mentor para unidade de outro Mentor manda pedido e NADA muda até o outro aprovar.
// "Mover o cadastro na Equipe" e "subir o Aspira" já vêm marcados Sim (decisão do dono). Quem decide é o banco.
const campo = 'w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:border-slate-700 dark:text-white';
const rotulo = 'block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1 dark:text-slate-400';
const opcao = (marcada) => `min-h-10 px-3 py-2 rounded-xl border text-[12px] font-black uppercase tracking-wide text-left ${marcada ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'}`;
const SimNao = ({ titulo, valor, mudar }) => (
    <div>
        <span className={rotulo}>{titulo}</span>
        <div className="flex gap-1.5">
            <button type="button" onClick={() => mudar(true)} aria-pressed={valor} className={opcao(valor)}>{tx('Sim')}</button>
            <button type="button" onClick={() => mudar(false)} aria-pressed={!valor} className={opcao(!valor)}>{tx('Não')}</button>
        </div>
    </div>
);

const JanelaMoverUnidade = ({ unidade, pessoa, de, lideres = [], pedido = null, mudancas, todas = [], ehAdmin, onFechar, onFeito }) => {
    const [para, setPara] = useState(pedido?.para_unidade || '');
    const [posto, setPosto] = useState(pedido?.para_posto || (de === 'ASPIRA' ? 'ASPIRA' : 'TITULAR'));
    const [escolha, setEscolha] = useState('');
    const [subir, setSubir] = useState(true);
    const [equipe, setEquipe] = useState(true);
    const [prazo, setPrazo] = useState('30d');
    const [data, setData] = useState('');
    const [motivo, setMotivo] = useState('');
    const [salvando, setSalvando] = useState(false);
    const previa = usePrevia(prazo, data);

    const origem = pedido?.de_unidade || unidade;
    const nome = pedido?.nome || pessoa?.nome || pessoa?.email;
    // Sem a lista do banco (SQL não rodado) as unidades vêm da própria tela e o aviso aparece ao confirmar
    const unidades = (mudancas?.unidades || todas.map(u => u.unidade)).filter(u => u !== origem);
    const precisaPedido = !pedido && !!para && !ehAdmin && !!mudancas && !mudancas.minhas.includes(para);
    const ocupantes = pedido ? (pedido.ocupantes || []) : (todas.find(u => u.unidade === para)?.lideres || []);
    const destino = (para && !precisaPedido) ? perguntasDoDestino({ posto, ocupantes, ehAdmin }) : { ocupante: null, opcoes: [], bloqueado: false };
    const { ocupante, outroPosto, opcoes, bloqueado } = destino;
    const viraTemp = !!ocupante && escolha === 'TEMPORARIO';
    const semTelefone = viraTemp && !telefoneValido(ocupante.telefone);
    const aspira = !pedido && de === 'TITULAR' ? lideres.find(l => postoDe(l) === 'ASPIRA') || null : null;
    const funcao = (f) => tx(NOME_FUNCAO[f]);
    const rotuloEscolha = { OUTRO_POSTO: tx('Vira {posto}', { posto: funcao(outroPosto || 'ASPIRA') }), TEMPORARIO: tx('Vira líder temporário'), SAIR: tx('Sai da unidade') };

    const confirmar = async () => {
        if (!para) { avisar(tx('Escolha a unidade nova.'), 'atencao'); return; }
        if (ocupante && !escolha) { avisar(tx('Escolha o que acontece com quem está na vaga.'), 'atencao'); return; }
        if (!pedido && motivo.trim().length < 5) { avisar(tx('Informe o motivo (mínimo 5 letras).'), 'atencao'); return; }
        if (viraTemp && prazo === 'data' && !data) { avisar(tx('Escolha o prazo.'), 'atencao'); return; }
        setSalvando(true);
        try {
            const extra = { ocupante: ocupante ? escolha : null, prazo: viraTemp ? prazo : null, data: viraTemp && prazo === 'data' ? data : null };
            const r = pedido
                ? await responderMudanca({ id: pedido.id, aprovar: true, resposta: motivo.trim() || null, ...extra })
                : await moverUnidade({ email: pessoa.email, de: origem, para, posto, subirAspira: !!aspira && subir, moverEquipe: equipe, motivo: motivo.trim(), ...extra });
            if (r?.situacao === 'PEDIDO') avisar(tx('Pedido enviado. Nada muda até o Mentor de {unidade} aprovar.', { unidade: para }), 'sucesso');
            else {
                avisar(tx('{nome} agora está em {unidade}.', { nome, unidade: para }), 'sucesso');
                if (r?.equipe === 'NAO_ACHOU' || r?.equipe === 'MAIS_DE_UM') avisar(tx('O cadastro na Equipe NÃO foi movido (não achei um único cadastro desta pessoa). Confira em Cadastros, Equipe.'), 'atencao');
            }
            onFeito();
        } catch (e) { avisar(e.message || tx('Não foi possível concluir.'), 'erro'); setSalvando(false); }
    };

    return (
        <Janela titulo={pedido ? tx('Aprovar mudança de unidade') : tx('Mover de unidade')} subtitulo={`${nome} · ${origem}`} icone={ArrowRightLeft} onFechar={onFechar} fecharNoFundo={false}
            rodape={<>
                <button type="button" onClick={onFechar} className="h-10 px-4 rounded-xl text-[12px] font-black uppercase tracking-widest text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{tx('Cancelar')}</button>
                <button type="button" onClick={confirmar} disabled={salvando || bloqueado}
                    className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5">
                    {salvando && <Loader2 className="w-4 h-4 animate-spin" />}{pedido ? tx('Aprovar') : precisaPedido ? tx('Enviar pedido') : tx('Confirmar')}
                </button>
            </>}>
            <div className="space-y-4">
                {pedido ? (
                    <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                        {tx('{quem} pediu: {de} → {para}, como {funcao}.', { quem: pedido.pedido_por_nome, de: origem, para, funcao: funcao(posto) })}
                        <span className="block text-slate-500 dark:text-slate-400">{tx('Motivo')}: {pedido.motivo}</span>
                    </p>
                ) : (<>
                    <label className="block">
                        <span className={rotulo}>{tx('Unidade nova')}</span>
                        <select value={para} onChange={e => { setPara(e.target.value); setEscolha(''); }} className={campo}>
                            <option value="">{tx('Escolher...')}</option>
                            {unidades.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                    </label>
                    <div>
                        <span className={rotulo}>{tx('Função na unidade nova')}</span>
                        <div className="flex gap-1.5">
                            {['TITULAR', 'ASPIRA'].map(p => <button key={p} type="button" onClick={() => { setPosto(p); setEscolha(''); }} aria-pressed={posto === p} className={opcao(posto === p)}>{funcao(p)}</button>)}
                        </div>
                    </div>
                </>)}

                {precisaPedido && <p className="text-[13px] font-bold text-amber-700 dark:text-amber-300">{tx('Esta unidade é de outro Mentor: vira um pedido. Nada muda até ele aprovar.')}</p>}
                {bloqueado && <p className="text-[13px] font-bold text-rose-600 dark:text-rose-400">{tx('A vaga está com um Admin ou Mentor: só o Admin pode mudar.')}</p>}

                {ocupante && !bloqueado && (
                    <div>
                        <span className={rotulo}>{tx('Hoje a vaga é de {nome}. O que acontece com essa pessoa?', { nome: ocupante.nome || ocupante.email })}</span>
                        <div className="flex flex-col sm:flex-row flex-wrap gap-1.5">
                            {opcoes.map(o => <button key={o} type="button" onClick={() => setEscolha(o)} aria-pressed={escolha === o} className={opcao(escolha === o)}>{rotuloEscolha[o]}</button>)}
                        </div>
                    </div>
                )}
                {viraTemp && (
                    <div className="space-y-2">
                        <span className={rotulo}>{tx('Prazo do temporário ({nome})', { nome: ocupante.nome || ocupante.email })}</span>
                        <EscolhaPrazo prazo={prazo} setPrazo={setPrazo} data={data} setData={setData} />
                        <LinhaPrevia previa={previa} />
                        <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-300">{tx('Temporário só entra com o Google. No fim do prazo perde o acesso a esta unidade.')}</p>
                        {semTelefone && <p className="text-[12px] font-bold text-rose-600 dark:text-rose-400">{tx('Esta pessoa está sem WhatsApp no login: o temporário pode ser recusado. Escolha outra opção.')}</p>}
                    </div>
                )}
                {escolha === 'SAIR' && <p className="text-[12px] font-bold text-rose-600 dark:text-rose-400">{tx('Atenção: quem sai perde o acesso agora (login de Líder fica inativo; nada é apagado).')}</p>}

                {aspira && <SimNao titulo={tx('Subir {nome} (Aspira) para Líder?', { nome: aspira.nome || aspira.email })} valor={subir} mudar={setSubir} />}
                {!pedido && <>
                    <SimNao titulo={tx('Mover também o cadastro na Equipe?')} valor={equipe} mudar={setEquipe} />
                    <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">{tx('As vendas antigas ficam na unidade onde foram feitas.')}</p>
                </>}

                <label className="block">
                    <span className={rotulo}>{pedido ? tx('Recado (opcional)') : tx('Motivo (obrigatório)')}</span>
                    <input value={motivo} onChange={e => setMotivo(e.target.value)} className={campo} />
                </label>
            </div>
        </Janela>
    );
};

export default JanelaMoverUnidade;
