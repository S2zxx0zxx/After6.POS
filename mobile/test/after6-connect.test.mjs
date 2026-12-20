
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const source=readFileSync(new URL('../www/connect.js',import.meta.url),'utf8');
function formFixture(address){
 const fields=new Map(),requests=[],connects=[];
 function elem(){return {value:'',handlers:{},style:{},addEventListener(name,fn){this.handlers[name]=fn;},appendChild(){},focus(){}}}
 const field=id=>{if(!fields.has(id))fields.set(id,elem());return fields.get(id);};
 vm.runInNewContext(source,{
  document:{getElementById:field,createElement:elem},localStorage:{getItem:()=>null,setItem(){}},
  location:{search:'',replace(){}},URL,URLSearchParams,setTimeout,clearTimeout,
  window:{Capacitor:{isNativePlatform:()=>true,Plugins:{
   CapacitorHttp:{get:async({url})=>{requests.push(url);return {status:200,data:{isSetup:true}};}},
   ServerLink:{current:async()=>({}),connect:async options=>connects.push(options)}
  }}}
 });
 field('online').value=address;
 field('f').handlers.submit({preventDefault(){}});
 return {requests,connects,field};
}
test('the shared staff app opens a verified HTTPS server, never a second till',async()=>{
 const f=formFixture('pos.example.com');
 await new Promise(setImmediate);
 assert.deepEqual(f.requests,['https://pos.example.com/api/v1/auth/setup-status']);
 assert.equal(f.connects.length,1);
 assert.equal(f.connects[0].externalUrl,'https://pos.example.com');
 assert.equal(f.connects[0].localUrl,'');
});
test('local, plaintext and credential-bearing URLs are rejected before connecting',async()=>{
 for(const input of ['http://pos.example.com','https://localhost','https://192.168.0.2','https://user:pass@pos.example.com','https://pos.example.com/api']){
  const f=formFixture(input);
  await new Promise(setImmediate);
  assert.equal(f.requests.length,0,input);
  assert.equal(f.connects.length,0,input);
  assert.match(f.field('msg').textContent,/HTTPS/);
 }
});
