/**
 * The public corpus for "Fråga dina projektdokument" (docs/rag-projektdokument-2026-11.md § 7).
 * Invented but realistic Swedish documents with a text layer, so the eval runs without
 * anyone's private files. Each fact a question in evals/dataset/ask-documents.json asks
 * about sits on a known page; the facit names that page.
 *
 *   node evals/fixtures/make-rag-corpus.mjs   → evals/corpus/rag/*.pdf
 */
import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';

const outDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../corpus/rag');

/** pages: array of arrays of lines. Writes one PDF with one text page per entry. */
function write(fileName, pages) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  pages.forEach((lines, i) => {
    if (i > 0) doc.addPage();
    doc.setFontSize(10);
    let y = 20;
    for (const line of lines) {
      const wrapped = doc.splitTextToSize(line, 170);
      for (const w of wrapped) {
        doc.text(w, 20, y);
        y += 5;
      }
      y += line === '' ? 2 : 1;
    }
    doc.setFontSize(8);
    doc.text(`Sida ${i + 1} av ${pages.length}`, 180, 287, { align: 'right' });
  });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, fileName), Buffer.from(doc.output('arraybuffer')));
  return fileName;
}

const filler = (topic, n) =>
  Array.from({ length: n }, (_, i) =>
    `${topic} ${i + 1}. Läs hela avsnittet innan du börjar. Följ anvisningarna i den ordning de står och spara den här manualen för framtida bruk.`);

export function makeCorpus() {
  const files = [];

  files.push(write('Fläkt bruksanvisning.pdf', [
    ['KÖKSFLÄKT NORDVIND 600', '', 'Bruksanvisning och monteringsanvisning', '', ...filler('Inledning', 6)],
    ['SÄKERHET', '', 'Avståndet mellan spishällens ovansida och fläktens underkant ska vara minst 650 mm vid elhäll och minst 750 mm vid gashäll.', '', ...filler('Säkerhet', 5)],
    ['RENGÖRING', '', 'Fettfiltren diskas var fjärde vecka i diskmaskin, högst 65 °C. Kolfiltret byts var sjätte månad (reservdel NV-KF12).', '', ...filler('Skötsel', 5)],
    ['GARANTI', '', 'Produkten har 5 års garanti på motorn och 2 års garanti på övriga komponenter, räknat från inköpsdagen. Garantin gäller endast om fläkten monterats av behörig installatör och kvittot sparas.', '', 'Reklamation görs till inköpsstället inom skälig tid efter att felet upptäckts.'],
  ]));

  files.push(write('Offert badrum Kakel & Klinker AB.pdf', [
    ['OFFERT 2026-0418', 'Kakel & Klinker i Stockholm AB, org.nr 556123-4567', 'Datum: 2026-09-14. Giltig till: 2026-10-14.', '',
      'Avser: helrenovering badrum 4,2 m², Furuvägen 8.', '',
      'Art.nr 30412  Väggplatta vit matt 20x20  9 m²  á 489 kr  4 401 kr',
      'Art.nr 30877  Golvklinker grå 10x10  4,2 m²  á 645 kr  2 709 kr',
      'Art.nr 51120  Tätskiktssystem Kiilto  1 st  3 980 kr',
      'Fog: Mapei Ultracolor Plus 111 silvergrå.', 'Väggfärg ovan kakel: NCS S 0502-Y.', '',
      'Arbete: 62 timmar á 620 kr  38 440 kr', 'Summa exkl. moms: 49 529 kr. Moms 25 %: 12 382 kr. Totalt: 61 911 kr.'],
    ['VILLKOR', '', 'Betalning: 30 % vid start, 70 % vid godkänd slutbesiktning. Betalningsvillkor 20 dagar netto.',
      'Våtrumsarbetet utförs enligt GVK:s branschregler. Våtrumsintyg lämnas vid slutbesiktning.',
      'Garantitid för utfört arbete: 5 år enligt ABS 18.', '', ...filler('Allmänt', 3)],
  ]));

  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of makeCorpus()) console.log(path.join(outDir, f));
}
