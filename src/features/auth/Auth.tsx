import { useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ClipboardCheck, ShieldCheck } from 'lucide-react';
import { supabase } from '../../services/storage';
import { Btn } from '../../components/ui/Primitives';
import { errorText } from '../../utils/errors';

export function Auth({ onSession }: {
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
export function ResetPassword({ onDone }: { onDone: () => void }) {
    const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
    return <div className="auth"><div className="auth-card"><div className="brand-mark"><ShieldCheck /></div><h1>Defina uma nova senha</h1><p>Escolha uma senha com pelo menos 8 caracteres.</p><form onSubmit={async e => { e.preventDefault(); setError(''); setBusy(true); try { const { error } = await supabase!.auth.updateUser({ password }); if (error) throw error; onDone(); } catch (error) { setError(errorText(error)); } finally { setBusy(false); } }}><label className="field">Nova senha<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>{error && <div className="error" role="alert">{error}</div>}<Btn type="submit" variant="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</Btn></form></div></div>;
}
