const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const media={id:'abcd',title:'Example photo',mime:'image/png',url:'/api/media/abcd',ready:true,published:true};
 const network={id:'n',name:'Example network',preview_media_id:media.id};
 const person={id:'p',name:'Example person',kind:'public-role',published:true,preview_media_id:media.id};
 const pin={id:'m',name:'Example marker',description:'Public square event',latitude:38,longitude:-81,preview_media_id:media.id};
 const links=[{source_kind:'network',source_id:'n',target_kind:'folder',target_id:'p'},{source_kind:'folder',source_id:'p',target_kind:'media',target_id:'abcd'}];
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/media/abcd')return route.fulfill({path:'public/gba-logo.webp',contentType:'image/webp'});
  await route.fulfill({json:({'/api/session':{signedIn:false,online:true},'/api/reports':{reports:[],folders:[person],networks:[network],announcements:[],networkLinks:links,folderLinks:[]},'/api/gallery':{items:[media]},'/api/map-pins':{pins:[pin]}})[path]||{ok:true}});
 });
 await page.goto('http://localhost:3427/');
 await page.locator('.boot-enter').click();
 await page.locator('.dashboard').getByRole('button',{name:'Directory'}).click();
 await page.locator('.directory-group').first().waitFor();
 assert.deepEqual(await page.locator('.directory-group h2').allTextContents(),['Networks','People','Photos','Markers']);
 assert.equal(await page.locator('.directory-group img').count(),4);
 await page.locator('.directory-group').first().getByRole('button',{name:/Example network/}).click();
 const graph=page.locator('svg[aria-label="Network relationship graph"]');
 await graph.waitFor();
 const before=(await graph.getAttribute('viewBox')).split(' ').slice(2);
 await graph.getByRole('button',{name:'Example network'}).click();
 await graph.getByRole('button',{name:'Example person'}).waitFor();
 await graph.getByRole('button',{name:'Example person'}).click();
 await graph.getByRole('button',{name:'Example photo'}).waitFor();
 assert.deepEqual((await graph.getAttribute('viewBox')).split(' ').slice(2),before);
 assert.equal(await graph.getByRole('button',{name:'Example photo'}).locator('image').count(),1);
 assert.equal(await graph.getByRole('button',{name:'Example photo'}).locator('text').count(),0);
 await page.getByRole('button',{name:'Zoom in'}).click();
 assert.ok(Number((await graph.getAttribute('viewBox')).split(' ')[2])<Number(before[0]));
 assert.match(await page.locator('footer').innerText(),/GBA © 2027/);
 console.log('PASS grouped directory, previews, media-only graph nodes, fixed camera scale, zoom, copyright');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
