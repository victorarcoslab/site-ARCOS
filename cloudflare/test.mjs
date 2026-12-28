import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {default:worker}=await import('data:text/javascript;base64,'+readFileSync('public/_worker.js').toString('base64'))
const call=(path,method='GET')=>worker.fetch(new Request('https://site.invalid'+path,{method,headers:{Cookie:'test=1'}}),{ASSETS:{fetch(){return new Response('static')}}})
assert.equal(await (await call('/marcenaria/')).text(),'static')
assert.equal((await call('/cadernos/unknown')).status,404)
assert.equal((await call('/cadernos/test.pdf','POST')).status,405)
globalThis.fetch=async (url,o)=>{assert.equal(o.headers.Cookie,undefined);assert.equal(o.redirect,'manual');return new Response('%PDF-1.7',{headers:{'Content-Type':'application/pdf'}})}
const ok=await call('/cadernos/79bbfcd8f1a3.pdf')
assert.equal(ok.status,200)
assert.equal(await ok.text(),'%PDF-1.7')
globalThis.fetch=async()=>new Response('<html>',{headers:{'Content-Type':'text/html'}})
assert.equal((await call('/cadernos/79bbfcd8f1a3.pdf')).status,502)
console.log('PDF checks OK')