import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { type Entry, UNIT, brDate, num, status, str, titleOf, today } from '../domain/model';
import { displayValue, dueOf, meta } from '../domain/schema';
export function emailDraft(e: Entry, config?: Entry) { const subject = `Solicitação de liberação CGO ${str(e, 'cgo')} | Santa Cruz da Serra | ${brDate(str(e, 'data'))}`; const body = `${str(config || e, 'modeloEmail') || 'Prezados, bom dia.'}\n\nSolicito a liberação do CGO ${str(e, 'cgo')}, conforme informações abaixo.\nUnidade: ${UNIT}\nData: ${brDate(str(e, 'data'))}\nProduto: ${str(e, 'produto')} | Código: ${str(e, 'codigo')}\nQuantidade: ${str(e, 'quantidade')} ${str(e, 'unidade')} | Peso: ${str(e, 'peso') || 'Não informado'} kg\nMotivo: ${str(e, 'motivo')}\nMinuta: ${str(e, 'minuta') || 'Pendente'}\nObservações: ${str(e, 'observacoes') || 'Sem observações'}\nEvidências: ${['evidencias', 'sif', 'cupom'].map(k => `${k}: ${Array.isArray(e.data[k]) ? (e.data[k] as unknown[]).length : 0}`).join('; ')} (anexar arquivos autorizados).\n\nAguardo retorno.\nAtenciosamente,\n${str(e, 'responsavel')}`; return { subject, body }; }
function base(title: string, subtitle = '') {
    const doc = new jsPDF({ format: 'a4' }); doc.setFillColor(19, 44, 35); doc.rect(0, 0, 210, 32, 'F'); doc.setTextColor(255, 255, 255); doc.setFontSize(16); doc.text(title, 14, 13); doc.setFontSize(10); doc.text(UNIT, 14, 21); doc.text(`Emissão: ${brDate(today())}`, 14, 27); doc.setTextColor(30, 40, 35); if (subtitle)
        doc.text(subtitle, 14, 40); return doc;
}
function finish(doc: jsPDF, name: string) {
    const total = doc.getNumberOfPages(); for (let i = 1; i <= total; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(`Gestor de Açougue Pro | ${i}/${total}`, 14, 288);
    } doc.save(name + '.pdf');
}
export function reportPDF(entries: Entry[], title = 'Relatório operacional') { const doc = base(title); autoTable(doc, { startY: 39, head: [['Módulo', 'Registro', 'Data / prazo', 'Qtd. / peso', 'Responsável', 'Situação']], body: entries.map(e => [meta[e.kind].title, titleOf(e), brDate(dueOf(e)), [str(e, 'quantidade') && str(e, 'quantidade') + ' ' + str(e, 'unidade'), str(e, 'peso') && str(e, 'peso') + ' kg'].filter(Boolean).join(' / ') || '—', str(e, 'responsavel') || '—', status(e)]), styles: { fontSize: 9 }, headStyles: { fillColor: [24, 100, 73] } }); finish(doc, 'relatorio-operacional'); }
export function exportExcel(entries: Entry[]) {
    const wb = XLSX.utils.book_new(); for (const kind of Object.keys(meta) as Entry['kind'][]) {
        const rows = entries.filter(e => e.kind === kind);
        if (!rows.length)
            continue;
        const table = rows.map(e => Object.fromEntries(meta[kind].fields.map(f => [f.label, f.type === 'files' ? displayValue(e, f.key) : e.data[f.key] ?? ''])));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(table), kind.slice(0, 31));
    } if (!wb.SheetNames.length)
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Sem registros no período']]), 'Relatório'); XLSX.writeFile(wb, 'relatorio-operacional.xlsx');
}
export function minuta(e: Entry, config?: Entry) { const doc = base('Minuta • CGO ' + str(e, 'cgo'), str(config || e, 'modeloMinuta') || 'Registro de avaria / retorno'); autoTable(doc, { startY: 46, head: [['Campo', 'Informação']], body: meta.avarias.fields.filter(f => f.type !== 'files').map(f => [f.label, displayValue(e, f.key)]), headStyles: { fillColor: [24, 100, 73] } }); doc.addPage(); doc.text('Assinaturas e conferência do CA', 14, 22); doc.line(14, 55, 105, 55); doc.text('Responsável', 14, 61); doc.line(14, 90, 105, 90); doc.text('Controle de Avarias', 14, 96); finish(doc, 'minuta-' + str(e, 'cgo') + '-' + (str(e, 'minuta') || e.id.slice(0, 8))); }
export function discardPDF(entries: Entry[]) { const doc = base('Relatório de descarte TD'); autoTable(doc, { startY: 40, head: [['Nota', 'Código', 'Produto', 'Marca', 'Qtd.', 'Un.', 'Separação', 'Prevenção']], body: entries.map(e => [str(e, 'nota'), str(e, 'codigo'), str(e, 'produto'), str(e, 'marca'), str(e, 'quantidade'), str(e, 'unidade'), str(e, 'responsavel'), str(e, 'prevencao')]), styles: { fontSize: 8 }, headStyles: { fillColor: [24, 100, 73] } }); const totals = new Map<string, number>(); entries.forEach(e => totals.set(str(e, 'unidade'), (totals.get(str(e, 'unidade')) || 0) + num(e, 'quantidade'))); doc.addPage(); doc.setFontSize(12); doc.text('Totais por unidade de medida', 14, 20); let y = 32; totals.forEach((v, k) => { doc.text(`${v.toLocaleString('pt-BR')} ${k}`, 14, y); y += 8; }); doc.line(14, y + 20, 100, y + 20); doc.text('Responsável pela separação', 14, y + 26); doc.line(14, y + 45, 100, y + 45); doc.text('Prevenção / assinatura', 14, y + 51); finish(doc, 'descarte-TD'); }
export function labelPDF(e: Entry) { const doc = base('Identificação de carga JBS'); doc.setFontSize(22); doc.text(titleOf(e), 14, 54); doc.setFontSize(14); doc.text(`NF: ${str(e, 'nota')}`, 14, 68); doc.text(`Recebimento: ${brDate(str(e, 'recebimento'))}`, 14, 81); doc.setFillColor(255, 221, 83); doc.rect(14, 91, 180, 34, 'F'); doc.setFontSize(23); doc.text(`Prazo: ${brDate(dueOf(e))}`, 20, 112); doc.setFontSize(12); doc.text(`Pallets: ${str(e, 'pallets')} | Caixas: ${str(e, 'caixas')}`, 14, 139); finish(doc, 'etiqueta-jbs'); }
