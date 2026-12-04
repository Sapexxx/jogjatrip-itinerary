import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {readdirSync,readFileSync} from 'node:fs';import {fileURLToPath} from 'node:url';
test('CSS remains palette-tokenized',()=>{
 const output=execFileSync(process.execPath,[fileURLToPath(new URL('../tools/check-tokens.mjs',import.meta.url))],{encoding:'utf8'});
 assert.match(output,/token check passed/);
});
test('test scripts resolve local tool paths with fileURLToPath instead of URL.pathname',()=>{
 const dir=fileURLToPath(new URL('./',import.meta.url));
 for(const name of readdirSync(dir).filter(x=>x.endsWith('.test.mjs'))){
  const src=readFileSync(new URL(name,import.meta.url),'utf8');
  assert.doesNotMatch(src,/execFileSync\([^\n]*new URL\([^\n]*\)\.pathname/,name);
 }
});
