import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildRevision} from '../src/release-info';
test('release health exposes only a bounded Git revision and supports the previous host',()=>{
 assert.equal(buildRevision({APP_BUILD_REVISION:'A'.repeat(40),RENDER_GIT_COMMIT:'b'.repeat(40)}),'a'.repeat(12));assert.equal(buildRevision({RENDER_GIT_COMMIT:'b'.repeat(40)}),'b'.repeat(12));assert.equal(buildRevision({}),null);
 for(const value of ['not-a-commit','https://secret.example','x'.repeat(40),'a'.repeat(65)])assert.equal(buildRevision({APP_BUILD_REVISION:value}),null);
});
