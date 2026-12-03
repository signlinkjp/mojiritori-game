import pw from '/workspace/work/dcd-b17/node_modules/playwright/index.js';
const { chromium } = pw;
import { startServer } from './tools/serve.mjs';
const { server, url } = await startServer(process.cwd());
const browser = await chromium.launch({ args:['--no-sandbox','--enable-unsafe-swiftshader'], env:{...process.env, LD_LIBRARY_PATH:'/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu:'+(process.env.LD_LIBRARY_PATH||'')}});
async function make(w,h,name,fn){
  const ctx = await browser.newContext({viewport:{width:w,height:h}, deviceScaleFactor:2, hasTouch:true, isMobile:true, locale:'ja-JP', colorScheme:'dark'});
  const page = await ctx.newPage();
  await page.goto(url+'/index.html');
  await page.waitForFunction(()=>window.__MR_READY__===true);
  if (fn) await fn(page);
  await page.waitForTimeout(250);
  await page.screenshot({path:'shots/'+name+'.png'});
  await ctx.close();
}
await make(320,568,'20-open-small');
await make(390,844,'21-result', async (page)=>{
  await page.click('#openStart'); await page.click('#homeStart'); await page.waitForTimeout(200);
  const h = await page.evaluate(()=>window.__MR__.hint());
  await page.evaluate((p)=>window.__MR__.resolveNow(p), h);
  await page.evaluate(()=>window.__MR__.end());
});
await make(390,844,'22-book-free', async (page)=>{
  await page.evaluate(()=>window.__MR__.setScreen('book'));
});
await make(390,844,'23-rules', async (page)=>{
  await page.evaluate(()=>window.__MR__.setScreen('rules'));
});
await make(390,844,'24-game-xlarge', async (page)=>{
  await page.evaluate(()=>window.__MR__.setSize('xlarge'));
  await page.click('#openStart'); await page.click('#homeStart'); await page.waitForTimeout(200);
});
await browser.close(); server.close();
console.log('extra shots');
