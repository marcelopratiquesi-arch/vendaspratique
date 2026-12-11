// src/pages/AnaliseVendas/index.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useHojeIso, consumirAbaPedida, consumirRolarPedido, EVENTO_ABA_ANALISE } from './movimentoDiario.js';
import { avisarSubabaAtual } from '../../components/subAbas.js';
import { supabase } from '../../supabaseClient.js';
import { getMeses, safeIsoDate } from './utils.js';
import { regraDoGrupo } from './regrasGrupos.js';
import ModalTextoWhatsapp from './Modais.jsx';
import DashboardTab from './DashboardTab.jsx';
import MetasTab from './MetasTab.jsx';
import { useNutriTecaceMes } from './useNutriTecace.js';
import RelatorioTab from './RelatorioTab.jsx';
import RankingGlobalTab from './RankingGlobalTab.jsx';
import SaudeUnidadeTab from './SaudeUnidadeTab.jsx';
import { 
    BarChart3, Target, FileText, Trophy, RefreshCw, HeartPulse, ChartLine, SlidersHorizontal,
    Bookmark, Package, Briefcase, Users, X
} from 'lucide-react';
import { SeletorPeriodo, FiltroMultiplo, calcularPreset, ROTULO_ATALHO } from '../HistoricoVendas/FiltrosCompactos.jsx';
import { useI18n } from '../../i18n/I18nContext.jsx'; 
import { avisar } from '../../components/avisar.js';
import { abrirNoWhatsApp } from '../../components/whatsapp.js';
import { registrarEnvioRelatorio, ROTULO_TURNO } from '../Pendencias/relatorioFechamento.js';
import { tx } from '../../i18n/traduzir.js';
import './tabelaCelular.css';
import { podeVer } from '../../permissoes/catalogoPermissoes.js';
import BotaoCentralUnidade from '../../components/BotaoCentralUnidade.jsx';
import { useEhCelular } from '../../components/celular/ehCelular.js';

const getLocalISODate = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

// Nome de cada aba (título do cabeçalho e botões)
const ROTULO_ABA = {
    dashboard: 'Dashboard',
    visaoGeral: 'Metas da unidade',
    relatorio: 'Relatórios',
    rankingGlobal: 'Ranking global',
    saude: 'Saúde da unidade',
};

// unidades / setUnidadeGlobal: Visão da Rede do Dashboard (quadro "Planos por unidade"; clicar na unidade troca o seletor do topo)
const AnaliseDashboard = ({ usuarioLogado, vendas = [], visitantes = [], avaliacoes = [], planos = [], produtos = [], colaboradores = [], unidades = [], setUnidadeGlobal }) => {
    const { t } = useI18n(); 
    const mesesTraduzidos = getMeses(t); 

    // Aviso do Líder ("Lançar agora") pode pedir para abrir direto na aba Metas (card Movimentação)
    const [abaPrincipal, setAbaPrincipal] = useState(() => consumirAbaPedida() || 'dashboard');
    const [rolarParaMov, setRolarParaMov] = useState(() => consumirRolarPedido() && abaPrincipal === 'visaoGeral');
    useEffect(() => {
        const aoPedir = () => { const aba = consumirAbaPedida(); const rolar = consumirRolarPedido(); if (aba) { setAbaPrincipal(aba); setRolarParaMov(rolar && aba === 'visaoGeral'); } };
        window.addEventListener(EVENTO_ABA_ANALISE, aoPedir);
        return () => window.removeEventListener(EVENTO_ABA_ANALISE, aoPedir);
    }, []);
    useEffect(() => {
        if (!rolarParaMov || abaPrincipal !== 'visaoGeral') return undefined;
        const id = setTimeout(() => { document.getElementById('movimentacao-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setRolarParaMov(false); }, 400);
        return () => clearTimeout(id);
    }, [rolarParaMov, abaPrincipal]);
    // Botão "Filtros" do cabeçalho: mostra/esconde Consultores, Planos, Produtos e Serviços
    const [filtrosAbertos, setFiltrosAbertos] = useState(false);
    const ehCelular = useEhCelular(); // celular: botões do cabeçalho em 2 colunas e período na largura toda
    const [tipoFiltro, setTipoFiltro] = useState('mes');
    const [filtroMes, setFiltroMes] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
    const [filtroAno, setFiltroAno] = useState(new Date().getFullYear().toString());
    const [dataInicio, setDataInicio] = useState('');
    const [dataFim, setDataFim] = useState('');
    const [diaEspecifico, setDiaEspecifico] = useState(getLocalISODate());
    const [filtroUnidade, setFiltroUnidade] = useState('TODOS');
    // Atalho escolhido no menu de período (este_mes, hoje, 7d, mes, dia, personalizado...)
    const [presetPeriodo, setPresetPeriodo] = useState('este_mes');

    const [vendedoresOcultos, setVendedoresOcultos] = useState([]);
    const [planosOcultos, setPlanosOcultos] = useState([]);
    const [produtosOcultos, setProdutosOcultos] = useState([]);
    const [servicosOcultos, setServicosOcultos] = useState([]);
    const [catalogoGeral, setCatalogoGeral] = useState([]);

    const [metaNutri, setMetaNutri] = useState(0);
    const [metaProdutos, setMetaProdutos] = useState(0);
    const [metaPersonal, setMetaPersonal] = useState(0);
    const [metaAtivosMensal, setMetaAtivosMensal] = useState(0);
    const [metaNutriMensal, setMetaNutriMensal] = useState(0);
    const [metaPlusMensal, setMetaPlusMensal] = useState(0);
    const [metaPersMensal, setMetaPersMensal] = useState(0);
    const [ativosAtual, setAtivosAtual] = useState(0);

    const [isSalvandoMetas, setIsSalvandoMetas] = useState(false);
    const [isModalTextoOpen, setIsModalTextoOpen] = useState(false);
    const [textoEditavel, setTextoEditavel] = useState('');
    const [copiadoSucesso, setCopiadoSucesso] = useState(false);
    const [modalConfig, setModalConfig] = useState({ titulo: '', icone: 'send', cor: 'emerald' });

    const temVisaoGlobal = usuarioLogado?.role === 'ADMIN' || usuarioLogado?.role === 'MENTOR';
    const unidadeAtual = temVisaoGlobal ? filtroUnidade : usuarioLogado?.unidade;

    // Relógio: tela aberta na meia-noite vira sozinha. Períodos que dependem de hoje (Este mês, Hoje, Ontem,
    // Últimos X dias) são recalculados; no dia 1º as metas do mês novo aparecem zeradas sem recarregar a página.
    const hojeRelogio = useHojeIso();
    const diaAnteriorRef = useRef(hojeRelogio);
    const presetRef = useRef(presetPeriodo);
    useEffect(() => { presetRef.current = presetPeriodo; }, [presetPeriodo]);
    useEffect(() => {
        if (diaAnteriorRef.current === hojeRelogio) return;
        diaAnteriorRef.current = hojeRelogio;
        const preset = presetRef.current;
        if (preset === 'este_mes' || preset === 'mes_passado') {
            const ref = new Date();
            if (preset === 'mes_passado') ref.setMonth(ref.getMonth() - 1, 1);
            setTipoFiltro('mes');
            setFiltroMes(String(ref.getMonth() + 1).padStart(2, '0'));
            setFiltroAno(String(ref.getFullYear()));
            return;
        }
        if (['hoje', 'ontem', '3d', '7d', '15d', '30d'].includes(preset)) {
            const p = calcularPreset(preset);
            setTipoFiltro(p.tipo);
            if (p.tipo === 'dia') setDiaEspecifico(p.dia || '');
            if (p.tipo === 'periodo') { setDataInicio(p.inicio || ''); setDataFim(p.fim || ''); }
        }
    }, [hojeRelogio]);

    // Mês das METAS (o que aparece e o que é gravado): o mês escolhido no período; com "Hoje", "Últimos X dias",
    // um dia ou datas, vale o MÊS ATUAL (assim nunca grava meta no mês errado).
    const periodoEhUmMes = tipoFiltro === 'mes' && filtroMes && filtroMes !== 'TODOS' && filtroAno && filtroAno !== 'TODOS';
    const mesMetas = periodoEhUmMes ? filtroMes : hojeRelogio.slice(5, 7);
    const anoMetas = periodoEhUmMes ? filtroAno : hojeRelogio.slice(0, 4);
    // Nutri/Tecace (17/11/2026): total do MÊS no Tecace; só vale quando o período é um mês (null = só as vendas do sistema)
    const nutriTecace = useNutriTecaceMes({ ano: anoMetas, mes: mesMetas, ativo: !!periodoEhUmMes });

    const anosUnicos = ['TODOS', ...new Set(vendas.map(v => safeIsoDate(v.data).split('-')[0]))].filter(Boolean).sort((a,b) => b-a);
    if (anosUnicos.length === 1) anosUnicos.push(new Date().getFullYear().toString());

    const unidadesUnicas = ['TODOS', ...new Set(vendas.map(v => v.unidade))].filter(Boolean);

    useEffect(() => {
        const fetchCatalogo = async () => {
            const { data } = await supabase.from('catalogo').select('nome, tipo');
            if (data) setCatalogoGeral(data);
        };
        fetchCatalogo();
    }, []);

    const mapCatalogo = useMemo(() => {
        const map = new Map();
        catalogoGeral.forEach(c => map.set((c.nome || '').toUpperCase(), c));
        return map;
    }, [catalogoGeral]);

    const { planosVendidos, produtosVendidos, servicosVendidos, vendedoresUnicos } = useMemo(() => {
        const arrPlanos = [];
        const arrProds = [];
        const arrServs = [];
        const vendSet = new Set();
        const itemSet = new Set();

        const vendasBase = vendas.filter(v => {
            if (temVisaoGlobal && filtroUnidade !== 'TODOS' && v.unidade !== filtroUnidade) return false;
            if (!temVisaoGlobal && v.unidade !== usuarioLogado?.unidade) return false;
            if (!v.data && !v.created_at) return false;

            const dataRef = v.data || v.created_at;
            const isoDate = safeIsoDate(dataRef);
            const partes = isoDate.split('-');
            if (partes.length !== 3) return false;
            
            let y = partes[0];
            let m = partes[1];
            let d = partes[2];
            if (partes[2].length === 4) { y = partes[2]; m = partes[1]; d = partes[0]; }
            const dataFormatada = `${y}-${m}-${d}`;

            if (tipoFiltro === 'mes') return (filtroMes === 'TODOS' || m === filtroMes) && (filtroAno === 'TODOS' || y === filtroAno);
            if (tipoFiltro === 'periodo') return (!dataInicio || dataFormatada >= dataInicio) && (!dataFim || dataFormatada <= dataFim);
            if (tipoFiltro === 'dia') return !diaEspecifico || dataFormatada === diaEspecifico;
            return true;
        });

        vendasBase.forEach(v => {
            if (v.vendedor) vendSet.add(v.vendedor.toUpperCase());
            if (v.produto) itemSet.add(v.produto.toUpperCase());
        });

        Array.from(itemSet).sort().forEach(item => {
            const cat = mapCatalogo.get(item);
            // Item no grupo "Só Nutri adicional" (mesmo cadastrado como Produto) fica na lista de Planos do filtro
            // (decisão do dono, 10/12/2026: mais fácil de achar). Só muda a lista do botão Filtros, não as contas.
            const tipo = regraDoGrupo(item)?.chave === 'NUTRI' ? 'plano' : (cat ? cat.tipo.toLowerCase() : 'plano');

            if (tipo === 'plano') arrPlanos.push(item);
            else if (tipo === 'produto') arrProds.push(item);
            else if (tipo === 'servico' || tipo === 'serviço') arrServs.push(item);
            else arrPlanos.push(item);
        });

        return { 
            planosVendidos: arrPlanos, 
            produtosVendidos: arrProds, 
            servicosVendidos: arrServs,
            vendedoresUnicos: Array.from(vendSet).sort()
        };
    }, [vendas, mapCatalogo, temVisaoGlobal, filtroUnidade, usuarioLogado, tipoFiltro, filtroMes, filtroAno, dataInicio, dataFim, diaEspecifico]);

    const limparFiltros = () => {
        setTipoFiltro('mes');
        setFiltroMes(String(new Date().getMonth() + 1).padStart(2, '0'));
        setFiltroAno(new Date().getFullYear().toString());
        setDiaEspecifico(getLocalISODate());
        setDataInicio('');
        setDataFim('');
        if (temVisaoGlobal) setFiltroUnidade('TODOS');
        setVendedoresOcultos([]);
        setPlanosOcultos([]);
        setProdutosOcultos([]);
        setServicosOcultos([]);
        setPresetPeriodo('este_mes');
    };

    // Menu de período → filtros que esta tela já usa (mes / periodo / dia).
    // "Este mês" e "Mês passado" usam o modo mês, para as metas mensais continuarem funcionando.
    const aplicarPeriodo = (p) => {
        if (!p) return;
        if (p.preset === 'este_mes' || p.preset === 'mes_passado') {
            const ref = new Date();
            if (p.preset === 'mes_passado') ref.setMonth(ref.getMonth() - 1, 1);
            setPresetPeriodo(p.preset);
            setTipoFiltro('mes');
            setFiltroMes(String(ref.getMonth() + 1).padStart(2, '0'));
            setFiltroAno(String(ref.getFullYear()));
            return;
        }
        setPresetPeriodo(p.preset);
        setTipoFiltro(p.tipo);
        if (p.tipo === 'dia') setDiaEspecifico(p.dia || '');
        if (p.tipo === 'periodo') { setDataInicio(p.inicio || ''); setDataFim(p.fim || ''); }
        if (p.tipo === 'mes') { setFiltroMes(p.mes || 'TODOS'); setFiltroAno(p.ano || 'TODOS'); }
    };

    useEffect(() => {
        setVendedoresOcultos([]);
        setPlanosOcultos([]);
        setProdutosOcultos([]);
        setServicosOcultos([]);
    }, [filtroUnidade, filtroMes, filtroAno, diaEspecifico, dataInicio, dataFim, tipoFiltro]);

    useEffect(() => {
        const hoje = new Date();
        // Ranking global abre em "Este mês" (decisão do dono, 04/11/2026); Relatórios continuam em "Hoje"
        if (abaPrincipal === 'relatorio') {
            setPresetPeriodo('hoje');
            setTipoFiltro('dia');
            setDiaEspecifico(getLocalISODate());
        } else {
            setPresetPeriodo('este_mes');
            setTipoFiltro('mes');
            setFiltroMes(String(hoje.getMonth() + 1).padStart(2, '0'));
            setFiltroAno(hoje.getFullYear().toString());
        }
    }, [abaPrincipal]);

    // Abas pelas permissões (Configurações → Permissões, 06/11/2026). A aba Dashboard é a principal (sempre).
    // Ranking global também precisa da visão de várias unidades (Admin/Mentor com o topo em "Todas").
    const CODIGO_ABA = { visaoGeral: '302', relatorio: '303', rankingGlobal: '304', saude: '305' };
    const abaPermitida = (id) => id === 'dashboard' || (podeVer(usuarioLogado, CODIGO_ABA[id]) && (id !== 'rankingGlobal' || temVisaoGlobal));
    const abaMostrada = abaPermitida(abaPrincipal) ? abaPrincipal : 'dashboard';
    // Segurança extra: aba que deixou de ser permitida (perdeu a visão global ou o Admin desligou) volta ao Dashboard
    useEffect(() => {
        if (abaPrincipal !== abaMostrada) setAbaPrincipal(abaMostrada);
    }, [abaPrincipal, abaMostrada]);
    // Menu lateral (09/11/2026): avisa qual aba está aberta, para marcar a subaba em azul
    useEffect(() => { avisarSubabaAtual('analise', abaMostrada); }, [abaMostrada]);

    const unidadeDoUsuario = usuarioLogado?.unidade;
    useEffect(() => {
        const fetchMetas = async () => {
            const unidadeAlvo = temVisaoGlobal ? filtroUnidade : unidadeDoUsuario;
            if (!unidadeAlvo || unidadeAlvo === 'TODOS') {
                setMetaNutri(0); setMetaProdutos(0); setMetaPersonal(0);
                setMetaAtivosMensal(0); setMetaNutriMensal(0); setMetaPlusMensal(0); setMetaPersMensal(0);
                setAtivosAtual(0);
                return;
            }

            const { data } = await supabase
                .from('metas_unidades')
                .select('*')
                .eq('unidade', unidadeAlvo.toUpperCase())
                .eq('mes', mesMetas)
                .eq('ano', anoMetas)
                .maybeSingle();

            if (data) {
                setMetaNutri(data.meta_nutri || 0);
                setMetaProdutos(data.meta_produtos || 0);
                setMetaPersonal(data.meta_personal || 0);
                setMetaAtivosMensal(data.meta_ativos_mensal || 0);
                setMetaNutriMensal(data.meta_nutri_mensal || 0);
                setMetaPlusMensal(data.meta_plus_mensal || 0);
                setMetaPersMensal(data.meta_pers_mensal || 0);
                setAtivosAtual(data.ativos_atual || 0);
            } else {
                setMetaNutri(0); setMetaProdutos(0); setMetaPersonal(0);
                setMetaAtivosMensal(0); setMetaNutriMensal(0); setMetaPlusMensal(0); setMetaPersMensal(0);
                setAtivosAtual(0);
            }
        };

        fetchMetas();
    // Depende só do NOME da unidade (texto), não do objeto do usuário: o objeto é recriado a cada atualização do
    // sistema (ex.: venda nova em qualquer unidade) e isso relia as metas e APAGAVA o que estava sendo digitado.
    }, [mesMetas, anoMetas, filtroUnidade, unidadeDoUsuario, temVisaoGlobal]);

    const salvarMetasNuvem = async () => {
        const unidadeAlvo = temVisaoGlobal ? filtroUnidade : usuarioLogado?.unidade;
        if (!unidadeAlvo || unidadeAlvo === 'TODOS') {
            avisar(t('analytics.alerts.selectUnitSave', { defaultValue: "Atenção: Selecione uma unidade específica no filtro acima para poder salvar as metas." }));
            return;
        }

        setIsSalvandoMetas(true);
        const payload = {
            unidade: unidadeAlvo.toUpperCase(),
            mes: mesMetas,
            ano: anoMetas,
            meta_nutri: metaNutri,
            meta_produtos: metaProdutos,
            meta_personal: metaPersonal,
            meta_ativos_mensal: metaAtivosMensal,
            meta_nutri_mensal: metaNutriMensal,
            meta_plus_mensal: metaPlusMensal,
            meta_pers_mensal: metaPersMensal,
            ativos_atual: ativosAtual
        };

        const { error } = await supabase.from('metas_unidades').upsert(payload, { onConflict: 'unidade,mes,ano' });
        setIsSalvandoMetas(false);

        if (error) {
            console.error("Erro no banco:", error);
            avisar(tx("Erro ao salvar as metas no banco de dados."));
        } else {
            avisar(tx("Metas atualizadas com sucesso!"));
        }
    };

    const vendasFiltradas = useMemo(() => {
        return vendas.filter(v => {
            if (temVisaoGlobal && filtroUnidade !== 'TODOS' && v.unidade !== filtroUnidade) return false;
            if (!temVisaoGlobal && v.unidade !== usuarioLogado?.unidade) return false;
            
            const prodUpper = (v.produto || '').toUpperCase();
            const vendUpper = (v.vendedor || '').toUpperCase();

            if (vendedoresOcultos.includes(vendUpper)) return false;
            if (planosOcultos.includes(prodUpper)) return false;
            if (produtosOcultos.includes(prodUpper)) return false;
            if (servicosOcultos.includes(prodUpper)) return false;

            if (!v.data && !v.created_at) return false;

            const dataRef = v.data || v.created_at;
            const isoDate = safeIsoDate(dataRef);
            const partes = isoDate.split('-');
            if (partes.length !== 3) return false;
            
            let y = partes[0];
            let m = partes[1];
            let d = partes[2];
            if (partes[2].length === 4) { y = partes[2]; m = partes[1]; d = partes[0]; }
            const dataFormatada = `${y}-${m}-${d}`;

            if (tipoFiltro === 'mes') return (filtroMes === 'TODOS' || m === filtroMes) && (filtroAno === 'TODOS' || y === filtroAno);
            if (tipoFiltro === 'periodo') return (!dataInicio || dataFormatada >= dataInicio) && (!dataFim || dataFormatada <= dataFim);
            if (tipoFiltro === 'dia') return !diaEspecifico || dataFormatada === diaEspecifico;
            return true;
        });
    }, [vendas, temVisaoGlobal, filtroUnidade, usuarioLogado, tipoFiltro, filtroMes, filtroAno, dataInicio, dataFim, diaEspecifico, vendedoresOcultos, planosOcultos, produtosOcultos, servicosOcultos]);

    const visitantesFiltrados = visitantes.filter(v => {
        if (v.origem === 'CRM' || v.origem === 'SMART_PAGE') return false;
        if (temVisaoGlobal && filtroUnidade !== 'TODOS' && v.unidade !== filtroUnidade) return false;
        if (!temVisaoGlobal && v.unidade !== usuarioLogado?.unidade) return false;
        
        const dataBase = v.data || v.criado_em;
        if (!dataBase) return false;

        const isoDate = safeIsoDate(dataBase);
        const partes = isoDate.split('-');
        if (partes.length !== 3) return false;
        
        let y = partes[0];
        let m = partes[1];
        let d = partes[2];
        if (partes[2].length === 4) { y = partes[2]; m = partes[1]; d = partes[0]; }
        const dataFormatada = `${y}-${m}-${d}`;

        if (tipoFiltro === 'mes') return (filtroMes === 'TODOS' || m === filtroMes) && (filtroAno === 'TODOS' || y === filtroAno);
        if (tipoFiltro === 'periodo') return (!dataInicio || dataFormatada >= dataInicio) && (!dataFim || dataFormatada <= dataFim);
        if (tipoFiltro === 'dia') return !diaEspecifico || dataFormatada === diaEspecifico;
        return true;
    });

    const avaliacoesFiltradas = avaliacoes.filter(a => {
        if (temVisaoGlobal && filtroUnidade !== 'TODOS' && a.unidade !== filtroUnidade) return false;
        if (!temVisaoGlobal && a.unidade !== usuarioLogado?.unidade) return false;
        
        const dataBase = a.data || a.created_at;
        if (!dataBase) return false;

        const isoDate = safeIsoDate(dataBase);
        const partes = isoDate.split('-');
        if (partes.length !== 3) return false;
        
        let y = partes[0];
        let m = partes[1];
        let d = partes[2];
        if (partes[2].length === 4) { y = partes[2]; m = partes[1]; d = partes[0]; }
        const dataFormatada = `${y}-${m}-${d}`;

        if (tipoFiltro === 'mes') return (filtroMes === 'TODOS' || m === filtroMes) && (filtroAno === 'TODOS' || y === filtroAno);
        if (tipoFiltro === 'periodo') return (!dataInicio || dataFormatada >= dataInicio) && (!dataFim || dataFormatada <= dataFim);
        if (tipoFiltro === 'dia') return !diaEspecifico || dataFormatada === diaEspecifico;
        return true;
    });

    // Saúde da unidade: período do filtro em datas (fim incluído). Sem começo/fim = sem comparação.
    const faixaSaude = useMemo(() => {
        if (tipoFiltro === 'dia') return diaEspecifico ? { inicio: diaEspecifico, fim: diaEspecifico } : null;
        if (tipoFiltro === 'periodo') return dataInicio ? { inicio: dataInicio, fim: dataFim || getLocalISODate() } : null;
        if (tipoFiltro === 'mes') {
            if (!filtroAno || filtroAno === 'TODOS') return null;
            if (!filtroMes || filtroMes === 'TODOS') return { inicio: `${filtroAno}-01-01`, fim: `${filtroAno}-12-31`, anoInteiro: true };
            const ultimoDia = new Date(Number(filtroAno), Number(filtroMes), 0).getDate();
            return { inicio: `${filtroAno}-${filtroMes}-01`, fim: `${filtroAno}-${filtroMes}-${String(ultimoDia).padStart(2, '0')}`, mesInteiro: true };
        }
        return null;
    }, [tipoFiltro, diaEspecifico, dataInicio, dataFim, filtroMes, filtroAno]);
    const unidadesPermitidas = useMemo(() => [...new Set(vendas.map(v => v.unidade).filter(Boolean))], [vendas]);

    const labelFiltroAtual = (() => {
        if (tipoFiltro === 'mes') {
            const nomeMes = mesesTraduzidos.find(m => m.val === filtroMes)?.label || filtroMes;
            return `${nomeMes} de ${filtroAno}`;
        }
        if (tipoFiltro === 'dia') return diaEspecifico.split('-').reverse().join('/');
        return `${dataInicio ? dataInicio.split('-').reverse().join('/') : '...'} até ${dataFim ? dataFim.split('-').reverse().join('/') : '...'}`;
    })();

    // ---------- Textos do período ----------
    const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
    const nomeMesSel = mesesTraduzidos.find(m => m.val === filtroMes)?.label || filtroMes;
    const rotuloPeriodo = (() => {
        if (presetPeriodo === 'este_mes') return 'Este mês';
        if (presetPeriodo === 'mes_passado') return 'Mês passado';
        if (presetPeriodo === 'mes') return filtroMes === 'TODOS' ? `Ano ${filtroAno === 'TODOS' ? 'todos' : filtroAno}` : `${nomeMesSel}${filtroAno !== 'TODOS' ? ` ${filtroAno}` : ''}`;
        if (presetPeriodo === 'dia') return dataBR(diaEspecifico) || 'Escolher dia';
        if (presetPeriodo === 'personalizado') return `${dataBR(dataInicio)} – ${dataBR(dataFim)}`;
        return ROTULO_ATALHO[presetPeriodo] || 'Período';
    })();
    const descricaoPeriodo = (() => {
        if (tipoFiltro === 'dia') return presetPeriodo === 'hoje' ? `Hoje, ${dataBR(diaEspecifico)}` : presetPeriodo === 'ontem' ? `Ontem, ${dataBR(diaEspecifico)}` : dataBR(diaEspecifico);
        if (tipoFiltro === 'periodo') return dataInicio || dataFim ? `${dataBR(dataInicio)} a ${dataBR(dataFim)}` : 'Todo o período';
        return labelFiltroAtual;
    })();

    // ---------- Filtros ativos (chips com X) ----------
    const filtrosAtivos = [];
    [
        ['consultores', 'Consultores', vendedoresUnicos, vendedoresOcultos, setVendedoresOcultos],
        ['planos', 'Planos', planosVendidos, planosOcultos, setPlanosOcultos],
        ['produtos', 'Produtos', produtosVendidos, produtosOcultos, setProdutosOcultos],
        ['servicos', 'Serviços', servicosVendidos, servicosOcultos, setServicosOcultos],
    ].forEach(([id, nome, opcoes, ocultos, setOcultos]) => {
        if (ocultos.some(o => opcoes.includes(o))) {
            const visiveis = opcoes.filter(o => !ocultos.includes(o));
            filtrosAtivos.push({ id, texto: `${nome}: ${visiveis.length} de ${opcoes.length}`, remover: () => setOcultos([]) });
        }
    });
    const presetPadrao = abaPrincipal === 'relatorio' ? 'hoje' : 'este_mes';
    const temFiltroAtivo = filtrosAtivos.length > 0 || presetPeriodo !== presetPadrao;

    const abrirModalWhatsapp = (texto, config = {}) => {
        setTextoEditavel(texto);
        setModalConfig({ titulo: config.titulo || 'Mensagem', icone: config.icone || 'send', cor: config.cor || 'emerald', registroFechamento: config.registroFechamento || null, variacoes: config.variacoes || null });
        setIsModalTextoOpen(true);
    };

    // Relatório de fechamento da recepção (05/11/2026): Copiar ou Enviar o "WhatsApp Fechamento" de HOJE
    // conta como relatório enviado do turno (só login da Recepção e no horário; regras em Pendencias/relatorioFechamento.js)
    const registrarFechamentoSeFor = async (acao) => {
        const unidadeDoRelatorio = modalConfig.registroFechamento;
        if (!unidadeDoRelatorio || tipoFiltro !== 'dia' || diaEspecifico !== hojeRelogio) return;
        const r = await registrarEnvioRelatorio({ usuario: usuarioLogado, unidade: unidadeDoRelatorio, acao });
        if (r.contou && r.motivo === 'ok') avisar(tx('Relatório de fechamento ({turno}) registrado como enviado.', { turno: tx(ROTULO_TURNO[r.turno] || '') }), 'sucesso');
    };

    const copiarTextoFinalDoModal = () => {
        navigator.clipboard.writeText(textoEditavel).then(() => {
            setCopiadoSucesso(true);
            registrarFechamentoSeFor('COPIAR');
            setTimeout(() => { setCopiadoSucesso(false); setIsModalTextoOpen(false); }, 2000);
        });
    };

    const enviarWhatsApp = () => {
        // WhatsApp Web/aplicativo direto (a página de passagem do WhatsApp estragava os emojis)
        abrirNoWhatsApp('', textoEditavel);
        registrarFechamentoSeFor('ENVIAR');
    };

    useEffect(() => {
        if (window.lucide) window.lucide.createIcons();
    }, [abaPrincipal, isModalTextoOpen, tipoFiltro, filtroUnidade, vendedoresOcultos, planosOcultos, produtosOcultos, servicosOcultos]);

    return (
        <div className="space-y-6 animate-[fadeIn_0.3s_ease-out] max-w-[1400px] mx-auto">
            <ModalTextoWhatsapp
                isOpen={isModalTextoOpen}
                titulo={modalConfig.titulo}
                icone={modalConfig.icone}
                corIcone={modalConfig.cor}
                variacoes={modalConfig.variacoes}
                texto={textoEditavel}
                setTexto={setTextoEditavel}
                copiado={copiadoSucesso}
                onFechar={() => setIsModalTextoOpen(false)}
                onCopiar={copiarTextoFinalDoModal}
                onEnviar={enviarWhatsApp}
            />

            {/* ========================================== */}
            {/* CABEÇALHO + ABAS (novo visual aprovado pelo dono, 30/10/2026) */}
            {/* Período e filtros continuam os mesmos e valem para todas as abas; unidade = seletor do topo (regra 6) */}
            {/* ========================================== */}
            <div className="bg-white rounded-[20px] border border-[#E4E8F0] shadow-sm relative z-20 dark:bg-slate-900 dark:border-slate-800">
                <div className="px-4 md:px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[#0B1F4B] text-white flex items-center justify-center shrink-0 dark:bg-blue-600"><ChartLine className="w-5 h-5" /></span>
                        <div className="min-w-0">
                            <h2 className="text-[18px] font-extrabold text-[#0F172A] leading-tight truncate dark:text-white">{tx(ROTULO_ABA[abaPrincipal] || 'Dashboard')}</h2>
                            <p className="text-[12px] font-medium text-[#5B6478] truncate dark:text-slate-400">
                                {temVisaoGlobal ? (filtroUnidade === 'TODOS' ? tx("Todas as unidades") : filtroUnidade) : (usuarioLogado?.unidade || '')} · {tx(descricaoPeriodo)}
                            </p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 w-full gap-2 md:flex md:flex-wrap md:items-center md:w-auto">
                        {/* Central da Unidade (09/11/2026): a unidade que está na tela (Líder: a dele; Admin/Mentor: a escolhida no topo) */}
                        <BotaoCentralUnidade unidade={temVisaoGlobal ? (filtroUnidade === 'TODOS' ? null : filtroUnidade) : usuarioLogado?.unidade} usuario={usuarioLogado} comTexto className="!h-10 !px-3 !rounded-xl" />
                        {temFiltroAtivo && (
                            <button type="button" onClick={limparFiltros} className="h-10 px-3 rounded-xl text-[12px] font-bold text-[#3B4458] hover:text-[#0F172A] hover:bg-slate-100 flex items-center justify-center md:justify-start gap-1.5 transition-colors dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800">
                                <RefreshCw className="w-3.5 h-3.5" />{' '}{tx("Limpar filtros")}
                            </button>
                        )}
                        <div className="col-span-2 md:contents">
                        <SeletorPeriodo
                            larguraTotal={ehCelular}
                            rotulo={rotuloPeriodo}
                            preset={presetPeriodo}
                            tipo={tipoFiltro}
                            dia={diaEspecifico}
                            inicio={dataInicio}
                            fim={dataFim}
                            mes={filtroMes}
                            ano={filtroAno}
                            meses={mesesTraduzidos}
                            anos={anosUnicos.filter(a => a !== 'TODOS')}
                            onAplicar={aplicarPeriodo}
                        />
                        </div>
                        <button
                            type="button"
                            onClick={() => setFiltrosAbertos(a => !a)}
                            aria-expanded={filtrosAbertos}
                            className={`h-10 px-3.5 rounded-xl border text-[13px] font-bold flex items-center justify-center md:justify-start gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${filtrosAbertos || filtrosAtivos.length > 0 ? 'bg-[#0B1F4B] border-[#0B1F4B] text-white dark:bg-blue-600 dark:border-blue-600' : 'bg-white border-[#D6DCE8] text-[#0F172A] hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800'}`}
                        >
                            <SlidersHorizontal className="w-4 h-4" />{tx("Filtros")}
                            {filtrosAtivos.length > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-white text-[#0B1F4B] text-[11px] font-black flex items-center justify-center">{filtrosAtivos.length}</span>}
                        </button>
                    </div>
                </div>

                {/* Filtros (abrem pelo botão "Filtros") */}
                {filtrosAbertos && (
                    <div className="px-4 md:px-5 pb-4 flex flex-wrap gap-2.5 border-t border-[#EEF1F6] pt-4 dark:border-slate-800">
                        <FiltroMultiplo rotulo={tx("Consultores")} icone={Users} options={vendedoresUnicos} ocultos={vendedoresOcultos} setOcultos={setVendedoresOcultos} />
                        <FiltroMultiplo rotulo={tx("Planos")} icone={Bookmark} options={planosVendidos} ocultos={planosOcultos} setOcultos={setPlanosOcultos} />
                        <FiltroMultiplo rotulo={tx("Produtos")} icone={Package} options={produtosVendidos} ocultos={produtosOcultos} setOcultos={setProdutosOcultos} alinhar="right" />
                        <FiltroMultiplo rotulo={tx("Serviços")} icone={Briefcase} options={servicosVendidos} ocultos={servicosOcultos} setOcultos={setServicosOcultos} alinhar="right" />
                    </div>
                )}

                {/* Filtros ativos (sempre visíveis, com X para tirar) */}
                {filtrosAtivos.length > 0 && (
                    <div className="px-4 md:px-5 pb-4 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-[#5B6478] dark:text-slate-400">{tx("Filtros ativos:")}</span>
                        {filtrosAtivos.map(f => (
                            <span key={f.id} className="inline-flex items-center gap-1.5 h-9 md:h-7 pl-2.5 pr-1 rounded-full bg-[#EEF1F6] text-[12px] font-semibold text-[#3B4458] dark:bg-slate-800 dark:text-slate-200">
                                {tx(f.texto)}
                                <button type="button" onClick={f.remover} aria-label={tx("Remover filtro: {texto}", { texto: f.texto })} className="w-8 h-8 md:w-5 md:h-5 rounded-full bg-[#D6DCE8] hover:bg-slate-300 text-[#3B4458] flex items-center justify-center transition-colors dark:bg-slate-700 dark:text-slate-300">
                                    <X className="w-3 h-3" strokeWidth={3} />
                                </button>
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* Navegação: abas em pílula (ativa = azul-marinho) */}
            <div className="bg-white rounded-2xl border border-[#E4E8F0] p-1.5 flex gap-1 overflow-x-auto snap-x snap-proximity md:snap-none custom-scrollbar w-full sm:w-max max-w-full dark:bg-slate-900 dark:border-slate-800" role="tablist" aria-label={tx("Seções")}>
                {[
                    ['dashboard', BarChart3],
                    ['visaoGeral', Target],
                    ['relatorio', FileText],
                    ['rankingGlobal', Trophy],
                    ['saude', HeartPulse],
                ].filter(([id]) => abaPermitida(id)).map(([id, Icone]) => {
                    const ativa = abaPrincipal === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={ativa}
                            onClick={() => setAbaPrincipal(id)}
                            className={`h-10 px-4 rounded-full text-[13px] whitespace-nowrap shrink-0 snap-start flex items-center gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${ativa ? 'bg-[#0B1F4B] text-white font-bold dark:bg-blue-600' : 'text-[#3B4458] hover:text-[#0F172A] hover:bg-[#F3F5FA] font-semibold dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'}`}
                        >
                            <Icone className={`w-4 h-4 ${id === 'rankingGlobal' && !ativa ? 'text-amber-500' : ''}`} /> {tx(ROTULO_ABA[id])}
                        </button>
                    );
                })}
            </div>

            {/* ========================================== */}
            {/* RENDERIZAÇÃO DAS 4 ABAS */}
            {/* ========================================== */}
            {/* Dashboard principal (o antigo, melhorado — decisão do dono 30/10/2026).
                O "movimento da equipe" foi para o Histórico → aba Saúde da equipe. */}
            {abaMostrada === 'dashboard' && (
                <DashboardTab
                    nutriTecace={nutriTecace}
                    vendasTodas={vendas}
                    faixa={faixaSaude}
                    vendedoresOcultos={vendedoresOcultos}
                    planosOcultos={planosOcultos}
                    produtosOcultos={produtosOcultos}
                    servicosOcultos={servicosOcultos}
                    vendasFiltradas={vendasFiltradas}
                    visitantesFiltrados={visitantesFiltrados}
                    avaliacoesFiltradas={avaliacoesFiltradas}
                    colaboradores={colaboradores}
                    unidadeAtual={unidadeAtual}
                    metaProdutos={metaProdutos}
                    metaNutri={metaNutri}       
                    metaPersonal={metaPersonal} 
                    filtroMes={mesMetas}
                    filtroAno={anoMetas}
                    planos={planos}
                    produtos={produtos}
                    abrirModalWhatsapp={abrirModalWhatsapp}
                    onIrParaMetas={() => setAbaPrincipal('visaoGeral')}
                    unidades={unidades}
                    onAbrirUnidade={setUnidadeGlobal}
                    usuario={usuarioLogado}
                />
            )}

            {abaMostrada === 'visaoGeral' && (
                <MetasTab
                    temVisaoGlobal={temVisaoGlobal}
                    filtroUnidade={filtroUnidade}
                    filtroMes={mesMetas}
                    filtroAno={anoMetas}
                    vendasFiltradas={vendasFiltradas}
                    nutriTecace={nutriTecace}
                    unidadesUnicas={unidadesUnicas}
                    usuarioLogado={usuarioLogado}
                    metaNutri={metaNutri} setMetaNutri={setMetaNutri}
                    metaProdutos={metaProdutos} setMetaProdutos={setMetaProdutos}
                    metaPersonal={metaPersonal} setMetaPersonal={setMetaPersonal}
                    metaAtivosMensal={metaAtivosMensal} setMetaAtivosMensal={setMetaAtivosMensal}
                    metaNutriMensal={metaNutriMensal} setMetaNutriMensal={setMetaNutriMensal}
                    metaPlusMensal={metaPlusMensal} setMetaPlusMensal={setMetaPlusMensal}
                    metaPersMensal={metaPersMensal} setMetaPersMensal={setMetaPersMensal}
                    ativosAtual={ativosAtual} setAtivosAtual={setAtivosAtual}
                    salvarMetasNuvem={salvarMetasNuvem}
                    isSalvandoMetas={isSalvandoMetas}
                    tipoFiltro={tipoFiltro}
                    vendasTodas={vendas}
                    faixa={faixaSaude}
                    planos={planos}
                    produtos={produtos}
                    abrirModalWhatsapp={abrirModalWhatsapp}
                />
            )}

            {abaMostrada === 'relatorio' && (
                <RelatorioTab
                    vendasFiltradas={vendasFiltradas}
                    visitantesFiltrados={visitantesFiltrados} 
                    avaliacoesFiltradas={avaliacoesFiltradas}
                    temVisaoGlobal={temVisaoGlobal}
                    labelFiltroAtual={labelFiltroAtual}
                    planos={planos}
                    produtos={produtos}
                    abrirModalWhatsapp={abrirModalWhatsapp}
                    usuarioLogado={usuarioLogado}
                    unidadesFixas={unidadeAtual && unidadeAtual !== 'TODOS' ? [unidadeAtual] : unidadesUnicas.filter(u => u !== 'TODOS')}
                    vendasTodas={vendas}
                    unidadeAtual={unidadeAtual}
                    faixa={faixaSaude}
                    colaboradores={colaboradores}
                />
            )}

            {abaMostrada === 'saude' && (
                <SaudeUnidadeTab
                    vendas={vendas}
                    faixa={faixaSaude}
                    rotuloPeriodo={rotuloPeriodo}
                    catalogoGeral={catalogoGeral}
                    planos={planos}
                    produtos={produtos}
                    temVisaoGlobal={temVisaoGlobal}
                    filtroUnidade={filtroUnidade}
                    unidadeUsuario={usuarioLogado?.unidade}
                    unidadesPermitidas={unidadesPermitidas}
                    vendedoresOcultos={vendedoresOcultos}
                    planosOcultos={planosOcultos}
                    produtosOcultos={produtosOcultos}
                    servicosOcultos={servicosOcultos}
                    colaboradores={colaboradores}
                />
            )}

            {abaMostrada === 'rankingGlobal' && (
                <RankingGlobalTab
                    nutriTecace={nutriTecace}
                    usuarioLogado={usuarioLogado}
                    vendasFiltradas={vendasFiltradas}
                    vendasTodas={vendas}
                    visitantesFiltrados={visitantesFiltrados}
                    avaliacoesFiltradas={avaliacoesFiltradas}
                    temVisaoGlobal={temVisaoGlobal}
                    labelFiltroAtual={labelFiltroAtual}
                    planos={planos}
                    produtos={produtos}
                    abrirModalWhatsapp={abrirModalWhatsapp}
                />
            )}
        </div>
    );
};

export default AnaliseDashboard;