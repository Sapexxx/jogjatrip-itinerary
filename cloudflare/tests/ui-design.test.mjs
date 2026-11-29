import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../web/' + p, import.meta.url), 'utf8');

test('design system matches Itinerary Jogja PDF tokens and typography', () => {
  const tokens = read('tokens.css');
  assert.match(tokens, /--bg-page:\s*#F5F2EB/i);
  assert.match(tokens, /--primary:\s*#243E8F/i);
  assert.match(tokens, /--hotel-site-header:\s*#3A2A20/i);
  assert.match(tokens, /Space Grotesk/);
  assert.match(tokens, /Inter/);

  const html = read('index.html');
  assert.match(html, /family=Inter/);
  assert.match(html, /family=Space\+Grotesk/);
  assert.match(read('accessibility.css'), /prefers-reduced-motion:\s*reduce/);
  assert.match(read('components.css'), /min-height:\s*44px/);
});

test('prototype avoids emojis, avoids localStorage, and keeps prototype disclaimers', () => {
  const files = ['index.html', 'data.js', 'ui.js', 'screens-main.js', 'screens-extra.js', 'app.js'];
  const combined = files.map(read).join('\n');
  assert.doesNotMatch(combined, /localStorage|sessionStorage/);
  assert.doesNotMatch(combined, /[\u{1F300}-\u{1FAFF}]/u);
  assert.match(combined, /\(contoh kebijakan\)/);
  assert.match(combined, /QR contoh/);
});
