import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkVersion,inviteHash,newInvite} from '../src/course-access';
test('invites have 128 bits of randomness and are stored as a case-sensitive digest',()=>{
 const first=newInvite(),second=newInvite();assert.match(first,/^[A-Za-z0-9_-]{22}$/);assert.notEqual(first,second);assert.match(inviteHash(first),/^[a-f0-9]{64}$/);assert.notEqual(inviteHash(first),first);assert.equal(inviteHash(' '+first+' '),inviteHash(first));assert.notEqual(inviteHash('A'.repeat(22)),inviteHash('a'.repeat(22)));
});
test('private settings and personal notes require the revision the user actually viewed',()=>{assert.doesNotThrow(()=>checkVersion(0,0));assert.doesNotThrow(()=>checkVersion(4,4));assert.throws(()=>checkVersion(4,3));});
