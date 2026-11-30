import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const m=JSON.parse(readFileSync(path.join(root,'docs/interop-source-manifest.json'),'utf8'));
// The historical ZIP manifest is immutable. Four intentionally superseded files
// are verified against their exact archived 0.2 bytes, not rewritten hashes.
const archived=new Set(['interop-contract.yaml','tools/interop-contract-check.mjs','json-schema/capabilities.schema.json','json-schema/hold-response.schema.json']);
for(const [name,expected] of Object.entries(m.gitBlobSha1)){
 const b=readFileSync(path.join(root,archived.has(name)?'contracts/0.2.0/'+name:name));const hash=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 if(hash!==expected)throw Error('Canonical source mismatch: '+name);
}
console.log(Object.keys(m.gitBlobSha1).length+' historical canonical ZIP files match (including archived 0.2 artifacts)');
