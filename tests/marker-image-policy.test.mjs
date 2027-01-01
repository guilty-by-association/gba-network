import test from 'node:test';
import assert from 'node:assert/strict';
import {markerImageDecision} from '../lib/marker-image-policy.mjs';
test('incident art without faces or recognized private text passes',()=>assert.equal(markerImageDecision(0,'SCHOOL BUS SHERIFF'),'approved'));
test('visible faces or identifying text do not pass',()=>{
 assert.equal(markerImageDecision(1,'PUBLIC EVENT'),'withheld');
 assert.equal(markerImageDecision(0,'Email: sample@example.invalid'),'withheld');
 assert.equal(markerImageDecision(0,'123 Example Street'),'withheld');
 assert.equal(markerImageDecision(0,'Date of birth'),'withheld');
});
test('missing detector or OCR output fails closed',()=>{
 assert.equal(markerImageDecision(undefined,''),'unavailable');
 assert.equal(markerImageDecision(0,undefined),'unavailable');
});
