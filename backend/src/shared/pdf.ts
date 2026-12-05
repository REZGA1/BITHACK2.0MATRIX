// Tiny dependency-free PDF writer for generated official documents.
// A4 pages, Helvetica text. It is intentionally minimal: these documents are
// generated summaries, not replacements for the administrative originals.
const LINES_PER_PAGE = 46;

export function createTextPdf(lines: string[]): Buffer {
  const escape = (value: string) =>
    value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const safeLines = lines.length > 0 ? lines : [''];
  const pages: string[][] = [];
  for (let index = 0; index < safeLines.length; index += LINES_PER_PAGE) {
    pages.push(safeLines.slice(index, index + LINES_PER_PAGE));
  }

  const pageCount = pages.length;
  // Object layout: 1 catalog, 2 pages, 3 font, then (page, content) pairs.
  const objects: Buffer[] = [];
  const pageObjectIds: number[] = [];
  const pageObjects: Buffer[] = [];
  const contentObjects: Buffer[] = [];

  pages.forEach((pageLines, pageIndex) => {
    const pageId = 4 + pageIndex * 2;
    const contentId = pageId + 1;
    pageObjectIds.push(pageId);

    const contentLines = ['BT', '/F1 11 Tf', '50 800 Td', '15 TL'];
    pageLines.forEach((line) => {
      contentLines.push(`(${escape(line)}) Tj`, 'T*');
    });
    contentLines.push(`(${escape(`Page ${pageIndex + 1}/${pageCount}`)}) Tj`);
    contentLines.push('ET');
    const content = Buffer.from(contentLines.join('\n'), 'latin1');

    pageObjects.push(
      Buffer.from(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
        'latin1',
      ),
    );
    const streamHeader = Buffer.from(
      `${contentId} 0 obj\n<< /Length ${content.length} >>\nstream\n`,
      'latin1',
    );
    const streamFooter = Buffer.from('\nendstream\nendobj\n', 'latin1');
    contentObjects.push(Buffer.concat([streamHeader, content, streamFooter]));
  });

  objects.push(Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'));
  objects.push(
    Buffer.from(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`,
      'latin1',
    ),
  );
  objects.push(
    Buffer.from(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      'latin1',
    ),
  );
  pages.forEach((_, pageIndex) => {
    objects.push(pageObjects[pageIndex]!);
    objects.push(contentObjects[pageIndex]!);
  });

  const header = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1');
  const parts: Buffer[] = [header];
  const offsets: number[] = [0];
  let offset = header.length;
  for (const object of objects) {
    offsets.push(offset);
    parts.push(object);
    offset += object.length;
  }

  const xrefStart = offset;
  const xrefLines = ['xref', `0 ${objects.length + 1}`, '0000000000 65535 f '];
  for (let index = 1; index <= objects.length; index += 1) {
    xrefLines.push(`${String(offsets[index]).padStart(10, '0')} 00000 n `);
  }
  const trailer = [
    ...xrefLines,
    'trailer',
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(xrefStart),
    '%%EOF',
    '',
  ].join('\n');

  parts.push(Buffer.from(trailer, 'latin1'));
  return Buffer.concat(parts);
}
