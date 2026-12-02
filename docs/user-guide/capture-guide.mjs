// Production illustrations only; no form is submitted.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(here, '../../package.json'))('playwright');
const base = 'https://meridius.vasiliy-garro.workers.dev';
const output = process.env.GUIDE_ASSETS || join(here, 'assets-current');
if (!process.env.CHROME_FOR_TESTING || !process.env.PRODUCTION_SESSION_FILE) throw Error('Set CHROME_FOR_TESTING and PRODUCTION_SESSION_FILE per deploy/README.md');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_FOR_TESTING, headless: true });
const ctx = await browser.newContext({viewport:{width:1200,height:950},deviceScaleFactor:2,locale:'ru-RU',colorScheme:'light'});
await ctx.addCookies([{name:'NEXT_LOCALE',value:'ru',domain:new URL(base).hostname,path:'/'}]);
await ctx.route('**/*', r => ['GET','HEAD'].includes(r.request().method()) ? r.continue() : r.abort());
const p = await ctx.newPage(); p.setDefaultTimeout(8000);
const captured=[];
async function go(path) { await p.goto(new URL(path,base).href); await p.waitForLoadState('networkidle'); }
async function shot(name,l) { await l.screenshot({path:join(output,name+'.png')}); captured.push(name); console.log(name); }
async function clip(name,box) { await p.screenshot({path:join(output,name+'.png'),clip:box}); captured.push(name); console.log(name); }
try {
 await go('/admin/login'); await shot('login',p.locator('main > div'));
 await ctx.addCookies([{name:'meridius_admin',value:(await readFile(process.env.PRODUCTION_SESSION_FILE,'utf8')).trim(),domain:new URL(base).hostname,path:'/',httpOnly:true,secure:true}]);
 await p.setViewportSize({width:980,height:1000}); await go('/admin/partners');
 await shot('partner',p.getByTestId('partner-create')); await shot('hq',p.getByTestId('hq-create'));
 await p.setViewportSize({width:1200,height:950}); await go('/admin/checklists');
 if(await p.getByTestId('checklist-row').count()!==9) throw Error('Review checklist inventory');
 const first=await p.getByTestId('checklist-row').first().boundingBox(); await clip('checklists',{x:first.x,y:first.y,width:first.width,height:first.height});
 await go('/admin/catalog');
 if(await p.getByTestId('country-item').filter({hasText:'Demoland'}).count()) throw Error('Demo country remains');
 await go(await p.getByTestId('country-item').filter({hasText:'Cyprus'}).getAttribute('href'));
 const countryUrl=p.url(); await clip('stores',{x:470,y:170,width:700,height:290});
 await go(await p.locator('main a[href*="create=store"]').getAttribute('href'));
 await p.locator('#new-store-timezone').selectOption('Asia/Nicosia');
 await shot('store',p.locator('#new-store-name').locator('xpath=ancestor::form'));
 await go(countryUrl); await go(await p.locator('main a[href*="create=station"]').getAttribute('href'));
 await shot('station-create',p.locator('#new-station-name').locator('xpath=ancestor::form'));
 await go('/admin/checklists/new'); await shot('new',p.locator('main form').first());
 await go('/admin/templates');
 const template=p.getByTestId('template-card').filter({has:p.getByRole('heading',{name:'Касса и зал',exact:true})});
 await shot('templates',template); await go(await template.getByTestId('template-take-to-stations').getAttribute('href'));
 await shot('rollout',p.getByTestId('rollout-form'));
 await go(await p.getByTestId('station-link').first().getAttribute('href'));
 await p.locator('#attach-checklist').selectOption('903124d2-d720-4d70-b3e6-5e8d97ffb359');
 await shot('attach',p.getByTestId('station-checklist-card'));
 await shot('tablet',p.getByTestId('station-tablet-card'));
 await go(await p.getByTestId('print-sticker').getAttribute('href'));
 await shot('print',p.locator('main header').first());
 await go('/admin/checklists/903124d2-d720-4d70-b3e6-5e8d97ffb359');
 const editor=p.getByTestId('editor-screen'); await shot('publish',editor.locator('header').first());
 await shot('schedule',p.locator('#checklist-title').locator('xpath=ancestor::div[contains(@class,"bg-surface")][1]'));
 const item=p.getByTestId('editor-item').first(); await item.locator('summary').click();
 await shot('item',item); const sectionBox=await p.getByTestId('editor-section').first().boundingBox(); const row2=await p.getByTestId('editor-item').nth(1).boundingBox(); await clip('section',{x:sectionBox.x,y:sectionBox.y,width:sectionBox.width,height:row2.y+row2.height-sectionBox.y});
 await go('/admin/checklists/903124d2-d720-4d70-b3e6-5e8d97ffb359/preview');
 await shot('preview',p.getByTestId('preview-screen'));
 await go('/admin/feed?country=aa5890ca-49b4-4ea0-aebb-a3d650475701'); const statsbox=await p.locator('main').boundingBox(); await clip('stats',{x:statsbox.x,y:0,width:statsbox.width,height:480});
 await go('/admin/feed/stores/6427c801-5f3a-4dab-b4f7-e5d22871040a'); await shot('store-stats',p.getByTestId('store-feed'));
 await ctx.clearCookies(); await ctx.addCookies([{name:'NEXT_LOCALE',value:'ru',domain:new URL(base).hostname,path:'/'}]);
 await p.setViewportSize({width:1024,height:768}); await go('/pair'); await shot('pair',p.locator('main > div'));
 await go('/station'); await shot('unpaired',p.locator('main > div'));
 await writeFile(join(output,'capture-production.json'),JSON.stringify({capturedAt:new Date().toISOString(),origin:base,readOnly:true,captured},null,2));
 console.log('Captured '+captured.length+' production illustrations; writes blocked.');
} finally { await browser.close(); }
