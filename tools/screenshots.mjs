import pw from '/workspace/work/dcd-b17/node_modules/playwright/index.js';
const { chromium } = pw;
import { startServer } from './tools/serve.mjs';
import fs from 'node:fs';
fs.mkdirSync('shots', { recursive: true });
const { server, url } = await startServer(process.cwd());
const browser = await chromium.launch({ args:['--no-sandbox','--enable-unsafe-swiftshader','--font-render-hinting=none'], env:{...process.env, LD_LIBRARY_PATH:'/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu:'+(process.env.LD_LIBRARY_PATH||'')}});
const ctx = await browser.newContext({viewport:{width:390,height:844}, deviceScaleFactor:2, hasTouch:true, isMobile:true, locale:'ja-JP', colorScheme:'dark'});
const page = await ctx.newPage();
page.on('pageerror', e=>console.log('ERR', e.message));
const shot = async (n) => { await page.waitForTimeout(180); await page.screenshot({path:'shots/'+n+'.png'}); };
await page.goto(url+'/index.html');
await page.waitForFunction(()=>window.__MR_READY__===true);
await page.waitForTimeout(900); await shot('01-open');
await page.click('#openStart'); await shot('02-home');
// start and drag a word
await page.click('#homeStart'); await page.waitForTimeout(300); await shot('03-game');
const hint = await page.evaluate(()=>window.__MR__.hint());
const centers = await page.evaluate(()=>Array.from(document.querySelectorAll('#board .tile')).map(t=>{const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}}));
const a=centers[hint[0]], b=centers[hint[1]];
await page.mouse.move(a.x,a.y); await page.mouse.down();
for(let k=1;k<=10;k++){await page.mouse.move(a.x+(b.x-a.x)*k/10, a.y+(b.y-a.y)*k/10); await page.waitForTimeout(16);}
await page.waitForTimeout(120); await page.screenshot({path:'shots/04-live.png'});
await page.mouse.up();
await page.waitForTimeout(430); await page.screenshot({path:'shots/05-popup.png'});
await page.waitForFunction(()=>window.__MR__.busy()===false,null,{timeout:15000});
await shot('06-after');
// book (free)
await page.evaluate(()=>window.__MR__.setScreen('book')); await shot('07-book-free');
await page.evaluate(()=>window.__MR__.grantPro()); await page.evaluate(()=>window.__MR__.setScreen('book')); await shot('08-book-pro');
await page.evaluate(()=>window.__MR__.setScreen('settings')); await shot('09-settings');
await page.evaluate(()=>window.__MR__.setScreen('home')); await page.click('#homeProBtn'); await shot('10-pro');
await page.click('#proClose'); await page.evaluate(()=>window.__MR__.setScreen('rules')); await shot('11-rules');
await page.evaluate(()=>window.__MR__.setScreen('home')); await page.evaluate(()=>window.__MR__.setUiLang('en')); await page.evaluate(()=>window.__MR__.setScreen('home')); await shot('12-home-en');
// english play board
await page.evaluate(()=>{window.__MR__.setUiLang('ja');});
await page.evaluate(()=>{const s=window.__MR__.settings(); });
await page.evaluate(()=>window.__MR__.setScreen('home'));
await page.click('#playLangSeg button[data-lang="en"]');
await page.click('#homeStart'); await page.waitForTimeout(300); await shot('13-game-en');
await browser.close(); server.close();
console.log('shots done');
