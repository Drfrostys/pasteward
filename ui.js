'use strict';
const example = "alex@studio:~/apps/atlas$ npm run deploy\nWorking directory: /home/alex/apps/atlas\nAuthor: ari@example.test\nAPI_TOKEN=\"demo token not real\"\nAuthorization: Bearer sample-credential\nOne-time code: DEMO-ONLY\nSending to 192.0.2.17:443\nError: request timed out after 10s\n    at upload (src/deploy.ts:42:11)\n    at main (src/cli.ts:18:7)\nRetrying 192.0.2.17 …";
const $ = id => document.getElementById(id);
const raw = $('raw'), custom = $('custom'), panel = $('lines');
let rows = [], omitted = new Set(), markdown = false, revision = 0, output = '';
const tip = 'Patterns can miss private details. Check every included line.';
function message(text = tip, error = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
}
function element(tag, text, name) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (name) el.className = name;
  return el;
}
function summarize() {
  const result = PasteWard.render(rows, omitted, markdown);
  output = result.text;
  $('copy').disabled = $('download').disabled = !output.trim();
  $('selection').textContent = result.included + ' / ' + rows.length + ' lines kept';
  $('all').disabled = !omitted.size;
  $('none').disabled = !result.included;
  const count = Object.values(result.counts).reduce((a, b) => a+b, 0);
  $('total').textContent = count + ' replacement' + (count === 1 ? '' : 's') + ' in export';
  $('counts').replaceChildren();
  for (const [kind, n] of Object.entries(result.counts)) {
    const label = element('span', kind + ' ' + n, 'chip');
    if (sensitive(kind)) label.dataset.private = 'yes';
    $('counts').append(label);
  }
  message();
}
function sensitive(kind) {
  return ['COOKIE','KEY','AUTH','CODE','TOKEN','SECRET'].includes(kind);
}
function draw() {
  const batch = document.createDocumentFragment();
  for (const row of rows) {
    const label = element('label', undefined, 'entry');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('aria-label', 'Include line ' + row.number);
    toggle.checked = !omitted.has(row.number);
    label.classList.toggle('off', !toggle.checked);
    toggle.onchange = () => {
      if (toggle.checked) omitted.delete(row.number);
      else omitted.add(row.number);
      label.classList.toggle('off', !toggle.checked);
      summarize();
      if (markdown) fences();
    };
    const body = element('span', undefined, 'content');
    for (const part of row.parts) {
      if (!part.kind) body.append(document.createTextNode(part.text));
      else {
        const mark = element('mark', part.text);
        if (sensitive(part.kind)) mark.dataset.private = 'yes';
        body.append(mark);
      }
    }
    label.append(toggle, element('span', String(row.number), 'ln'), body);
    batch.append(label);
  }
  panel.replaceChildren(batch);
  summarize();
  fences();
}
function fences() {
  panel.querySelectorAll('.fence').forEach(el => el.remove());
  if (markdown && output.trim()) {
    const parts = output.split('\n');
    panel.prepend(element('div', parts.slice(0,3).join('\n'), 'fence'));
    panel.append(element('div', parts.at(-1), 'fence'));
  }
}
function update(reset = false) {
  revision++;
  if (reset) omitted.clear();
  $('sample').hidden = raw.value !== example;
  $('size').textContent = raw.value.length.toLocaleString() + ' characters';
  try {
    const terms = custom.value.split(',').map(x => x.trim()).filter(Boolean);
    rows = raw.value ? PasteWard.scan(raw.value, terms) : [];
    draw();
    if (!rows.length) panel.textContent = 'Your review will appear here.';
  } catch (err) {
    rows = [];
    draw();
    panel.textContent = err.message;
    message('Export disabled. ' + err.message, true);
  }
}
function replaceSource(text) {
  raw.value = text;
  custom.value = '';
  raw.scrollTop = raw.scrollLeft = 0;
  update(true);
  panel.scrollTop = panel.scrollLeft = 0;
}
raw.addEventListener('paste', event => {
  if (raw.value === example && event.clipboardData) {
    event.preventDefault();
    replaceSource(event.clipboardData.getData('text/plain'));
  }
});
raw.oninput = () => {
  const hadExclusions = omitted.size > 0;
  update(true);
  if (hadExclusions && rows.length) {
    omitted = new Set(rows.map(r => r.number));
    draw();
    message('Source changed. Choose the lines to include again.');
  }
};
custom.oninput = () => update();
$('demo').onclick = () => replaceSource(example);
$('clear').onclick = () => { replaceSource(''); raw.focus(); };
$('all').onclick = () => { omitted.clear(); draw(); };
$('none').onclick = () => { omitted = new Set(rows.map(r => r.number)); draw(); };
$('help').onclick = () => $('info').showModal();
for (const id of ['md','plain']) $(id).onclick = () => {
  markdown = id === 'md';
  $('md').setAttribute('aria-pressed', String(markdown));
  $('plain').setAttribute('aria-pressed', String(!markdown));
  draw();
};
$('open').onclick = () => $('upload').click();
$('upload').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const current = ++revision;
  try {
    if (file.size > 1000000) throw Error();
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (current === revision) replaceSource(text);
  } catch {
    if (current === revision) message('Cannot load this file. Choose UTF-8 text under 1 MB.', true);
  }
};
$('copy').onclick = async () => {
  if (!output.trim()) return;
  try {
    await navigator.clipboard.writeText(output);
    message('Preview copied. Check it again at the destination.');
  } catch { message('Clipboard unavailable. Use Save file to export the preview.', true); }
};
$('download').onclick = () => {
  if (!output.trim()) return;
  const url = URL.createObjectURL(new Blob([output], {type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = markdown ? 'review.md' : 'review.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  message('Saved the selected lines. The original input stays in this tab.');
};
replaceSource(example);
