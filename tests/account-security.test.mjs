import test from 'node:test';
import assert from 'node:assert/strict';
import {canRename, nextUsernameChange,validUsername,readJson,MAX_JSON_BYTES,USERNAME_COOLDOWN_MS} from '../lib/account-security.mjs';
test('username cooldown is rolling 30 days including exact boundary',()=>{
 const now=Date.parse('2026-12-30T12:00:00Z');assert.equal(canRename(null,now),true);
 assert.equal(canRename(new Date(now-USERNAME_COOLDOWN_MS+1).toISOString(),now),false);
 assert.equal(canRename(new Date(now-USERNAME_COOLDOWN_MS).toISOString(),now),true);
 assert.equal(nextUsernameChange('2026-12-01T12:00:00Z'),'2026-12-31T12:00:00.000Z');
});
test('username validation excludes punctuation and mixed whitespace',()=>{
 assert.equal(validUsername('valid_user'),true);assert.equal(validUsername('admin@foo'),false);assert.equal(validUsername(' x '),false);
});
test('JSON request parser accepts objects and rejects invalid data',async()=>{
 const make=s=>new Request('https://example.com',{method:'POST',body:s});
 assert.deepEqual(await readJson(make('{"annotation":"<script>hi</script>"}')),{annotation:'<script>hi</script>'});
 await assert.rejects(readJson(make('[]')),e=>e.status===400);
 await assert.rejects(readJson(make('invalid')),e=>e.status===400);
 await assert.rejects(readJson(make(JSON.stringify({x:'x'.repeat(MAX_JSON_BYTES)}))),e=>e.status===413);
});
