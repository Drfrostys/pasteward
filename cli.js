'use strict';

const { scan, render } = require('./engine.js');
async function main(args) {
  if (args.includes('--help')) {
    console.log('Usage: node cli.js [--markdown] [--omit 2,5-8] [--check] < log.txt');
    console.log('Optional exact phrases come from PASTEWARD_TERMS, separated by newlines.');
    console.log('--check prints totals only and returns 1 if included lines contain matches.');
    return;
  }
  const omitted = new Set();
  let markdown = false, check = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--markdown') markdown = true;
    else if (args[i] === '--check') check = true;
    else if (args[i] === '--omit') {
      const ranges = args[++i];
      if (!ranges || ranges.length > 1000) throw Error();
      for (const range of ranges.split(',')) {
        if (!/^\d+(?:-\d+)?$/.test(range)) throw Error();
        const [a, b = a] = range.split('-').map(Number);
        if (a < 1 || b < a || b > 4000) throw Error();
        for (let n = a; n <= b; n++) omitted.add(n);
      }
    } else throw Error();
  }
  if (process.stdin.isTTY) throw Error();
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 1000000) throw Error();
    chunks.push(chunk);
  }
  const source = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  const terms = (process.env.PASTEWARD_TERMS || '').split(/\r?\n/).filter(Boolean);
  const result = render(scan(source, terms), omitted, markdown);
  if (check) {
    console.log(JSON.stringify(result.counts));
    if (Object.keys(result.counts).length) process.exitCode = 1;
  } else process.stdout.write(result.text);
}
main(process.argv.slice(2)).catch(() => {
  console.error('Cannot review this input. Check UTF-8, size limits and options with --help.');
  process.exitCode = 2;
});
