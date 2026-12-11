/** All-spheres quality helpers: honest, deterministic, no invented metrics. */
export interface KnowledgeConfidence { level:'anecdote'|'soft'|'moderate'|'strong'; score:number; label:string; hardRuleAllowed:boolean }
export function knowledgeConfidence(input:{sampleSize:number; sourceCount?:number; licenceKnown?:boolean}):KnowledgeConfidence{
  const n=Math.max(0,Math.floor(input.sampleSize||0));
  const sources=Math.max(0,Math.floor(input.sourceCount?? (n?1:0)));
  let score=Math.min(70,n*7)+Math.min(20,sources*4)+(input.licenceKnown?10:0);
  if(n<3) score=Math.min(score,29); else if(n<10) score=Math.min(score,59);
  const level=score>=80?'strong':score>=60?'moderate':n>=3?'soft':'anecdote';
  return {level,score,hardRuleAllowed:n>=10&&sources>=3&&!!input.licenceKnown,
    label:`${level} evidence · n=${n} · ${sources} source${sources===1?'':'s'}${input.licenceKnown?' · licence known':' · licence unknown'}`};
}
export interface GenerationPreflight { ok:boolean; issues:string[]; warnings:string[]; totalSec:number; wordsPerSec:number }
export function generationPreflight(input:{hook:string; scenes:{durationSec:number;caption?:string;voiceover?:string}[]}):GenerationPreflight{
  const issues:string[]=[]; const warnings:string[]=[];
  const hook=input.hook.trim();
  if(hook.split(/\s+/).filter(Boolean).length<3) issues.push('Hook needs at least three concrete words.');
  if(hook.length>110) warnings.push('Hook is long for the first frame; shorten it.');
  if(!input.scenes.length) issues.push('No scenes planned.');
  let totalSec=0, words=0;
  input.scenes.forEach((s,i)=>{
    totalSec+=Math.max(0,s.durationSec||0);
    words+=(s.voiceover||'').trim().split(/\s+/).filter(Boolean).length;
    if(s.durationSec<0.8) warnings.push(`Scene ${i+1} may flash past before it registers.`);
    if(s.durationSec>12) warnings.push(`Scene ${i+1} is long; consider a cut or visual change.`);
    if(s.caption && s.voiceover && s.caption.trim().toLowerCase()===s.voiceover.trim().toLowerCase())
      warnings.push(`Scene ${i+1} caption copies voiceover exactly.`);
    if(/\d/.test(s.voiceover||'')) warnings.push(`Scene ${i+1} voiceover contains digits; spell numbers out.`);
  });
  const wordsPerSec=totalSec?words/totalSec:0;
  if(wordsPerSec>3.2) issues.push('Voiceover is too dense for the planned duration.');
  if(totalSec>0&&totalSec<8) warnings.push('Reel is very short; confirm that is intentional.');
  return {ok:issues.length===0,issues,warnings,totalSec:Math.round(totalSec*10)/10,wordsPerSec:Math.round(wordsPerSec*100)/100};
}
export interface ReadinessSignal { id:string; label:string; ready:boolean; detail:string; ownerOnly?:boolean }
export function readinessScorecard(signals:ReadinessSignal[]){
  const ready=signals.filter(s=>s.ready).length;
  return {ready,total:signals.length,percent:signals.length?Math.round(ready/signals.length*100):0,
    blockers:signals.filter(s=>!s.ready),signals,
    label:`${ready}/${signals.length} readiness signals verified — not a quality or sales score`};
}
