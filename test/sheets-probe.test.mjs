import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, verify} from 'node:crypto';
import worker, {probe} from '../probe/worker.mjs';

const pair = generateKeyPairSync('rsa', {modulusLength:2048});
const config = {spreadsheet:'fixture', client_email:'test@example.invalid',
  private_key:pair.privateKey.export({type:'pkcs8', format:'pem'})};
const rows = [['test_id','source','status','ack','scheduled_ack'],
  ['bridge-test-20261216','chatgpt_chat','CHAT_WRITE_OK','WAITING_FOR_WORKER','SCHEDULED_WRITE_OK']];
const done = [rows[0], rows[1].with(3,'WORKER_WRITE_OK')];

async function run(before, after, result, writes, failure) {
  let reads = 0, puts = 0;
  const status = await probe(config, async (url, options) => {
    assert.equal(options.redirect,'manual');
    if (url === 'https://oauth2.googleapis.com/token') {
      const [a,b,c] = options.body.get('assertion').split('.');
      assert.ok(verify('sha256',Buffer.from(a+'.'+b),pair.publicKey,Buffer.from(c,'base64url')));
      const claims = JSON.parse(Buffer.from(b,'base64url'));
      assert.equal(claims.aud,url);
      assert.equal(claims.iss,config.client_email);
      assert.equal(claims.scope,'https://www.googleapis.com/auth/spreadsheets');
      if(failure==='auth') return new Response(null,{status:400});
      return Response.json({access_token:'fixture'});
    }
    assert.equal(options.headers.Authorization,'Bearer fixture');
    const base = 'https://sheets.googleapis.com/v4/spreadsheets/fixture/values/Sheet1!';
    if(options.method==='PUT') {
      assert.equal(reads,1);
      assert.equal(url, base+'D2?valueInputOption=RAW');
      assert.deepEqual(JSON.parse(options.body),{values:[['WORKER_WRITE_OK']]});
      puts++;
      return new Response(null,{status:failure==='write'?403:200});
    }
    assert.equal(url,base+'A1:E2?valueRenderOption=FORMULA');
    if(failure==='read') return new Response(null,{status:403});
    return Response.json({values:reads++ ? after : before});
  });
  assert.equal(status,result);
  assert.equal(puts,writes);
}

test('probe verifies the full range and prevents replay',async()=>{
  await run(rows,done,'VERIFIED',1);
  await run(done,null,'ALREADY_ACKNOWLEDGED',0);
  await run(rows,rows,'VERIFY_FAILED',1);
  await run(rows,[done[0],done[1].with(4,'changed')],'VERIFY_FAILED',1);
});
test('probe refuses every unexpected cell',async()=>{
  for(let i=0;i<10;i++){
    const input=structuredClone(rows);
    input[Math.floor(i/5)][i%5]='=1';
    await run(input,null,'INPUT_MISMATCH',0);
  }
});
test('probe never reports success for upstream errors',async()=>{
  await run(rows,null,'AUTH_FAILED',0,'auth');
  await run(rows,null,'READ_403',0,'read');
  await run(rows,null,'WRITE_403',1,'write');
});
test('probe denies public and unconfigured requests',async()=>{
  for(const env of [{},{PROBE_CONFIG:JSON.stringify({secret:'test'})}]){
    const req=new Request('https://example.invalid/verify',{method:'POST'});
    assert.equal((await worker.fetch(req,env)).status,404);
  }
});
