// Teste da regra do documento do aluno (CPF ou documento de fora). Só dados inventados.
// Rodar: node scripts/teste-documento-estrangeiro.mjs
import {
    paisDoDocumento, chaveDocumento, numeroDoDocumento, documentoValido, documentoCompleto,
    formatarDocumento, mascararNumeroDocumento, documentoParaMostrar, rotuloDocumento, reconhecerDocumentoTecace,
    validarCPFBrasil,
} from '../src/components/documento.js';
import { mascaraCPF, validarCPF, validarCPFBrasil as validarCPFBrasilUtils, parseSmartPaste } from '../src/pages/CadastroGeral/utilsAlunos.js';

let ok = 0, falhas = 0;
const t = (nome, recebido, esperado) => {
    const igual = JSON.stringify(recebido) === JSON.stringify(esperado);
    if (igual) ok++; else { falhas++; console.log(`✗ ${nome}\n   esperado: ${JSON.stringify(esperado)}\n   recebido: ${JSON.stringify(recebido)}`); }
};

const CPF = '12345678909'; // CPF de exemplo (válido pelos dígitos, inventado)

// País
t('CPF puro é Brasil', paisDoDocumento(CPF), 'BR');
t('CPF com pontos é Brasil', paisDoDocumento('123.456.789-09'), 'BR');
t('US é EUA', paisDoDocumento('US123456789'), 'US');
t('AR é Argentina', paisDoDocumento('AR12345678'), 'AR');
t('PP é passaporte', paisDoDocumento('PPAB12345'), 'PP');
t('vazio é Brasil', paisDoDocumento(''), 'BR');
t('só a sigla não é documento de fora', paisDoDocumento('US'), 'BR');

// Chave (como fica no banco)
t('CPF com máscara vira só números', chaveDocumento('123.456.789-09'), CPF);
t('SSN digitado vira US+9', chaveDocumento('123-45-6789', 'US'), 'US123456789');
t('DNI digitado vira AR', chaveDocumento('12.345.678', 'AR'), 'AR12345678');
t('passaporte em minúsculas', chaveDocumento('ab 123-456', 'PP'), 'PPAB123456');
t('chave já com sigla não duplica', chaveDocumento('US123456789', 'US'), 'US123456789');
t('reconhece a chave guardada', chaveDocumento('us-123-45-6789'), 'US123456789');
t('Brasil explícito tira letras', chaveDocumento('123.456.789-09', 'BR'), CPF);
t('vazio no país de fora fica vazio', chaveDocumento('', 'US'), '');
t('número sem sigla', numeroDoDocumento('AR12345678'), '12345678');

// Válido / completo
t('CPF válido', documentoValido(CPF), true);
t('CPF com dígito errado', documentoValido('12345678900'), false);
t('SSN válido', documentoValido('US123456789'), true);
t('SSN com 8 números', documentoValido('US12345678'), false);
t('SSN área 000', documentoValido('US000456789'), false);
t('SSN repetido', documentoValido('US111111111'), false);
t('DNI 7 números', documentoValido('AR1234567'), true);
t('DNI 9 números', documentoValido('AR123456789'), false);
t('passaporte 9', documentoValido('PPAB1234567'), true);
t('passaporte só letras', documentoValido('PPABCDEFG'), false);
t('passaporte 10 (não cabe)', documentoValido('PPAB12345678'), false);
t('CPF de 11 é completo mesmo inválido (regra antiga)', documentoCompleto('11111111111'), true);
t('CPF de 10 não é completo', documentoCompleto('1234567890'), false);
t('SSN completo', documentoCompleto('US123456789'), true);
t('cabe no campo de 11', ['US123456789', 'AR12345678', 'PPAB1234567'].every(c => c.length <= 11), true);

// Máscara
t('máscara CPF', formatarDocumento(CPF), '123.456.789-09');
t('máscara SSN', formatarDocumento('US123456789'), '123-45-6789');
t('máscara DNI', formatarDocumento('AR12345678'), '12.345.678');
t('máscara DNI 7', formatarDocumento('AR1234567'), '1.234.567');
t('máscara passaporte', formatarDocumento('PPAB1234567'), 'AB1234567');
t('digitando SSN', mascararNumeroDocumento('US', '1234'), '123-4');
t('digitando CPF incompleto', mascararNumeroDocumento('BR', '1234567'), '123.456.7');
t('mostrar com bandeira', documentoParaMostrar('US123456789'), '🇺🇸 123-45-6789');
t('CPF sem bandeira', documentoParaMostrar(CPF), '123.456.789-09');
t('rótulo', [rotuloDocumento(CPF), rotuloDocumento('US123456789'), rotuloDocumento('AR1234567'), rotuloDocumento('PPAB12345')], ['CPF', 'SSN', 'DNI', 'Passaporte']);

// Smart Paste do TECACE (3-A)
t('TECACE 000-00-0000 vira EUA', reconhecerDocumentoTecace('123-45-6789'), 'US123456789');
t('TECACE CPF não é EUA', reconhecerDocumentoTecace('123.456.789-09'), null);
t('TECACE 9 números sem traço não é EUA', reconhecerDocumentoTecace('123456789'), null);

// utilsAlunos: as funções antigas reconhecem os dois; colaborador só CPF
t('mascaraCPF com CPF igual a antes', mascaraCPF('12345678909'), '123.456.789-09');
t('mascaraCPF com SSN mostra a bandeira', mascaraCPF('US123456789'), '🇺🇸 123-45-6789');
t('mascaraCPF digitando CPF (como antes)', mascaraCPF('1234'), '123.4');
t('validarCPF aceita SSN (aluno)', validarCPF('US123456789'), true);
t('validarCPFBrasil recusa SSN (colaborador)', validarCPFBrasilUtils('US123456789'), false);
t('validarCPFBrasil aceita CPF', validarCPFBrasil(CPF), true);

// Smart Paste: linha do TECACE (sem cabeçalho) com SSN e com CPF
const colar = [
    ['001', 'FULANA DE TESTE', 'fulana@teste.com', '5531988887777', 'ATIVO', '123-45-6789', '01/01/2026', '00028 - SANTA INES', 'F'].join('\t'),
    ['002', 'CICLANO DE TESTE', 'ciclano@teste.com', '5531977776666', 'ATIVO', '123.456.789-09', '01/01/2026', '00028 - SANTA INES', 'M'].join('\t'),
].join('\n');
const lidas = parseSmartPaste(colar);
t('Smart Paste: SSN vira US', lidas[0]?.cpf, 'US123456789');
t('Smart Paste: SSN não é inválido', lidas[0]?.status !== 'CPF INVÁLIDO', true);
t('Smart Paste: SSN mostrado com bandeira', lidas[0]?.cpf_mascarado, '🇺🇸 123-45-6789');
t('Smart Paste: CPF continua igual', lidas[1]?.cpf, CPF);

// Telefone de fora (letra A, 10/12/2026)
const doc = await import('../src/components/documento.js');
const utilsA = await import('../src/pages/Alunos/utils.js');
const { formatarTelefone } = await import('../src/pages/CadastroGeral/utilsAlunos.js');
t('Tel de fora: +1 é de fora', doc.ehTelefoneInternacional('+1 305 555 0100'), true);
t('Tel do Brasil não é de fora', doc.ehTelefoneInternacional('(31) 98888-7777'), false);
t('Tel de fora: +1 válido', doc.problemaTelefoneInternacional('+1 305 555 0100'), '');
t('Tel de fora: +54 válido', doc.problemaTelefoneInternacional('+54 9 11 5555-0100'), '');
t('Tel de fora: +55 recusado', doc.problemaTelefoneInternacional('+55 31 98888-7777'), 'brasil');
t('Tel de fora: curto recusado', doc.problemaTelefoneInternacional('+1 555'), 'curto');
t('Tel de fora: letra recusada', doc.problemaTelefoneInternacional('+1 305 ABC 0100'), 'formato');
t('Tel de fora gravado com +', doc.telefoneInternacionalParaGravar('+1 (305) 555-0100'), '+13055550100');
t('Tel de fora mostrado (EUA)', formatarTelefone('+13055550100'), '+1 (305) 555-0100');
t('Tel de fora mostrado na ficha', utilsA.formatarTelefone('+5491155550100'), '+5491155550100');
t('Tel do Brasil continua igual', formatarTelefone('31988887777'), '(31) 98888-7777');
const colar2 = [
    ['003', 'BELTRANA DE TESTE', 'beltrana@teste.com', '+1 305 555 0100', 'ATIVO', '123-45-6789', '01/01/2026', '00028 - SANTA INES', 'F'].join('\t'),
    ['004', 'FULANO DE TESTE', 'fulano@teste.com', '+1 305 555 0101', 'ATIVO', '123.456.789-09', '01/01/2026', '00028 - SANTA INES', 'M'].join('\t'),
].join('\n');
const lidas2 = parseSmartPaste(colar2);
t('Smart Paste: SSN com telefone +1 fica com +', lidas2[0]?.telefone, '+13055550100');
t('Smart Paste: CPF com telefone +1 não vira de fora', lidas2[1]?.telefone === '+13055550101', false);

console.log(`\nDocumento estrangeiro: ${ok} ok, ${falhas} falha(s)`);
if (falhas) process.exit(1);
