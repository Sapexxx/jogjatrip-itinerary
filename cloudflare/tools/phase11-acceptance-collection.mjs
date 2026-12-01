/** Prepare a blank, offline collection ledger, NOT a release manifest.
 * No fetch, credentials, remote execution or automatic PASS. The local rehearsal
 * remains separate. Owners execute real cases only after coordinated approval. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const origins=['hotel','transport','wisata','itinerary'];
const prefixes={hotel:'STY-',transport:'TRN-',wisata:'WIS-',itinerary:'TRP-'};
const peers={hotel:'JogjaStay',transport:'JogjaTrans',wisata:'JogjaWisata',itinerary:'JogjaTrip'};
const cases={
 E1:{goal:'Pemesanan tiga layanan sukses',checks:['Harga per baris dan persetujuan total','HOLD 15 menit dan stok sebelum/sesudah','Satu pembayaran simulasi tanpa fee/diskon','CONFIRM dan voucher sah per penyedia','Event, correlationId, log dan status pada penerima']},
 E2:{goal:'Add-on tidak tersedia ketika HOLD',checks:['Add-on opsional gagal dengan bukti NOT_AVAILABLE','Persetujuan eksplisit atas penghapusan dan total baru','Baris gagal tidak ditagih','Layanan tersisa terkonfirmasi','Stok dan event diverifikasi']},
 E3:{goal:'Harga berubah Rp1',checks:['Tampilkan harga lama dan baru','Tolak tanpa persetujuan ulang','Tidak ada HOLD/pembayaran baru setelah penolakan','Log perubahan dan stok tidak berubah']},
 E4:{goal:'Pembayaran simulasi gagal',checks:['HOLD awal tercatat','Tidak ada CONFIRM atau voucher palsu','RELEASE sekali per HOLD yang sah','Stok kembali dan status pembayaran tidak dibayar','Log dan event cocok']},
 E5:{goal:'Pembatalan satu layanan dan refund parsial',checks:['Kebijakan refund resmi penyedia disetujui','CANCEL hanya baris terpilih','Bukti respons dan GET status provider cocok','Refund simulasi sesuai kebijakan, bukan angka fixture','Layanan lain tetap terkonfirmasi','Log, stok dan event diverifikasi']},
 E6:{goal:'Respons CONFIRM hilang dan status belum pasti',checks:['Bukti kehilangan respons yang terkontrol','GET status dan bukti lock/jurnal','Status belum pasti bila bukti tidak lengkap','Tidak ada pengulangan POST atau refund spekulatif','Recovery disetujui operator dan quiescence terverifikasi']},
 E1_TRIP_OFF:{goal:'Provider tetap dapat bertransaksi tanpa JogjaTrip',checks:['Isolasi JogjaTrip hanya pada lingkungan uji yang disepakati','Buktikan origin provider berjalan mandiri','Tidak mematikan JogjaTrip publik','Buktikan stok, pembayaran simulasi dan voucher sesuai kebijakan','Buktikan log dan tidak ada ketergantungan eksekusi ke JogjaTrip']}
};
export function makeEvidencePlan(manifest){
 assert.equal(manifest.schemaVersion,1);assert.equal(manifest.contract,'0.3.0');
 assert.equal(manifest.status,'BLOCKED');assert.equal(manifest.developmentDecision,'ACCEPTANCE_DEFERRED_NOT_PASS');
 assert.ok(Array.isArray(manifest.e2e)&&manifest.e2e.length===24);
 assert.ok(Array.isArray(manifest.independence)&&manifest.independence.length===3);
 const expected=[...origins.flatMap(origin=>Object.keys(cases).filter(c=>c!=='E1_TRIP_OFF').map(c=>origin+':'+c)),...origins.slice(0,3).map(origin=>origin+':E1_TRIP_OFF')];
 const rows=[...manifest.e2e,...manifest.independence];
 assert.deepEqual(rows.map(x=>x.origin+':'+x.case).sort(),[...expected].sort());
 for(const x of rows){assert.equal(x.status,x.case==='E1_TRIP_OFF'?'PENDING':'DEFERRED');for(const k of ['correlationId','at','screenshotUrl','logUrl'])assert.equal(x[k],null)}
 assert.equal(manifest.observation.status,'PENDING');assert.equal(manifest.productionExecutor.status,'PENDING');assert.equal(manifest.approvals.pm,null);assert.equal(manifest.approvals.owner,null);
 return {schemaVersion:1,reportKind:'BLANK_ACCEPTANCE_COLLECTION_PLAN_NOT_EVIDENCE',contract:'0.3.0',release:'NO_GO',actualRuns:0,actualPassed:0,providerRequests:0,preconditions:['Persetujuan PM dan owner sistem','Kredensial staging aman dan data uji terisolasi','Deployment SHA masing-masing origin dan provider','Kebijakan refund resmi, recovery E2 selesai, rollback disepakati','Dilarang menggunakan data atau stok pelanggan umum'],cases:rows.map(x=>({id:x.origin+':'+x.case,origin:x.origin,originApplication:peers[x.origin],scenario:x.case,goal:cases[x.case].goal,requiredChecks:cases[x.case].checks,correlationPrefix:prefixes[x.origin],status:'NOT_RUN',collection:{executionOrigin:null,environment:null,deploymentSha:null,correlationId:null,startedAt:null,finishedAt:null,screenshotUrl:null,logUrl:null,stockProofUrl:null,paymentProofUrl:null,eventProofUrl:null,ownerReviewUrl:null,cleanupProofUrl:null,notes:null}})),observation:{status:'NOT_RUN',minimumHours:24,workersP95MaximumMinutes:5,wisataActualLagMinutes:null,evidenceUrl:null},approvals:{pm:null,owner:null}};
}
function csvCell(v){const s=v===null?'':String(v);return '"'+(/^[\s]*[=+\-@\t\r\n]/.test(s)?"'"+s:s).replaceAll('"','""')+'"'}
export function planCSV(plan){
 const cols=['id','originApplication','scenario','goal','requiredChecks','correlationPrefix','status',...Object.keys(plan.cases[0].collection)];
 return [cols.join(','),...plan.cases.map(x=>cols.map(k=>csvCell(k==='requiredChecks'?x.requiredChecks.join(' | '):Object.hasOwn(x,k)?x[k]:x.collection[k])).join(','))].join('\r\n')+'\r\n';
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const manifest=JSON.parse(await fs.readFile(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));
 const plan=makeEvidencePlan(manifest);
 const out=path.resolve('phase11-acceptance-collection');
 await fs.mkdir(out,{recursive:true});
 // Never write into the official release manifest or into a provider.
 await fs.writeFile(path.join(out,'collection-plan.json'),JSON.stringify(plan,null,2)+'\n');
 await fs.writeFile(path.join(out,'collection-plan.csv'),planCSV(plan));
 console.log(JSON.stringify({reportKind:plan.reportKind,total:plan.cases.length,actualRuns:0,actualPassed:0,providerRequests:0,release:plan.release}));
}
