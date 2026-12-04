import {readFileSync,readdirSync} from 'node:fs';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('../web/',import.meta.url));
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);}
const files=walk(base).filter(p=>p.endsWith('.css')),tokens=readFileSync(join(base,'tokens.css'),'utf8'),defined=new Set([...tokens.matchAll(/--([\w-]+)\s*:/g)].map(m=>m[1]));
let bad=0;function check(p,msg){console.error(p+': '+msg);bad++;}
for(const path of files){const css=readFileSync(path,'utf8');if(/--compat-color-/.test(css))check(path,'legacy compatibility token');if(path.replace(/\\/g,'/').endsWith('/tokens.css'))continue;
 for(const rule of css.matchAll(/\{([^{}]*)\}/g)){const body=rule[1];if(/#[0-9a-f]{3,8}\b/i.test(body))check(path,'raw hex in declaration');if(/rgba?\s*\(/i.test(body))check(path,'raw RGB in declaration');if(/font-size\s*:\s*(?:[1-9]|1[012])(?:\.\d+)?px\b/i.test(body))check(path,'text below 13px');}
 for(const m of css.matchAll(/var\(--([\w-]+)(?:[,)]|\s)/g))if(!defined.has(m[1]))check(path,'undefined '+m[1]);
}
for(const role of ['bg-page','text','accent','btn-primary-bg','card-bg','provider-hotel-fg','ok-fg','warn-fg','err-fg'])if(!defined.has(role))check('tokens.css','missing role '+role);
if(bad)process.exitCode=1;else console.log('UX CSS token check passed ('+files.length+' stylesheets; 0 legacy tokens, 0 raw hex/RGB declarations, 0 tiny px text).');
