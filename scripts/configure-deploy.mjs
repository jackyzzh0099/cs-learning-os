import {readFileSync,writeFileSync} from 'node:fs';
const id=process.env.DATABASE_ID;if(!/^[0-9a-f-]{36}$/i.test(id||''))throw Error('请设置 D1 database_id。');
const cfg=JSON.parse(readFileSync('wrangler.jsonc','utf8'));cfg.d1_databases[0].database_id=id;writeFileSync('.wrangler-deploy.jsonc',JSON.stringify(cfg,null,2));
