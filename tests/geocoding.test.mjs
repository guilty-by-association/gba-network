import {test} from 'node:test';
import assert from 'node:assert/strict';
import {geocodeURL,incidentResults,intersectionRoadQueries,lookupIncident} from '../lib/geocoding.mjs';
const feature=(kind,name,center,properties={})=>({place_type:[kind],place_name:name,center,properties});
test('use MapTiler road index, not unsupported street type',()=>{
 const u=geocodeURL('Main Street, Example City','test-key');
 const types=u.searchParams.get('types').split(',');
 assert.ok(types.includes('road'));assert.ok(types.includes('address'));assert.ok(types.includes('poi'));assert.ok(types.includes('locality'));assert.ok(!types.includes('street'));
});
test('returns geographic addresses, roads, and places, with coordinates in correct order',()=>{
 const matches=incidentResults({features:[feature('address','Public incident address',[-80,40]),feature('road','Main Street',[-81,41]),feature('locality','Example City',[-82,42])]});
 assert.deepEqual(matches.map(x=>[x.kind,x.longitude,x.latitude]),[['address',-80,40],['road',-81,41],['locality',-82,42]]);
 assert.equal(matches[0].label,'Address');
});
test('reject explicitly private/residential and malformed features',()=>{
 assert.deepEqual(incidentResults({features:[feature('address','Private home',[-80,40],{feature_tags:{building:'house'}}),feature('poi','Private property',[-81,41],{feature_tags:{access:'private'}}),feature('road','Invalid',[200,90]),feature('unknown','Unknown',[-80,40])]}),[]);
});
test('empty direct crossing search falls back to named roads without inventing a crossing',async()=>{
 const seen=[];const fetcher=async url=>{seen.push(url);const call=seen.length;return {ok:true,json:async()=>({features:call===1?[]:[feature('road','Example road',[-80+call,40])]})}};
 assert.deepEqual(intersectionRoadQueries('Main St & First Ave, Example City, WV'),['Main St, Example City, WV','First Ave, Example City, WV']);
 const data=await lookupIncident('Main St & First Ave, Example City, WV','test-key',fetcher);
 assert.equal(data.intersectionFallback,true);assert.equal(data.results.length,2);assert.equal(seen[1].searchParams.get('types'),'road');
});
test('direct address search succeeds with admin-facing match',async()=>{
 const data=await lookupIncident('Public incident address','test-key',async()=>({ok:true,json:async()=>({features:[feature('address','Public incident address',[-80,40])]})}));
 assert.equal(data.results[0].latitude,40);assert.equal(data.intersectionFallback,false);
});
test('restricted MapTiler key uses the actual GBA site origin for backend geocoding',async()=>{
 await lookupIncident('Example city','test-key',async(url,options)=>{assert.equal(options.headers.Origin,'https://gba-network.vercel.app');assert.equal(options.headers.Referer,'https://gba-network.vercel.app/');return {ok:true,json:async()=>({features:[]})}});
});
