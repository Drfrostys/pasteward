'use strict';

// This module only receives a string supplied by the caller. It never reads files.
const PasteWard = (() => {
  const rules = [
    ['COOKIE', /\b(?:set-cookie|cookie)\s*:\s*([^\n]+)/gi],
    ['AUTH', /\b(?:proxy-)?authorization["']?\s*[:=]\s*([^\n]+)/gi],
    ['AUTH', /\b(?:bearer|basic)\s+([a-z0-9._~+\/=-]{5,})/gi],
    ['AUTH', /\b[a-z][a-z0-9+.-]{1,15}:\/\/([^\s/?#@]+(?::[^\s/?#@]*)?)@/gi],
    ['SECRET', /\b(?:[\w.-]{0,96}[_-])?(?:secret(?:[_-]access[_-]key)?|password|passwd|pwd|api[_-]?key|access[_-]?key|auth[_-]?token|token|signature|client[_-]?secret|session[_-]?id|private[_-]?key)["']?[ \t]*(?:[:=]|[ \t]+)[ \t]*("(?:\\.|[^"\\\n])*"|'[^'\n]*'|["'][^\n]*|[^\s,;&}]+)/gi],
    ['TOKEN', /\b((?:gh[pousr]_|github_pat_|sk-(?:proj-|ant-)?|xox[baprs]-|npm_|glpat-|AKIA|ASIA)[a-zA-Z0-9_-]{10,})/g],
    ['TOKEN', /\b(eyJ[\w-]{6,}\.[\w-]{5,}\.[\w-]{5,})/g],
    ['CODE', /\b(?:one[- ]time(?: (?:password|code))?|device code|verification code|otp|user code)(?:[ \t]*[:=][ \t]*|[ \t]+)([a-z0-9]{4,8}-[a-z0-9]{4,8}|\d{4,10})\b/gi],
    ['EMAIL', /(?:^|[^\w.+%-])([\w.+%-]{1,100}@[\w.-]+\.[a-z]{2,63})\b/gi],
    ['HOST', /(?:^|\s)([\w.-]{1,64}@[\w.-]{1,128})(?=[:$#>])/g],
    ['HOME', /[a-z]:[\\/]Users[\\/]([^\\/\r\n'"<>:]+)(?=[\\/])/gi],
    ['HOME', /(?:\/(?:Users|home)\/|[a-z]:[\\/]Users[\\/])([^\\/\s:'"<>]+)/gi],
    ['IP', /(?:^|[^\w.])((?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d))\b/g]
  ];
  function markIPv6(line, mark) {
    if (!line.includes(':')) return;
    // Labels like "ip:2001:db8::1" can run into the address. Keep offsets intact.
    const candidates = line.replace(/\b(?:ip(?:v6)?|addr(?:ess)?|peer|src|dst|remote|local|host):/gi,
      label => ' '.repeat(label.length));
    // URL parses the host locally and handles compressed and embedded IPv4 forms.
    for (const match of candidates.matchAll(/[a-f\d:.]+(?:%[\w.-]+)?/gi)) {
      const value = match[0].replace(/\.$/, '');
      const host = value.split('%', 1)[0];
      if (host === '::' && line[match.index-1] !== '[') continue;
      if (host.length > 45 || (!host.includes('::') && host.split(':').length < 7)) continue;
      if (/\w/.test(line[match.index-1] || '') || /\w/.test(line[match.index+match[0].length] || '')) continue;
      try {
        new URL('http://[' + host + ']/');
      } catch {
        continue;
      }
      // Include the interface suffix in the mask, leaving brackets and ports intact.
      mark('IP', match.index, match.index + value.length);
    }
  }

  function normalize(text) {
    if (typeof text !== 'string' || text.length > 250000)
      throw Error('Use at most 250,000 characters per review.');
    const lines = text.replace(/\r\n?/g, '\n')
      .replace(/\x1b\][^\x07\x1b\n]*(?:\x07|\x1b\\|$)/gm, '')
      .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
      .replace(/[\x00-\x08\x0b-\x1f\x7f\u200b\u202a-\u202e\u2066-\u2069]/g, '').split('\n');
    if (lines.length > 4000 || lines.some(line => line.length > 12000))
      throw Error('Use up to 4,000 lines and 12,000 characters per line.');
    return lines;
  }
  function scan(text, terms = []) {
    const lines = normalize(text);
    if (!Array.isArray(terms) || terms.length > 30 ||
        terms.some(term => typeof term !== 'string' || !term.trim() || term.length > 128 || /[\r\n]/.test(term)))
      throw Error('Use up to 30 nonempty phrases of at most 128 characters each.');
    const labels = new Map();
    let keyBlock = false;
    let hits = 0;
    return lines.map((line, index) => {
      const spans = [];
      function mark(kind, start, end) {
        if (++hits > 40000) throw Error('Too many matches. Try a shorter excerpt.');
        spans.push({kind, start, end});
      }
      if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(line)) keyBlock = true;
      if (keyBlock) {
        mark('KEY', 0, line.length);
        if (/-----END [A-Z0-9 ]*PRIVATE KEY-----/.test(line)) keyBlock = false;
      } else {
        markIPv6(line, mark);
        for (const [kind, pattern] of rules) {
          for (const match of line.matchAll(pattern)) {
            const start = match.index + match[0].lastIndexOf(match[1]);
            mark(kind, start, start + match[1].length);
          }
        }
        for (const term of new Set(terms)) {
          let start = line.indexOf(term);
          while (start !== -1) {
            mark('CUSTOM', start, start + term.length);
            start = line.indexOf(term, start + 1);
          }
        }
      }
      // Always cover the union of overlapping matches, even when a custom
      // phrase overlaps the beginning or end of a credential.
      spans.sort((a, b) => a.start - b.start || b.end - a.end);
      const merged = [];
      for (const span of spans) {
        const prev = merged.at(-1);
        if (prev && span.start < prev.end) prev.end = Math.max(prev.end, span.end);
        else merged.push(span);
      }
      let cursor = 0;
      const parts = [];
      for (const {kind, start, end} of merged) {
        if (start > cursor) parts.push({text:line.slice(cursor, start)});
        if (!labels.has(kind)) labels.set(kind, new Map());
        const group = labels.get(kind);
        const value = line.slice(start, end);
        if (!group.has(value)) group.set(value, group.size + 1);
        parts.push({kind, text:'[' + kind + '_' + group.get(value) + ']'});
        cursor = end;
      }
      if (cursor < line.length) parts.push({text:line.slice(cursor)});
      return {number:index + 1, parts};
    });
  }

  function render(rows, excluded = new Set(), markdown = false) {
    const lines = [], counts = {};
    for (const row of rows) {
      if (excluded.has(row.number)) continue;
      lines.push(row.parts.map(p => {
        if (p.kind) counts[p.kind] = (counts[p.kind] || 0) + 1;
        return p.text;
      }).join(''));
    }
    let text = lines.join('\n');
    if (markdown && text.trim()) {
      let width = 3;
      for (const match of text.matchAll(/~+/g)) width = Math.max(width, match[0].length + 1);
      const fence = '~'.repeat(width);
      text = '### Terminal output\n\n' + fence + 'text\n' + text + '\n' + fence;
    }
    return {text, counts, included:lines.length};
  }
  return {scan, render};
})();
if (typeof module !== 'undefined') module.exports = PasteWard;
