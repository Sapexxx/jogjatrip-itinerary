import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function lum(hex) {
  const s = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
  const v = c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => m - n);
  return (y + 0.05) / (x + 0.05);
}

test('CSS remains palette-tokenized with zero hex literals outside tokens.css', () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL('../tools/check-tokens.mjs', import.meta.url))], { encoding: 'utf8' });
  assert.match(output, /token check passed/);
});

test('all declared semantic color pairs meet WCAG AA >= 4.5:1 contrast', () => {
  const css = readFileSync(new URL('../web/tokens.css', import.meta.url), 'utf8');
  const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
  const pairs = [
    ['text', 'bg-page'],
    ['text', 'surface'],
    ['text-muted', 'bg-page'],
    ['text-muted', 'surface'],
    ['primary-contrast', 'primary'],
    ['primary', 'primary-soft'],
    ['hotel-fg', 'hotel-bg'],
    ['wisata-fg', 'wisata-bg'],
    ['transport-fg', 'transport-bg'],
    ['warn-fg', 'warn-bg'],
    ['ok-fg', 'ok-bg'],
    ['info-fg', 'info-bg'],
    ['text', 'danger-muted'],
    ['primary-contrast', 'hotel-site-header']
  ];
  for (const [fg, bg] of pairs) {
    const ratio = contrast(tokens[fg], tokens[bg]);
    assert.ok(ratio >= 4.5, `${fg} on ${bg} contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
  }
});
