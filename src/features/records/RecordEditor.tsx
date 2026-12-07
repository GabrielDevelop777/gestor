import { useState, type FormEvent } from 'react';
import { Camera, CalendarDays, Check, Upload } from 'lucide-react';
import type { Kind, Entry, RecordData, Attachment } from '../../domain/model';
import { addDays, brDate, createEntry, editEntry, status, titleOf } from '../../domain/model';
import { defaults, meta, validate } from '../../domain/schema';
import { Attachments, Btn, Modal } from '../../components/ui/Primitives';
import { toAttachment } from '../../services/storage';
import { errorText } from '../../utils/errors';

export function RecordEditor({ kind, record, prefill, entries, save, close }: {
    kind: Kind;
    record?: Entry;
    prefill?: RecordData;
    entries: Entry[];
    save: (e: Entry) => Promise<void>;
    close: () => void;
}) {
    const [data, setData] = useState<RecordData>(() => ({ ...defaults(kind), ...record?.data, ...prefill })); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const set = (key: string, value: RecordData[string]) => setData(p => ({ ...p, [key]: value })); async function addFiles(key: string, current: RecordData[string], files: FileList | null) { try { const added = await Promise.all(Array.from(files || []).map(toAttachment)); set(key, [...(Array.isArray(current) ? current as Attachment[] : []), ...added]); setErr(''); } catch (e) { setErr(errorText(e)); } } async function submit(e: FormEvent) {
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
    } return <Modal title={record ? 'Editar ' + meta[kind].single : 'Novo ' + meta[kind].single} subtitle={meta[kind].description} close={close} wide><form onSubmit={submit}><div className="form-grid">{meta[kind].fields.filter(f => (kind !== 'avarias' || ['cgo', 'data', 'minuta', 'minutaArquivo', 'observacoes'].includes(f.key)) && !(kind === 'avarias' && data.cgo !== '112' && ['sif', 'cupom', 'caixa', 'encaminhado'].includes(f.key)) && !(kind === 'avarias' && data.cgo === '100' && ['emailEnviado', 'liberado', 'resposta'].includes(f.key)) && !(f.key === 'intervalo' && data.frequencia !== 'Personalizada')).map(f => {
        const v = data[f.key] ?? ''; return <label key={f.key} className={'field ' + (f.wide ? 'span2' : '')}><span>{f.label}{f.required && <b> *</b>}</span>{f.type === 'files' ? <>{kind === 'avarias' && f.key === 'minutaArquivo' ? <><div className="split-actions"><label className="file-zone"><Camera size={18} /><span>Escanear com câmera</span><input type="file" accept="image/*" capture="environment" multiple onChange={async e => { await addFiles(f.key, v, e.target.files); e.target.value = ''; }} /></label><label className="file-zone"><Upload size={18} /><span>Enviar PDF ou foto</span><input type="file" accept={f.accept} multiple onChange={async e => { await addFiles(f.key, v, e.target.files); e.target.value = ''; }} /></label></div></> : <div className="file-zone"><Camera size={18} /><span>Fotografar ou importar</span><input type="file" accept={f.accept} multiple onChange={async e => { await addFiles(f.key, v, e.target.files); e.target.value = ''; }} /></div>}<Attachments items={Array.isArray(v) ? v : []} remove={i => set(f.key, (v as Attachment[]).filter((_, j) => i !== j))} /></> : f.type === 'check' ? <div className="check-field"><input type="checkbox" checked={Boolean(v)} onChange={e => set(f.key, e.target.checked)} />Confirmado manualmente</div> : f.type === 'textarea' ? <textarea value={String(v)} onChange={e => set(f.key, e.target.value)} required={f.required} /> : f.type === 'select' ? <select value={String(v)} required={true} onChange={e => set(f.key, e.target.value)}>{!v && <option value="">Confirme a opção</option>}{f.options?.map(o => <option key={o}>{o}</option>)}</select> : kind === 'inspecoes' && f.key === 'projeto' ? <select required value={String(v)} onChange={e => set(f.key, e.target.value)}><option value="">Selecione a carga</option>{entries.filter(e => e.kind === 'jbs').map(e => <option key={e.id} value={e.id}>{titleOf(e)}</option>)}</select> : <><input type={f.type || 'text'} value={String(v)} required={f.required} min={f.type === 'number' ? 0 : undefined} step={f.type === 'number' ? 'any' : undefined} list={f.key === 'responsavel' ? 'responsaveis' : undefined} onChange={e => set(f.key, e.target.value)} />{f.key === 'responsavel' && <datalist id="responsaveis"><option>Encarregado</option>{entries.filter(e => e.kind === 'equipe').map(e => <option key={e.id}>{titleOf(e)}</option>)}</datalist>}</>}</label>;
    })}{kind === 'jbs' && data.recebimento && <div className="info span2"><CalendarDays size={18} />Prazo final calculado: <strong>{brDate(addDays(String(data.recebimento), 14))}</strong></div>}{kind === 'limpeza' && <div className="info span2">Aprovar conforme procedimentos internos e protocolos oficiais de segurança alimentar.</div>}</div>{err && <div className="error">{err}</div>}<div className="modal-foot"><Btn onClick={close}>Cancelar</Btn><Btn type="submit" variant="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar registro'}<Check size={17} /></Btn></div></form></Modal>;
}
