import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validOrigin} from '../lib/origin.mjs';
const env={NODE_ENV:'production',APP_ORIGIN:'https://gba-network-guilty-by-association.vercel.app'};
test('canonical site can authenticate even if old origin is configured',()=>assert.equal(validOrigin('https://gba-network.vercel.app','same-origin','http://localhost:3000',env),true));
test('existing alias works',()=>assert.equal(validOrigin(env.APP_ORIGIN,'same-origin','http://localhost:3000',env),true));
test('reject foreign origins and cross-site browser posts',()=>{assert.equal(validOrigin('https://example.org','same-origin','https://example.org',env),false);assert.equal(validOrigin('https://gba-network.vercel.app','cross-site','https://gba-network.vercel.app',env),false);assert.equal(validOrigin(null,null,'https://gba-network.vercel.app',env),false)});
test('preview uses exact Vercel URL',()=>assert.equal(validOrigin('https://gba-preview.vercel.app','same-origin','http://localhost:3000',{NODE_ENV:'production',VERCEL_ENV:'preview',VERCEL_URL:'gba-preview.vercel.app'}),true));

test('new custom domain and old Vercel address both work, but impostors do not',()=>{
 const config={NODE_ENV:'production',APP_ORIGIN:'https://gba.network'};
 assert.equal(validOrigin('https://gba.network','same-origin','https://gba.network',config),true);
 assert.equal(validOrigin('https://gba-network.vercel.app','same-origin','https://gba-network.vercel.app',config),true);
 assert.equal(validOrigin('https://gba.network.example.org','same-origin','https://gba.network.example.org',config),false);
 assert.equal(validOrigin('https://gba.network','cross-site','https://gba.network',config),false);
});
