export type Kind = 'tarefas' | 'limpeza' | 'avarias' | 'jbs' | 'inspecoes' | 'descarte' | 'validades' | 'equipe' | 'config';
export type Attachment = {
    name: string;
    type: string;
    data?: string;
    path?: string;
};
export type DataValue = string | number | boolean | Attachment[];
export type RecordData = Record<string, DataValue>;
export type Entry = {
    id: string;
    kind: Kind;
    data: RecordData;
    createdAt: string;
    updatedAt: string;
    history: {
        at: string;
        action: string;
    }[];
};
export const UNIT = 'DOM Atacadista • Santa Cruz da Serra';
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const nowTime = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
export function addDays(date: string, n: number) { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function daysLeft(date: string, base = today()) { return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(base + 'T00:00:00Z')) / 86400000); }
export function brDate(date: string) { return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('/') : date || '—'; }
export const str = (e: Entry, k: string) => String(e.data[k] ?? '');
export const num = (e: Entry, k: string) => Number(e.data[k] ?? 0);
export const terminal = (e: Entry) => ['Concluída', 'Não aplicável'].includes(str(e, 'status'));
export function status(e: Entry, date = today(), time = nowTime()) {
    if (e.kind === 'tarefas' && !terminal(e) && str(e, 'prazo') && (str(e, 'prazo') < date || (str(e, 'prazo') === date && str(e, 'hora') !== '' && str(e, 'hora') < time)))
        return 'Atrasada'; if (e.kind === 'jbs' && str(e, 'status') !== 'Concluído' && str(e, 'recebimento')) {
            const n = daysLeft(addDays(str(e, 'recebimento'), 14), date);
            if (n < 0)
                return 'Atrasado';
            if (n <= 7)
                return 'Próximo do prazo';
        } if (e.kind === 'validades' && str(e, 'status') !== 'Retirado' && str(e, 'validade')) {
            const n = daysLeft(str(e, 'validade'), date);
            if (n < 0)
                return 'Vencido';
            if (n <= 7)
                return 'Próximo do vencimento';
        } return str(e, 'status') || 'Cadastrado';
}
export function createEntry(kind: Kind, data: RecordData, action = 'Cadastro'): Entry { const at = new Date().toISOString(); return { id: crypto.randomUUID(), kind, data, createdAt: at, updatedAt: at, history: [{ at, action }] }; }
export function editEntry(e: Entry, data: RecordData, action = 'Registro atualizado'): Entry { const at = new Date().toISOString(); return { ...e, data, updatedAt: at, history: [...e.history, { at, action }] }; }
export const routine = [['Montagem • Bovinos Reserva Friboi', 'Montar 3 módulos de bovinos Reserva Friboi.', ''], ['Montagem • Seara Reserva', 'Montar 2 módulos Seara Reserva.', ''], ['Montagem • Aves', 'Montar 1 módulo de aves.', ''], ['Organizar faxina do setor', 'Distribuir a higienização e verificar o setor.', '08:30'], ['Retorno tendal • CGO 119', 'Recolher cortes, pesar individualmente, fotografar e cadastrar.', ''], ['Avarias • CGO 100', 'Verificar perda de vácuo e demais avarias.', ''], ['Trocas de clientes • CGO 112', 'Executar quando houver; marcar não aplicável se necessário.', ''], ['Elaborar minutas', 'Conferir os registros e elaborar as minutas.', ''], ['E-mails de liberação', 'Preparar rascunhos de CGO 112 e 119.', ''], ['Entregar documentação ao CA', 'Registrar entrega física ao Controle de Avarias.', ''], ['Verificar projetos JBS', 'Verificar prazos, inspeções e fita amarela.', ''], ['Monitorar validades', 'Inspecionar produtos monitorados e registrar ações.', '']];
export function initialTasks(date = today()) { return routine.map(([titulo, descricao, hora]) => createEntry('tarefas', { titulo, descricao, hora, prazo: date, frequencia: 'Diária', prioridade: 'Alta', responsavel: 'Encarregado', status: 'Pendente', serie: titulo }, 'Rotina inicial solicitada')); }
export function nextDate(date: string, freq: string, interval = 1) {
    if (freq === 'Diária')
        return addDays(date, 1); if (freq === 'Semanal')
        return addDays(date, 7); if (freq === 'Personalizada')
        return addDays(date, Math.max(1, interval)); if (freq === 'Mensal') {
            const [y, m, d] = date.split('-').map(Number);
            const next = new Date(Date.UTC(y, m, 1, 12));
            const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
            next.setUTCDate(Math.min(d, last));
            return next.toISOString().slice(0, 10);
        } return '';
}
export function recurring(entries: Entry[], date = today()): Entry[] {
    const tasks = entries.filter(e => e.kind === 'tarefas' && str(e, 'serie')); const groups = new Map<string, Entry>(); for (const e of tasks) {
        const k = str(e, 'serie');
        const prior = groups.get(k);
        if (!prior || str(e, 'prazo') > str(prior, 'prazo'))
            groups.set(k, e);
    } const out: Entry[] = []; for (const e of groups.values()) {
        const last = str(e, 'prazo');
        if (!last)
            continue;
        let next = nextDate(last, str(e, 'frequencia'), num(e, 'intervalo'));
        let count = 0;
        while (next && next <= date && count++ < 366) {
            out.push(createEntry('tarefas', { ...e.data, prazo: next, status: 'Pendente', evidencias: [], observacoes: '', conclusao: '' }, 'Ocorrência recorrente'));
            next = nextDate(next, str(e, 'frequencia'), num(e, 'intervalo'));
        }
    } return out;
}
export function isDiscardLine(text: string) { const n = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return ['FRIBOI', 'RESERVA', 'DOCHEF', 'MATURATTA'].some(brand => n.includes(brand)); }
export const titleOf = (e: Entry) => str(e, 'titulo') || str(e, 'produto') || str(e, 'nome') || str(e, 'carga') || str(e, 'nota') || str(e, 'caixa') || e.kind;
export type Alert = {
    id: string;
    title: string;
    detail: string;
    level: 'danger' | 'warning' | 'info';
    kind: Kind;
};
export function getAlerts(entries: Entry[], date = today()): Alert[] {
    const result: Alert[] = []; const cfg = entries.find(e => e.kind === 'config'); const thresholds = (key: string, fallback: string) => String(cfg?.data[key] || fallback).split(',').map(Number).filter(x => Number.isFinite(x) && x >= 0); for (const e of entries) {
        const add = (title: string, detail: string, level: Alert['level'], tag: string) => result.push({ id: e.id + ':' + tag, title, detail, level, kind: e.kind });
        const s = status(e, date);
        if (e.kind === 'tarefas' && s === 'Atrasada')
            add(titleOf(e), 'Prazo ' + brDate(str(e, 'prazo')), 'danger', 'atraso');
        if (e.kind === 'tarefas' && !terminal(e) && str(e, 'responsavel') && str(e, 'responsavel') !== 'Encarregado')
            add(titleOf(e), 'Delegada a ' + str(e, 'responsavel'), 'info', 'delegada');
        if (e.kind === 'jbs' && str(e, 'status') !== 'Concluído' && str(e, 'recebimento')) {
            const d = daysLeft(addDays(str(e, 'recebimento'), 14), date);
            if (d < 0 || thresholds('alertaJbs', '7,3,1,0').some(t => d <= t))
                add('Projeto ' + titleOf(e), d < 0 ? 'Prazo vencido' : `${d} dia(s) restantes`, d < 0 ? 'danger' : 'warning', 'jbs');
        }
        ;
        if (e.kind === 'validades' && str(e, 'status') !== 'Retirado' && str(e, 'validade')) {
            const d = daysLeft(str(e, 'validade'), date);
            if (d < 0 || thresholds('alertaValidade', '30,15,7,3,1,0').some(t => d <= t))
                add(titleOf(e), d < 0 ? 'Produto vencido' : `${d} dia(s) para vencer`, d < 0 ? 'danger' : 'warning', 'validade');
        }
        ;
        if (e.kind === 'avarias') {
            if (!str(e, 'minuta'))
                add(titleOf(e), 'Minuta pendente', 'warning', 'minuta');
            if (str(e, 'cgo') !== '100' && !e.data.liberado)
                add(titleOf(e), 'CGO ' + str(e, 'cgo') + ' aguardando liberação confirmada', 'warning', 'liberacao');
        }
        ;
        if (e.kind === 'descarte' && str(e, 'status') !== 'Descartado')
            add(titleOf(e), 'Descarte pendente', 'info', 'descarte');
        if (e.kind === 'limpeza' && str(e, 'status') !== 'Concluída')
            add(titleOf(e), 'Higienização pendente', 'warning', 'limpeza');
    }; return result;
}
