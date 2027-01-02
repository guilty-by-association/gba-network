import {test} from 'node:test';
import assert from 'node:assert/strict';
import {geocodeURL,incidentResults,intersectionRoadQueries,lookupIncident} from '../lib/geocoding.mjs';
const feature=(kind,name,center,properties={})=>({place_type:[kind],place_name:name,center,properties});
test('use MapTiler road index, not unsupported street type',()=>{
 const types=geocodeURL('Main Street, Example City','test-key').searchParams.get('types').split(',');
 for(const type of ['road','address','poi','locality'])assert.ok(types.includes(type));assert.ok(!types.includes('street'));
});
test('returns precise public venues, roads and cities',()=>{
 const matches=incidentResults({features:[feature('address','Example Public Library',[-80.123,40.123],{feature_tags:{amenity:'library'}}),feature('road','Main Street',[-81,41]),feature('locality','Example City',[-82,42])]});
 assert.deepEqual(matches.map(x=>[x.kind,x.longitude,x.latitude,x.approximate]),[['address',-80.123,40.123,false],['road',-81,41,false],['locality',-82,42,false]]);
});
test('address and POI results retain exact draft coordinates and labels',()=>{
 const matches=incidentResults({features:[feature('address','123 Example Rd',[-80.123456,40.123456]),feature('poi','Unclassified building',[-81.123456,41.123456])]});
 assert.deepEqual(matches.map(x=>[x.name,x.longitude,x.latitude,x.approximate]),[['123 Example Rd',-80.123456,40.123456,false],['Unclassified building',-81.123456,41.123456,false]]);
});
test('retain address results for editor navigation and reject malformed features',()=>{
 const results=incidentResults({features:[feature('address','456 Fictional Lane',[-80.123456,40.123456],{feature_tags:{building:'house'}}),feature('road','Invalid',[200,90]),feature('unknown','Unknown',[-80,40])]});
 assert.deepEqual(results.map(x=>[x.name,x.longitude,x.latitude]),[['456 Fictional Lane',-80.123456,40.123456]]);
});
test('empty direct crossing search falls back to named roads without inventing a crossing',async()=>{
 const seen=[];const fetcher=async url=>{seen.push(url);const call=seen.length;return {ok:true,json:async()=>({features:call===1?[]:[feature('road','Example road',[-80+call,40])]})}};
 assert.deepEqual(intersectionRoadQueries('Main St & First Ave, Example City, WV'),['Main St, Example City, WV','First Ave, Example City, WV']);
 const data=await lookupIncident('Main St & First Ave, Example City, WV','test-key',fetcher);
 assert.equal(data.intersectionFallback,true);assert.equal(data.results.length,2);assert.equal(seen[1].searchParams.get('types'),'road');
});
test('numbered searches retain provider road coordinates',async()=>{
 const data=await lookupIncident('123 Example Rd','test-key',async()=>({ok:true,json:async()=>({features:[feature('road','Example Rd',[-80.123,40.123])]})}));
 assert.equal(data.results[0].latitude,40.123);assert.equal(data.results[0].approximate,false);
});
test('restricted MapTiler key uses current GBA domain for backend geocoding',async()=>{
 await lookupIncident('Example city','test-key',async(url,options)=>{assert.equal(options.headers.Origin,'https://gba.network');assert.equal(options.headers.Referer,'https://gba.network/');return {ok:true,json:async()=>({features:[]})}});
});
test('provider rejects invalid credentials without exposing secrets',async()=>{
 await assert.rejects(lookupIncident('Example city','test-key',async()=>({ok:false,status:403})),{message:'MapTiler rejected the API key. Check its settings in MapTiler and Vercel.'});
});

import {readFileSync} from 'node:fs';
test('address lookup requires the admin role while marker save still requires attestation',()=>{
 const route=readFileSync(new URL('../app/api/[...path]/route.js',import.meta.url),'utf8');
 assert.match(route,/if\(path==='admin\/place-search'&&method==='POST'\)\{\s*if\(!p\.admin\)return forbidden\(\)/);
 assert.match(route,/if\(v\.attest!==true\)return response\(\{error:'Confirm editorial standards\.'\},400\)/);
 const editor=readFileSync(new URL('../app/pin-editor.js',import.meta.url),'utf8');
 assert.match(editor,/active&&canSearchAddress&&<section className="pin-location"/);
 assert.match(editor,/const place=point=>\{setAttest\(false\)/);
});
