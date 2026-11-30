import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../web/'+p,import.meta.url),'utf8');
test('phase 0 planning CTA navigates home, scrolls and focuses preferences; no network or draft operations',()=>{
 const src=read('app.js'),start=src.indexOf('function jtFocusPreferences()'),end=src.indexOf("$('#heroPlan').onclick=",start);assert.ok(start>=0&&end>start);
 const calls=[];const ctx=vm.createContext({page:x=>calls.push(['page',x]),$:id=>id==='#jtLivePrefForm'?{scrollIntoView:()=>calls.push(['scroll',id])}:id==='#jtPrefStart'?{focus:()=>calls.push(['focus',id])}:null});
 vm.runInContext(src.slice(start,end)+'\njtFocusPreferences()',ctx);
 assert.deepEqual(calls,[['page','explore'],['scroll','#jtLivePrefForm'],['focus','#jtPrefStart']]);
 assert.match(src,/\$\('#heroPlan'\)\.onclick=jtFocusPreferences/);assert.match(src,/hasAttribute\('data-jt-pref-focus'\)\)\{jtFocusPreferences\(\);return;/);
 const h=read('index.html');assert.match(h,/class="nav-cta" data-page="explore" data-jt-pref-focus/);assert.match(h,/id="heroPlan">Susun rencana saya/);assert.doesNotMatch(h,/Pilihan Saya|Susun Sendiri|class="ux-steps"|data-ux-step=/);
});
