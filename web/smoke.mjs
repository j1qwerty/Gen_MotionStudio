import { chromium } from 'playwright-core';
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1}); const page=await context.newPage();
page.setDefaultTimeout(5000); page.setDefaultNavigationTimeout(5000); const errors=[],apiFailures=[]; page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=400)apiFailures.push({status:r.status(),url:r.url()})});
const baseUrl=process.env.MOTIONSTUDIO_SMOKE_URL||'http://127.0.0.1:8877';
await page.goto(baseUrl,{waitUntil:'domcontentloaded'});await page.locator('.sceneRow').first().waitFor();
await page.locator('.modeTabs').getByRole('button',{name:'Studio',exact:true}).click();
await page.getByRole('button',{name:'Skip',exact:true}).click(); await page.getByRole('button',{name:'Go to First light'}).click();
await page.getByRole('button',{name:/^Layers/}).click(); await page.locator('.inspector .layerRow').filter({hasText:'Wild geese'}).locator('button').first().click(); await page.getByRole('button',{name:'Scene',exact:true}).click();
await page.getByRole('button',{name:'Scenes',exact:true}).click(); await page.screenshot({path:'../data/preview.png'});
const editor=(await page.locator('body').innerText()).slice(0,300);
await page.getByRole('button',{name:/Play/}).click(); await page.waitForTimeout(300);const playing=await page.locator('.play').getAttribute('aria-label');await page.getByRole('button',{name:/Pause/}).click();
await page.getByRole('button',{name:'Go to Blue hour'}).click();const scene2=await page.locator('.sceneRow.selected').innerText();
await page.getByRole('button',{name:'Styles',exact:true}).click();const styles=(await page.locator('.side').innerText()).slice(0,280);
await page.getByRole('button',{name:'Open project library'}).click();const library=(await page.locator('.modal').innerText()).slice(0,350);await page.locator('.modal button[aria-label="Close"]').last().click();
await page.getByRole('button',{name:'AI Assist',exact:true}).click();await page.getByLabel('Instructions').fill('Add one short subtitle to the selected scene.');await page.locator('.workspace button').filter({hasText:'Generate prompt'}).click();await page.locator('textarea[aria-label="Portable prompt"]').waitFor();const prompt=await page.locator('textarea[aria-label="Portable prompt"]').inputValue();await page.locator('.modal button[aria-label="Close"]').last().click();
await page.locator('.modeTabs').getByRole('button',{name:'Code',exact:true}).click();await page.locator('.codePreview .frame').waitFor();const codePreviewVisible=await page.locator('.codePreview .frame').isVisible();const codeMenus=[];for(const name of ['Scenes','Media','Text','Styles','Characters','Motion','Audio','Library']){await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();const opened=name==='Library'?await page.locator('.side .libraryBrowser').count()>0:(await page.locator('.side').innerText()).includes(name);codeMenus.push({name,opened});}
await page.getByRole('navigation').getByRole('button',{name:'Code',exact:true}).click();await page.getByRole('button',{name:'Data',exact:true}).click();const cm=page.locator('.cm-content');const original=await cm.innerText();await cm.click();await page.keyboard.press('Control+A');await page.keyboard.type('{"name":"Test preview"}');await page.getByRole('button',{name:/Validate & preview/}).click();await page.getByText(/1 change ready to review/).waitFor();const preview=(await page.locator('.modal').innerText()).includes('Test preview');await page.locator('.modal:has(.workspace) button').filter({hasText:'Reset'}).click();await page.waitForFunction(()=>{const e=document.querySelector('.modal .workspace .cm-content');return e&&!e.innerText.includes('Test preview')});const restored=await cm.innerText();await page.locator('.modal button[aria-label="Close"]').last().click();
await page.getByRole('navigation').getByRole('button',{name:'Scenes',exact:true}).click();await page.getByRole('button',{name:'Go to First light'}).click();await page.getByRole('button',{name:'Export'}).click();const exportText=await page.locator('.modal').innerText();await page.locator('.modal button[aria-label="Close"]').last().click();
await page.getByRole('navigation').getByRole('button',{name:'Scenes',exact:true}).click();await page.getByRole('button',{name:'Go to First light'}).click();await page.screenshot({path:'../data/preview.png'});
await page.setViewportSize({width:1280,height:720});await page.screenshot({path:'../data/small.png'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'../data/mobile.png'});
await page.setViewportSize({width:1440,height:900});await page.locator('.saveState').click();await page.waitForTimeout(400);const saveError=await page.locator('.saveError').count();if(saveError||apiFailures.length)throw new Error(JSON.stringify({saveError,apiFailures}));
console.log(JSON.stringify({editor,playing,scene2,styles,library,promptGenerated:prompt.length>0,promptText:prompt.slice(0,400),codePreviewVisible,codeMenus,patchPreview:preview,codeRestored:!restored.includes('Test preview'),exportReady:exportText.includes('FFmpeg ready'),saveError,apiFailures,errors},null,2));await browser.close();







