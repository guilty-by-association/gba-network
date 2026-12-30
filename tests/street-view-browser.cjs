const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.route('**/api/**',async route=>route.fulfill({json:({'/api/session':{signedIn:false},'/api/reports':{reports:[],folders:[],networks:[],announcements:[]},'/api/map-pins':{pins:[]},'/api/gallery':{items:[]}})[new URL(route.request().url()).pathname]||{ok:true}}));
  await page.route('https://tile.openstreetmap.org/**',r=>r.abort());
  await page.route('https://www.google.com/maps/embed/v1/streetview?**',r=>r.fulfill({contentType:'text/html',body:'<h1>Mock panorama</h1>'}));
  await page.goto('http://127.0.0.1:3427/');
  await page.locator('.boot-enter').click();
  await page.getByRole('button',{name:'Map',exact:true}).first().click();
  await page.getByRole('button',{name:'Zoom in'}).waitFor();
  await page.getByRole('button',{name:'Street View',exact:true}).click();
  assert.equal(await page.locator('iframe').count(),0);
  await page.locator('.leaflet-host').click({position:{x:480,y:230}});
  await page.getByRole('button',{name:'View map center'}).waitFor();
  await page.getByRole('button',{name:'View map center'}).click();
  const frame=page.getByTitle('Google Street View panorama');
  await frame.waitFor();
  const url=new URL(await frame.getAttribute('src'));
  assert.equal(url.pathname,'/maps/embed/v1/streetview');
  assert.equal(url.searchParams.get('source'),'outdoor');
  await page.frameLocator('iframe[title="Google Street View panorama"]').getByText('Mock panorama').waitFor();
  await page.getByRole('button',{name:'Choose another location ×'}).click();
  assert.equal(await frame.count(),0);
  await page.getByRole('button',{name:'View map center'}).waitFor();
  await page.getByRole('button',{name:'Satellite',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Satellite',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'Reset View'}).click();
  assert.equal(await frame.count(),0);
  console.log('PASS: street selection, embed, return to same map view, satellite and reset');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
