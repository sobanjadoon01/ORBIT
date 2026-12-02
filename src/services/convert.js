import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const loadPdfJs = async (progress = () => {}) => {
  progress(4);
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  progress(8);
  return pdfjsLib;
};

const extension = (filename) => filename.split('.').pop()?.toLowerCase() || '';
const stem = (filename) => filename.replace(/\.[^.]+$/, '');
const mimeByExt = {
  pdf: 'application/pdf', txt: 'text/plain', json: 'application/json', csv: 'text/csv',
  html: 'text/html', md: 'text/markdown', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', zip: 'application/zip',
};

const asBlob = (data, format) => data instanceof Blob ? data : new Blob([data], { type: mimeByExt[format] || 'application/octet-stream' });
const getText = async (file) => file.text();
async function extractPdfText(file, progress = () => {}) {
  const pdfjsLib = await loadPdfJs(progress);
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const lines = [];
    let currentLine = [];
    let previousY;
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const currentY = Math.round(item.transform[5]);
      if (previousY !== undefined && Math.abs(currentY - previousY) > 2 && currentLine.length) {
        lines.push(currentLine.join(' '));
        currentLine = [];
      }
      currentLine.push(item.str);
      previousY = currentY;
    }
    if (currentLine.length) lines.push(currentLine.join(' '));
    pages.push(lines.join('\n'));
    progress(8 + (pageNumber / pdf.numPages) * 87);
  }
  return pages.join('\n\n');
}

async function textToPdf(text) {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const lines = text.split(/\r?\n/);
  let page = pdf.addPage();
  let y = page.getHeight() - 48;
  for (const rawLine of lines) {
    const chunks = rawLine.match(/.{1,92}/g) || [''];
    for (const line of chunks) {
      if (y < 48) {
        page = pdf.addPage();
        y = page.getHeight() - 48;
      }
      page.drawText(line, { x: 48, y, size: 11, font, maxWidth: page.getWidth() - 96 });
      y -= 16;
    }
  }
  return new Blob([await pdf.save({ useObjectStreams: true })], { type: mimeByExt.pdf });
}

async function renderPdfPages(file, format, progress) {
  const pdfjsLib = await loadPdfJs(progress);
  const JSZip = (await import('jszip')).default;
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const zip = new JSZip();
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create a canvas to render this PDF.');
    await page.render({ canvasContext: context, viewport }).promise;
    const imageBlob = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not encode the PDF page image.')), `image/${format === 'jpg' ? 'jpeg' : format}`));
    canvas.width = 0;
    canvas.height = 0;
    zip.file(`page-${String(pageNumber).padStart(3, '0')}.${format}`, imageBlob);
    progress((pageNumber / pdf.numPages) * 95);
  }
  return zip.generateAsync({ type: 'blob' });
}

async function compressPdf(file, preset, progress) {
  const pdfjsLib = await loadPdfJs(progress);
  const { PDFDocument } = await import('pdf-lib');
  const source = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const output = await PDFDocument.create();
  const settings = preset === 'high'
    ? { scale: 1.1, quality: 0.45 }
    : { scale: 2.0, quality: 0.75 };
  for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
    const sourcePage = await source.getPage(pageNumber);
    const originalViewport = sourcePage.getViewport({ scale: 1 });
    const renderViewport = sourcePage.getViewport({ scale: settings.scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(renderViewport.width);
    canvas.height = Math.ceil(renderViewport.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create a canvas to compress this PDF.');
    await sourcePage.render({ canvasContext: context, viewport: renderViewport }).promise;
    const jpeg = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not encode the compressed PDF page.')), 'image/jpeg', settings.quality));
    const image = await output.embedJpg(await jpeg.arrayBuffer());
    canvas.width = 0;
    canvas.height = 0;
    const page = output.addPage([originalViewport.width, originalViewport.height]);
    page.drawImage(image, { x: 0, y: 0, width: originalViewport.width, height: originalViewport.height });
    progress((pageNumber / source.numPages) * 95);
  }
  const compressed = new Blob([await output.save({ useObjectStreams: true })], { type: mimeByExt.pdf });
  if (compressed.size >= file.size) {
    throw new Error('This PDF would be larger after compression, so the original was left unchanged.');
  }
  return compressed;
}

async function imageAsPdf(files, progress = () => {}) {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const pageSize = { width: 595.28, height: 841.89 };
  const margin = 36;
  for (const [index, file] of files.entries()) {
    const ext = extension(file.name);
    let image;
    if (ext === 'png') image = await pdf.embedPng(await file.arrayBuffer());
    else if (['jpg', 'jpeg'].includes(ext)) image = await pdf.embedJpg(await file.arrayBuffer());
    else {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create an image canvas for the PDF.');
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      const png = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not decode image.')), 'image/png'));
      image = await pdf.embedPng(await png.arrayBuffer());
      canvas.width = 0;
      canvas.height = 0;
    }
    const scale = Math.min((pageSize.width - margin * 2) / image.width, (pageSize.height - margin * 2) / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    const page = pdf.addPage([pageSize.width, pageSize.height]);
    page.drawImage(image, { x: (pageSize.width - width) / 2, y: (pageSize.height - height) / 2, width, height });
    progress(((index + 1) / files.length) * 95);
  }
  return new Blob([await pdf.save({ useObjectStreams: true })], { type: mimeByExt.pdf });
}

async function imageConvert(file, format, preset, progress = () => {}) {
  if (format === 'same' || preset) {
    const imageCompression = (await import('browser-image-compression')).default;
    const targetRatio = preset === 'high' ? 0.45 : 0.75;
    const options = {
      maxSizeMB: Math.max(0.1, (file.size / (1024 * 1024)) * targetRatio),
      maxWidthOrHeight: preset === 'high' ? 2400 : 4096,
      initialQuality: targetRatio,
      alwaysKeepResolution: false,
      useWebWorker: true,
      onProgress: (value) => progress(Math.min(95, value * 0.95)),
    };
    const compressed = await imageCompression(file, options);
    if (preset && compressed.size >= file.size) {
      throw new Error('This image is already smaller than the selected compression preset; the original was left unchanged.');
    }
    if (format === 'same') return compressed;
    const originalMime = file.type || `image/${extension(file.name)}`;
    const targetMime = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
    if (preset && originalMime === targetMime) return compressed;
    file = compressed;
  }
  const mime = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create an image conversion canvas.');
  if (format === 'jpg') {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0);
  const converted = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(`Could not convert image to ${format.toUpperCase()}.`)), mime, format === 'jpg' ? 0.9 : undefined));
  bitmap.close();
  canvas.width = 0;
  canvas.height = 0;
  return converted;
}

async function toDocx(text) {
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const doc = new Document({
    styles: { default: { document: { run: { font: 'Arial', size: 22 }, paragraph: { spacing: { after: 140 } } } } },
    sections: [{
      properties: { page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
      children: text.split(/\r?\n/).map((line) => new Paragraph({ children: [new TextRun({ text: line, font: 'Arial', size: 22 })] })),
    }],
  });
  return Packer.toBlob(doc);
}

async function htmlToDocx(html) {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
  const document = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [...document.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre')];
  const nodes = blocks.length ? blocks : document.body.innerText.split(/\r?\n/).map((text) => ({ tagName: 'P', innerText: text }));
  const children = nodes.map((node) => {
    const tag = node.tagName.toLowerCase();
    const text = (node.innerText || node.textContent || '').trim();
    const headingLevel = /^h[1-3]$/.test(tag) ? HeadingLevel[`HEADING_${tag.slice(1)}`] : undefined;
    const paragraph = {
      children: [new TextRun({ text, font: 'Arial', size: /^h[1-3]$/.test(tag) ? 28 : 22, bold: /^h[1-3]$/.test(tag) })],
      spacing: { before: /^h[1-3]$/.test(tag) ? 220 : 0, after: /^h[1-3]$/.test(tag) ? 120 : 140 },
    };
    if (headingLevel) paragraph.heading = headingLevel;
    if (tag === 'li') paragraph.bullet = { indent: 360 };
    return new Paragraph(paragraph);
  });
  const doc = new Document({
    styles: { default: { document: { run: { font: 'Arial', size: 22 }, paragraph: { spacing: { after: 140 } } } } },
    sections: [{
      properties: { page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
      children,
    }],
  });
  return Packer.toBlob(doc);
}

async function htmlToPdf(html, progress = () => {}) {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const document = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [...document.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre')];
  const nodes = blocks.length ? blocks : [{ tagName: 'P', innerText: document.body.innerText }];
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageSize = { width: 595.28, height: 841.89 };
  const margin = 54;
  let page = pdf.addPage([pageSize.width, pageSize.height]);
  let y = pageSize.height - margin;
  nodes.forEach((node, index) => {
    const tag = node.tagName.toLowerCase();
    const isHeading = /^h[1-3]$/.test(tag);
    const size = tag === 'h1' ? 20 : tag === 'h2' ? 16 : tag === 'h3' ? 14 : 11;
    const font = isHeading ? bold : regular;
    const text = (node.innerText || node.textContent || '').trim();
    const body = tag === 'li' ? `• ${text}` : text;
    if (!body) return;
    y -= isHeading ? 12 : 4;
    const lines = wrapPdfText(body, font, size, pageSize.width - margin * 2);
    for (const line of lines) {
      const lineHeight = size * 1.45;
      if (y < margin + lineHeight) {
        page = pdf.addPage([pageSize.width, pageSize.height]);
        y = pageSize.height - margin;
      }
      page.drawText(line, { x: margin, y, size, font, maxWidth: pageSize.width - margin * 2 });
      y -= lineHeight;
    }
    progress(10 + ((index + 1) / nodes.length) * 85);
  });
  return new Blob([await pdf.save({ useObjectStreams: true })], { type: mimeByExt.pdf });
}

function wrapPdfText(text, font, size, maxWidth) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) {
        line = next;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

async function officeData(file) {
  const mammoth = (await import('mammoth/mammoth.browser')).default;
  if (extension(file.name) === 'docx') {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { type: 'text', value: result.value };
  }
  if (extension(file.name) === 'pdf') return { type: 'text', value: await extractPdfText(file) };
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return { type: 'sheet', value: sheet };
}

function textForData(file, content) {
  const ext = extension(file.name);
  if (ext === 'json' || ext === 'csv' || ext === 'html' || ext === 'md' || ext === 'txt') return content;
  return null;
}

async function convertTextData(file, format, content) {
  const XLSX = await import('xlsx');
  const ext = extension(file.name);
  const text = textForData(file, content);
  if (format === 'json') {
    if (ext === 'json') return JSON.stringify(JSON.parse(text), null, 2);
    if (ext === 'csv') return JSON.stringify(XLSX.utils.sheet_to_json(XLSX.read(text, { type: 'string' }).Sheets.Sheet1, { defval: '' }), null, 2);
    if (ext === 'html') {
      const doc = new DOMParser().parseFromString(text, 'text/html');
      return JSON.stringify({ title: doc.title, text: doc.body.innerText }, null, 2);
    }
    return JSON.stringify({ text }, null, 2);
  }
  if (format === 'csv') {
    if (ext === 'json') {
      const data = JSON.parse(text);
      return XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(Array.isArray(data) ? data : [data]));
    }
    if (ext === 'csv') return text;
    if (ext === 'html') {
      const table = new DOMParser().parseFromString(text, 'text/html').querySelector('table');
      if (!table) throw new Error('CSV output from HTML requires an HTML table.');
      return XLSX.utils.sheet_to_csv(XLSX.utils.table_to_sheet(table));
    }
    throw new Error('CSV output requires JSON, CSV, or HTML with a table as input.');
  }
  if (format === 'html') {
    if (ext === 'json') {
      const data = JSON.parse(text);
      const rows = Array.isArray(data) ? data : [data];
      return `<!doctype html><meta charset="utf-8"><table>${rows.map((row) => `<tr>${Object.values(row).map((cell) => `<td>${String(cell).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])}</td>`).join('')}</tr>`).join('')}</table>`;
    }
    if (ext === 'csv') {
      const sheet = XLSX.read(text, { type: 'string' }).Sheets.Sheet1;
      return `<!doctype html><meta charset="utf-8">${XLSX.utils.sheet_to_html(sheet)}`;
    }
    return `<!doctype html><meta charset="utf-8"><pre>${text.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char])}</pre>`;
  }
  if (format === 'txt' || format === 'md') return ext === 'json' ? JSON.stringify(JSON.parse(text), null, 2) : text;
  throw new Error(`Conversion to ${format.toUpperCase()} is not supported for this file.`);
}

async function convertSpreadsheet(file, format) {
  const XLSX = await import('xlsx');
  const ext = extension(file.name);
  let workbook;
  if (ext === 'json') {
    const data = JSON.parse(await file.text());
    workbook = XLSX.utils.book_new();
    const sheetMap = data && !Array.isArray(data) && typeof data === 'object'
      ? Object.entries(data).filter(([, rows]) => Array.isArray(rows) && (!rows.length || typeof rows[0] === 'object'))
      : [];
    if (sheetMap.length && sheetMap.length === Object.keys(data).length) {
      sheetMap.forEach(([name, rows], index) => appendSheet(XLSX, workbook, XLSX.utils.json_to_sheet(rows), name, index));
    } else {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(Array.isArray(data) ? data : [data]), 'Sheet1');
    }
  } else if (ext === 'csv') {
    workbook = XLSX.read(await file.text(), { type: 'string' });
  } else if (ext === 'html') {
    const document = new DOMParser().parseFromString(await file.text(), 'text/html');
    const tables = [...document.querySelectorAll('table')];
    if (!tables.length) throw new Error('HTML-to-spreadsheet conversion requires an HTML table.');
    workbook = XLSX.utils.book_new();
    tables.forEach((table, index) => appendSheet(XLSX, workbook, XLSX.utils.table_to_sheet(table), `Table ${index + 1}`, index));
  } else {
    workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  }
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (format === 'xlsx') return XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  if (format === 'csv') return XLSX.utils.sheet_to_csv(firstSheet);
  if (format === 'json') {
    const sheets = workbook.SheetNames.map((name) => [name, XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: '' })]);
    return JSON.stringify(sheets.length === 1 ? sheets[0][1] : Object.fromEntries(sheets), null, 2);
  }
  if (format === 'html') {
    return `<!doctype html><meta charset="utf-8">${workbook.SheetNames.map((name) => `<h2>${escapeHtml(name)}</h2>${XLSX.utils.sheet_to_html(workbook.Sheets[name])}`).join('')}`;
  }
  throw new Error(`Spreadsheet conversion to ${format.toUpperCase()} is not supported.`);
}

function appendSheet(XLSX, workbook, sheet, name, index) {
  const cleanName = name.replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 31) || `Sheet ${index + 1}`;
  let uniqueName = cleanName;
  let suffix = 2;
  while (workbook.SheetNames.includes(uniqueName)) {
    const ending = ` ${suffix}`;
    uniqueName = `${cleanName.slice(0, 31 - ending.length)}${ending}`;
    suffix += 1;
  }
  XLSX.utils.book_append_sheet(workbook, sheet, uniqueName);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
}

async function mergePdfs(fileList) {
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();
  for (const file of fileList) {
    if (extension(file.name) !== 'pdf') throw new Error('Merge PDFs accepts PDF files only.');
    const source = await PDFDocument.load(await file.arrayBuffer());
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  return new Blob([await merged.save({ useObjectStreams: true })], { type: mimeByExt.pdf });
}

async function splitPdf(file) {
  const { PDFDocument } = await import('pdf-lib');
  const JSZip = (await import('jszip')).default;
  const source = await PDFDocument.load(await file.arrayBuffer());
  const zip = new JSZip();
  for (const [index, pageIndex] of source.getPageIndices().entries()) {
    const pagePdf = await PDFDocument.create();
    const [page] = await pagePdf.copyPages(source, [pageIndex]);
    pagePdf.addPage(page);
    zip.file(`page-${String(index + 1).padStart(3, '0')}.pdf`, await pagePdf.save({ useObjectStreams: true }));
  }
  return zip.generateAsync({ type: 'blob' });
}

async function convertMedia(file, format, progress, preset) {
  if (!window.crossOriginIsolated) throw new Error('Audio/video conversion requires cross-origin isolation. Serve this site with COOP/COEP headers (configured for Vite, Vercel, and Netlify) and reload.');
  progress(4);
  const [{ FFmpeg }, { fetchFile }, { default: coreURL }, { default: wasmURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/util'),
    import('@ffmpeg/core?url'),
    import('@ffmpeg/core/wasm?url'),
  ]);
  const ffmpeg = new FFmpeg();
  try {
    ffmpeg.on('progress', ({ progress: value }) => progress(Math.min(95, Math.max(4, value * 95))));
    await ffmpeg.load({ coreURL, wasmURL });
    progress(10);
    const inputName = `input.${extension(file.name)}`;
    const outputName = `output.${format}`;
    await ffmpeg.writeFile(inputName, await fetchFile(file));
    const args = format === 'mp4' && !['mp4', 'webm'].includes(extension(file.name))
      ? ['-i', inputName, '-c:a', 'aac', '-b:a', '192k', outputName]
      : format === 'mp3' ? ['-i', inputName, '-vn', '-codec:a', 'libmp3lame', '-b:a', '192k', outputName]
        : ['-i', inputName, '-vcodec', 'libx264', '-crf', preset === 'high' ? '35' : '25', '-preset', 'fast', '-acodec', 'aac', outputName];
    await ffmpeg.exec(args);
    const output = await ffmpeg.readFile(outputName);
    const blob = new Blob([output], { type: format === 'mp3' ? 'audio/mpeg' : format === 'webm' ? 'video/webm' : 'video/mp4' });
    if (preset && blob.size >= file.size) {
      throw new Error('This video would be larger after compression, so the original was left unchanged.');
    }
    return blob;
  } finally {
    await ffmpeg.terminate();
  }
}

export function getFormats(category, file) {
  const ext = extension(file?.name || '');
  const choices = {
    pdf: ext === 'pdf' ? ['txt', 'png', 'jpg'] : ['pdf'],
    word: ext === 'docx' ? ['txt', 'html'] : ext === 'pdf' || ext === 'html' ? ['docx', 'txt'] : ['docx', 'html'],
    excel: ext === 'pdf' ? ['xlsx'] : ['xlsx', 'csv', 'json', 'html'],
    image: ext === 'pdf' ? ['png', 'jpg', 'webp'] : ['png', 'jpg', 'webp', 'pdf'],
    data: ['json', 'csv', 'html', 'md', 'txt'],
    media: ext === 'mp3' ? ['mp4'] : ['mp3', 'mp4'],
    tools: ['zip', ...(ext === 'pdf' ? ['pdf', 'split-pdf'] : []), ...(['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? ['clean-image'] : [])],
  };
  return choices[category] || [];
}

export function getCompatibleCategories(file) {
  if (!file) return [];
  const ext = extension(file.name);
  const compatible = {
    pdf: ['pdf', 'word', 'image', 'compress', 'tools'],
    docx: ['pdf', 'word', 'tools'],
    xlsx: ['excel', 'pdf', 'tools'],
    csv: ['excel', 'pdf', 'data', 'tools'],
    json: ['excel', 'pdf', 'data', 'tools'],
    html: ['word', 'excel', 'pdf', 'data', 'tools'],
    txt: ['pdf', 'word', 'data', 'tools'],
    md: ['pdf', 'word', 'data', 'tools'],
    png: ['pdf', 'image', 'compress', 'tools'],
    jpg: ['pdf', 'image', 'compress', 'tools'],
    jpeg: ['pdf', 'image', 'compress', 'tools'],
    webp: ['pdf', 'image', 'compress', 'tools'],
    mp3: ['media', 'tools'],
    mp4: ['media', 'compress', 'tools'],
    wav: ['media', 'tools'],
    webm: ['media', 'compress', 'tools'],
  };
  return compatible[ext] || ['tools'];
}

export async function convertFiles({ files, category, format, preset, progress }) {
  const file = files[0];
  const ext = extension(file.name);
  let output;
  let target = format;
  if (category === 'tools' && format === 'zip') {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    const names = new Set();
    files.forEach((item) => {
      let name = item.name;
      let suffix = 2;
      while (names.has(name)) {
        const dot = item.name.lastIndexOf('.');
        name = `${dot > 0 ? item.name.slice(0, dot) : item.name} (${suffix})${dot > 0 ? item.name.slice(dot) : ''}`;
        suffix += 1;
      }
      names.add(name);
      zip.file(name, item);
    });
    output = await zip.generateAsync({ type: 'blob' });
  } else if (category === 'tools' && format === 'pdf') {
    if (files.length < 2) throw new Error('Add at least two PDF files to merge them.');
    output = await mergePdfs(files);
  } else if (category === 'tools' && format === 'split-pdf') {
    if (ext !== 'pdf') throw new Error('Split PDF requires a PDF file.');
    output = await splitPdf(file);
    target = 'zip';
  } else if (category === 'tools' && format === 'clean-image') {
    target = ext === 'jpeg' ? 'jpg' : ext;
    output = await imageConvert(file, target);
  } else if (category === 'compress') {
    if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      target = ext === 'jpeg' ? 'jpg' : ext;
      output = await imageConvert(file, target, preset, progress);
    } else if (ext === 'pdf') {
      output = await compressPdf(file, preset, progress);
      target = 'pdf';
    } else if (ext === 'mp4') {
      target = 'mp4';
      output = await convertMedia(file, target, progress, preset);
    } else throw new Error('Compression is available for images, PDFs, and MP4 videos.');
  } else if (category === 'pdf' && format === 'pdf') {
    if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) output = await imageAsPdf(files, progress);
    else if (ext === 'xlsx') {
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const text = workbook.SheetNames.map((name) => `${name}\n${XLSX.utils.sheet_to_csv(workbook.Sheets[name])}`).join('\n\n');
      output = await textToPdf(text);
    } else if (ext === 'docx') {
      const mammoth = (await import('mammoth/mammoth.browser')).default;
      const converted = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      output = await htmlToPdf(converted.value, progress);
    } else if (ext === 'html') {
      output = await htmlToPdf(await getText(file), progress);
    } else output = await textToPdf(await getText(file));
  } else if (category === 'pdf' && format === 'txt') {
    if (ext !== 'pdf') throw new Error('PDF-to-text conversion requires a PDF file.');
    output = await extractPdfText(file, progress);
  } else if (category === 'pdf' && ['png', 'jpg'].includes(format)) {
    if (ext !== 'pdf') throw new Error('PDF-to-image conversion requires a PDF file. Choose PDF output to convert images into a PDF.');
    output = await renderPdfPages(file, format, progress);
    target = 'zip';
  } else if (category === 'word' && format === 'docx') {
    let text;
    if (ext === 'pdf') text = await extractPdfText(file, progress);
    else if (ext === 'docx') {
      const mammoth = (await import('mammoth/mammoth.browser')).default;
      text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    }
    else if (ext === 'html') {
      output = await htmlToDocx(await getText(file));
    } else {
      text = await getText(file);
    }
    if (text !== undefined) output = await toDocx(text);
  } else if (category === 'word' && format === 'txt') {
    if (ext === 'docx') {
      const mammoth = (await import('mammoth/mammoth.browser')).default;
      output = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    }
    else if (ext === 'pdf') output = await extractPdfText(file, progress);
    else if (ext === 'html') output = new DOMParser().parseFromString(await getText(file), 'text/html').body.innerText;
    else output = await getText(file);
  } else if (category === 'word' && format === 'html') {
    if (ext === 'docx') {
      const mammoth = (await import('mammoth/mammoth.browser')).default;
      const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      output = `<!doctype html><meta charset="utf-8">${result.value}`;
    } else {
      const text = await getText(file);
      output = `<!doctype html><meta charset="utf-8"><pre>${text.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char])}</pre>`;
    }
  } else if (category === 'excel' && ext === 'pdf') {
    const XLSX = await import('xlsx');
    const text = await extractPdfText(file);
    const rows = text.split(/\r?\n/).map((line) => [line]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'PDF text');
    output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    target = 'xlsx';
  } else if (category === 'excel') {
    output = await convertSpreadsheet(file, format);
  } else if (category === 'image' && ext === 'pdf') {
    output = await renderPdfPages(file, format, progress);
    target = 'zip';
  } else if (category === 'image' && format === 'pdf') {
    output = await imageAsPdf(files, progress);
  } else if (category === 'image') {
    output = await imageConvert(file, format);
  } else if (category === 'data') {
    const text = ['docx', 'pdf'].includes(ext) ? (await officeData(file)).value : await getText(file);
    output = await convertTextData(file, format, text);
  } else if (category === 'media') {
    output = await convertMedia(file, format, progress);
  } else {
    throw new Error(`This ${ext.toUpperCase()} to ${format.toUpperCase()} conversion is not supported.`);
  }
  const outputBlob = asBlob(output, target);
  return { blob: outputBlob, fileName: `${stem(file.name)}.${target}` };
}
