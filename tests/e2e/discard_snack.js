const L=require('./lib.js');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const mock={json:{ten_bua:'Bánh quy',mon:[{ten:'Bánh quy bơ',khau_phan:'2 cái',kcal:100,protein_g:1,carb_g:12,fat_g:5}],do_tin_cay:'cao',cau_hoi:[],goi_y:''}};
const p=await L.mk(b,{ls:L.prof()});await L.open(p,'#food');
const ev=f=>p.evaluate(f);
await p.setInputFiles('#fFile',{name:'a.png',mimeType:'image/png',buffer:L.PNG});await p.waitForTimeout(400);
console.log('clear visible',await p.isVisible('#fClear'));
await p.click('#fClear');await p.waitForTimeout(150);
console.log('after clear: prev hidden',await p.isHidden('#fPrev'),'go disabled',await p.$eval('#fGo',e=>e.disabled),'st',await p.textContent('#fSt'),'toast',await p.textContent('#toast'));
await p.click('#toast [data-test=undo]');await p.waitForTimeout(200);console.log('undo: prev visible',await p.isVisible('#fPrev'));
// snack quick add
await p.click('summary:has-text("Thêm nhanh")');await p.selectOption('#qFood','v_banh_quy');await p.selectOption('#qMul','2');console.log('qInfo',await p.textContent('#qInfo'));
await p.click('#qAdd');await p.waitForTimeout(300);console.log('meals',await ev(()=>[...document.querySelectorAll('[data-test=meal]')].map(m=>m.innerText.replace(/\s+/g,' ').slice(0,80))));
console.log('errs',p.__errs);await b.close()})()
