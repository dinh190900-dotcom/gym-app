const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const U='file://'+require('path').resolve(__dirname,'..','..','index.html');
let mode='ok';
await c.route('https://esm.sh/**',r=>r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`export default class A{constructor(o){window.__opts=o;this.beta={messages:{create:async req=>{window.__req=req;if(window.__mode==='401'){const e=new Error('invalid x-api-key');e.status=401;throw e}return {stop_reason:'end_turn',content:[{type:'text',text:'Đây: '+JSON.stringify({ten_bua:'Phở bò',mon:[{ten:'Phở bò',khau_phan:'1 tô',kcal:450,protein_g:25,carb_g:55,fat_g:14}],do_tin_cay:'cao',cau_hoi:[],goi_y:'ok'})}]}}}}}}`}));
await p.goto(U+'#remind');await p.waitForTimeout(800);
console.log('card visible',await p.isVisible('#aiCard'),'|',await p.textContent('#aiState'));
await p.fill('#aiKey','abc');await p.click('#aiSave');console.log('bad key msg:',await p.textContent('#aiSt'));
await p.fill('#aiKey','sk-ant-test123');await p.selectOption('#aiModel','claude-sonnet-5-6');await p.click('#aiSave');console.log(await p.textContent('#aiSt'),'|',await p.textContent('#aiState'));
await p.goto(U+'#food');await p.waitForTimeout(800);
await p.setInputFiles('#fFile',require('path').join(__dirname,'..','bench','meal1.png'));await p.waitForTimeout(500);console.log('go enabled',!(await p.$eval('#fGo',e=>e.disabled)));
await p.click('#fGo');await p.waitForSelector('#fSave',{timeout:8000}).catch(()=>{});
console.log('total',await p.textContent('#fTot').catch(()=>null));
const req=await p.evaluate(()=>({m:window.__req.model,betas:window.__req.betas,fb:window.__req.fallbacks,eff:window.__req.output_config,img:window.__req.messages[0].content[0].type+'/'+window.__req.messages[0].content[0].source.media_type+'/'+window.__req.messages[0].content[0].source.data.length,dab:window.__opts.dangerouslyAllowBrowser,key:window.__opts.apiKey}));console.log(req);
await p.evaluate(()=>window.__mode='401');await p.setInputFiles('#fFile',require('path').join(__dirname,'..','bench','meal1.png'));await p.waitForTimeout(400);await p.click('#fGo');await p.waitForTimeout(800);console.log('401:',await p.textContent('#fSt'));
const exp=await p.evaluate(()=>Object.keys(localStorage));console.log('ls keys',exp);
await p.goto(U+'#remind');await p.waitForTimeout(600);await p.click('#aiDel');console.log(await p.textContent('#aiState'));
console.log('errs',errs);await b.close()})()
