import { supabase } from './storage';
import type { Attachment } from './domain';
import { isDiscardLine } from './domain';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export async function imagesFrom(files: Attachment[]) {
    const images: string[] = []; for (const f of files) {
        if (!f.data)
            throw Error('Importe o documento original novamente para análise.');
        if (f.type === 'application/pdf') {
            const bytes = await (await fetch(f.data)).arrayBuffer();
            const pdf = await pdfjs.getDocument({ data: bytes }).promise;
            if (pdf.numPages > 20)
                throw Error('Documento com mais de 20 páginas. Divida o PDF em partes.');
            for (let p = 1; p <= pdf.numPages; p++) {
                const page = await pdf.getPage(p);
                const viewport = page.getViewport({ scale: 1.8 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    throw Error('Canvas indisponível');
                await page.render({ canvasContext: ctx, viewport }).promise;
                images.push(canvas.toDataURL('image/jpeg', .82));
            }
            await pdf.destroy();
        }
        else
            images.push(f.data);
    } return images;
}
export async function runOCR(files: Attachment[], progress: (s: string) => void) {
    const { createWorker } = await import('tesseract.js'); const images = await imagesFrom(files); const worker = await createWorker('por+eng', 1, { logger: m => progress(`${m.status} ${Math.round((m.progress || 0) * 100)}%`) }); try {
        const result: string[] = [];
        for (let i = 0; i < images.length; i++) {
            progress(`Reconhecendo página ${i + 1}/${images.length}`);
            const r = await worker.recognize(images[i]);
            const relevantLines = r.data.text.split(/\r?\n/).filter(isDiscardLine);
            result.push(`--- Página ${i + 1} ---\n${relevantLines.join(String.fromCharCode(10))}`);
        }
        return result.join('\n\n');
    }
        finally {
        await worker.terminate();
    }
}
export async function runAI(mode: 'limpeza' | 'descarte' | 'avarias', files: Attachment[], ocr: string) {
    if (!supabase) throw Error("Configure Supabase e a funcao analisar para usar IA.");
    const images = await imagesFrom(files);
    if (images.length > 20) throw Error("Limite de 20 imagens por analise.");
    let timeoutId: number | undefined;
    const request = supabase.functions.invoke('analisar', { body: { mode, images, ocr } });
    const result = await Promise.race([request, new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => reject(Error("A analise passou de 90 segundos. Tente enviar menos paginas ou imagens menores.")), 90000);
    })]).finally(() => window.clearTimeout(timeoutId));
    const { data, error } = result;
    if (error) {
        const context = (error as { context?: Response }).context;
        if (context) {
            try {
                const body = await context.clone().json();
                if (typeof body?.error === "string") throw Error(body.error);
            } catch (detail) {
                if (detail instanceof Error && !detail.message.includes("JSON")) throw detail;
            }
        }
        throw Error(error.message || "Falha ao chamar a Edge Function analisar.");
    }
    if (data?.error) throw Error(data.error);
    if (!Array.isArray(data?.items)) throw Error("Resposta invalida do servico de IA.");
    if (mode !== 'descarte') return data.items as Record<string, unknown>[];
    return data.items.flatMap((item: unknown) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const row = item as Record<string, unknown>;
        const produto = typeof row.produto === 'string' ? row.produto.trim().replace(/\s+/g, ' ') : '';
        const quantidade = typeof row.quantidade === 'number' ? row.quantidade : Number.NaN;
        if (!produto || !isDiscardLine(produto) || !Number.isFinite(quantidade) || quantidade <= 0) return [];
        return [{ produto: produto.slice(0, 180), quantidade }];
    });
}
