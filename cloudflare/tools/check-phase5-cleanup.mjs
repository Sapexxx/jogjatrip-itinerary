import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
const base='80673ff80cd7cdc8ecdca4c61358d0c42c6b9049';
const prefix='cloudflare/web/';
const run=(...args)=>execFileSync('git',args,{maxBuffer:16*1024*1024});
const current=run('ls-files','-z',prefix).toString().split('\0').filter(Boolean);
const old=run('ls-tree','-r','--name-only','-z',base,'--',prefix).toString().split('\0').filter(Boolean);
const sizes=(files,reader)=>Object.fromEntries(['js','css'].map(ext=>[ext,files.filter(f=>f.endsWith('.'+ext)).reduce((n,f)=>n+reader(f).length,0)]));
const before=sizes(old,f=>run('show',base+':'+f)),after=sizes(current,f=>readFileSync(f));
const retired=/^(?:v2\.js|v4\.js|hybrid-prompt2[^/]*|integrated\.js|ux-(?:summary|dialog|status)\.js|journey-ux\.js|phase3-(?:catalog|package|package-facets|checkout|simulation-ui)\.js|phase4-orders\.js)$/;
const staleFiles=current.filter(f=>retired.test(path.basename(f)));
const html=readFileSync(prefix+'index.html','utf8'),demo=readFileSync(prefix+'pdf-demo.html','utf8');
const assets=[...html.matchAll(/<script src="\/([^"]+)"/g),...demo.matchAll(/<script src="\/([^"]+)"/g)].map(m=>m[1]);
const missing=assets.filter(f=>!existsSync(prefix+f));
const obsoleteSelectors=['v4Budget','v4Duration','data-v4-theme','v4-theme-tabs','v4-controls','v4-quote-info','v4-search','v4-services','v4-service-grid','v4-service-card','v4-service-icon','v4-service-number','v4-service-wisata','v4-service-transport','v4-service-disabled','v4-soon','v4-check','jt-pref-steps','hero-facts','ib-step-tag','integrated-advanced','ib-toolbar','ux-journey','ux-steps'];
const staleSelectors=[];
for(const file of current.filter(f=>/\.(?:js|css|html)$/.test(f)&&!path.basename(f).startsWith('pdf-demo'))){
 const s=readFileSync(file,'utf8');
 for(const name of obsoleteSelectors)if(new RegExp('(^|[^\\w-])'+name+'(?![\\w-])').test(s))staleSelectors.push({file,name});
 if(file.endsWith('.js'))execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
}
const report={base,before,after,removedBytes:{js:before.js-after.js,css:before.css-after.css},fileCounts:{before:old.filter(f=>/\.(js|css)$/.test(f)).length,after:current.filter(f=>/\.(js|css)$/.test(f)).length},staleFiles,missing,staleSelectors,parserDefinitions:current.filter(f=>f.endsWith('.js')&&/function jtParseRoute\(/.test(readFileSync(f,'utf8')))};
mkdirSync('phase5-report',{recursive:true});writeFileSync('phase5-report/cleanup.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
assert.deepEqual(staleFiles,[]);assert.deepEqual(missing,[]);assert.deepEqual(staleSelectors,[]);assert.deepEqual(report.parserDefinitions,[prefix+'route-bootstrap.js']);assert.ok(after.js<before.js,'JavaScript size must decrease');assert.ok(after.css<before.css,'CSS size must decrease');
const forbidden=run('diff','--name-only',base,'HEAD','--','cloudflare/src','cloudflare/migrations','interop-contract.yaml','json-schema').toString().trim();
assert.equal(forbidden,'','UI cleanup must not alter backend or interoperability contract');
