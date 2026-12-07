import { useState, useEffect, useMemo, useRef, type FormEvent, type ReactNode } from 'react';
import { LayoutDashboard, ListChecks, Sparkles, PackageMinus, Boxes, ScanLine, CalendarClock, Users, ChartNoAxesCombined, Settings, Bell, Menu, PanelLeftClose, Plus, Search, ChevronRight, ArrowUpRight, CheckCircle2, Clock3, TriangleAlert, CalendarDays, ClipboardCheck, Camera, FileText, Download, Edit3, Trash2, X, Mail, Copy, LogOut, RefreshCw, ShieldCheck, Wifi, WifiOff, Image, FileSpreadsheet, ChevronLeft, Check, Eye, MoreHorizontal } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { type Kind, type Entry, type RecordData, type Attachment, type Alert, today, nowTime, brDate, addDays, daysLeft, initialTasks, recurring, createEntry, editEntry, status, str, num, titleOf, terminal, getAlerts, isDiscardLine, UNIT } from './domain';
import { meta, defaults, validate, displayValue, dueOf } from './schema';
import { supabase, localRead, localWrite, loadCloud, cloudSave, cloudDelete, toAttachment, attachmentUrl } from './storage';
import { emailDraft, minuta, discardPDF, reportPDF, exportExcel, labelPDF } from './reports';
import { runAI, runOCR } from './analysis';
type Page = 'dashboard' | 'calendario' | 'notificacoes' | 'relatorios' | Kind;
const NAV: readonly {
    group: string;
    items: readonly (readonly [
        Page,
        string,
        typeof LayoutDashboard
    ])[];
}[] = [{ group: 'OPERAÇÃO', items: [['dashboard', 'Visão geral', LayoutDashboard], ['tarefas', 'Rotina operacional', ListChecks], ['calendario', 'Calendário', CalendarDays], ['limpeza', 'Limpeza inteligente', Sparkles]] }, { group: 'CONTROLE DO SETOR', items: [['avarias', 'Central de avarias', PackageMinus], ['jbs', 'Projetos JBS', Boxes], ['descarte', 'Notas de descarte', ScanLine], ['validades', 'Radar de validades', CalendarClock]] }, { group: 'GESTÃO', items: [['equipe', 'Colaboradores', Users], ['relatorios', 'Relatórios', ChartNoAxesCombined], ['notificacoes', 'Notificações', Bell], ['config', 'Configurações', Settings]] }] as const;
const pageTitle = (p: Page) => NAV.flatMap(g => [...g.items]).find(x => x[0] === p)?.[1] || 'Inspeções JBS';
const badgeClass = (s: string) => /Atrasad|Vencido|Urgente|Não conforme/.test(s) ? 'danger' : /Pendente|Próximo|Aguardando|Alta|Férias/.test(s) ? 'warning' : /Conclu|Disponível|Liberado|Descartado|Finalizado|Íntegra/.test(s) ? 'success' : 'neutral';
const Badge = ({ value }: {
    value: string;
}) => <span className={'badge ' + badgeClass(value)}><span />{value}</span>;
const Btn = ({ children, onClick, variant = 'secondary', disabled = false, type = 'button' }: {
    children: ReactNode;
    onClick?: () => void;
    variant?: string;
    disabled?: boolean;
    type?: 'button' | 'submit';
}) => <button type={type} className={'btn ' + variant} onClick={onClick} disabled={disabled}>{children}</button>;
const Empty = ({ text = 'Nenhum registro encontrado.', action }: {
    text?: string;
    action?: () => void;
}) => <div className="empty"><div className="empty-icon"><ClipboardCheck size={26} /></div><strong>{text}</strong><span>Os registros cadastrados aparecerão aqui.</span>{action && <Btn onClick={action}><Plus size={16} />Cadastrar agora</Btn>}</div>;
function Modal({ title, subtitle, children, close, wide = false }: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    close: () => void;
    wide?: boolean;
}) {
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            if (e.key === 'Escape')
                close();
        }; window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
    }, [close]); return <div className="overlay" onMouseDown={e => {
        if (e.target === e.currentTarget)
            close();
    }}><section className={'modal ' + (wide ? 'wide' : '')} role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-btn" onClick={close} aria-label="Fechar"><X /></button></div>{children}</section></div>;
}
function Attachments({ items, remove }: {
    items: Attachment[];
    remove?: (i: number) => void;
}) {
    return <div className="attachments">{items.map((f, i) => <div className="attachment" key={f.name + i}>{f.type.startsWith('image/') && f.data ? <img src={f.data} alt={f.name} /> : <FileText size={20} />}<button type="button" onClick={async () => {
        try {
            const u = await attachmentUrl(f);
            if (u.startsWith('data:')) {
                const blob = await (await fetch(u)).blob();
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = f.name;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 3000);
            }
            else
                window.open(u, '_blank', 'noopener,noreferrer');
        }
        catch (e) {
            alert(String(e));
        }
    }}>{f.name}</button>{remove && <button type="button" className="icon-btn" aria-label="Remover arquivo" onClick={() => remove(i)}><X size={14} /></button>}</div>)}</div>;
}
function Editor({ kind, record, prefill, entries, save, close }: {
    kind: Kind;
    record?: Entry;
    prefill?: RecordData;
    entries: Entry[];
    save: (e: Entry) => Promise<void>;
    close: () => void;
}) {
    const [data, setData] = useState<RecordData>(() => ({ ...defaults(kind), ...record?.data, ...prefill })); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const set = (key: string, value: RecordData[string]) => setData(p => ({ ...p, [key]: value })); async function submit(e: FormEvent) {
        e.preventDefault(); let next = { ...data }; if (kind === 'tarefas' && next.frequencia !== 'Eventual' && !next.serie)
            next.serie = crypto.randomUUID(); if (kind === 'tarefas' && next.frequencia === 'Eventual')
            next.serie = ''; if (kind === 'tarefas' && next.status === 'Concluída' && !next.conclusao)
            next.conclusao = new Date().toISOString(); if (kind === 'tarefas' && next.status !== 'Concluída')
            next.conclusao = ''; const error = validate(kind, next, entries, record?.id); if (error) {
                setErr(error);
                return;
            } setBusy(true); try {
                await save(record ? editEntry(record, next) : createEntry(kind, next));
                close();
            }
        catch (e) {
            setErr(errorText(e));
        }
        finally {
            setBusy(false);
        }
    } return <Modal title={record ? 'Editar ' + meta[kind].single : 'Novo ' + meta[kind].single} subtitle={meta[kind].description} close={close} wide><form onSubmit={submit}><div className="form-grid">{meta[kind].fields.filter(f => !(kind === 'avarias' && data.cgo !== '112' && ['sif', 'cupom', 'caixa', 'encaminhado'].includes(f.key)) && !(kind === 'avarias' && data.cgo === '100' && ['emailEnviado', 'liberado', 'resposta'].includes(f.key)) && !(f.key === 'intervalo' && data.frequencia !== 'Personalizada')).map(f => {
        const v = data[f.key] ?? ''; return <label key={f.key} className={'field ' + (f.wide ? 'span2' : '')}><span>{f.label}{f.required && <b> *</b>}</span>{f.type === 'files' ? <><div className="file-zone"><Camera size={18} /><span>Fotografar ou importar</span><input type="file" accept={f.accept} multiple onChange={async (e) => {
            try {
                const files = await Promise.all(Array.from(e.target.files || []).map(toAttachment));
                set(f.key, [...(Array.isArray(v) ? v : []), ...files]);
                setErr('');
            }
            catch (e) {
                setErr(errorText(e));
            } e.target.value = '';
        }} /></div><Attachments items={Array.isArray(v) ? v : []} remove={i => set(f.key, (v as Attachment[]).filter((_, j) => i !== j))} /></> : f.type === 'check' ? <div className="check-field"><input type="checkbox" checked={Boolean(v)} onChange={e => set(f.key, e.target.checked)} />Confirmado manualmente</div> : f.type === 'textarea' ? <textarea value={String(v)} onChange={e => set(f.key, e.target.value)} required={f.required} /> : f.type === 'select' ? <select value={String(v)} required={true} onChange={e => set(f.key, e.target.value)}>{!v && <option value="">Confirme a opção</option>}{f.options?.map(o => <option key={o}>{o}</option>)}</select> : kind === 'inspecoes' && f.key === 'projeto' ? <select required value={String(v)} onChange={e => set(f.key, e.target.value)}><option value="">Selecione a carga</option>{entries.filter(e => e.kind === 'jbs').map(e => <option key={e.id} value={e.id}>{titleOf(e)}</option>)}</select> : <><input type={f.type || 'text'} value={String(v)} required={f.required} min={f.type === 'number' ? 0 : undefined} step={f.type === 'number' ? 'any' : undefined} list={f.key === 'responsavel' ? 'responsaveis' : undefined} onChange={e => set(f.key, e.target.value)} />{f.key === 'responsavel' && <datalist id="responsaveis"><option>Encarregado</option>{entries.filter(e => e.kind === 'equipe').map(e => <option key={e.id}>{titleOf(e)}</option>)}</datalist>}</>}</label>;
    })}{kind === 'jbs' && data.recebimento && <div className="info span2"><CalendarDays size={18} />Prazo final calculado: <strong>{brDate(addDays(String(data.recebimento), 14))}</strong></div>}{kind === 'limpeza' && <div className="info span2">Aprovar conforme procedimentos internos e protocolos oficiais de segurança alimentar.</div>}</div>{err && <div className="error">{err}</div>}<div className="modal-foot"><Btn onClick={close}>Cancelar</Btn><Btn type="submit" variant="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar registro'}<Check size={17} /></Btn></div></form></Modal>;
}
function completionDate(e: Entry) { const value = str(e, 'conclusao'); return value ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value)) : ''; }
function errorText(e: unknown) { return e instanceof Error ? e.message : typeof e === 'object' && e !== null && 'message' in e ? String(e.message) : String(e); }
function AnalysisModal({ kind, close, review }: {
    kind: 'limpeza' | 'descarte' | 'avarias';
    close: () => void;
    review: (data: RecordData) => void;
}) {
    const [files, setFiles] = useState<Attachment[]>([]); const [ocr, setOCR] = useState(''); const [results, setResults] = useState<Record<string, unknown>[]>([]); const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [selected, setSelected] = useState<number[]>([]); const [original, setOriginal] = useState(0); const [previewUrl, setPreviewUrl] = useState(''); useEffect(() => {
        const file = files[original]; if (!file?.data) {
            setPreviewUrl('');
            return;
        } let active = true; let url = ''; fetch(file.data).then(r => r.blob()).then(blob => {
            if (active) {
                url = URL.createObjectURL(blob);
                setPreviewUrl(url);
            }
        }).catch(() => setPreviewUrl('')); return () => {
            active = false; if (url)
                URL.revokeObjectURL(url);
        };
    }, [files, original]); async function process(ai: boolean) {
        setErr(''); setBusy(ai ? 'Lendo documento e conferindo produto e quantidade…' : 'Preparando a imagem e executando OCR…'); try {
            if (ai) {
                const ocrText = ocr.trim() ? ocr : await runOCR(files, setBusy, kind);
                if (!ocr.trim()) setOCR(ocrText);
                const r = await runAI(kind, files, ocrText);
                setResults(r);
                setSelected([]);
            }
            else
                setOCR(await runOCR(files, setBusy, kind));
        }
        catch (e) {
            setErr(errorText(e));
        }
        finally {
            setBusy('');
        }
    } function prepare(i: number) { const item = results[i] || {}; const clean = Object.fromEntries(Object.entries(item).filter(([k, v]) => meta[kind].fields.some(f => f.key === k) && ['string', 'number', 'boolean'].includes(typeof v))) as RecordData; review({ ...clean, ...(kind === 'descarte' ? { documentos: files, identificacao: 'TD', marca: typeof item.marca === 'string' && meta.descarte.fields.find(f => f.key === 'marca')?.options?.includes(item.marca) ? item.marca : '', unidade: typeof item.unidade === 'string' ? item.unidade : '', data: typeof item.data === 'string' ? item.data : '', quantidade: typeof item.quantidade === 'number' || typeof item.quantidade === 'string' ? item.quantidade : '' } : kind === 'limpeza' ? { antes: files } : { evidencias: files }) }); } return <Modal title={kind === 'descarte' ? 'Leitor inteligente de notas' : kind === 'limpeza' ? 'Analisar ambiente por imagem' : 'Leitura de evidências'} subtitle="OCR real e análise multimodal opcional. Nenhum dado é salvo automaticamente." close={close} wide><div className="analysis-body"><div className="file-zone large"><Camera size={28} /><strong>Importar imagens ou PDF</strong><small>Até 15 MB por arquivo • JPG, PNG e PDF</small><input type="file" multiple accept="image/*,application/pdf" onChange={async (e) => {
        try {
            const list = await Promise.all(Array.from(e.target.files || []).map(toAttachment));
            setFiles(p => [...p, ...list]);
        }
        catch (e) {
            setErr(errorText(e));
        }
    }} /></div><div className="file-zone"><Camera size={18} />Abrir câmera traseira<input type="file" accept="image/*" capture="environment" onChange={async (e) => {
        try {
            const f = e.target.files?.[0];
            if (f) {
                const a = await toAttachment(f);
                setFiles(p => [...p, a]);
            }
        }
        catch (e) {
            setErr(errorText(e));
        }
    }} /></div><Attachments items={files} remove={i => { setFiles(p => p.filter((_, j) => j !== i)); setOriginal(0); }} />{files.length > 0 && <div className="original-preview"><label className="field">Documento original para conferência<select value={original} onChange={e => setOriginal(Number(e.target.value))}>{files.map((f, i) => <option key={i} value={i}>{f.name}</option>)}</select></label>{previewUrl && (files[original]?.type === 'application/pdf' ? <iframe src={previewUrl} title="Documento original" /> : <img src={previewUrl} alt="Documento original" />)}</div>}<div className="split-actions"><Btn disabled={!files.length || !!busy} onClick={() => void process(false)}><ScanLine size={16} />{kind === 'descarte' ? 'Conferir texto OCR' : 'Executar OCR'}</Btn><Btn variant="primary" disabled={!files.length || !!busy || !supabase} onClick={() => void process(true)}><Sparkles size={16} />{kind === 'descarte' ? 'Extrair nome e quantidade' : 'Analisar com IA'}</Btn></div>{!supabase && <div className="info">{kind === 'descarte' ? 'O OCR local mostra texto bruto. Para extrair somente produto e quantidade, configure o serviço de análise.' : 'IA desativada: configure Supabase e a Edge Function. OCR e cadastro manual continuam disponíveis.'}</div>}{busy && <div className="info">{busy}</div>}{err && <div className="error">{err}</div>}<label className="field"><span>{kind === 'descarte' ? 'Texto OCR bruto para conferência — não é a extração final' : 'Texto OCR para conferência'}</span><textarea rows={7} value={ocr} onChange={e => setOCR(e.target.value)} placeholder="Texto do documento, para conferência manual" /></label>{kind === 'descarte' && ocr && <div className="panel small-panel"><h3>Linhas candidatas do OCR (texto bruto)</h3>{ocr.split('\n').filter(isDiscardLine).map((line, i) => <p key={i} className="ocr-line">{line}</p>)}<small>Este texto é apenas uma pista: códigos, pesos e preços podem aparecer aqui. Use “Extrair nome e quantidade” para ler a tabela.</small></div>}{results.length > 0 && <div className="panel small-panel"><h3>{kind === 'descarte' ? 'Produtos e quantidades extraídos' : 'Sugestões para revisão'} ({results.length})</h3>{results.map((r, i) => <div className="result" key={i}><pre>{JSON.stringify(r, null, 2)}</pre><Btn onClick={() => { setSelected(p => [...p, i]); prepare(i); }}>{selected.includes(i) ? 'Revisar novamente' : 'Revisar e cadastrar'}</Btn></div>)}</div>}<Btn onClick={() => review(kind === 'descarte' ? { documentos: files } : kind === 'limpeza' ? { antes: files } : { evidencias: files })}><Plus size={16} />Cadastrar manualmente</Btn><small className="muted">Envie apenas documentos autorizados. O serviço de IA recebe as imagens; oculte dados pessoais desnecessários antes do envio.</small></div></Modal>;
}
function Auth({ onSession }: {
    onSession: (s: Session) => void;
}) {
    const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login'); const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [err, setErr] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
    const submit = async (e: FormEvent) => {
        e.preventDefault(); setErr(''); setNotice(''); setBusy(true);
        try {
            if (mode === 'recover') {
                const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
                if (error) throw error;
                setNotice('Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.');
            } else if (mode === 'register') {
                const unitId = import.meta.env.VITE_AUTH_UNIT_ID as string | undefined;
                if (!unitId) throw Error('O cadastro ainda não está configurado. Peça ao administrador para concluir a configuração da unidade.');
                const { data, error } = await supabase!.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim(), access_request: true, requested_unit_id: unitId } } });
                if (error) throw error;
                if (data.session) onSession(data.session);
                else setNotice('Solicitação enviada. Confirme seu e-mail e aguarde a aprovação do encarregado antes de entrar.');
            } else {
                const { data, error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
                if (error) throw error;
                if (data.session) onSession(data.session);
            }
        } catch (error) {
            const message = errorText(error);
            setErr(mode === 'register' && /signups? not allowed|signups? disabled/i.test(message)
                ? 'O Supabase está bloqueando novos cadastros. O administrador precisa habilitar cadastro por e-mail no projeto para receber solicitações pendentes.'
                : message);
        } finally { setBusy(false); }
    };
    return <div className="auth"><div className="auth-card"><div className="brand-mark"><ClipboardCheck /></div><h1>Gestor de Açougue Pro</h1><p>DOM Atacadista · Santa Cruz da Serra</p>{mode === 'register' && <p>Crie seu acesso e aguarde a aprovação do encarregado.</p>}<form onSubmit={submit}>{mode === 'register' && <label className="field">Nome completo<input autoComplete="name" required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>}<label className="field">E-mail<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>{mode !== 'recover' && <label className="field">Senha<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>}{err && <div className="error" role="alert">{err}</div>}{notice && <div className="info" role="status">{notice}</div>}<Btn type="submit" variant="primary" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'register' ? 'Solicitar acesso' : 'Enviar link de redefinição'}</Btn></form><div className="auth-links">{mode === 'login' ? <><button type="button" onClick={() => { setErr(''); setNotice(''); setMode('recover'); }}>Esqueci minha senha</button><button type="button" onClick={() => { setErr(''); setNotice(''); setMode('register'); }}>Criar conta e solicitar acesso</button></> : <button type="button" onClick={() => { setErr(''); setNotice(''); setMode('login'); }}>Voltar para entrar</button>}</div><small>Novas contas só acessam a unidade após aprovação do encarregado.</small></div></div>;
}
function ResetPassword({ onDone }: { onDone: () => void }) {
    const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
    return <div className="auth"><div className="auth-card"><div className="brand-mark"><ShieldCheck /></div><h1>Defina uma nova senha</h1><p>Escolha uma senha com pelo menos 8 caracteres.</p><form onSubmit={async e => { e.preventDefault(); setError(''); setBusy(true); try { const { error } = await supabase!.auth.updateUser({ password }); if (error) throw error; onDone(); } catch (error) { setError(errorText(error)); } finally { setBusy(false); } }}><label className="field">Nova senha<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>{error && <div className="error" role="alert">{error}</div>}<Btn type="submit" variant="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</Btn></form></div></div>;
}
function MfaGate({ mode, factorId, onVerified }: { mode: 'enroll' | 'challenge'; factorId?: string; onVerified: () => void }) {
    const [code, setCode] = useState(''); const [qr, setQr] = useState(''); const [secret, setSecret] = useState(''); const [factor, setFactor] = useState(factorId || ''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
    useEffect(() => { if (mode !== 'enroll') return; void supabase!.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Gestor de Açougue Pro' }).then(({ data, error }) => { if (error) setError(error.message); else { setFactor(data.id); setQr(data.totp.qr_code); setSecret(data.totp.secret); } }); }, [mode]);
    async function verify(e: FormEvent) { e.preventDefault(); setError(''); setBusy(true); try { const challenge = await supabase!.auth.mfa.challenge({ factorId: factor }); if (challenge.error) throw challenge.error; const result = await supabase!.auth.mfa.verify({ factorId: factor, challengeId: challenge.data.id, code: code.replace(/\s/g, '') }); if (result.error) throw result.error; onVerified(); } catch (error) { setError(errorText(error)); } finally { setBusy(false); } }
    return <div className="auth"><div className="auth-card"><div className="brand-mark"><ShieldCheck /></div><h1>{mode === 'enroll' ? 'Ative a verificação em duas etapas' : 'Confirme sua identidade'}</h1><p>{mode === 'enroll' ? 'Escaneie o QR code com um aplicativo autenticador e digite o código de 6 dígitos.' : 'Digite o código de 6 dígitos do seu aplicativo autenticador.'}</p>{qr && <div className="mfa-qr"><img src={qr} alt="QR code para configurar autenticação TOTP"/><small>Chave manual: {secret}</small></div>}<form onSubmit={verify}><label className="field">Código autenticador<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" minLength={6} maxLength={8} required value={code} onChange={e => setCode(e.target.value)} /></label>{error && <div className="error" role="alert">{error}</div>}<Btn type="submit" variant="primary" disabled={busy || !factor}>{busy ? 'Verificando…' : 'Verificar e continuar'}</Btn></form><small>O acesso aos dados só é liberado após esta verificação.</small></div></div>;
}
export default function App() {
    const [page, setPage] = useState<Page>('dashboard');
    const [entries, setEntries] = useState<Entry[]>([]);
    const authenticatedUserId = useRef<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [session, setSession] = useState<Session | null>(null);
    const [recoveringPassword, setRecoveringPassword] = useState(false);
    const [mfaStep, setMfaStep] = useState<'enroll' | 'challenge' | null>(null);
    const [mfaFactorId, setMfaFactorId] = useState('');
    const [authReady, setAuthReady] = useState(!supabase);
    const [profile, setProfile] = useState<{
        unit_id: string;
        role: string;
    } | null>(null);
    const [accessPending, setAccessPending] = useState(false);
    const [accessRequests, setAccessRequests] = useState<{ id: string; full_name: string; email: string; created_at: string }[]>([]);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');
    const [collapsed, setCollapsed] = useState(false);
    const [mobile, setMobile] = useState(false);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('Todos');
    const [editor, setEditor] = useState<{
        kind: Kind;
        record?: Entry;
        prefill?: RecordData;
    } | null>(null);
    const [detail, setDetail] = useState<Entry | null>(null);
    const [analysis, setAnalysis] = useState<'limpeza' | 'descarte' | 'avarias' | null>(null);
    const [draft, setDraft] = useState<{
        subject: string;
        body: string;
    } | null>(null);
    const [calendar, setCalendar] = useState(today().slice(0, 7));
    const [from, setFrom] = useState(addDays(today(), -6));
    const [to, setTo] = useState(today());
    const [reportKind, setReportKind] = useState('Todos');
    const [reportStatus, setReportStatus] = useState('Todos');
    const [reportBrand, setReportBrand] = useState('');
    const [reportPerson, setReportPerson] = useState('');
    const [project, setProject] = useState('');
    const [clock, setClock] = useState(today() + nowTime());
    const [installPrompt, setInstallPrompt] = useState<any>(null);
    const canManage = !supabase || profile?.role === 'encarregado';
    const config = entries.find(e => e.kind === 'config');
    const alerts = useMemo(() => getAlerts(entries), [entries, clock]);
    const tasks = entries.filter(e => e.kind === 'tarefas');
    const pending = tasks.filter(e => !terminal(e) && str(e, 'prazo') <= today());
    const todays = tasks.filter(e => str(e, 'prazo') === today());
    const done = todays.filter(e => str(e, 'status') === 'Concluída').length;
    const late = pending.filter(e => status(e) === 'Atrasada').length;
    const projects = entries.filter(e => e.kind === 'jbs' && str(e, 'status') !== 'Concluído');
    const team = entries.filter(e => e.kind === 'equipe');
    const available = team.length ? team.filter(e => str(e, 'status') === 'Disponível' && !(str(e, 'feriasInicio') && str(e, 'feriasInicio') <= today() && str(e, 'feriasFim') >= today())).length : Math.max(0, Number(config?.data.quadro ?? 9) - Number(config?.data.ausentes ?? 1));
    useEffect(() => { const timer = setInterval(() => setClock(today() + nowTime()), 30000); const handler = (e: Event) => { e.preventDefault(); setInstallPrompt(e); }; window.addEventListener('beforeinstallprompt', handler); return () => { clearInterval(timer); window.removeEventListener('beforeinstallprompt', handler); }; }, []);
    useEffect(() => {
        if (!supabase)
            return; supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); }); const { data } = supabase.auth.onAuthStateChange((event, s) => { if (event === 'PASSWORD_RECOVERY') setRecoveringPassword(true); const nextUserId = s?.user.id ?? null; if (authenticatedUserId.current !== nextUserId) { authenticatedUserId.current = nextUserId; setEntries([]); setProfile(null); setAccessRequests([]); setAccessPending(false); setMfaStep(null); setLoading(true); } setSession(s); setAuthReady(true); }); return () => data.subscription.unsubscribe();
    }, []);
    async function refresh() {
        setLoading(entries.length === 0); setError(''); try {
            if (supabase) {
                if (!session)
                    return;
                const { data, error } = await supabase.from('profiles').select('unit_id,role').eq('id', session.user.id).single();
                if (error || !data) {
                    const { data: request } = await supabase.from('access_requests').select('status').eq('user_id', session.user.id).maybeSingle();
                    setAccessPending(request?.status === 'pending');
                    setProfile(null);
                    setEntries([]);
                    if (request?.status === 'pending') return;
                    throw Error('Conta sem vínculo autorizado à unidade. Solicite aprovação ao encarregado.');
                }
                setAccessPending(false);
                setProfile(data);
                const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
                if (factorsError) throw factorsError;
                const verifiedFactor = factors.totp.find(factor => factor.status === 'verified');
                const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
                if (assuranceError) throw assuranceError;
                if (!verifiedFactor) { setMfaStep('enroll'); setMfaFactorId(''); setEntries([]); return; }
                if (assurance.currentLevel !== 'aal2') { setMfaStep('challenge'); setMfaFactorId(verifiedFactor.id); setEntries([]); return; }
                setMfaStep(null);
                if (data.role === 'encarregado') {
                    const { data: requests, error: requestError } = await supabase.from('access_requests').select('id,full_name,email,created_at').eq('unit_id', data.unit_id).eq('status', 'pending').order('created_at');
                    if (requestError) throw requestError;
                    setAccessRequests(requests || []);
                } else setAccessRequests([]);
                let rows = await loadCloud();
                if (!rows.length && data.role === 'encarregado') {
                    rows = await Promise.all(initialTasks().map(e => cloudSave(e, data.unit_id)));
                }
                const next = data.role === 'encarregado' ? recurring(rows) : [];
                for (const e of next)
                    await cloudSave(e, data.unit_id);
                setEntries([...rows, ...next]);
            }
            else {
                const saved = await localRead();
                const rows = saved ?? initialTasks();
                const next = recurring(rows);
                const all = [...rows, ...next];
                await localWrite(all);
                setEntries(all);
            }
        }
        catch (e) {
            setError(errorText(e));
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        if (authReady)
            void refresh();
    }, [authReady, session?.access_token]);
    useEffect(() => {
        if (!loading && canManage && entries.length) {
            const next = recurring(entries);
            if (next.length)
                void (async () => {
                    try {
                        if (supabase && profile) {
                            for (const e of next)
                                await cloudSave(e, profile.unit_id);
                        }
                        else
                            await localWrite([...entries, ...next]);
                        setEntries(p => [...p, ...next]);
                    }
                    catch (e) {
                        setError(errorText(e));
                    }
                })();
        }
    }, [clock]);
    useEffect(() => {
        if (toast) {
            const t = setTimeout(() => setToast(''), 3500);
            return () => clearTimeout(t);
        }
    }, [toast]);
    function go(p: Page) {
        setPage(p); setQuery(''); setFilter('Todos'); setMobile(false); if (p !== 'inspecoes')
            setProject('');
    }
    async function save(e: Entry) {
        let row = e; if (supabase) {
            if (!profile)
                throw Error('Perfil sem acesso');
            row = await cloudSave(e, profile.unit_id);
        } let next = entries.some(r => r.id === e.id) ? entries.map(r => r.id === e.id ? row : r) : [...entries, row]; if (e.kind === 'limpeza' && canManage) {
            const old = next.find(r => r.kind === 'tarefas' && str(r, 'limpezaId') === e.id);
            if (!old) {
                let task = createEntry('tarefas', { ...defaults('tarefas'), titulo: 'Higienização • ' + titleOf(e), descricao: str(e, 'descricao'), responsavel: str(e, 'responsavel'), prazo: str(e, 'prazo'), hora: str(e, 'hora'), frequencia: str(e, 'frequencia'), intervalo: num(e, 'intervalo'), status: 'Pendente', serie: e.id, limpezaId: e.id }, 'Rotina de limpeza aprovada');
                if (supabase && profile)
                    task = await cloudSave(task, profile.unit_id);
                next = [...next, task];
            }
        } if (!supabase)
            await localWrite(next); setEntries(next); setToast('Registro salvo com sucesso.'); setDetail(null);
    }
    async function remove(e: Entry) {
        if (!confirm('Excluir ' + titleOf(e) + '? Esta ação não pode ser desfeita.'))
            return; try {
                if (e.kind === 'jbs' && entries.some(r => r.kind === 'inspecoes' && str(r, 'projeto') === e.id))
                    throw Error('Exclua as inspeções vinculadas antes de excluir a carga.');
                if (supabase)
                    await cloudDelete(e.id);
                const next = entries.filter(r => r.id !== e.id);
                if (!supabase)
                    await localWrite(next);
                setEntries(next);
                setDetail(null);
                setToast('Registro excluído.');
            }
        catch (e) {
            setError(errorText(e));
        }
    }
    async function decideAccess(id: string, approve: boolean) {
        if (!supabase) return;
        try {
            const { error } = await supabase.rpc(approve ? 'approve_access_request' : 'reject_access_request', { request_id: id });
            if (error) throw error;
            setAccessRequests(current => current.filter(request => request.id !== id));
            setToast(approve ? 'Acesso aprovado como colaborador.' : 'Solicitação recusada.');
        } catch (error) { setError(errorText(error)); }
    }
    function newRecord(kind: Kind, prefill?: RecordData) {
        if (!canManage) {
            setToast('Cadastro reservado ao encarregado.');
            return;
        } setEditor({ kind, prefill });
    }
    function complete(e: Entry) { void save(editEntry(e, { ...e.data, status: 'Concluída', conclusao: new Date().toISOString() }, 'Conclusão confirmada')).catch(e => setError(errorText(e))); }
    const match = (e: Entry) => Object.values(e.data).filter(v => !Array.isArray(v)).join(' ').toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR'));
    const list = entries.filter(e => e.kind === page && match(e) && (filter === 'Todos' || status(e) === filter || (page === 'avarias' && str(e, 'cgo') === filter)) && (page !== 'inspecoes' || !project || str(e, 'projeto') === project)).sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
    const reportRows = entries.filter(e => e.kind !== 'config' && dueOf(e) >= from && dueOf(e) <= to && (reportKind === 'Todos' || e.kind === reportKind) && (reportStatus === 'Todos' || status(e) === reportStatus) && (!reportBrand || str(e, 'marca').toLowerCase().includes(reportBrand.toLowerCase())) && (!reportPerson || str(e, 'responsavel').toLowerCase().includes(reportPerson.toLowerCase())) && match(e));
    if (!authReady)
        return <div className="loading">Carregando sessão…</div>;
    if (supabase && !session)
        return <Auth onSession={setSession} />;
    if (supabase && session && recoveringPassword)
        return <ResetPassword onDone={() => { setRecoveringPassword(false); setToast('Senha redefinida com sucesso.'); }} />;
    if (supabase && session && mfaStep)
        return <MfaGate mode={mfaStep} factorId={mfaFactorId} onVerified={() => { setMfaStep(null); void supabase!.auth.getSession().then(({ data }) => { setSession(data.session); void refresh(); }); }} />;
    if (supabase && session && !loading && accessPending)
        return <div className="auth"><div className="auth-card"><div className="brand-mark"><ClipboardCheck /></div><h1>Solicitação recebida</h1><p>Seu e-mail foi confirmado. O acesso aos dados da unidade ficará disponível assim que o encarregado aprovar sua conta.</p><Btn onClick={() => void supabase!.auth.signOut()}>Sair</Btn></div></div>;
    const alertRow = (a: Alert) => <button key={a.id} className="alert-row" onClick={() => go(a.kind)}><div className={'alert-icon ' + a.level}>{a.level === 'danger' ? <TriangleAlert size={17} /> : a.level === 'warning' ? <Clock3 size={17} /> : <Bell size={17} />}</div><div><strong>{a.title}</strong><small>{a.detail}</small></div><ChevronRight size={16} /></button>;
    function table(rows: Entry[], kind: Kind) { const cols = meta[kind].columns; return rows.length ? <div className="table-scroll"><table><thead><tr>{cols.map(k => <th key={k}>{meta[kind].fields.find(f => f.key === k)?.label || k}</th>)}{kind === 'jbs' && <th>Progresso / prazo</th>}<th>Ações</th></tr></thead><tbody>{rows.map(e => { const inspected = entries.filter(r => r.kind === 'inspecoes' && str(r, 'projeto') === e.id).length; return <tr key={e.id}>{cols.map((k, i) => <td key={k}>{k === 'status' ? <Badge value={status(e)} /> : k === 'prioridade' ? <Badge value={str(e, k)} /> : i === 0 ? <button className="table-link" onClick={() => setDetail(e)}>{displayValue(e, k)}</button> : displayValue(e, k)}</td>)}{kind === 'jbs' && <td><div className="progress tiny"><i style={{ width: `${Math.min(100, inspected / Math.max(1, num(e, 'caixas')) * 100)}%` }} /></div><small>{inspected}/{num(e, 'caixas')} · {brDate(dueOf(e))}</small></td>}<td><div className="row-actions"><button title="Visualizar" className="icon-btn" onClick={() => setDetail(e)}><Eye size={17} /></button>{canManage && <button title="Editar" className="icon-btn" onClick={() => setEditor({ kind, record: e })}><Edit3 size={16} /></button>}{canManage && <button title="Excluir" className="icon-btn danger-text" onClick={() => void remove(e)}><Trash2 size={16} /></button>}</div></td></tr>; })}</tbody></table></div> : <Empty action={canManage ? () => newRecord(kind) : undefined} />; }
    return <div className={'app ' + (collapsed ? 'collapsed' : '')}><aside className={'sidebar ' + (mobile ? 'mobile-open' : '')}><div className="brand"><div className="brand-mark"><ClipboardCheck size={25} /></div><div className="brand-text"><strong>Açougue<span>Pro</span></strong><small>GESTÃO OPERACIONAL</small></div><button className="icon-btn collapse" aria-label="Recolher menu" onClick={() => setCollapsed(!collapsed)}><PanelLeftClose size={17} /></button></div><div className="unit"><div className="unit-icon">D</div><div><strong>DOM Atacadista</strong><small>Santa Cruz da Serra</small></div><span className="online-dot" /></div><nav>{NAV.map(g => <div className="nav-group" key={g.group}><small>{g.group}</small>{g.items.map(([key, label, Icon]) => <button key={key} title={label} className={'nav-item ' + (page === key ? 'active' : '')} onClick={() => go(key)}><Icon size={19} /><span>{label}</span>{key === 'notificacoes' && alerts.length > 0 && <b>{alerts.length}</b>}</button>)}</div>)}</nav><div className="sidebar-bottom"><div className="connection"><span className="online-dot" />{supabase ? 'Banco conectado' : 'Modo local · neste dispositivo'}</div><div className="profile"><div className="avatar">{canManage ? 'E' : 'C'}</div><div><strong>{canManage ? 'Encarregado' : 'Colaborador'}</strong><small>{session?.user.email || 'Área operacional'}</small></div>{supabase && <button className="icon-btn" title="Sair" onClick={() => void supabase!.auth.signOut()}><LogOut size={17} /></button>}</div></div></aside>{mobile && <div className="mobile-scrim" onClick={() => setMobile(false)} />}
        <main className="main"><header className="topbar"><div className="breadcrumb"><button className="icon-btn mobile-menu" onClick={() => setMobile(true)} aria-label="Menu"><Menu /></button><span>Operação</span><ChevronRight size={15} /><strong>{pageTitle(page)}</strong></div><div className="top-actions"><span className="date-top"><CalendarDays size={16} />{brDate(today())}</span><button className="icon-btn" title="Atualizar" onClick={() => void refresh()}><RefreshCw size={18} /></button><button className="icon-btn notification" title="Notificações" onClick={() => go('notificacoes')}><Bell size={20} />{alerts.length > 0 && <i />}</button><div className="avatar small">E</div></div></header><div className="content">{error && <div className="error global-error">{error}<button onClick={() => setError('')}><X size={16} /></button></div>}{loading && entries.length === 0 ? <div className="loading">Carregando dados operacionais…</div> : page === 'dashboard' ? <><div className="hero"><div><div className="eyebrow"><span className="online-dot" /> CENTRAL OPERACIONAL · {new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date()).toUpperCase()}</div><h1>Visão geral do setor<span>.</span></h1><p>Organize o expediente, acompanhe os prazos e reduza esquecimentos.</p></div><Btn variant="primary" onClick={() => newRecord('tarefas')}><Plus size={19} />Nova tarefa</Btn></div><div className="metrics">{[{ label: 'Tarefas de hoje', v: todays.length, sub: `${pending.length} pendências totais`, icon: ListChecks, color: 'green', p: 'tarefas' }, { label: 'Concluídas hoje', v: done, sub: `${todays.length ? Math.round(done / todays.length * 100) : 0}% do expediente`, icon: CheckCircle2, color: 'green', p: 'tarefas' }, { label: 'Tarefas atrasadas', v: late, sub: 'Requerem atenção', icon: TriangleAlert, color: 'red', p: 'tarefas' }, { label: 'Equipe disponível', v: available, sub: team.length ? 'Colaboradores cadastrados' : 'Quadro informado · ajustável', icon: Users, color: 'blue', p: 'equipe' }].map(({ label, v, sub, icon: Icon, color, p }) => <button className="metric" key={label} onClick={() => go(p as Page)}><div className="metric-top"><span>{label}</span><div className={'metric-icon ' + color}><Icon size={19} /></div></div><strong>{v.toString().padStart(2, '0')}</strong><small>{sub}</small></button>)}</div><div className="dashboard-grid"><section className="panel tasks-panel"><div className="panel-head"><div><h2>Rotina de hoje</h2><p>Prioridades e atividades em aberto</p></div><button className="text-link" onClick={() => go('tarefas')}>Ver todas <ChevronRight size={15} /></button></div><div className="task-progress"><span>Progresso do expediente</span><strong>{done}/{todays.length} concluídas</strong><div className="progress"><i style={{ width: `${todays.length ? done / todays.length * 100 : 0}%` }} /></div></div>{[...pending, ...todays.filter(terminal)].slice(0, 7).map(e => <div className="task-row" key={e.id}><button className={'task-check ' + (terminal(e) ? 'checked' : '')} title="Concluir tarefa" disabled={terminal(e)} onClick={() => complete(e)}>{terminal(e) && <Check size={16} />}</button><button className="task-name" onClick={() => setDetail(e)}><strong>{titleOf(e)}</strong><small>{str(e, 'responsavel')} {str(e, 'hora') && '· ' + str(e, 'hora')} · {brDate(str(e, 'prazo'))}</small></button><Badge value={status(e)} /></div>)}{!todays.length && !pending.length && <Empty text="Nenhuma tarefa programada" />}</section><section className="panel"><div className="panel-head"><div><h2>Central de atenção</h2><p>Alertas operacionais</p></div><span className="count-pill">{alerts.length}</span></div>{alerts.length ? alerts.slice(0, 6).map(alertRow) : <div className="all-clear"><ShieldCheck size={28} /><strong>Tudo em ordem</strong><small>Nenhum alerta no momento.</small></div>}<button className="text-link panel-bottom" onClick={() => go('notificacoes')}>Abrir notificações <ChevronRight size={16} /></button></section></div><div className="section-heading"><h2>Controle do setor</h2><span>Indicadores em tempo real dos registros</span></div><div className="mini-metrics">{[{ p: 'jbs', icon: Boxes, label: 'Projetos JBS ativos', count: projects.length, sub: `${projects.filter(e => daysLeft(dueOf(e)) <= 7).length} próximos ou vencidos` }, { p: 'avarias', icon: PackageMinus, label: 'Avarias aguardando', count: entries.filter(e => e.kind === 'avarias' && str(e, 'cgo') !== '100' && !e.data.liberado).length, sub: 'Liberação pendente' }, { p: 'validades', icon: CalendarClock, label: 'Produtos em atenção', count: entries.filter(e => e.kind === 'validades' && str(e, 'status') !== 'Retirado' && daysLeft(dueOf(e)) <= 30).length, sub: 'Até 30 dias ou vencidos' }, { p: 'descarte', icon: ScanLine, label: 'Descartes programados', count: entries.filter(e => e.kind === 'descarte' && str(e, 'status') !== 'Descartado').length, sub: 'Itens em acompanhamento' }].map(({ p, icon: Icon, label, count, sub }) => <button className="mini-card" key={p} onClick={() => go(p as Page)}><Icon size={20} /><div><span>{label}</span><strong>{count}</strong><small>{sub}</small></div><ArrowUpRight size={16} /></button>)}</div><div className="dashboard-grid bottom-grid"><section className="panel"><div className="panel-head"><div><h2>Produtividade semanal</h2><p>Conclusões por data de conclusão</p></div><ChartNoAxesCombined size={20} /></div><div className="chart">{Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)).map(date => { const count = tasks.filter(e => terminal(e) && completionDate(e) === date).length; const max = Math.max(1, ...Array.from({ length: 7 }, (_, i) => tasks.filter(e => terminal(e) && completionDate(e) === addDays(today(), i - 6)).length)); return <div className="chart-col" key={date}><span>{count}</span><div><i style={{ height: `${count / max * 100}%`, minHeight: count ? 2 : 0 }} /></div><small>{brDate(date).slice(0, 5)}</small></div>; })}</div></section><section className="panel"><div className="panel-head"><div><h2>Acesso rápido</h2><p>Registre operações sem perder tempo</p></div></div><div className="quick-grid">{[['limpeza', 'Analisar foto', Camera], ['avarias', 'Registrar avaria', PackageMinus], ['jbs', 'Nova carga', Boxes], ['descarte', 'Ler nota TD', ScanLine], ['validades', 'Nova validade', CalendarClock], ['tarefas', 'Nova tarefa', Plus]].map(([k, label, Icon]) => { const I = Icon as typeof Plus; return <button key={String(k)} onClick={() => k === 'limpeza' || k === 'descarte' ? setAnalysis(k) : newRecord(k as Kind)}><I size={20} /><span>{String(label)}</span><ChevronRight size={15} /></button>; })}</div></section></div></> : page === 'notificacoes' ? <><div className="page-heading"><div><div className="eyebrow">MONITORAMENTO</div><h1>Notificações</h1><p>Alertas únicos por registro e tipo de pendência.</p></div><Btn onClick={() => go('config')}><Settings size={17} />Configurar alertas</Btn></div><section className="panel">{alerts.length ? alerts.map(alertRow) : <Empty text="Nenhum alerta pendente" />}</section></> : page === 'calendario' ? <><div className="page-heading"><div><div className="eyebrow">PLANEJAMENTO</div><h1>Calendário operacional</h1><p>Visualize prazos, tarefas e vencimentos.</p></div><Btn variant="primary" onClick={() => newRecord('tarefas')}><Plus size={17} />Nova tarefa</Btn></div><section className="panel calendar"><div className="panel-head"><Btn onClick={() => setCalendar(addDays(calendar + '-01', -1).slice(0, 7))}><ChevronLeft size={17} /></Btn><h2>{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(calendar + '-15T12:00:00Z'))}</h2><Btn onClick={() => setCalendar(addDays(calendar + '-28', 7).slice(0, 7))}><ChevronRight size={17} /></Btn></div><div className="calendar-grid">{['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => <div className="calendar-label" key={d}>{d}</div>)}{Array.from({ length: new Date(calendar + '-01T12:00:00Z').getUTCDay() }, (_, i) => <div className="calendar-cell blank" key={'blank' + i} />)}{Array.from({ length: new Date(Date.UTC(Number(calendar.slice(0, 4)), Number(calendar.slice(5)), 0)).getUTCDate() }, (_, i) => { const date = calendar + '-' + String(i + 1).padStart(2, '0'); return <div className={'calendar-cell ' + (date === today() ? 'current' : '')} key={date}><button onClick={() => newRecord('tarefas', { prazo: date })}>{i + 1}</button>{entries.filter(e => e.kind !== 'config' && e.kind !== 'equipe' && dueOf(e) === date).map(e => <button className="calendar-event" key={e.id} onClick={() => setDetail(e)} title={titleOf(e)}>{titleOf(e)}</button>)}</div>; })}</div></section></> : page === 'relatorios' ? <><div className="page-heading"><div><div className="eyebrow">ANÁLISE E HISTÓRICO</div><h1>Relatórios operacionais</h1><p>Filtre os registros e exporte a documentação.</p></div><div className="split-actions"><Btn onClick={() => reportPDF(reportRows)}><Download size={17} />PDF</Btn><Btn variant="primary" onClick={() => exportExcel(reportRows)}><FileSpreadsheet size={17} />Excel</Btn></div></div><section className="panel report-filter"><div className="form-grid"><label className="field">De<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="field">Até<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label><label className="field">Módulo<select value={reportKind} onChange={e => setReportKind(e.target.value)}><option>Todos</option>{Object.keys(meta).filter(k => k !== 'config').map(k => <option key={k} value={k}>{meta[k as Kind].title}</option>)}</select></label><label className="field">Situação<select value={reportStatus} onChange={e => setReportStatus(e.target.value)}><option>Todos</option>{[...new Set(entries.map(e => status(e)))].map(s => <option key={s}>{s}</option>)}</select></label><label className="field">Produto / texto<input value={query} onChange={e => setQuery(e.target.value)} /></label><label className="field">Marca<input value={reportBrand} onChange={e => setReportBrand(e.target.value)} /></label><label className="field">Responsável<input value={reportPerson} onChange={e => setReportPerson(e.target.value)} /></label><div className="field"><span>Atalhos de período</span><div className="split-actions">{[1, 7, 30].map(n => <Btn key={n} onClick={() => { setFrom(addDays(today(), 1 - n)); setTo(today()); }}>{n}d</Btn>)}</div></div></div></section><section className="panel"><div className="panel-head"><h2>{reportRows.length} registros no período</h2></div>{reportRows.length ? reportRows.map(e => <button key={e.id} className="alert-row" onClick={() => setDetail(e)}><FileText size={18} /><div><strong>{titleOf(e)}</strong><small>{meta[e.kind].title} · {brDate(dueOf(e))}</small></div><Badge value={status(e)} /></button>) : <Empty />}</section></> : page === 'config' ? <><div className="page-heading"><div><div className="eyebrow">ADMINISTRAÇÃO</div><h1>Configurações</h1><p>Personalize a operação e as integrações.</p></div>{canManage && <Btn variant="primary" onClick={() => setEditor({ kind: 'config', record: config, prefill: config ? undefined : { quadro: 9, ausentes: 1, alertaJbs: '7,3,1,0', alertaValidade: '30,15,7,3,1,0', horaAlertas: '08:00' } })}><Edit3 size={16} />Editar configurações</Btn>}</div><section className="panel access-requests"><div className="panel-head"><h2>Solicitações de acesso</h2><span>{accessRequests.length} pendentes</span></div>{accessRequests.length ? accessRequests.map(request => <div className="access-request" key={request.id}><div><strong>{request.full_name || "Novo colaborador"}</strong><small>{request.email} · {new Date(request.created_at).toLocaleDateString("pt-BR")}</small></div><div className="split-actions"><Btn variant="primary" onClick={() => void decideAccess(request.id, true)}>Aprovar</Btn><Btn onClick={() => void decideAccess(request.id, false)}>Recusar</Btn></div></div>) : <p className="muted">Nenhuma solicitação aguardando análise.</p>}</section><div className="dashboard-grid"><section className="panel settings-panel"><h2>Operação e alertas</h2>{meta.config.fields.map(f => <div className="setting-row" key={f.key}><span>{f.label}</span><strong>{String(config?.data[f.key] ?? ({ quadro: 9, ausentes: 1, alertaJbs: '7,3,1,0', alertaValidade: '30,15,7,3,1,0' } as Record<string, string | number>)[f.key] ?? 'Não definido')}</strong></div>)}</section><section className="panel settings-panel"><h2>Integrações e privacidade</h2><div className="setting-row"><span>Armazenamento</span><Badge value={supabase ? 'Supabase' : 'Local (IndexedDB)'} /></div><div className="setting-row"><span>IA multimodal</span><span>{supabase ? 'Exige Edge Function e segredo' : 'Não configurada'}</span></div><div className="setting-row"><span>Notificações push</span><span>Infraestrutura não configurada</span></div><div className="setting-row"><span>Fuso horário</span><strong>America/Sao_Paulo</strong></div><p className="muted">Modo local sem autenticação: não use cupons com dados pessoais em dispositivos compartilhados.</p>{installPrompt && <Btn onClick={async () => { await installPrompt.prompt(); setInstallPrompt(null); }}><Download size={17} />Instalar aplicativo</Btn>}<Btn onClick={() => { const a = document.createElement('a'); const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' })); a.href = url; a.download = 'backup-acougue.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}><Download size={17} />Exportar backup JSON</Btn>{!supabase && canManage && <label className="file-zone"><RefreshCw size={16} />Restaurar backup JSON<input type="file" accept="application/json,.json" onChange={async (e) => {
            try {
                const f = e.target.files?.[0];
                if (!f)
                    return;
                const data = JSON.parse(await f.text());
                if (!Array.isArray(data) || !data.every(r => r && typeof r.id === 'string' && Object.hasOwn(meta, r.kind) && r.data && typeof r.data === 'object' && Array.isArray(r.history) && typeof r.createdAt === 'string' && typeof r.updatedAt === 'string') || new Set(data.map(r => r.id)).size !== data.length)
                    throw Error('Backup inválido.');
                if (!confirm('Substituir todos os dados locais pelo backup?'))
                    return;
                await localWrite(data);
                setEntries(data);
                setToast('Backup restaurado.');
            }
            catch (e) {
                setError(errorText(e));
            }
        }} /></label>}</section></div></> : <><div className="page-heading"><div><div className="eyebrow">{page === 'inspecoes' ? 'PROJETOS JBS' : 'GESTÃO OPERACIONAL'}</div><h1>{meta[page].title}</h1><p>{meta[page].description}</p></div><div className="split-actions">{page === 'inspecoes' && <Btn onClick={() => go('jbs')}><ChevronLeft size={16} />Cargas</Btn>}{canManage && ['limpeza', 'descarte', 'avarias'].includes(page) && <Btn onClick={() => setAnalysis(page as 'limpeza' | 'descarte' | 'avarias')}><ScanLine size={17} />{page === 'limpeza' ? 'Analisar foto' : 'Ler documento'}</Btn>}{page === 'descarte' && <Btn onClick={() => discardPDF(list)}><FileText size={17} />Relatório A4</Btn>}{canManage && <Btn variant="primary" onClick={() => newRecord(page, project ? { projeto: project } : undefined)}><Plus size={17} />Cadastrar {meta[page].single}</Btn>}</div></div><div className="module-stats"><div className="module-stat"><span>Registros cadastrados</span><strong>{entries.filter(e => e.kind === page).length}</strong></div><div className="module-stat"><span>Em atenção</span><strong>{entries.filter(e => e.kind === page && ['danger', 'warning'].includes(badgeClass(status(e)))).length}</strong></div><div className="module-stat"><span>Resultados filtrados</span><strong>{list.length}</strong></div></div>{page === 'limpeza' && <div className="info"><Sparkles size={18} />A IA sugere; o encarregado revisa e aprova conforme os procedimentos oficiais de segurança alimentar.</div>}{page === 'equipe' && !team.length && <div className="info">Quadro inicial informado: 9 pessoas incluindo o encarregado, 1 em férias. Cadastre nomes reais para substituir a estimativa.</div>}<section className="panel records-panel"><div className="toolbar"><div className="search"><Search size={18} /><input placeholder="Buscar registros…" value={query} onChange={e => setQuery(e.target.value)} /></div><select aria-label="Filtrar situação" value={filter} onChange={e => setFilter(e.target.value)}><option>Todos</option>{page === 'avarias' && ['100', '112', '119'].map(s => <option key={s} value={s}>CGO {s}</option>)}{[...new Set(entries.filter(e => e.kind === page).map(e => status(e)))].map(s => <option key={s}>{s}</option>)}</select></div>{table(list, page)}</section></>}</div><footer>Gestor de Açougue Pro <span>•</span> DOM Atacadista · Santa Cruz da Serra <span>•</span> {supabase ? 'Modo conectado' : 'Modo local'}</footer></main>
        {analysis && <AnalysisModal kind={analysis} close={() => {
            if (!editor)
                setAnalysis(null);
        }} review={data => { setEditor({ kind: analysis, prefill: data }); }} />}{editor && <Editor key={editor.record?.id || editor.kind} {...editor} entries={entries} save={save} close={() => setEditor(null)} />}{detail && <Modal title={titleOf(detail)} subtitle={meta[detail.kind].title} close={() => setDetail(null)} wide><div className="detail-body"><Badge value={status(detail)} /><div className="detail-grid">{meta[detail.kind].fields.map(f => <div key={f.key} className={f.wide ? 'span2' : ''}><small>{f.label}</small>{f.type === 'files' ? <Attachments items={Array.isArray(detail.data[f.key]) ? detail.data[f.key] as Attachment[] : []} /> : <strong>{displayValue(detail, f.key)}</strong>}</div>)}</div>{detail.kind === 'jbs' && (() => { const inspected = entries.filter(e => e.kind === 'inspecoes' && str(e, 'projeto') === detail.id); const pallets = [...new Set(inspected.map(e => str(e, 'pallet')))]; return <div className="panel small-panel"><h3>Inspeções da carga</h3><p>Prazo: {brDate(dueOf(detail))} · {inspected.length}/{num(detail, 'caixas')} caixas · {Math.max(0, num(detail, 'caixas') - inspected.length)} pendentes</p><div className="progress"><i style={{ width: `${Math.min(100, inspected.length / Math.max(1, num(detail, 'caixas')) * 100)}%` }} /></div>{pallets.map(p => <p key={p}>Pallet {p}: {inspected.filter(e => str(e, 'pallet') === p).length} caixa(s) inspecionada(s)</p>)}<div className="split-actions"><Btn onClick={() => { setProject(detail.id); setPage('inspecoes'); setDetail(null); setQuery(''); setFilter('Todos'); }}><Eye size={16} />Ver inspeções</Btn>{canManage && <Btn onClick={() => { newRecord('inspecoes', { projeto: detail.id }); setDetail(null); }}><Plus size={16} />Inspecionar caixa</Btn>}<Btn onClick={() => labelPDF(detail)}><Download size={16} />Etiqueta</Btn></div></div>; })()}{detail.kind === 'avarias' && <div className="split-actions"><Btn onClick={() => minuta(detail, config)}><FileText size={16} />Gerar minuta PDF</Btn>{str(detail, 'cgo') !== '100' && <Btn onClick={() => setDraft(emailDraft(detail, config))}><Mail size={16} />Rascunho de e-mail</Btn>}</div>}{detail.kind === 'descarte' && <Btn onClick={() => discardPDF(entries.filter(e => e.kind === 'descarte' && str(e, 'nota') === str(detail, 'nota')))}><Download size={16} />PDF desta nota</Btn>}{detail.kind === 'validades' && <div className="info">Dias restantes: {daysLeft(str(detail, 'validade'))}</div>}{detail.kind === 'tarefas' && !terminal(detail) && <Btn variant="primary" onClick={() => complete(detail)}><Check size={16} />Concluir tarefa</Btn>}<h3>Histórico de alterações</h3><div className="history">{detail.history.slice().reverse().map((h, i) => <div key={i}><span className="online-dot" /><div><strong>{h.action}</strong><small>{new Date(h.at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</small></div></div>)}</div></div><div className="modal-foot"><Btn onClick={() => setDetail(null)}>Fechar</Btn>{canManage && <Btn variant="primary" onClick={() => { setEditor({ kind: detail.kind, record: detail }); setDetail(null); }}><Edit3 size={16} />Editar</Btn>}</div></Modal>}{draft && <Modal title="Rascunho de liberação" subtitle="Não enviado. Confira os dados e anexe as evidências autorizadas." close={() => setDraft(null)} wide><div className="detail-body"><label className="field">Assunto<input value={draft.subject} onChange={e => setDraft({ ...draft, subject: e.target.value })} /></label><label className="field">Mensagem<textarea rows={15} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} /></label><div className="split-actions"><Btn onClick={async () => {
            try {
                await navigator.clipboard.writeText(draft.subject + '\n\n' + draft.body);
                setToast('Rascunho copiado.');
            }
            catch (e) {
                setError(errorText(e));
            }
        }}><Copy size={16} />Copiar</Btn><Btn variant="primary" onClick={() => { window.location.href = `mailto:${encodeURIComponent(str(config || { data: {} } as Entry, 'email'))}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`; }}><Mail size={16} />Abrir cliente de e-mail</Btn></div></div></Modal>}{toast && <div className="toast"><CheckCircle2 size={19} />{toast}</div>}</div>;
}
