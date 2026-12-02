import { readdirSync, readFileSync } from 'node:fs';
import { posix as path } from 'node:path';

function findDocuments(directory) {
  const documents = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      documents.push(...findDocuments(filename));
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      documents.push(filename);
    }
  }
  return documents;
}

function markdownLines(filename) {
  const markdown = readFileSync(filename, 'utf8')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, comment => comment.replace(/[^\r\n]/g, ''));
  let fence;
  return markdown.split(/\r?\n/).map(line => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = undefined;
      return '';
    }
    if (!marker) return line;
    fence = marker[1];
    return '';
  });
}

function firstTitle(filename) {
  const lines = markdownLines(filename);
  for (const [index, line] of lines.entries()) {
    const heading = line.match(/^ {0,3}#(?:[ \t]+(.*)|$)/);
    if (heading) return (heading[1] ?? '').replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trim();
    if (/^ {0,3}\S/.test(line) && /^ {0,3}=+[ \t]*$/.test(lines[index + 1] ?? '')) {
      return line.trim();
    }
  }
}

function tableCells(line) {
  return line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
    .map(cell => cell.replaceAll('\\|', '|').trim());
}

function indexRows(lines) {
  const heading = lines.findIndex(line => /^ {0,3}##[ \t]+Documentation index(?:[ \t]+#+)?[ \t]*$/.test(line));
  if (heading === -1) return [];

  const nextHeading = lines.findIndex((line, index) => index > heading && /^ {0,3}#{1,6}(?:[ \t]|$)/.test(line));
  const section = lines.slice(heading + 1, nextHeading === -1 ? lines.length : nextHeading);
  const header = section.findIndex((line, index) => {
    const cells = tableCells(line);
    const divider = tableCells(section[index + 1] ?? '');
    return cells.length === 2 && cells[0] === 'Location' && cells[1] === 'Documents'
      && divider.length === cells.length && divider.every(cell => /^:?-+:?$/.test(cell));
  });
  if (header === -1) return [];

  const rows = [];
  for (let index = header + 2; index < section.length && section[index].trim(); index++) {
    const cells = tableCells(section[index]);
    if (cells.length < 2) break;
    rows.push({ cells, line: heading + index + 2 });
  }
  return rows;
}

function documentPath(destination) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(destination)) return;
  let filename = destination.split(/[?#]/, 1)[0];
  try {
    filename = decodeURIComponent(filename);
  } catch {
    // Keep malformed escapes so the path can still be reported as stale.
  }
  return /\.md$/i.test(filename) ? path.normalize(filename.replace(/^\//, '')) : undefined;
}

const documents = new Set(findDocuments('docs').sort());
const entries = new Map();
const errors = [];
const rows = indexRows(markdownLines('README.md'));
if (rows.length === 0) errors.push('README.md: Add entries to the Documentation index table.');

const linkPattern = /(?<!!)\[((?:[^\[\]]|\[[^\]]*\])*)\]\([ \t]*(?:<([^>]+)>|([^ \t)]+))(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*\)/g;
for (const { cells: [location, entry], line } of rows) {
  const links = [];
  const description = entry.replace(linkPattern, (link, title, anglePath, barePath) => {
    const filename = documentPath(anglePath ?? barePath);
    if (!filename) return title;
    links.push({ title, filename });
    return '';
  });

  for (const { title, filename } of links) {
    const reference = `README.md:${line}:`;
    if (entries.has(filename)) {
      errors.push(`${reference} Duplicate entry for ${filename} (first listed on line ${entries.get(filename)}).`);
    } else {
      entries.set(filename, line);
    }
    if (!documents.has(filename)) {
      errors.push(`${reference} Stale link to ${filename}. Update or remove the entry.`);
    } else {
      const expectedTitle = firstTitle(filename);
      if (expectedTitle !== undefined && title !== expectedTitle) {
        errors.push(`${reference} Incorrect title for ${filename}. Use "${expectedTitle}".`);
      }
      const expectedLocation = path.dirname(filename);
      if (location.replace(/^`(.*)`$/, '$1').replace(/\/$/, '') !== expectedLocation) {
        errors.push(`${reference} Incorrect Location for ${filename}. Use ${expectedLocation}/.`);
      }
    }
    if (!/[\p{L}\p{N}]/u.test(description)) {
      errors.push(`${reference} Missing description for ${filename}. Add a short description after the link.`);
    }
  }
}

for (const filename of documents) {
  if (!entries.has(filename)) errors.push(`README.md: Missing index entry for ${filename}.`);
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Documentation index is up to date (${documents.size} documents).`);
}
