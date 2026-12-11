import { describe,it } from 'node:test'; import assert from 'node:assert/strict';
import { auditEventHash,healthPayload,sanitizeRequestId,staticCacheControl,verifyAuditChain } from './opsHealth';
import type { AuditEvent } from '../src/types/studio';
const ev=(id:string,prevHash=''):AuditEvent=>{const e:AuditEvent={id,timestamp:'2026-12-11T00:00:00Z',stage:'agency',action:id,why:'w',evidence:'e',costUsd:0,costInr:0,prevHash};e.hash=auditEventHash(e);return e;};
describe('ops health',()=>{
 it('request id sanitized',()=>{assert.equal(sanitizeRequestId('abc-12345'),'abc-12345');assert.notEqual(sanitizeRequestId('<script>'),'<script>');});
 it('hashed assets immutable, index no-cache',()=>{assert.match(staticCacheControl('/dist/assets/index-AbCd1234.js'),/immutable/);assert.equal(staticCacheControl('/dist/index.html'),'no-cache');});
 it('audit chain verifies and tamper breaks',()=>{const a=ev('a'),b=ev('b',a.hash);assert.deepEqual(verifyAuditChain([b,a]),{ok:true,checked:2});b.action='tampered';assert.equal(verifyAuditChain([b,a]).ok,false);});
 it('health exposes counts not secrets/proof claims',()=>{const h=healthPayload({version:'0.1.0',uptimeSec:3,profileCount:62,knowledgeCount:10,providerConfigured:true,storageReady:true});assert.equal(h.status,'ready');assert.match(h.note,/not live generation proof/);});
});
