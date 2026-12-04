// Tiny dependency-free PDF writer for the official exclusion decision.
// One A4 page, Helvetica text. It is intentionally minimal: the official
// document is a generated summary, not a replacement for the administrative
// document.
export function createTextPdf(lines: string[]): Buffer {
  const escape = (value: string) =>
    value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const contentLines = ['BT', '/F1 12 Tf', '50 790 Td', '16 TL'];
  for (const line of lines) {
    contentLines.push(`(${escape(line)}) Tj`, 'T*');
  }
  contentLines.push('ET');
  const content = Buffer.from(contentLines.join('\n'), 'latin1');

  const objects: Buffer[] = [];
  objects.push(Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'));
  objects.push(
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'latin1'),
  );
  objects.push(
    Buffer.from(
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n',
      'latin1',
    ),
  );
  const streamHeader = Buffer.from(`4 0 obj\n<< /Length ${content.length} >>\nstream\n`, 'latin1');
  const streamFooter = Buffer.from('\nendstream\nendobj\n', 'latin1');
  objects.push(Buffer.concat([streamHeader, content, streamFooter]));
  objects.push(
    Buffer.from(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      'latin1',
    ),
  );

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
