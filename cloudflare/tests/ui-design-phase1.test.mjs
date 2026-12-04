import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const read=p=>readFileSync(new URL('../web/'+p,import.meta.url),'utf8');
test('phase 1 tokens follow primitive semantic component references and provider badges are explicit',()=>{
 const t=read('tokens.css'),h=read('index.html'),c=read('components.css'),a=read('accessibility.css');
 assert.match(t,/--blue-700:#243F8F/);assert.match(t,/--sand-050:#F6F3EC/);assert.match(t,/--accent:var\(--blue-700\)/);assert.match(t,/--btn-primary-bg:var\(--accent\)/);assert.doesNotMatch(t,/compat-color-/);
 for(const k of ['hotel','wisata','transport'])assert.match(h,new RegExp('class="provider-badge jt-provider-'+k+'" data-provider="'+k+'"'));
 assert.match(c,/\.provider-badge\{[^}]*border:1px solid currentColor[^}]*border-radius:var\(--r-pill\)/);
 assert.match(c,/\.status,\.status-chip\{[^}]*border-radius:var\(--r-sm\)/);
 assert.match(c,/\.btn-primary,\.primary,\.dark,\.nav-cta/);assert.match(a,/body\{font-size:var\(--fs-body\)\}/);assert.match(a,/prefers-reduced-motion:reduce/);
 assert.match(read('controls.js'),/stepper\('jtPrefPeople',\{min:1,max:20\}\)/);
 assert.match(execFileSync(process.execPath,[fileURLToPath(new URL('../tools/check-tokens.mjs',import.meta.url))],{encoding:'utf8'}),/0 legacy tokens, 0 raw hex\/RGB declarations, 0 tiny px text/);
});
