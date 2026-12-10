// ==========================================
// DOCUMENTO DO ALUNO: CPF (Brasil) ou documento de fora (decisão do dono, 10/12/2026)
// ==========================================
// O documento fica no MESMO campo "cpf" do banco. O CPF brasileiro continua só com os 11 números.
// O de fora ganha a sigla do país na frente, para nunca bater com um CPF:
//   EUA       → "US" + SSN (9 números)          ex.: US214690067
//   Argentina → "AR" + DNI (7 ou 8 números)     ex.: AR12345678
//   Outro país→ "PP" + passaporte (5 a 9 letras/números) ex.: PPAB1234567
// O campo alunos.cpf tem no máximo 11 caracteres: por isso o passaporte vai até 9.
// A MESMA regra está no banco na função doc_chave / doc_completo
// (sql/2026-12-10-documento-estrangeiro/). Mudou uma, mudar a outra.
// COLABORADOR continua só com CPF (decisão 2-A): para ele use validarCPFBrasil.

export const PAISES_DOCUMENTO = [
    { id: 'BR', bandeira: '🇧🇷', nome: 'Brasil', rotulo: 'CPF', exemplo: '000.000.000-00' },
    { id: 'US', bandeira: '🇺🇸', nome: 'EUA', rotulo: 'SSN', exemplo: '000-00-0000' },
    { id: 'AR', bandeira: '🇦🇷', nome: 'Argentina', rotulo: 'DNI', exemplo: '00.000.000' },
    { id: 'PP', bandeira: '🌎', nome: 'Outro país', rotulo: 'Passaporte', exemplo: 'AB1234567' },
];

const SIGLAS = ['US', 'AR', 'PP'];

export const dadosDoPais = (pais) => PAISES_DOCUMENTO.find(p => p.id === pais) || PAISES_DOCUMENTO[0];

// De qual país é o documento guardado (sem sigla = Brasil)
export const paisDoDocumento = (valor) => {
    const s = String(valor ?? '').trim().toUpperCase();
    const sigla = s.slice(0, 2);
    return SIGLAS.includes(sigla) && /[A-Z0-9]/.test(s.slice(2)) ? sigla : 'BR';
};

export const ehDocumentoEstrangeiro = (valor) => paisDoDocumento(valor) !== 'BR';

// Só o número, sem a sigla (o que a pessoa digita na caixa)
const limparParte = (pais, texto) => {
    const s = String(texto ?? '').toUpperCase();
    return pais === 'PP' ? s.replace(/[^A-Z0-9]/g, '') : s.replace(/\D/g, '');
};

export const numeroDoDocumento = (valor) => {
    const pais = paisDoDocumento(valor);
    const s = String(valor ?? '').trim();
    return pais === 'BR' ? s.replace(/\D/g, '') : limparParte(pais, s.slice(2));
};

// Como fica no banco. Com "pais", monta a partir do que foi digitado na caixa;
// sem "pais", reconhece pela sigla (sem sigla = CPF, só números).
export const chaveDocumento = (valor, pais) => {
    if (pais && pais !== 'BR') {
        const s = String(valor ?? '').trim().toUpperCase();
        // Se já veio com a sigla do mesmo país, não duplica
        const resto = s.startsWith(pais) && paisDoDocumento(s) === pais ? s.slice(2) : s;
        const numero = limparParte(pais, resto);
        return numero ? pais + numero : '';
    }
    if (pais === 'BR') return String(valor ?? '').replace(/\D/g, '');
    const achado = paisDoDocumento(valor);
    if (achado === 'BR') return String(valor ?? '').replace(/\D/g, '');
    const numero = limparParte(achado, String(valor).trim().slice(2));
    return numero ? achado + numero : '';
};

// CPF brasileiro de verdade (dígitos conferidos)
export const validarCPFBrasil = (cpf) => {
    const limpo = String(cpf ?? '').replace(/\D/g, '');
    if (limpo.length !== 11 || /^(\d)\1+$/.test(limpo)) return false;
    let soma = 0; let resto;
    for (let i = 1; i <= 9; i++) soma += parseInt(limpo.substring(i - 1, i)) * (11 - i);
    resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    if (resto !== parseInt(limpo.substring(9, 10))) return false;
    soma = 0;
    for (let i = 1; i <= 10; i++) soma += parseInt(limpo.substring(i - 1, i)) * (12 - i);
    resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    return resto === parseInt(limpo.substring(10, 11));
};

// Documento de fora com o formato certo
const estrangeiroValido = (pais, numero) => {
    if (pais === 'US') {
        // SSN: 9 números; área não pode ser 000 nem 666; grupo não 00; série não 0000
        return /^\d{9}$/.test(numero) && !/^(\d)\1+$/.test(numero)
            && !/^(000|666)/.test(numero) && numero.slice(3, 5) !== '00' && numero.slice(5) !== '0000';
    }
    if (pais === 'AR') return /^\d{7,8}$/.test(numero) && !/^(\d)\1+$/.test(numero);
    if (pais === 'PP') return /^[A-Z0-9]{5,9}$/.test(numero) && /\d/.test(numero) && !/^(.)\1+$/.test(numero);
    return false;
};

// Documento válido (CPF com os dígitos conferidos; de fora pelo formato do país)
export const documentoValido = (valor) => {
    const pais = paisDoDocumento(valor);
    if (pais === 'BR') return validarCPFBrasil(valor);
    return estrangeiroValido(pais, numeroDoDocumento(valor));
};

// "Completo" = o que antes era "tem 11 números": CPF com 11 números ou documento de fora válido
export const documentoCompleto = (valor) => {
    const pais = paisDoDocumento(valor);
    if (pais === 'BR') return String(valor ?? '').replace(/\D/g, '').length === 11;
    return estrangeiroValido(pais, numeroDoDocumento(valor));
};

// Máscara do número enquanto digita (sem a sigla)
export const mascararNumeroDocumento = (pais, digitado) => {
    const n = limparParte(pais || 'BR', digitado);
    if (!pais || pais === 'BR') {
        return n.slice(0, 11)
            .replace(/(\d{3})(\d)/, '$1.$2')
            .replace(/(\d{3})(\d)/, '$1.$2')
            .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    }
    if (pais === 'US') {
        const d = n.slice(0, 9);
        if (d.length <= 3) return d;
        if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
        return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
    }
    if (pais === 'AR') {
        const d = n.slice(0, 8);
        return d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    return n.slice(0, 9);
};

// Como mostrar o documento guardado (sem a bandeira)
export const formatarDocumento = (valor) => {
    if (valor === null || valor === undefined || valor === '') return '';
    const pais = paisDoDocumento(valor);
    return mascararNumeroDocumento(pais, numeroDoDocumento(valor));
};

// "CPF", "SSN", "DNI" ou "Passaporte"
export const rotuloDocumento = (valor) => dadosDoPais(paisDoDocumento(valor)).rotulo;

// Bandeira só para documento de fora (o CPF fica como sempre foi)
export const bandeiraDocumento = (valor) => (ehDocumentoEstrangeiro(valor) ? dadosDoPais(paisDoDocumento(valor)).bandeira : '');

// Documento para mostrar com a bandeira na frente, quando é de fora
export const documentoParaMostrar = (valor) => {
    const texto = formatarDocumento(valor);
    const bandeira = bandeiraDocumento(valor);
    return bandeira && texto ? `${bandeira} ${texto}` : texto;
};

// Smart Paste (decisão 3-A): "Documento" do TECACE no formato americano 000-00-0000 vira SSN dos EUA.
// Só esse formato exato (com os traços); qualquer outro continua como CPF.
export const reconhecerDocumentoTecace = (texto) => {
    const s = String(texto ?? '').trim();
    if (/^\d{3}-\d{2}-\d{4}$/.test(s)) {
        const chave = 'US' + s.replace(/\D/g, '');
        return estrangeiroValido('US', chave.slice(2)) ? chave : null;
    }
    return null;
};

// ==========================================
// TELEFONE DE FORA (10/12/2026, decisão do dono "letra A"): só para aluno com documento de fora.
// Fica gravado com "+" e o código do país (ex.: "+13055551234"), para nunca ser confundido com DDD do Brasil.
// A trava de telefone único do banco compara só os números, então continua valendo.
// ==========================================
export const ehTelefoneInternacional = (tel) => /^\s*\+/.test(String(tel || ''));

// '' = ok; senão o motivo
export const problemaTelefoneInternacional = (tel) => {
    const bruto = String(tel || '');
    if (/[^\d\s()+-]/.test(bruto) || (bruto.match(/\+/g) || []).length > 1 || !/^\s*\+/.test(bruto)) return 'formato';
    const d = bruto.replace(/\D/g, '');
    if (d.length < 8) return 'curto';
    if (d.length > 15) return 'longo';
    if (d.startsWith('0')) return 'formato';
    if (d.startsWith('55')) return 'brasil';
    return '';
};

export const telefoneInternacionalParaGravar = (tel) => '+' + String(tel || '').replace(/\D/g, '');

export const telefoneInternacionalParaMostrar = (tel) => {
    const d = String(tel || '').replace(/\D/g, '');
    if (d.startsWith('1') && d.length === 11) return `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
    return '+' + d; // outros países: sem adivinhar onde fica o código do país
};
