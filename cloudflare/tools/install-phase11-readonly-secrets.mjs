/** Operator-only local script. No raw token on stdout, argv, files, Git or artifacts.
 * Run only from reviewed main, with gh and Wrangler authenticated by the owner.
 * All existing bindings checked before any write; no overwrite/automatic deletion.
 */
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const config='wrangler.phase3-staging.jsonc',repo='Sapexxx/jogjatrip-itinerary',account='50c5789f4e6e123745c2fbf3004e1c44';
const mapping=[['JogjaStay','HOTEL_PARTNER_TOKEN','INTEROP_STAGING_HOTEL_TOKEN'],['JogjaTrans','TRANSPORT_PARTNER_TOKEN','INTEROP_STAGING_TRANSPORT_TOKEN'],['JogjaWisata','WISATA_PARTNER_TOKEN','INTEROP_STAGING_WISATA_TOKEN']];
const env={...process.env,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'};
function run(command,args,stage,input){
 const r=spawnSync(command,args,{cwd:root,env,encoding:'utf8',input,stdio:['pipe','pipe','pipe'],timeout:120000,maxBuffer:2*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error(stage+' failed; inspect authorization and target secret names locally. Raw child output suppressed.');
 return r.stdout.trim();
}
const gh=(args,stage,input)=>run('gh',args,stage,input);
const wranglerPath=path.join(root,'node_modules','wrangler','bin','wrangler.js');
const wr=(args,stage,input)=>run(process.execPath,[wranglerPath,...args,'--config',config],stage,input);
function main(){
 assert.deepEqual(process.argv.slice(2),['--install'],'Run only with --install after owner approves staging secret installation');
 assert.ok(existsSync(wranglerPath),'Run npm ci first in cloudflare/');
 assert.equal(run('git',['branch','--show-current'],'branch'),'main','Use reviewed main only');
 assert.equal(run('git',['status','--porcelain'],'clean tree'),'','Commit or stash unrelated changes first');
 const cfg=JSON.parse(readFileSync(path.join(root,config),'utf8'));
 assert.equal(cfg.name,'jogjatrip-phase3-staging');
 assert.equal(cfg.vars.BOOKING_EVENT_SCOPE,'staging');
 assert.equal(cfg.vars.INTEROP_STAGING_WORKER_ORIGIN,'https://jogjatrip-phase3-staging.azzahraghania110.workers.dev');
 const flags=Object.entries(cfg.vars).filter(([k])=>/ENABLED$|APPROVED$|^INTEROP_HOLDS$/.test(k));
 assert.equal(flags.length,18);assert.ok(flags.every(([,v])=>v==='false'));
 assert.equal(gh(['api','user','--jq','.login'],'GitHub owner identity').toLowerCase(),'sapexxx');
 const ghExisting=JSON.parse(gh(['secret','list','--repo',repo,'--json','name'],'Actions secret list'));
 const wrExisting=JSON.parse(wr(['secret','list'],'staging Worker secret list'));
 for(const [,worker,actions] of mapping){
  assert.ok(!ghExisting.some(x=>x.name===actions),'Existing Actions secret: '+actions+'; stop, do not overwrite');
  assert.ok(!wrExisting.some(x=>x.name===worker),'Existing Worker secret: '+worker+'; stop, do not overwrite');
 }
 const fingerprints={};
 for(const [provider,worker,actions] of mapping){
  let token='jtr_ro_'+randomBytes(36).toString('base64url');
  assert.match(token,/^jtr_ro_[A-Za-z0-9_-]{48}$/);
  const digest=createHash('sha256').update(token,'utf8').digest('hex');
  // stdin only. Never --body, command-line arguments, raw child logs or files.
  gh(['secret','set',actions,'--repo',repo],'Install '+actions,token+'\n');
  try{wr(['secret','put',worker],'Install '+worker,token+'\n')}catch(e){token='';throw Error('PARTIAL_SETUP: '+actions+' may already exist; '+worker+' not verified. Stop; owner must review both stores and explicitly rotate/remove only this new pair before retry. '+e.message)}
  token='';
  fingerprints[provider]=digest;
  // Shareable fingerprint only, immediately after both stores acknowledge success.
  console.log(provider+' SHA-256: '+digest);
 }
 assert.equal(new Set(Object.values(fingerprints)).size,3);
 const a=JSON.parse(gh(['secret','list','--repo',repo,'--json','name'],'verify Actions bindings'));
 const w=JSON.parse(wr(['secret','list'],'verify staging Worker bindings'));
 for(const [,worker,actions] of mapping){assert.ok(a.some(x=>x.name===actions));assert.ok(w.some(x=>x.name===worker))}
 console.log('Three distinct pairs installed. Share only fingerprints after reviewing staging flags and runtime. Provider expiry is configured by provider owners; no live GET or transaction performed.');
}
try{main()}catch(e){console.error(String(e.message).replace(/jtr_ro_[A-Za-z0-9_-]{48}/g,'[REDACTED]'));process.exitCode=1}
