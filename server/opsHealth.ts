import { createHash, randomUUID } from 'crypto';
import type { AuditEvent } from '../src/types/studio';
export function sanitizeRequestId(raw:unknown):string{
  const s=typeof raw==='string'?raw.trim():'';
  return /^[A-Za-z0-9._-]{8,80}$/.test(s)?s:randomUUID();
}
export function staticCacheControl(filePath:string):string{
  const p=filePath.replace(/\\/g,'/');
  if(/(^|\/)index\.html$/i.test(p)) return 'no-cache';
  if(/\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css|woff2?|png|jpe?g|svg|webp)$/i.test(p))
    return 'public, max-age=31536000, immutable';
  if(/\.(js|css|woff2?|png|jpe?g|svg|webp|ico)$/i.test(p)) return 'public, max-age=3600';
  return 'no-cache';
}
export function auditEventHash(event:Omit<AuditEvent,'hash'>):string{
  const canonical=JSON.stringify([event.id,event.timestamp,event.stage,event.action,event.why,event.evidence,event.model??'',event.costUsd,event.costInr,event.prevHash??'']);
  return createHash('sha256').update(canonical).digest('hex');
}
export function verifyAuditChain(events:AuditEvent[]):{ok:boolean;checked:number;brokenAt?:string}{
  // Stored newest-first; verify oldest-first where hashes exist.
  const ordered=[...events].reverse(); let prev=''; let checked=0;
  for(const e of ordered){
    if(!e.hash) continue;
    checked++;
    if((e.prevHash??'')!==prev || auditEventHash(e)!==e.hash) return {ok:false,checked,brokenAt:e.id};
    prev=e.hash;
  }
  return {ok:true,checked};
}
export function healthPayload(input:{version:string;uptimeSec:number;profileCount:number;knowledgeCount:number;providerConfigured:boolean;storageReady:boolean;now?:Date}){
  const ready=input.storageReady;
  return {status:ready?'ready':'degraded',service:'proofcut',version:input.version,
    checkedAt:(input.now??new Date()).toISOString(),uptimeSec:Math.max(0,Math.floor(input.uptimeSec)),
    evidence:{distilledProfilesInRepo:input.profileCount,knowledgeBookEntries:input.knowledgeCount},
    checks:{storage:input.storageReady?'ready':'unavailable',provider:input.providerConfigured?'configured':'not-configured'},
    note:'Provider configured is not live generation proof; no secrets are exposed.'};
}
