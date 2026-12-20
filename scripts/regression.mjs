import { cp, mkdir, symlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = '.test-work/regression';
await mkdir(root, {recursive:true});
await cp('dist/web', root, {recursive:true});
await cp('template', root+'/template', {recursive:true});
await cp('worker', root+'/worker', {recursive:true});
await cp('tests', root+'/tests', {recursive:true,filter:path=>!path.includes('node_modules')});
await symlink(resolve(process.env.SQUARES_TEST_DEPENDENCIES || 'tests/node_modules'), root+'/tests/node_modules', 'dir')
  .catch(error => { if (error.code !== 'EEXIST') throw error; });
const result = spawnSync('npm',['test','--prefix',root+'/tests'],{stdio:'inherit'});
process.exitCode = result.status ?? 1;
