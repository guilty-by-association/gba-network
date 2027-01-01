import test from 'node:test';
import assert from 'node:assert/strict';
import {accountRole,isStaff,canManageMember} from '../lib/staff-permissions.mjs';
test('owner identity is immutable and comes from the protected owner ID',()=>{
 assert.equal(accountRole({id:'owner',moderator:false},'owner'),'admin');
 assert.equal(accountRole({id:'other',admin:true,role:'admin'},'owner'),'member');
 assert.equal(accountRole({id:'other',moderator:true},'owner'),'moderator');
});
test('staff access excludes regular users',()=>{
 assert.equal(isStaff('admin'),true);assert.equal(isStaff('moderator'),true);assert.equal(isStaff('member'),false);
});
test('only administrators grant or revoke moderators and control credentials or deletion',()=>{
 for(const action of ['role','reset','delete']){
  for(const target of ['member','moderator','admin'])assert.equal(canManageMember('moderator',target,action),false);
  assert.equal(canManageMember('admin','member',action),true);
  assert.equal(canManageMember('admin','moderator',action),true);
  assert.equal(canManageMember('admin','admin',action),false);
 }
});
test('moderators may ban ordinary members but never fellow staff',()=>{
 assert.equal(canManageMember('moderator','member','ban'),true);
 assert.equal(canManageMember('moderator','moderator','ban'),false);
 assert.equal(canManageMember('moderator','admin','ban'),false);
 assert.equal(canManageMember('admin','admin','ban'),false);
 for(const action of ['role','reset','delete','ban'])assert.equal(canManageMember('member','member',action),false);
});
