/**
 * The sheet as a PDF, drawn line by line with jsPDF from the same items the
 * screen shows (never a picture of the screen): a wall 1 000 mm long is a
 * line 20 mm long on a 1:50 sheet, so the snickare can measure in it.
 * jsPDF is loaded on demand, like the quote's PDF.
 */

import type { jsPDF } from 'jspdf';
import type { DItem, DPath, DText } from './drawing';
import type { SheetPage } from './sheetLayout';
import { baselineStart, fontSizeMm } from './textPlacement';

const PT_PER_MM = 72 / 25.4;

function tracePath(doc: jsPDF, p: DPath) {
  for (const s of p.segs) {
    if (s[0] === 'M') doc.moveTo(s[1], s[2]);
    else if (s[0] === 'L') doc.lineTo(s[1], s[2]);
    else if (s[0] === 'C') doc.curveTo(s[1], s[2], s[3], s[4], s[5], s[6]);
    else doc.close();
  }
}

function drawPath(doc: jsPDF, p: DPath) {
  if (!p.segs.length || (!p.stroke && !p.fill)) return;
  if (p.fill) doc.setFillColor(p.fill);
  if (p.stroke) {
    doc.setDrawColor(p.stroke);
    doc.setLineWidth(p.width ?? 0.2);
    doc.setLineDashPattern(p.dash ?? [], 0);
  }
  tracePath(doc, p);
  if (p.fill && p.stroke) doc.fillStroke();
  else if (p.fill) doc.fill();
  else doc.stroke();
}

function drawText(doc: jsPDF, t: DText) {
  doc.setFont('helvetica', t.bold ? 'bold' : 'normal');
  doc.setFontSize(fontSizeMm(t) * PT_PER_MM);
  doc.setTextColor(t.color ?? '#1f2328');
  const at = baselineStart(t, doc.getTextWidth(t.text));
  // jsPDF turns counter-clockwise; the sheet's turn is clockwise (SVG's sense).
  doc.text(t.text, at.x, at.y, at.deg ? { angle: -at.deg } : undefined);
}

function drawItems(doc: jsPDF, items: DItem[]) {
  for (const it of items) {
    if (it.k === 'path') drawPath(doc, it);
    else if (it.k === 'text') drawText(doc, it);
    else {
      doc.saveGraphicsState();
      doc.rect(it.x, it.y, it.w, it.h, null);
      doc.clip();
      doc.discardPath();
      drawItems(doc, it.items);
      doc.restoreGraphicsState();
    }
  }
}

/** One page per sheet, landscape, in the sheet's own paper size. */
export async function sheetsToPdf(pages: SheetPage[], meta: { title: string; author: string }): Promise<jsPDF> {
  const { default: JsPDF } = await import('jspdf');
  const first = pages[0];
  const doc = new JsPDF({ unit: 'mm', format: [first.w, first.h], orientation: 'landscape', compress: true });
  doc.setProperties({ title: meta.title, author: meta.author, creator: 'Renofine' });
  doc.setLineCap('round');
  doc.setLineJoin('round');
  pages.forEach((page, i) => {
    if (i > 0) doc.addPage([page.w, page.h], 'landscape');
    drawItems(doc, page.items);
  });
  return doc;
}

/** "Rumsblad Badrum - 2026-10-22.pdf", safe on every system. */
export const pdfFileName = (sheetName: string, date: string) => `${sheetName} - ${date}.pdf`.replace(/[\\/:*?"<>|]+/g, '-');
