// Botões de país na frente do CPF (decisão do dono, 10/12/2026): Brasil (padrão), EUA, Argentina e Outro país.
// Só para ALUNO. Colaborador continua só com CPF.
import { PAISES_DOCUMENTO } from './documento.js';
import { tx } from '../i18n/traduzir.js';
import BandeiraPais from './BandeiraPais.jsx';

export default function BotoesPaisDocumento({ pais = 'BR', onChange, disabled = false }) {
    return (
        <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={tx('País do documento')}>
            {PAISES_DOCUMENTO.map(p => {
                const ativo = p.id === pais;
                return (
                    <button
                        key={p.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange?.(p.id)}
                        title={tx('{pais}: {doc}', { pais: tx(p.nome), doc: tx(p.rotulo) })}
                        aria-pressed={ativo}
                        className={`max-md:min-h-9 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-all disabled:opacity-50 ${ativo
                            ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                            : 'bg-white border-slate-200 text-slate-500 hover:border-blue-300 hover:text-blue-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:text-blue-300'}`}
                    >
                        <BandeiraPais pais={p.id} />
                        <span>{tx(p.rotulo)}</span>
                    </button>
                );
            })}
        </div>
    );
}
