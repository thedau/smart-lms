import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearEditorDrafts, DRAFT_TTL, draftKey, readDraft, removeDraft, writeDraft } from '../src/draft-store.ts';

class MemoryStorage {
  values=new Map<string,string>();
  get length(){return this.values.size;}
  key(index:number){return [...this.values.keys()][index]??null;}
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
  removeItem(key:string){this.values.delete(key);}
}
const initial={title:'Bài giảng',content:''};
const changed={title:'Bản đang soạn',content:'Nội dung tiếng Việt'};

test('drafts survive reopen and stay separate by user, course, type and record',()=>{
  const storage=new MemoryStorage(),key=draftKey('teacher1','course:one:lesson:new');
  assert.equal(writeDraft(storage,key,initial,changed,1000),true);
  assert.deepEqual(readDraft(storage,key,initial,1001).values,changed);
  for(const [user,context] of [['teacher2','course:one:lesson:new'],['teacher1','course:two:lesson:new'],['teacher1','course:one:question:new'],['teacher1','course:one:lesson:existing']]){
    assert.deepEqual(readDraft(storage,draftKey(user,context),initial,1001).values,initial);
  }
});

test('expired drafts and changed server content cannot overwrite current content',()=>{
  const storage=new MemoryStorage(),key=draftKey('one','lesson');
  writeDraft(storage,key,initial,changed,1000);
  assert.deepEqual(readDraft(storage,key,initial,1000+DRAFT_TTL).values,initial);assert.equal(storage.getItem(key),null);
  writeDraft(storage,key,initial,changed,1000);
  const updated={...initial,title:'Giảng viên khác vừa sửa'};
  assert.deepEqual(readDraft(storage,key,updated,1001).values,updated);assert.equal(storage.getItem(key),null);
});

test('new-record drafts survive changes to suggested defaults while edit drafts stay protected',()=>{
  const storage=new MemoryStorage(),key=draftKey('one','lesson:new');
  const original={...initial,order_no:'4'},values={...changed,order_no:'4'};
  writeDraft(storage,key,original,values,1000);
  const suggested={...initial,order_no:'5'};
  assert.deepEqual(readDraft(storage,key,suggested,1001,false).values,values);
});

test('blocked storage and malformed drafts return usable initial values without claiming a save',()=>{
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('quota');},removeItem(){throw Error('blocked');},key(){throw Error('blocked');},length:0};
  assert.deepEqual(readDraft(blocked,'one',initial).values,initial);assert.equal(writeDraft(blocked,'one',initial,changed),false);
  assert.equal(writeDraft(undefined,'one',initial,changed),false);
  assert.doesNotThrow(()=>clearEditorDrafts(blocked));
  const storage=new MemoryStorage();storage.setItem('one','{invalid');
  assert.deepEqual(readDraft(storage,'one',initial).values,initial);
});

test('only explicit editor fields are stored and reverting removes the draft',()=>{
  const storage=new MemoryStorage(),key=draftKey('one','lesson');
  writeDraft(storage,key,initial,{...changed,password:'must-not-persist',access_token:'must-not-persist'});
  assert.equal(storage.getItem(key)?.includes('must-not-persist'),false);
  writeDraft(storage,key,initial,initial);assert.equal(storage.getItem(key),null);
});

test('save/discard clears only this draft and logout clears all editor drafts',()=>{
  const storage=new MemoryStorage(),one=draftKey('one','lesson'),two=draftKey('one','question');
  writeDraft(storage,one,initial,changed);writeDraft(storage,two,initial,changed);storage.setItem('lms_access','session');storage.setItem('lms_answers_submission','exam draft');
  removeDraft(storage,one);assert.equal(storage.getItem(one),null);assert.ok(storage.getItem(two));
  clearEditorDrafts(storage);assert.equal(storage.getItem(two),null);assert.equal(storage.getItem('lms_answers_submission'),'exam draft');assert.equal(storage.getItem('lms_access'),'session');
});
