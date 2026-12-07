import { supabase } from '../../services/storage';
import type { Attachment } from '../../domain/model';
import { isDiscardLine } from '../../domain/model';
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
async function prepareOCRImage(source: string) {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.max(1, Math.min(2, 2200 / Math.max(image.naturalWidth, image.naturalHeight)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Canvas indisponível para melhorar a leitura do documento.');
    ctx.filter = 'grayscale(1) contrast(1.25) brightness(1.04)';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
}
export async function runOCR(files: Attachment[], progress: (s: string) => void, mode: 'limpeza' | 'descarte' | 'avarias' = 'descarte') {
    const { createWorker } = await import('tesseract.js'); const images = await imagesFrom(files); const worker = await createWorker('por+eng', 1, { logger: m => progress(`${m.status} ${Math.round((m.progress || 0) * 100)}%`) }); try {
        const result: string[] = [];
        for (let i = 0; i < images.length; i++) {
            progress(`Reconhecendo página ${i + 1}/${images.length}`);
            const prepared = await prepareOCRImage(images[i]);
            const r = await worker.recognize(prepared);
            const lines = r.data.text.split(/\r?\n/);
            let relevantLines = lines;
            if (mode === 'descarte') {
                const keep = new Set<number>();
                lines.forEach((line, lineIndex) => {
                    if (isDiscardLine(line)) {
                        for (let nearby = Math.max(0, lineIndex - 1); nearby <= Math.min(lines.length - 1, lineIndex + 1); nearby++) keep.add(nearby);
                    }
                });
                relevantLines = lines.filter((_, lineIndex) => keep.has(lineIndex));
            }
            result.push(`--- Página ${i + 1} ---\n${relevantLines.join(String.fromCharCode(10))}`);
        }
        return result.join('\n\n');
    }
        finally {
        await worker.terminate();
    }
}

async function zoomProductTable(source: string): Promise<string[]> {
    const image = new Image();
    image.src = source;
    await image.decode();
    const slices: string[] = [];
    const bandHeight = Math.ceil(image.naturalHeight * 0.42);
    const step = Math.floor(image.naturalHeight * 0.30);
    for (let index = 0; index < 3; index++) {
        const y = Math.min(index * step, image.naturalHeight - bandHeight);
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = bandHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('Canvas indisponível para ampliar as linhas da nota.');
        ctx.filter = 'grayscale(1) contrast(1.15) brightness(1.03)';
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, y, image.naturalWidth, bandHeight, 0, 0, canvas.width, canvas.height);
        slices.push(canvas.toDataURL('image/jpeg', .9));
    }
    return slices;
}

export async function runAI(mode: 'limpeza' | 'descarte' | 'avarias', files: Attachment[], ocr: string) {
    if (!supabase) throw Error("Configure Supabase e a funcao analisar para usar IA.");
    let images = await imagesFrom(files);
    if (mode === 'descarte' && images.length === 1) images = await zoomProductTable(images[0]);
    if (images.length > 20) throw Error("Limite de 20 imagens por analise.");
    let timeoutId: number | undefined;
    const request = supabase.functions.invoke('analisar', { body: { mode, images, ocr } });
    const result = await Promise.race([request, new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => reject(Error("A analise passou de 90 segundos. Tente enviar menos paginas ou imagens menores.")), 90000);
    })]).finally(() => window.clearTimeout(timeoutId));
    const { data, error } = result;
    if (error) {
        const context = (error as { context?: Response }).context;
        if (context && typeof context.clone === "function") {
            const response = context.clone();
            const raw = await response.text();
            if (raw) {
                try {
                    const body = JSON.parse(raw);
                    const detail = typeof body?.error === "string" ? body.error : typeof body?.message === "string" ? body.message : "";
                    if (detail) throw Error(detail);
                } catch (parseError) {
                    if (parseError instanceof Error && !parseError.message.includes("JSON")) throw parseError;
                }
                throw Error(raw.slice(0, 500));
            }
            throw Error("A função de análise retornou HTTP " + response.status + ".");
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
