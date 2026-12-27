// Превращает учебный текст в HTML. Весь ввод сначала экранируется.
export const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const strip = (text) => text.replaceAll('*', '');

// **жирный** и *английский пример*: пример можно нажать и услышать.
export function inline(text) {
  return esc(text).replace(/\*\*([^*]+)\*\*|\*((?:\*\*[^*]+\*\*|[^*])+)\*/g, (_, bold, sample) =>
    bold
      ? `<b>${bold}</b>`
      : `<span class="say" role="button" tabindex="0" data-say="${strip(sample)}">${sample.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</span>`);
}

const cells = (row) => row.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());

function table(rows) {
  const [head, , ...body] = rows.map(cells);
  const hasHead = head.some(Boolean);
  return `<div class="scroll"><table>${hasHead ? `<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>` : ''}
    <tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function theoryHtml(source) {
  const out = [];
  const lines = source.split('\n');
  const block = (from, test) => {
    let end = from;
    while (end < lines.length && test(lines[end])) end += 1;
    return [lines.slice(from, end), end];
  };
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    let part;
    if (!line.trim()) i += 1;
    else if (line.startsWith('### ')) {
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
      i += 1;
    } else if (line.startsWith('|')) {
      [part, i] = block(i, (l) => l.startsWith('|'));
      out.push(table(part));
    } else if (/^(- |\d+\. )/.test(line)) {
      const tag = line.startsWith('- ') ? 'ul' : 'ol';
      [part, i] = block(i, (l) => /^(- |\d+\. )/.test(l));
      out.push(`<${tag}>${part.map((l) => `<li>${inline(l.replace(/^(- |\d+\. )/, ''))}</li>`).join('')}</${tag}>`);
    } else if (line.startsWith('! ')) {
      [part, i] = block(i, (l) => l.startsWith('! '));
      out.push(`<div class="watch"><strong>Обратите внимание</strong>${part.map((l) => `<p>${inline(l.slice(2))}</p>`).join('')}</div>`);
    } else {
      out.push(`<p>${inline(line)}</p>`);
      i += 1;
    }
  }
  return out.join('\n');
}

export function plural(n, one, few, many) {
  const [d, h] = [n % 10, n % 100];
  if (d === 1 && h !== 11) return `${n} ${one}`;
  return `${n} ${d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
}
