import { type Kind, type Entry, type RecordData, today, str, num, addDays, brDate } from './domain.ts';
export type Field = {
    key: string;
    label: string;
    type?: 'text' | 'textarea' | 'number' | 'date' | 'time' | 'select' | 'check' | 'files';
    options?: string[];
    required?: boolean;
    value?: string | number | boolean;
    wide?: boolean;
    accept?: string;
};
const t = (key: string, label: string, required = false): Field => ({ key, label, required });
const n = (key: string, label: string, required = false): Field => ({ key, label, type: 'number', required });
const d = (key: string, label: string, required = false, value?: string): Field => ({ key, label, type: 'date', required, value });
const s = (key: string, label: string, options: string[], value = options[0]): Field => ({ key, label, type: 'select', options, value });
const c = (key: string, label: string): Field => ({ key, label, type: 'check', wide: true });
const a = (key: string, label: string, accept = 'image/*'): Field => ({ key, label, type: 'files', wide: true, accept });
const x = (key: string, label: string): Field => ({ key, label, type: 'textarea', wide: true });
const unit = () => s('unidade', 'Unidade de medida', ['kg', 'un', 'cx', 'g', 'l']);
const resp = t('responsavel', 'Responsável', true);
const obs = x('observacoes', 'Observações');
const taskStatus = ['Pendente', 'Em andamento', 'Concluída', 'Reagendada', 'Não aplicável'];
const freq = ['Eventual', 'Diária', 'Semanal', 'Mensal', 'Personalizada'];
export const meta: Record<Kind, {
    title: string;
    single: string;
    description: string;
    fields: Field[];
    columns: string[];
}> = {
    tarefas: { title: 'Rotina operacional', single: 'tarefa', description: 'Organize o expediente, delegue e acompanhe cada atividade.', fields: [t('titulo', 'Título', true), s('prioridade', 'Prioridade', ['Normal', 'Alta', 'Urgente']), x('descricao', 'Descrição'), resp, d('prazo', 'Prazo', true), { key: 'hora', label: 'Horário', type: 'time' }, s('frequencia', 'Frequência', freq), n('intervalo', 'Intervalo personalizado (dias)'), s('status', 'Status', taskStatus), a('evidencias', 'Evidências fotográficas'), obs], columns: ['titulo', 'responsavel', 'prazo', 'hora', 'prioridade', 'status'] },
    limpeza: { title: 'Limpeza inteligente', single: 'rotina de limpeza', description: 'Registre ambientes, procedimentos aprovados e evidências antes/depois.', fields: [t('titulo', 'Ambiente ou equipamento', true), x('descricao', 'Procedimento aprovado'), s('frequencia', 'Frequência', ['Diária', 'Semanal', 'Mensal', 'Personalizada', 'Eventual']), n('intervalo', 'Intervalo personalizado (dias)'), resp, d('prazo', 'Próxima execução', true), { key: 'hora', label: 'Horário', type: 'time' }, s('status', 'Status', ['Pendente', 'Em andamento', 'Concluída']), a('antes', 'Fotos antes'), a('depois', 'Fotos depois'), obs], columns: ['titulo', 'frequencia', 'responsavel', 'prazo', 'status'] },
    avarias: { title: 'Central de avarias', single: 'registro de avaria', description: 'Controle CGO 100, 112 e 119, da pesagem à entrega ao CA.', fields: [s('cgo', 'Tipo de CGO', ['119', '100', '112']), d('data', 'Data', true), t('codigo', 'Código do produto', true), t('produto', 'Descrição do produto', true), t('marca', 'Marca'), n('peso', 'Peso (kg)'), n('quantidade', 'Quantidade', true), unit(), x('motivo', 'Motivo da avaria ou troca'), resp, a('evidencias', 'Foto do produto e balança'), a('sif', 'Foto do SIF (CGO 112)'), a('cupom', 'Foto do cupom fiscal (CGO 112)'), s('caixa', 'Armazenamento (CGO 112)', ['Não se aplica', 'Branca', 'Preta']), c('encaminhado', 'Encaminhado à área de avarias'), c('lancado', 'Lançamento corporativo confirmado'), t('minuta', 'Número da minuta'), c('emailEnviado', 'E-mail realmente enviado (112/119)'), c('liberado', 'Liberação corporativa confirmada (112/119)'), c('entregue', 'Documentação entregue ao CA'), x('resposta', 'Resposta / referência de liberação'), s('status', 'Situação', ['Registrado', 'Em processamento', 'Aguardando liberação', 'Liberado', 'Entregue ao CA', 'Finalizado']), obs], columns: ['cgo', 'produto', 'quantidade', 'unidade', 'data', 'status'] },
    jbs: { title: 'Projetos JBS', single: 'carga JBS', description: 'Acompanhe cargas e inspeções com prazo de 15 dias corridos.', fields: [t('carga', 'Identificação da carga', true), d('recebimento', 'Recebimento', true), t('nota', 'Nota fiscal', true), n('pallets', 'Quantidade de pallets', true), n('caixas', 'Quantidade de caixas', true), x('cortes', 'Tipos de cortes'), t('lotes', 'Lotes'), resp, a('evidencias', 'Fotografias da carga'), c('fita', 'Fita amarela identificada'), s('status', 'Situação', ['Aguardando início', 'Em andamento', 'Concluído']), obs], columns: ['carga', 'nota', 'recebimento', 'caixas', 'status'] },
    inspecoes: { title: 'Inspeções JBS', single: 'inspeção de caixa', description: 'Registro individual de caixas por pallet e carga.', fields: [t('projeto', 'ID da carga', true), t('pallet', 'Identificação do pallet', true), t('caixa', 'Identificação individual da caixa', true), d('data', 'Data', true), resp, s('integridade', 'Integridade', ['Íntegra', 'Não conforme']), c('vacuo', 'Perda de vácuo'), c('microbolhas', 'Microbolhas'), x('naoconformidade', 'Outras não conformidades'), n('quantidade', 'Quantidade de peças inspecionadas'), a('evidencias', 'Fotografias'), obs], columns: ['pallet', 'caixa', 'responsavel', 'integridade', 'data'] },
    descarte: { title: 'Notas de descarte', single: 'item de descarte', description: 'Revise os itens TD das linhas autorizadas e acompanhe a prevenção.', fields: [t('nota', 'Número da nota', true), d('data', 'Data de liberação', true), t('codigo', 'Código do produto', true), t('produto', 'Nome do produto', true), s('marca', 'Marca', ['Friboi', 'Reserva Friboi', 'Maturatta', 'Do Chef']), s('identificacao', 'Identificação', ['TD']), n('quantidade', 'Quantidade liberada', true), unit(), resp, t('prevencao', 'Identificação da prevenção'), a('documentos', 'Documento original', 'image/*,application/pdf'), c('separado', 'Separação confirmada'), c('acompanhado', 'Acompanhamento pela prevenção confirmado'), c('realizado', 'Descarte realizado'), s('status', 'Status', ['Liberado', 'Separado', 'Aguardando prevenção', 'Descartado']), obs], columns: ['nota', 'produto', 'marca', 'quantidade', 'unidade', 'status'] },
    validades: { title: 'Radar de validades', single: 'produto monitorado', description: 'Antecipe os vencimentos e registre ações de prevenção de perdas.', fields: [t('produto', 'Nome do produto', true), t('codigo', 'Código do produto', true), t('marca', 'Marca'), t('lote', 'Lote', true), n('quantidade', 'Quantidade', true), unit(), d('fabricacao', 'Fabricação'), d('validade', 'Validade', true), t('localizacao', 'Localização', true), a('evidencias', 'Foto da etiqueta'), s('status', 'Situação', ['Monitorado', 'Ação registrada', 'Retirado']), x('acao', 'Ações tomadas'), obs], columns: ['produto', 'lote', 'quantidade', 'validade', 'localizacao', 'status'] },
    equipe: { title: 'Colaboradores', single: 'colaborador', description: 'Gerencie disponibilidade, escalas e atividades da equipe.', fields: [t('nome', 'Nome', true), t('funcao', 'Função', true), { key: 'entrada', label: 'Entrada', type: 'time' }, { key: 'saida', label: 'Saída', type: 'time' }, t('folgas', 'Folgas habituais'), d('feriasInicio', 'Início das férias'), d('feriasFim', 'Fim das férias'), s('status', 'Disponibilidade', ['Disponível', 'Folga', 'Férias', 'Afastado']), s('perfil', 'Perfil operacional', ['Colaborador', 'Encarregado']), obs], columns: ['nome', 'funcao', 'entrada', 'saida', 'status'] },
    config: { title: 'Configurações', single: 'configuração', description: 'Ajuste o quadro e os critérios de alerta.', fields: [n('quadro', 'Quadro total incluindo encarregado', true), n('ausentes', 'Pessoas indisponíveis (sem cadastro individual)'), t('alertaJbs', 'Alertas JBS (dias separados por vírgulas)'), t('alertaValidade', 'Alertas validades (dias separados por vírgulas)'), { key: 'horaAlertas', label: 'Horário preferencial de alertas', type: 'time' }, t('email', 'E-mail de liberação (opcional)'), x('modeloMinuta', 'Modelo de cabeçalho da minuta'), x('modeloEmail', 'Modelo de abertura do e-mail')], columns: [] }
};
export function defaults(kind: Kind): RecordData { return Object.fromEntries(meta[kind].fields.map(f => [f.key, f.value ?? (f.type === 'date' && f.required ? today() : f.type === 'check' ? false : f.type === 'files' ? [] : f.type === 'select' ? f.options?.[0] || '' : '')])); }
export function validate(kind: Kind, data: RecordData, entries: Entry[], id?: string): string {
    for (const f of meta[kind].fields) {
        const v = data[f.key];
        if (f.required && (v === undefined || String(v).trim() === ''))
            return `Preencha ${f.label}.`;
        if (f.type === 'number' && v !== '' && v !== undefined && (!Number.isFinite(Number(v)) || Number(v) < 0))
            return `${f.label}: informe um número válido e não negativo.`;
    } const has = (k: string) => Array.isArray(data[k]) && (data[k] as unknown[]).length > 0; if (kind === 'avarias') {
        if (!String(data.motivo || '').trim())
            return 'Informe o motivo.';
        if (Number(data.quantidade) <= 0)
            return 'A quantidade precisa ser positiva.';
        if (data.cgo === '119' && (!has('evidencias') || Number(data.peso) <= 0))
            return 'CGO 119 exige foto do produto/balança e peso positivo.';
        if (data.cgo === '112' && (!has('evidencias') || !has('sif') || !has('cupom') || !['Branca', 'Preta'].includes(String(data.caixa)) || !data.encaminhado))
            return 'CGO 112 exige produto, SIF, cupom, caixa branca/preta e encaminhamento à área de avarias.';
        if (data.status === 'Liberado' && !data.liberado)
            return 'Confirme a liberação real antes de marcar como liberado.';
        if (['Entregue ao CA', 'Finalizado'].includes(String(data.status)) && (!data.entregue || !data.minuta))
            return 'Confirme a entrega ao CA e o número da minuta.';
        if (data.status === 'Finalizado' && (!data.lancado || (data.cgo !== '100' && (!data.emailEnviado || !data.liberado))))
            return 'Confirme lançamento e, para 112/119, envio e liberação.';
    } if (kind === 'jbs') {
        if (!Number.isInteger(Number(data.caixas)) || Number(data.caixas) < 1 || !Number.isInteger(Number(data.pallets)) || Number(data.pallets) < 1)
            return 'Informe números inteiros positivos de caixas e pallets.';
        if (data.status === 'Concluído' && entries.filter(e => e.kind === 'inspecoes' && str(e, 'projeto') === id).length < Number(data.caixas))
            return 'Ainda existem caixas pendentes de inspeção.';
    } if (kind === 'inspecoes') {
        const project = entries.find(e => e.kind === 'jbs' && e.id === data.projeto);
        if (!project)
            return 'Selecione uma carga existente.';
        const others = entries.filter(e => e.kind === 'inspecoes' && e.id !== id && str(e, 'projeto') === data.projeto);
        if (others.some(e => str(e, 'pallet') === data.pallet && str(e, 'caixa') === data.caixa))
            return 'Esta caixa já foi inspecionada.';
        if (others.length >= num(project, 'caixas'))
            return 'Todas as caixas cadastradas já foram inspecionadas.';
    } if (kind === 'descarte') {
        if (!['Friboi', 'Reserva Friboi', 'Maturatta', 'Do Chef'].includes(String(data.marca)) || !['kg', 'un', 'cx', 'g', 'l'].includes(String(data.unidade)))
            return 'Confirme uma marca e unidade de medida autorizadas.';
        if (Number(data.quantidade) <= 0)
            return 'Confirme uma quantidade positiva legível.';
        if (entries.some(e => e.id !== id && e.kind === kind && str(e, 'nota').trim() === String(data.nota).trim() && str(e, 'codigo').trim() === String(data.codigo).trim()))
            return 'Já existe este código na nota. Edite o item existente para consolidar.';
        if (data.status === 'Descartado' && (!data.realizado || !data.separado || !data.acompanhado || !data.prevencao))
            return 'Confirme separação, prevenção identificada e descarte.';
    } if (kind === 'validades' && data.fabricacao && String(data.fabricacao) > String(data.validade))
        return 'A fabricação não pode ser posterior à validade.'; if (kind === 'equipe' && data.feriasInicio && data.feriasFim && String(data.feriasInicio) > String(data.feriasFim))
        return 'Período de férias inválido.'; if (kind === 'tarefas' && data.frequencia === 'Personalizada' && (!Number.isInteger(Number(data.intervalo)) || Number(data.intervalo) < 1))
        return 'Informe um intervalo inteiro positivo.'; if (kind === 'config' && Number(data.ausentes) > Number(data.quadro))
        return 'Indisponíveis não podem superar o quadro total.'; return '';
}
export function displayValue(e: Entry, key: string) {
    const f = meta[e.kind].fields.find(f => f.key === key); const v = e.data[key]; if (f?.type === 'date')
        return brDate(String(v || '')); if (typeof v === 'boolean')
        return v ? 'Sim' : 'Não'; if (Array.isArray(v))
        return `${v.length} arquivo(s)`; return String(v ?? '') || '—';
}
export function dueOf(e: Entry) { return e.kind === 'jbs' && str(e, 'recebimento') ? addDays(str(e, 'recebimento'), 14) : str(e, 'prazo') || str(e, 'validade') || str(e, 'data') || str(e, 'recebimento') || e.createdAt.slice(0, 10); }
