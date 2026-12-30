import test from 'node:test';
import assert from 'node:assert/strict';
import {streetViewUrl} from '../lib/street-view.mjs';
test('street view uses official free outdoor embed with bounded search',()=>{
 const url=new URL(streetViewUrl('test-key',{latitude:48.8584,longitude:2.2945}));
 assert.equal(url.origin,'https://www.google.com');
 assert.equal(url.pathname,'/maps/embed/v1/streetview');
 assert.equal(url.searchParams.get('location'),'48.858400,2.294500');
 assert.equal(url.searchParams.get('source'),'outdoor');
 assert.equal(url.searchParams.get('radius'),'100');
});
test('street view does not load without a key or valid coordinates',()=>{
 for(const point of [null,{}, {latitude:Infinity,longitude:0},{latitude:0,longitude:181},{latitude:86,longitude:0},{latitude:'1',longitude:2}])assert.equal(streetViewUrl('test',point),null);
 assert.equal(streetViewUrl('',{latitude:0,longitude:0}),null);
});
