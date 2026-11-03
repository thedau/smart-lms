import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatAttempt,chatLocation,chatUrl,mergeChatItems} from '../src/chat-state.ts';
const course='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222';

test('chat URL restores the exact course/session and rejects malformed links',()=>{
 assert.deepEqual(chatLocation(chatUrl(course,session)),{courseId:course,sessionId:session,invalid:false});
 assert.equal(chatLocation(chatUrl(course,'new')).invalid,false);
 for(const query of ['course=bad','course='+course+'&session=javascript:bad','session='+session])assert.equal(chatLocation('/assistant?'+query).invalid,true);
});
test('explicit retries reuse an attempt only for the same message and conversation',()=>{
 let generated=0;const make=()=>String(++generated);
 const initial=chatAttempt(undefined,course,session,'Question',make);
 assert.equal(chatAttempt(initial,course,session,'Question',make),initial);assert.equal(generated,1);
 assert.notEqual(chatAttempt(initial,course,session,'Changed',make).requestId,initial.requestId);
 assert.notEqual(chatAttempt(initial,'other-course',session,'Question',make).requestId,initial.requestId);
 assert.notEqual(chatAttempt(initial,course,'new','Question',make).requestId,initial.requestId);
});
test('polling and older pages merge without duplicate or reordered message pairs',()=>{
 const recent=[{id:'u2',content:'question2'},{id:'a2',content:'answer2'}];
 const polled=mergeChatItems(recent,[{id:'a2',content:'updated answer2'},{id:'u3',content:'question3'},{id:'a3',content:'answer3'}]);
 assert.deepEqual(polled.map(message=>message.id),['u2','a2','u3','a3']);assert.equal(polled[1].content,'updated answer2');
 const older=mergeChatItems(polled,[{id:'u1',content:'question1'},{id:'a1',content:'answer1'},{id:'u2',content:'question2'}],true);
 assert.deepEqual(older.map(message=>message.id),['u1','a1','u2','a2','u3','a3']);
});
