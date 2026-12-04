import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const checker=readFileSync(new URL('../tools/phase11-event-reader-check.mjs',import.meta.url),'utf8');
const workflow=readFileSync(new URL('../../.github/workflows/phase11-window-a-positive-auth.yml',import.meta.url),'utf8');

test('Window A proves positive booking reader access before malformed cursor',()=>{
 const begin=checker.indexOf("await status('reader-not-booking-auth'");
 const positive=checker.indexOf("await status('canonical-first-page'");
 const invalid=checker.indexOf("await status('invalid-cursor'");
 const replay=checker.indexOf("await status('same-cursor-replay'");
 assert.ok(begin>=0&&positive>begin&&invalid>positive&&replay>invalid,'positive auth must precede strict cursor validation');
 assert.match(checker,/canonical-first-page',feed\+'\?after=0&limit=2',tokens\[i\],200/);
 assert.match(checker,/invalid-cursor',feed\+'\?after=-1&limit=2',tokens\[i\],400/);
 assert.match(checker,/booking-reader-not-authorized/);
});
test('Provider-specific itinerary reader must be a unique lowercase hex-64 secret before outbound GET',()=>{
 assert.match(checker,/dedicated-reader-secret-shape/);
 assert.match(checker,/\^\[a-f0-9\]\{64\}\$/);
 assert.match(checker,/new Set\(tokens\)\.size===3/);
});
test('Window A failure is never silently accepted as success',()=>{
 assert.match(checker,/result='FAIL_EVENT_CHECK'/);
 assert.match(checker,/process\.exitCode=1/);
 assert.match(workflow,/report\.result,'PASS_EVENT_AUTH_CANONICAL_GET'/);
 assert.match(workflow,/if: github\.event_name == 'workflow_dispatch'/);
});
test('Window A audits closed local baseline after attempted GET, including failed GET',()=>{
 assert.match(workflow,/id: baseline/);
 assert.match(workflow,/if: always\(\) && steps\.baseline\.outcome == 'success'/);
 assert.match(workflow,/assert\.deepEqual\(a\[k\],b\[k\],k\)/);
 assert.match(workflow,/for\(const k of \['counts','allTableCounts','crons','secrets'\]\)/);
 assert.match(workflow,/Verify successful scoped positive-auth before Window A PASS/);
});
