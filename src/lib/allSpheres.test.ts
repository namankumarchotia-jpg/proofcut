import { describe,it } from 'node:test'; import assert from 'node:assert/strict';
import { generationPreflight,knowledgeConfidence,readinessScorecard } from './allSpheres';
describe('all spheres helpers',()=>{
 it('n=3 is soft, never hard rule',()=>{const c=knowledgeConfidence({sampleSize:3,sourceCount:1});assert.equal(c.level,'soft');assert.equal(c.hardRuleAllowed,false);assert.match(c.label,/n=3/);});
 it('strong only with sample, sources, licence',()=>{assert.equal(knowledgeConfidence({sampleSize:20,sourceCount:5,licenceKnown:true,provenanceVerified:true}).hardRuleAllowed,true);});
 // Batch65 flip: agreeing counts without verified provenance no longer grant a hard rule (forged-evidence defect).
 it('no hard rule without verified provenance',()=>{assert.equal(knowledgeConfidence({sampleSize:20,sourceCount:5,licenceKnown:true}).hardRuleAllowed,false);});
 it('preflight catches dense voiceover and digit warning',()=>{const r=generationPreflight({hook:'Save money now today',scenes:[{durationSec:2,voiceover:'Save 500 rupees every single month without fail now',caption:'Save'}]});assert.equal(r.ok,false);assert.ok(r.warnings.some(w=>w.includes('digits')));});
 it('readiness is signal count not sales score',()=>{const r=readinessScorecard([{id:'a',label:'A',ready:true,detail:''},{id:'b',label:'B',ready:false,detail:'',ownerOnly:true}]);assert.equal(r.percent,50);assert.match(r.label,/not a quality/);});
});
