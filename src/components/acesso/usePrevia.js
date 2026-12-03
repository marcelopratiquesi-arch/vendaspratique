import { useEffect, useState } from 'react';
import { tx } from '../../i18n/traduzir.js';
import { previaTemporario } from './acessoBanco.js';
import { calcularValeAte, hojeEmBrasilia } from './regrasAcesso.js';

// Prévia da data final: pede ao banco (hora do servidor); sem resposta, mostra a conta local avisando
export const usePrevia = (prazo, data, id = null) => {
    const [previa, setPrevia] = useState(null);
    useEffect(() => {
        let vivo = true;
        if (!prazo || (prazo === 'data' && !data)) { setPrevia(null); return undefined; }
        previaTemporario(prazo, data, id)
            .then(r => { if (vivo) setPrevia({ ...r, doBanco: true }); })
            .catch(e => {
                if (!vivo) return;
                const hoje = hojeEmBrasilia();
                const fim = id ? null : calcularValeAte(prazo, hoje, data);
                setPrevia(fim ? { inicio: hoje, vale_ate: fim, doBanco: false } : { erro: e.message || tx('Data inválida.') });
            });
        return () => { vivo = false; };
    }, [prazo, data, id]);
    return previa;
};
