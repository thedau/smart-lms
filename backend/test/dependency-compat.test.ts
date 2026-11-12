import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,realpath,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {importClassesFromDirectories,importJsonsFromDirectories} from 'typeorm/util/DirectoryExportedClassesLoader';

test('patched glob preserves TypeORM class and JSON loading across nested Unicode paths',async()=>{
 const temp=await realpath(tmpdir()),root=await mkdtemp(join(temp,'lms-glob-'));
 try{
  await mkdir(join(root,'bài học','nested'),{recursive:true});
  await writeFile(join(root,'bài học','nested','migration.cjs'),'module.exports={Migration:class CompatibilityMigration{}};');
  await writeFile(join(root,'bài học','nested','ignored.d.ts'),'export declare class NeverLoaded {}');
  await writeFile(join(root,'bài học','schema.json'),JSON.stringify({tableName:'compatibility',columns:{id:{type:'uuid'}}}));
  const pattern=join(root,'**','*.{cjs,ts}').replaceAll('\\','/');
  const classes=await importClassesFromDirectories({log:()=>{}} as any,[pattern]);
  assert.deepEqual(classes.map(value=>value.name),['CompatibilityMigration']);
  const schemas=importJsonsFromDirectories([join(root,'**','*.json').replaceAll('\\','/')]);
  assert.equal(schemas.length,1);assert.equal(schemas[0].tableName,'compatibility');
  assert.deepEqual(await importClassesFromDirectories({log:()=>{}} as any,[join(root,'missing','*.cjs').replaceAll('\\','/')]),[]);
 }finally{
  const target=await realpath(root);assert.ok(target.startsWith(join(temp,'lms-glob-')));await rm(target,{recursive:true,force:true});
 }
});
