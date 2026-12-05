import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pbkdf2Sync} from 'node:crypto';
import {random,digest,query} from '../server/common.mjs';
import {connect} from '../server/sqlite.mjs';
const mode=process.argv[2];
if(!['local','cloud'].includes(mode))throw Error('用法 node scripts/recovery.mjs local 或 cloud，从标准输入传入新密码。');
const pass=readFileSync(0,'utf8').replace(/\r?\n$/,'');
if(pass.length<12||pass.length>300)throw Error('密码需要 12–300 个字符。');
const root=fileURLToPath(new URL('../',import.meta.url)),dir=resolve(process.env.LEARNING_DATA||join(root,'.private'));
const salt=random(), verifier=await digest(pbkdf2Sync(pass,'learning-os/v1/'+salt,600000,32,'sha256').toString('hex')),signing=random();
const update='UPDATE admin SET salt=?,verifier=?,signing=? WHERE id=1';
if(mode==='local'){
 const file=join(dir,'learning.sqlite');
 if(!existsSync(file))throw Error('找不到本地数据库。');
 const db=connect(file);
 if(!db.prepare('SELECT id FROM admin').first())throw Error('请通过网页初始化管理员。');
 await db.batch([query(db,update,salt,verifier,signing),query(db,'DELETE FROM credentials'),query(db,'DELETE FROM limits')]);db.close();
 console.log('密码已更新，现有会话及令牌已撤销。');
}else{
 mkdirSync(dir,{recursive:true,mode:0o700});
 let index=0;
 const sql=update.replaceAll(/\?/g,()=>"'"+[salt,verifier,signing][index++]+"'");
 writeFileSync(join(dir,'password-recovery.sql'),sql+';\nDELETE FROM credentials;\nDELETE FROM limits;\n',{flag:'wx',mode:0o600});
 console.log('已生成 .private/password-recovery.sql。请在目标生产 D1 上执行，再安全删除此文件。');
}
