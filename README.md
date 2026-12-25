# PasteWard

[![Checks](https://github.com/Drfrostys/pasteward/actions/workflows/checks.yml/badge.svg)](https://github.com/Drfrostys/pasteward/actions/workflows/checks.yml)

Review a terminal log before you paste it into an issue. Keep the stack trace, hide repeated values behind consistent labels and drop lines nobody else needs. Works in the browser or on standard input, without installing packages.

**[Download PasteWard for offline use](https://github.com/Drfrostys/pasteward/releases/latest/download/pasteward-offline.html)** · [Checksum](https://github.com/Drfrostys/pasteward/releases/latest/download/SHA256SUMS.txt) · **[Try the example](https://rawcdn.githack.com/Drfrostys/pasteward/v1.1.0/index.html)** · **[Download the ZIP](https://github.com/Drfrostys/pasteward/archive/refs/heads/main.zip)** · [Source of the rules](engine.js) · [Report a missed pattern with invented data](https://github.com/Drfrostys/pasteward/issues)

![PasteWard showing a synthetic deployment failure and its masked preview](preview.jpg)

## Try it offline

1. Open `pasteward-offline.html` in a modern browser. If you use the ZIP, extract it and open `index.html` with its adjacent JS and CSS files.
2. In the example, add `atlas` to **Also hide**. The same label replaces the project name in both paths.
3. Uncheck the author line, choose **Markdown** and inspect the result. Dim lines stay in the review so you can restore them. The export leaves them out.
4. Use **Copy preview** or **Save file**. Clear the tab afterwards. If you edit the source after excluding lines, reselect the lines you need.

## Check a connection log

Paste this fictional line into the editor.

```text
12:33:44.567 peer=2001:db8::17 retry=2001:db8::17 interface=fe80::1%demo0
```

The timestamp stays visible. The two identical addresses share the label `[IP_1]`. The third label `[IP_2]` covers the interface suffix too. Different spellings of the same address can receive different labels. Brackets, port numbers and network prefix lengths remain visible.

## CLI

With Node.js 20 or later, try the same engine from a terminal.

```sh
printf '%s\n' 'Author: lee@example.test' 'debug noise' 'Error at src/app.ts:42' | node cli.js --omit 2 --markdown
node cli.js --check < example.log
node cli.js --omit 1,3-5 < example.log > review.txt
```

`--check` emits category counts only. Exit 1 means the included lines have matches. Exit 0 means the command finished successfully, and exit 2 covers invalid options or unreadable input. For extra case-sensitive phrases use newline-separated values in `PASTEWARD_TERMS`. The browser accepts comma-separated phrases. Don't put real secrets in shell history.

```js
const { scan, render } = require('./engine.js')
const rows = scan('Team Willow\nlee@example.test', ['Willow'])
console.log(render(rows, new Set([1])).text) // [EMAIL_1]
```

## What to check manually

The rules recognize common authorization headers, cookies, token and assignment formats, private key blocks, contextual device codes, emails, shell prompts, IPv4 and IPv6 addresses, and typical home folders. ANSI color commands are removed. A stable label preserves repeated matches within one review. Surrounding filenames and folder names can still identify someone.

**This is a review aid.** It can miss names, unusually formatted addresses, split values, encoded content and unrecognized credentials. It can also mask harmless examples. Inspect the actual export before sharing. Use the offline copy for private work. The app has no upload service or persistent app storage. Browser extensions, clipboards and your own files are outside its control.

Input limits are 250,000 UTF-16 code units, 4,000 lines, 12,000 units per line, 30 custom phrases and 40,000 candidate matches. Files and CLI input must be UTF-8 and at most 1,000,000 bytes. Long input is rejected instead of being silently shortened.

## Contribute

Run `npm test` locally. To propose a rule, add a synthetic example that should match and a similar one that should stay visible. Never attach real logs, keys, names or live authentication codes. The initial code and tests were prepared with Codex assistance.

## Single-file version

Open `pasteward-offline.html` directly in your browser. To check the download on Linux, save `SHA256SUMS.txt` alongside it and run `sha256sum -c SHA256SUMS.txt` in that folder.

Run `npm run build` with Node.js 20 or newer. Copy `dist/index.html` anywhere and open it offline. The page contains the CSS and JavaScript, with no external dependencies. The included Vercel configuration serves the `dist` folder.

The live example uses a public CDN pinned to version 1.1.0. Select **Open the page** if the CDN shows its content notice. Use only invented samples there. Keep private data on an inspected offline copy.

MIT license.
