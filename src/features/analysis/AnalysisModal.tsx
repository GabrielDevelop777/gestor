import { useState, useEffect } from 'react';
import { Camera, Plus, Sparkles, ScanLine } from 'lucide-react';
import type { Kind, RecordData, Attachment } from '../../domain/model';
import { isDiscardLine } from '../../domain/model';
import { meta } from '../../domain/schema';
import { supabase, toAttachment } from '../../services/storage';
import { runAI, runOCR } from './analysis.service';
import { Attachments, Btn, Modal } from '../../components/ui/Primitives';
import { errorText } from '../../utils/errors';

export function AnalysisModal({ kind, close, review }: {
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
