import { createClient } from '@supabase/supabase-js';
import type { Attachment, Entry } from '../domain/model';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key, { auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
export function openDB(): Promise<IDBDatabase> { return new Promise((resolve, reject) => { const req = indexedDB.open('gestor-acougue-pro', 1); req.onupgradeneeded = () => req.result.createObjectStore('data'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
export async function localRead(): Promise<Entry[] | undefined> { const db = await openDB(); return new Promise((resolve, reject) => { const tx = db.transaction('data'); const req = tx.objectStore('data').get('entries'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); tx.oncomplete = () => db.close(); }); }
export async function localWrite(entries: Entry[]) { const db = await openDB(); return new Promise<void>((resolve, reject) => { const tx = db.transaction('data', 'readwrite'); tx.objectStore('data').put(entries, 'entries'); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); }; }); }
export async function loadCloud(): Promise<Entry[]> { if (!supabase)
    return []; const { data, error } = await supabase.from('operational_records').select('id,kind,payload,created_at,updated_at,history').order('created_at'); if (error)
    throw error; return (data || []).map(r => ({ id: r.id, kind: r.kind, data: r.payload, createdAt: r.created_at, updatedAt: r.updated_at, history: r.history || [] })); }
export async function cloudSave(entry: Entry, unitId: string) { if (!supabase)
    return entry; const data = { ...entry.data }; for (const k of Object.keys(data)) {
    const val = data[k];
    if (!Array.isArray(val))
        continue;
    data[k] = await Promise.all(val.map(async (f: Attachment) => { if (!f.data)
        return f; const blob = await (await fetch(f.data)).blob(); const path = `${unitId}/${entry.id}/${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`; const { error } = await supabase!.storage.from('evidencias').upload(path, blob, { contentType: f.type }); if (error)
        throw error; return { name: f.name, type: f.type, path }; }));
} const payload = { id: entry.id, unit_id: unitId, kind: entry.kind, payload: data, created_at: entry.createdAt, updated_at: entry.updatedAt, history: entry.history }; const { data: existing, error: readError } = await supabase.from('operational_records').select('id').eq('id', entry.id).maybeSingle(); if (readError)
    throw readError; const { error } = existing ? await supabase.from('operational_records').update(payload).eq('id', entry.id) : await supabase.from('operational_records').insert(payload); if (error)
    throw error; return { ...entry, data }; }
export async function cloudDelete(id: string) { if (!supabase)
    return; const { error } = await supabase.from('operational_records').delete().eq('id', id); if (error)
    throw error; }
export async function attachmentUrl(f: Attachment) { if (f.data)
    return f.data; if (f.path && supabase) {
    const { data, error } = await supabase.storage.from('evidencias').createSignedUrl(f.path, 120);
    if (error)
        throw error;
    return data.signedUrl;
} throw Error('Arquivo indisponível'); }
export const toAttachment = (file: File): Promise<Attachment> => new Promise((resolve, reject) => { if (file.size > 15 * 1024 * 1024) {
    reject(Error('Arquivo maior que 15 MB.'));
    return;
} if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'].includes(file.type)) {
    reject(Error('Use JPG, PNG, WEBP, GIF ou PDF.'));
    return;
} const r = new FileReader(); r.onload = () => resolve({ name: file.name, type: file.type, data: String(r.result) }); r.onerror = () => reject(r.error); r.readAsDataURL(file); });
