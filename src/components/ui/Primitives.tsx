import { useEffect, type ReactNode } from 'react';
import { ClipboardCheck, FileText, Plus, X } from 'lucide-react';
import type { Attachment } from '../../domain/model';
import { attachmentUrl } from '../../services/storage';

export const badgeClass = (s: string) => /Atrasad|Vencido|Urgente|Não conforme/.test(s) ? 'danger' : /Pendente|Próximo|Aguardando|Alta|Férias/.test(s) ? 'warning' : /Conclu|Disponível|Liberado|Descartado|Finalizado|Íntegra/.test(s) ? 'success' : 'neutral';
export const Badge = ({ value }: {
    value: string;
}) => <span className={'badge ' + badgeClass(value)}><span />{value}</span>;
export const Btn = ({ children, onClick, variant = 'secondary', disabled = false, type = 'button' }: {
    children: ReactNode;
    onClick?: () => void;
    variant?: string;
    disabled?: boolean;
    type?: 'button' | 'submit';
}) => <button type={type} className={'btn ' + variant} onClick={onClick} disabled={disabled}>{children}</button>;
export const Empty = ({ text = 'Nenhum registro encontrado.', action }: {
    text?: string;
    action?: () => void;
}) => <div className="empty"><div className="empty-icon"><ClipboardCheck size={26} /></div><strong>{text}</strong><span>Os registros cadastrados aparecerão aqui.</span>{action && <Btn onClick={action}><Plus size={16} />Cadastrar agora</Btn>}</div>;
export function Modal({ title, subtitle, children, close, wide = false }: {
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
export function Attachments({ items, remove }: {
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
