import assert from 'node:assert/strict';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {gzipSync,constants} from 'node:zlib';
import {minifyWithTerser,optimizeOptionalBrowser,precompressBrowserAsset} from '../../../scripts/optimize-optional-browser.mjs';
import {optionalBrowserCss} from '../../../scripts/optional-browser-css.mjs';
import {buildViewerBundles, buildFullWithViewer} from './viewer-bundles.mjs';
import {verifyBookmarkBrowser} from './bookmark-browser.mjs';
import {verifyHistoryBrowser} from './history-browser.mjs';
import {verifyViewerBrowser} from './viewer-browser.mjs';
const timeline=resolve(import.meta.dirname,'../../..');
const nobita=process.env.NOBITA_DIR || resolve(import.meta.dirname, "../../../../Nobita");
const {chromium}=createRequire(timeline+'/package.json')('@playwright/test');
const {build}=createRequire(nobita+'/packages/element/package.json')('esbuild');
const temp=await mkdtemp(join(tmpdir(),'timeline-adapter-'));
const run=(cmd,args,cwd)=>execFileSync(cmd,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim().split('\n').at(-1);
let browser, browserServer;
try {
 const sha=run('git',['rev-parse','HEAD'],nobita);
 if(sha!=='16144ca9e263e33d7da4dfcba2f4f19634b167ae') throw Error('Unexpected Nobita checkout');
 if(run('git',['status','--porcelain','--untracked-files=all','--','packages/core','packages/element'],nobita)) throw Error('Nobita core/element source must be clean');
 for(const p of ['core','element']) run('pnpm',['--filter',`@nobita-editor/${p}`,'build'],nobita);
 const nc=run('pnpm',['pack','--pack-destination',temp],nobita+'/packages/core');
 const ne=run('pnpm',['pack','--pack-destination',temp],nobita+'/packages/element');
 const tc=run('pnpm',['pack','--pack-destination',temp],timeline+'/packages/core');
 const te=run('pnpm',['pack','--pack-destination',temp],timeline+'/packages/element');
 const adapter=run('pnpm',['pack','--pack-destination',temp],timeline+'/adapters/nobita');
 const version = createRequire(timeline+'/package.json')('./package.json').version;
 for (const [file, name] of [[tc, 'core'], [te, 'element'], [adapter, 'nobita-adapter']]) {
   const manifest = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json'], {encoding:'utf8'}));
   assert.equal(manifest.name, `@timemachinekit/${name}`);
   assert.equal(manifest.version, version);
   for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
     assert.doesNotMatch(JSON.stringify(manifest[field] ?? {}), /@timelinekit\//, `${name} ${field}`);
   }
   if (name === 'element') assert.equal(manifest.dependencies['@timemachinekit/core'], version);
   if (name === 'nobita-adapter') assert.deepEqual(manifest.peerDependencies, {
     '@timemachinekit/core': version,
     '@nobita-editor/core': '0.2.0',
     '@nobita-editor/element': '0.2.0',
   });
 }
 await writeFile(join(temp,'package.json'),JSON.stringify({name:'adapter-consumer',private:true,type:'module',dependencies:{'@nobita-editor/core':`file:${nc}`,'@nobita-editor/element':`file:${ne}`,'@timemachinekit/core':`file:${tc}`,'@timemachinekit/element':`file:${te}`,'@timemachinekit/nobita-adapter':`file:${adapter}`},pnpm:{overrides:{'@nobita-editor/core':`file:${nc}`,'@timemachinekit/core':`file:${tc}`}}}));
 run('pnpm',['install','--offline','--ignore-scripts'],temp);
 const m3Output=execFileSync(process.execPath,[timeline+'/adapters/nobita/test/m3-browser.mjs'],{cwd:timeline,encoding:'utf8',env:{...process.env,TIMELINE_M3_ENTRY:join(temp,'node_modules/@timemachinekit/nobita-adapter/dist/m3.js')},stdio:['ignore','pipe','pipe']});
 if(!m3Output.includes('lateSubmissionDiscarded')) throw Error('packed M3 browser suite did not finish');
 const m4Output=execFileSync(process.execPath,[timeline+'/adapters/nobita/test/m4-browser.mjs'],{cwd:timeline,encoding:'utf8',env:{...process.env,TIMELINE_M4_ENTRY:join(temp,'node_modules/@timemachinekit/nobita-adapter/dist/edits.js')},stdio:['ignore','pipe','pipe']});
 if(!m4Output.includes('peerDeletePurged')) throw Error('packed M4 browser suite did not finish');
 const m5Output=execFileSync(process.execPath,[timeline+'/adapters/nobita/test/m5-browser.mjs'],{cwd:timeline,encoding:'utf8',env:{...process.env,TIMELINE_M5_ENTRY:join(temp,'node_modules/@timemachinekit/nobita-adapter/dist/sync.js')},stdio:['ignore','pipe','pipe']});
 if(!m5Output.includes('gapPurgedBeforeReload')) throw Error('packed M5 browser suite did not finish');
 const m6Output=execFileSync(process.execPath,[timeline+'/adapters/nobita/test/m6-browser.mjs'],{cwd:timeline,encoding:'utf8',env:{...process.env,TIMELINE_M6_ENTRY:join(temp,'node_modules/@timemachinekit/nobita-adapter/dist/search.js')},stdio:['ignore','pipe','pipe']});
 if(!m6Output.includes('lateTimeoutDiscarded')) throw Error('packed M6 browser suite did not finish');
 const m7Output=execFileSync(process.execPath,[timeline+'/adapters/nobita/test/m7-browser.mjs'],{cwd:timeline,encoding:'utf8',env:{...process.env,TIMELINE_M7_ENTRY:join(temp,'node_modules/@timemachinekit/nobita-adapter/dist/conversation.js')},stdio:['ignore','pipe','pipe']});
 if(!m7Output.includes('reactionRecoverySameId')) throw Error('packed M7 browser suite did not finish');
 await writeFile(join(temp,'entry.js'),`import * as api from '@timemachinekit/nobita-adapter'; globalThis.api=api;`);
 await writeFile(join(temp,'plain.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; globalThis.timeline=createTimeline;`);
 await writeFile(join(temp,'plus.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; import * as adapter from '@timemachinekit/nobita-adapter'; globalThis.timeline=createTimeline; globalThis.adapter=adapter;`);
 await writeFile(join(temp,'plus-m3.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; import * as adapter from '@timemachinekit/nobita-adapter/attachments'; globalThis.timeline=createTimeline; globalThis.adapter=adapter;`);
 await writeFile(join(temp,'plus-m4.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; import * as adapter from '@timemachinekit/nobita-adapter/edits'; globalThis.timeline=createTimeline; globalThis.adapter=adapter;`);
 await writeFile(join(temp,'plus-m5.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; import * as adapter from '@timemachinekit/nobita-adapter/sync'; globalThis.timeline=createTimeline; globalThis.adapter=adapter;`);
 await writeFile(join(temp,'plus-m6.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; import * as adapter from '@timemachinekit/nobita-adapter/search'; globalThis.timeline=createTimeline; globalThis.adapter=adapter;`);
 await writeFile(join(temp,'plus-combined.js'),`import {createTimeline} from ${JSON.stringify(timeline+'/packages/element/dist/index.js')}; import * as a from '@timemachinekit/nobita-adapter'; import * as b from '@timemachinekit/nobita-adapter/attachments'; import * as c from '@timemachinekit/nobita-adapter/edits'; import * as d from '@timemachinekit/nobita-adapter/sync'; import * as e from '@timemachinekit/nobita-adapter/search'; import * as f from '@timemachinekit/nobita-adapter/conversation'; globalThis.timeline=createTimeline; globalThis.optional={a,b,c,d,e,f};`);
 await writeFile(join(temp,'installed-plain.js'),`import {createTimeline} from '@timemachinekit/element'; globalThis.timeline=createTimeline;`);
 await writeFile(join(temp,'installed-combined.js'),`import {createTimeline} from '@timemachinekit/element'; import * as a from '@timemachinekit/nobita-adapter'; import * as b from '@timemachinekit/nobita-adapter/attachments'; import * as c from '@timemachinekit/nobita-adapter/edits'; import * as d from '@timemachinekit/nobita-adapter/sync'; import * as e from '@timemachinekit/nobita-adapter/search'; import * as f from '@timemachinekit/nobita-adapter/conversation'; globalThis.timeline=createTimeline; globalThis.optional={a,b,c,d,e,f};`);
 await writeFile(join(temp,'installed-full.js'),`import {createTimeline} from '@timemachinekit/element'; import * as a from '@timemachinekit/nobita-adapter'; import * as b from '@timemachinekit/nobita-adapter/attachments'; import * as c from '@timemachinekit/nobita-adapter/edits'; import * as d from '@timemachinekit/nobita-adapter/sync'; import * as e from '@timemachinekit/nobita-adapter/search'; import * as f from '@timemachinekit/nobita-adapter/conversation'; import * as g from ${JSON.stringify(timeline+'/examples/host/src/rich-http-client.ts')}; import * as h from ${JSON.stringify(timeline+'/examples/host/src/attachments-http-client.ts')}; import * as i from ${JSON.stringify(timeline+'/examples/host/src/edits-http-client.ts')}; import * as j from ${JSON.stringify(timeline+'/examples/host/src/sync-http-client.ts')}; import * as k from ${JSON.stringify(timeline+'/examples/host/src/conversation-http-client.ts')}; globalThis.timeline=createTimeline; globalThis.optional={a,b,c,d,e,f,g,h,i,j,k};`);
 const packedCore={name:'packed-core',setup(build){build.onResolve({filter:/packages\/core\/src\//},args=>{const match=args.path.match(/packages\/core\/src\/(.*)$/);return match ? {path:realpathSync(join(temp,'node_modules/@timemachinekit/core/dist',match[1]))} : null;});}};
 const sizes = {}, optimized = {}, terserOnly = {};
 const brotli={}, gzipBest={};
 function measureSidecars(name,output){
  const encoded=precompressBrowserAsset(output);
  brotli[name]=encoded.br.length;
  gzipBest[name]=encoded.gzip.length;
  return encoded;
 }
 let optimizedFull;
 for (const mode of ['installed-plain','installed-combined','installed-full','plain','plus','plus-m3','plus-m4','plus-m5','plus-m6','plus-combined']) {
  const built = await build({
   entryPoints:[join(temp,mode+'.js')], bundle:true, format:'esm', platform:'browser',
   minify:true, write:false, logLevel:'silent',
   metafile:mode==='installed-full'||mode==='installed-plain',
   plugins:mode==='installed-full'?[packedCore]:[],
  });
  if (mode === 'installed-plain') {
   const forbidden=/(?:^|\/)@nobita(?:-editor)?(?:\/(?:core|element)(?:\/|$)|\+(?:core|element)@)|(?:^|\/)@timemachinekit(?:\/nobita-adapter(?:\/|$)|\+nobita-adapter@)/;
   const inputs=Object.keys(built.metafile.inputs);
   const leaks=inputs.filter(path=>[path,realpathSync(resolve(path))].some(value=>forbidden.test(value.replace(/\\/g,'/'))));
   if(inputs.some(path=>/\/(?:controller\/)?history\.js$/.test(path))) throw Error('Plain bundle includes history extensions');
   if(leaks.length) throw Error(`Plain bundle includes Nobita dependencies: ${leaks.join(', ')}`);
  }
  if (mode === 'installed-full') {
   const inputs=Object.entries(Object.values(built.metafile.outputs)[0].inputs);
   const coreInputs=inputs.filter(([path])=>path.includes('@timemachinekit/core/dist/'));
   const canonical=coreInputs.map(([path])=>realpathSync(resolve(path)));
   if(!canonical.some(path=>path.endsWith('/v2/conversation/index.js')) || new Set(canonical).size!==canonical.length) throw Error('Full composition must use each physical core module once');
   if(process.env.TIMELINE_SIZE_DETAILS) console.log('sizeInputs',JSON.stringify(inputs.map(([path,x])=>({path,bytes:x.bytesInOutput})).sort((a,b)=>b.bytes-a.bytes).slice(0,35)));
  }
  sizes[mode]=gzipSync(built.outputFiles[0].contents,{level:constants.Z_DEFAULT_COMPRESSION}).length;
  if (mode === 'installed-plain' || mode === 'installed-full') {
   terserOnly[mode] = gzipSync(await minifyWithTerser(built.outputFiles[0].text)).length;
   const cssBuild = await build({
    entryPoints:[join(temp,mode+'.js')], bundle:true, format:'esm', platform:'browser',
    minify:true, write:false, plugins:[packedCore, optionalBrowserCss],
   });
   const output=await optimizeOptionalBrowser(cssBuild.outputFiles[0].text);
   optimized[mode]=gzipSync(Buffer.from(output),{level:constants.Z_DEFAULT_COMPRESSION}).length;
   measureSidecars(mode,output);
   if(mode==='installed-full') optimizedFull=output;
  }
 }
 const optimizedDelta=optimized['installed-full']-optimized['installed-plain'];
 if(optimizedDelta>163840) throw Error(`Optimized optional browser delta ${optimizedDelta} exceeds 163840 bytes`);
 const withViewer=await buildFullWithViewer(build,temp,packedCore);
 const allBytes=gzipSync(withViewer).length;
 const allDelta=allBytes-optimized['installed-plain'];
 if(allDelta>163840) throw Error(`Optional browser delta including viewer ${allDelta} exceeds 163840 bytes`);
 const linked=await buildFullWithViewer(build,temp,packedCore,join(timeline,'examples/host/src/entry-links.ts'));
 const linkedBytes=gzipSync(linked).length;
 const linkedDelta=linkedBytes-optimized['installed-plain'];
 if(linkedDelta>163840) throw Error(`Optional browser delta including host links ${linkedDelta} exceeds 163840 bytes`);
 const configurations = {};
 let bookmarkGzip;
 for (const mode of ['off', 'navigation', 'bookmark']) {
   const output = await buildFullWithViewer(build,temp,packedCore,join(timeline,'examples/host/src/entry-links.ts'),true,mode);
   const compressed = gzipSync(output);
   const bytes = compressed.length;
   if (mode === 'bookmark') bookmarkGzip = compressed;
   const delta = bytes - optimized['installed-plain'];
   configurations[mode] = { bytes, delta, br: precompressBrowserAsset(output).br.length };
   if (bytes > 196608 || delta > 163840) throw Error(mode + ' budget exceeded: ' + bytes + ' / ' + delta);
 }
 const historyBytes = configurations.off.bytes;
 const historyDelta=historyBytes-optimized['installed-plain'];
 if(Math.max(historyBytes,linkedBytes)>196608 || historyDelta>163840) throw Error(`History budget exceeded: ${historyBytes} / ${historyDelta}`);
 const bookmarkBrowser=await verifyBookmarkBrowser(build,temp);
 const historyBrowser=await verifyHistoryBrowser(build,temp);
 const sidecars=measureSidecars('linkedBytes',linked);
 gzipBest.linkedDelta=gzipBest.linkedBytes-gzipBest['installed-plain'];
 brotli.linkedDelta=brotli.linkedBytes-brotli['installed-plain'];
 const {metrics, brotli:viewerBrotli, gzipBest:viewerGzipBest, files}=await buildViewerBundles(build,temp);
 gzipBest.metrics=viewerGzipBest;
 brotli.metrics=viewerBrotli;
 const viewerBrowsers=await verifyViewerBrowser(files);
 // A host may opt into Nobita's custom element alongside the lite composer.
 const standard=await build({
  stdin:{contents:"import '@nobita-editor/element';",resolveDir:temp},
  bundle:true,format:'esm',platform:'browser',minify:true,write:false,
 });
 browserServer=createServer((request,response)=>{
  if(request.url==='/' || request.url==='/linked' || request.url==='/bookmarks') {
   response.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; require-trusted-types-for 'script'; trusted-types 'none'"});
   const script=request.url==='/'?'/app.js':request.url+'.js';
   response.end('<!doctype html><div id="host"></div><div id="render"></div><script src="/monitor.js"></script><script type="module" src="'+script+'"></script>');
  } else if(request.url==='/bookmarks.js') {
   response.writeHead(200,{'content-type':'text/javascript; charset=utf-8','content-encoding':'gzip','content-length':bookmarkGzip.length});
   response.end(bookmarkGzip);
  } else if(request.url==='/linked.js') {
   response.writeHead(200,{'content-type':'text/javascript; charset=utf-8','content-encoding':'br','content-length':sidecars.br.length});
   response.end(sidecars.br);
  } else if(request.url==='/standard.js') {
   response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});
   response.end(standard.outputFiles[0].contents);
  } else if(request.url==='/monitor.js') {
   response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});
   response.end("globalThis.violations=[];addEventListener('securitypolicyviolation',event=>violations.push(event.violatedDirective));");
  } else if(request.url==='/app.js') {
   response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'}); response.end(optimizedFull);
  } else { response.writeHead(404); response.end(); }
 });
 await new Promise((resolve,reject)=>{browserServer.once('error',reject);browserServer.listen(0,'127.0.0.1',resolve);});
 browser=await chromium.launch({headless:true}); const page=await browser.newPage();
 const pageErrors=[]; page.on('pageerror',error=>pageErrors.push(error.message));
 await page.goto(`http://127.0.0.1:${browserServer.address().port}/`);
 await page.waitForFunction(()=>globalThis.optional && globalThis.violations);

 await page.evaluate(()=>{
  if(customElements.get('nobita-editor')) throw Error('Unexpected Nobita custom element registration');
  const required={a:'mountManagedNobitaComposer',b:'mountAttachmentComposer',c:'mountEditView',d:'mountSyncView',e:'mountSearchView',f:'mountConversationView',g:'createRichHttpClient',h:'createAttachmentHttpClient',i:'createEditHttpClient',j:'createSyncHttpClient',k:'createConversationHttpClient'};
  if(typeof globalThis.timeline!=='function'||Object.keys(globalThis.optional||{}).length!==11||Object.entries(required).some(([key,name])=>typeof globalThis.optional[key]?.[name]!=='function')) throw Error('Optimized complete consumer missing exports');
  globalThis.api=globalThis.optional.a;
 });
 for(const managed of [false,true]){
  await page.evaluate(managed=>{
    const slot=document.createElement('div'); slot.id='compact';
    const before=document.createElement('button'); slot.append(before); document.body.prepend(slot);
    const options={dictionary:{'Document body':'文書本文','Document title':'文書タイトル'},onSend(){}};
    globalThis.compact=managed?api.mountManagedNobitaComposer(slot,{...options,bodyLabel:'コメント本文',
      scope:{tenantId:'t',subject:{type:'ticket',id:'1'}},audience:'internal',accessVersion:'v',newSubmissionId:()=> 'id',
      transport:{submit:async()=>({status:'pending'}),lookup:async()=>({status:'pending'})}}):api.mountNobitaComposer(slot,options);
    before.focus();
  },managed);
  const slot=page.locator('#compact');
  assert.equal(await slot.locator('.nb-title').isVisible(),false);
  assert.equal(await slot.getByRole('textbox').count(),1);
  if(managed) assert.equal(await slot.getByRole('status').textContent(),'');
  await page.keyboard.press('Tab');
  assert.ok(await slot.getByRole('textbox',{name:managed?'コメント本文':'文書本文'}).evaluate(el=>el.matches(':focus')));
  assert.ok((await slot.boundingBox()).height<200);
  await page.evaluate(()=>{compact.destroy();document.querySelector('#compact').remove()});
 }
 const result=await page.evaluate(async()=>{
  const {mountNobitaComposer,renderRichBody,createRichSubmissionCoordinator}=globalThis.api;
  const data={blocks:[{type:'paragraph',children:[{type:'text',text:'日本語',marks:[{type:'bold'}]},{type:'break'},{type:'text',text:'link',marks:[{type:'link',href:'https://example.com/'}]}]},{type:'bulletList',items:[{type:'paragraph',children:[{type:'text',text:'item',marks:[]}]}]}]};
  const body={format:'structured',codec:'timelinekit.richtext',formatVersion:1,data,plainText:'日本語\nlink\nitem'};
  const host=document.querySelector('#host'); const handle=mountNobitaComposer(host,{initialBody:body,onSend(){}});
  const roundtrip=JSON.stringify(handle.snapshot())===JSON.stringify(body);
  renderRichBody(document.querySelector('#render'),body); const safeRender=!!document.querySelector('#render strong') && document.querySelector('#render a')?.href==='https://example.com/';
  const fallback=document.createElement('div'); renderRichBody(fallback,{...body,formatVersion:99,plainText:'<img src=x>'}); const unknownSafe=fallback.textContent==='<img src=x>' && !fallback.querySelector('img');
  const unsafe=structuredClone(body); unsafe.data.blocks[0].children[2].marks[0].href='javascript:alert(1)'; renderRichBody(fallback,unsafe); let rejectedUnsupported=false; try { mountNobitaComposer(document.createElement('div'),{initialBody:unsafe,onSend(){}}); } catch { rejectedUnsupported=true; } const unsafeSafe=!fallback.querySelector('a') && rejectedUnsupported;
  handle.focus(); const shadow=host.firstElementChild.firstElementChild.shadowRoot; const target=shadow.activeElement;
  const transfer=new DataTransfer(); transfer.setData('text/plain','# Heading\n\n- literal'); transfer.setData('text/html','<img src=x onerror=alert(1)>');
  target.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,composed:true,cancelable:true,clipboardData:transfer}));
  const pasted=handle.snapshot()?.plainText || ''; const literal=pasted.includes('# Heading\n\n- literal') && !pasted.includes('onerror');
  handle.setReadonly(true);
  target.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,composed:true,cancelable:true,clipboardData:transfer}));
  const readonlyPaste=handle.snapshot()?.plainText===pasted;
  let sends=0; const imeHost=document.createElement('div'); document.body.append(imeHost); const ime=mountNobitaComposer(imeHost,{initialBody:body,onSend(){sends++;}}); const imeShadow=imeHost.firstElementChild.firstElementChild.shadowRoot; const input=imeShadow.querySelector('[contenteditable=true]'); input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,composed:true})); imeHost.querySelector('button').click(); await Promise.resolve(); const imeGuard=sends===0; input.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,composed:true})); ime.destroy();
  handle.destroy(); const revoked=handle.snapshot()===null && !host.textContent;
  let resolveLate, lookups=0; const seen=[]; const calls=[];
  const c=createRichSubmissionCoordinator({scope:{tenantId:'t',subject:{type:'ticket',id:'1'}},audience:'internal',newSubmissionId:()=> 'id',onChange:s=>seen.push(s.status),transport:{submit:async r=>{calls.push(r); if(calls.length===1) throw Error('lost'); return {status:'pending'};},lookup:()=>++lookups===1 ? Promise.resolve({status:'unknown'}) : new Promise(resolve=>{resolveLate=resolve;})}});
  await c.submit(body); await c.retry(); const same=calls.length===2 && calls[0]===calls[1] && Object.isFrozen(calls[0].body);
  const beforePendingRetry=calls.length; await c.retry(); const pendingNoResend=calls.length===beforePendingRetry;
  const p=c.lookup(); c.destroy(); resolveLate({status:'unknown'}); await p; const late=c.state()===null && seen.join(',')==='pending,unknown,pending,unknown,pending,pending,pending';
  const scope={tenantId:'t',subject:{type:'ticket',id:'1'}};
  // Another author's deletion advances the version without changing posting rights.
  const confirmed={viewerKey:'B',scope,audience:'internal',canPost:true};
  for(const [scenario,access] of Object.entries({
    deletion:confirmed, rejected:confirmed, missing:undefined, denied:{...confirmed,canPost:false},
    viewer:{...confirmed,viewerKey:'A'}, audience:{...confirmed,audience:'participants'},
    target:{...confirmed,scope:{...scope,subject:{type:'ticket',id:'2'}}},
    subjectType:{...confirmed,scope:{...scope,subject:{type:'incident',id:'1'}}},
    tenant:{...confirmed,scope:{...scope,tenantId:'other'}},
    unbound:confirmed, pending:confirmed, unknown:confirmed, expired:confirmed, CONTRACT_INVALID:confirmed,
  })){
    const slot=document.createElement('div'); document.body.append(slot);
    let lost=0, refreshedOnRejection=false;
    const editor=api.mountManagedNobitaComposer(slot,{scope,audience:'internal',accessVersion:'v1',
      viewerKey:scenario==='unbound'?undefined:'B',newSubmissionId:()=> 'id',onAccessLost:()=>lost++,
      onChange:state=>{
        if(state.status==='rejected'){
          editor.updateAccessVersion('v2',access);
          refreshedOnRejection=true;
        }
      },
      transport:{submit:async()=>scenario==='rejected'
        ? {status:'rejected',code:'INVALID_BODY',message:'Please edit'}
        : {status:scenario},lookup:async()=>({status:'unknown'})}});
    editor.focus();
    const input=slot.lastElementChild.firstElementChild.shadowRoot.activeElement;
    for(const inputType of ['formatBold','insertText']){
      input.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,composed:true,cancelable:true,inputType,data:'draft'}));
    }
    const draft=editor.snapshot();
    if(draft?.plainText!=='draft'||draft.data.blocks[0].children[0].marks?.[0]?.type!=='bold') throw Error('Expected bold draft');
    if(['pending','unknown','expired','CONTRACT_INVALID','rejected'].includes(scenario)){
      slot.querySelectorAll('button')[2].click();
      await new Promise(resolve=>setTimeout(resolve,0));
      if(scenario==='rejected'){
        if(!refreshedOnRejection||editor.state()?.status!=='idle') throw Error('Rejected draft did not reset');
      } else if(editor.state()?.status!==scenario) throw Error('Missing frozen state '+scenario);
    }
    if(scenario!=='rejected') editor.updateAccessVersion('v2',access);
    if(scenario==='deletion'||scenario==='rejected'){
      editor.updateAccessVersion('v2');
      if(lost||JSON.stringify(editor.snapshot())!==JSON.stringify(draft)) throw Error('Formatted draft lost');
      editor.updateAccessVersion('v2',{...confirmed,canPost:false});
    }
    if(lost!==1||editor.state()!==null||editor.snapshot()!==null||slot.childElementCount) throw Error('Failed to revoke '+scenario);
    slot.remove();
  }
  const receipt={scope,submissionId:'id',entryId:'e',committedAt:'2026-01-01T00:00:00.000Z',projection:'ready'};
  let submits=0;
  const responses=[{status:'committed',receipt:{...receipt,submissionId:'other'}},{status:'committed',receipt:{...receipt,scope:{...scope,tenantId:'other'}}},{status:'committed',receipt}];
  const invalid=createRichSubmissionCoordinator({scope,audience:'internal',newSubmissionId:()=> 'id',transport:{
    submit:async()=>{submits++;return {status:'committed'}},lookup:async()=>responses.shift()
  }});
  await invalid.submit(body);
  for(let i=0;i<3;i++){
    await invalid.retry();
    if(invalid.state()?.status!=='CONTRACT_INVALID'||submits!==1) throw Error('Invalid receipt accepted or retried');
    await invalid.lookup();
  }
  if(invalid.state()?.status!=='committed') throw Error('Valid receipt rejected');
  const observerError = Error('observer');
  const malformed = createRichSubmissionCoordinator({scope,audience:'internal',newSubmissionId:()=> 'id',
    transport:{submit:async()=>{throw Object.assign(Error(),{code:'CONTRACT_INVALID'})},lookup:async()=>({status:'committed',receipt})},
    onChange:s=>{if(s.status==='CONTRACT_INVALID') throw observerError}});
  try { await malformed.submit(body); } catch (error) { if(error!==observerError) throw error; }
  await malformed.retry();
  if(malformed.state()?.status!=='CONTRACT_INVALID') throw Error('Transport contract error became retryable');
  await malformed.lookup();
  if(malformed.state()?.status!=='committed') throw Error('Observer error blocked lookup');
  let invoked=0, disposed; const reentrant=createRichSubmissionCoordinator({scope:{tenantId:'t',subject:{type:'ticket',id:'1'}},audience:'internal',newSubmissionId:()=> 'other',onChange:s=>{if(s.status==='pending') reentrant.destroy();},transport:{submit:async()=>{invoked++;return {status:'unknown'}},lookup:async()=>({status:'unknown'})}}); await reentrant.submit(body); disposed=invoked===0 && reentrant.state()===null;
  let lateResolve; const raceHost=document.createElement('div'); document.body.append(raceHost); const raced=[]; const managed=api.mountManagedNobitaComposer(raceHost,{scope:{tenantId:'t',subject:{type:'ticket',id:'1'}},audience:'internal',viewerKey:'B',accessVersion:'old',newSubmissionId:()=> 'race',onChange:s=>raced.push(s.status),transport:{submit:async()=>({status:'unknown'}),lookup:()=>new Promise(resolve=>lateResolve=resolve)}}); managed.focus(); const raceSurface=raceHost.lastElementChild.firstElementChild.shadowRoot; const raceTarget=raceSurface.activeElement; raceTarget.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,composed:true,cancelable:true,inputType:'insertText',data:'secret'})); raceHost.querySelectorAll('button')[2].click(); await new Promise(r=>setTimeout(r,0)); const frozenBefore=managed.snapshot()?.plainText; raceTarget.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,composed:true,cancelable:true,inputType:'insertText',data:'leak'})); const frozen=managed.snapshot()?.plainText===frozenBefore && raceHost.querySelectorAll('button')[2].disabled; const racePending=managed.lookup(); managed.updateAccessVersion('new',confirmed); lateResolve({status:'unknown'}); await racePending; const accessRace=managed.state()===null && managed.snapshot()===null && raceHost.textContent==='' && raced.join(',')==='pending,unknown,pending';
  for(const code of ['FORBIDDEN','UNAUTHENTICATED','ACCESS_DENIED','SESSION_EXPIRED','VIEW_CHANGED']){
    for(const lookup of [false,true]){
      const slot=document.createElement('div'); document.body.append(slot);
      let lost=0;
      const fail=async()=>{throw Object.assign(Error(),{code})};
      const editor=api.mountManagedNobitaComposer(slot,{scope,audience:'internal',accessVersion:'v1',
        newSubmissionId:()=> 'id',onAccessLost:()=>lost++,transport:{submit:lookup?async()=>({status:'pending'}):fail,lookup:fail}});
      editor.focus();
      slot.lastElementChild.firstElementChild.shadowRoot.activeElement.dispatchEvent(new InputEvent('beforeinput',
        {bubbles:true,composed:true,cancelable:true,inputType:'insertText',data:'draft'}));
      if(editor.snapshot()?.plainText!=='draft') throw Error('Missing draft');
      slot.querySelectorAll('button')[2].click();
      await new Promise(resolve=>setTimeout(resolve,0));
      if(lookup) await editor.lookup();
      if(lost!==1||editor.state()!==null||editor.snapshot()!==null||slot.childElementCount) throw Error(code);
      editor.updateAccessVersion('v2');
      if(lost!==1) throw Error('Duplicate access loss');
      slot.remove();
    }
  }
  let accessLost=0; const denied=createRichSubmissionCoordinator({scope:{tenantId:'t',subject:{type:'ticket',id:'1'}},audience:'internal',newSubmissionId:()=> 'denied',onAccessLost:()=>accessLost++,transport:{submit:async()=>{throw Object.assign(new Error('denied'),{code:'FORBIDDEN'});},lookup:async()=>({status:'unknown'})}}); await denied.submit(body); denied.destroy(); const forbidden=accessLost===1 && denied.state()===null;
  return {roundtrip,readonlyPaste,safeRender,unknownSafe,unsafeSafe,literal,revoked,same,late,imeGuard,pendingNoResend,disposed,accessRace,forbidden,frozen,pasted};
 });
 await page.evaluate(async()=>{
  await import('/standard.js');
  const element=customElements.get('nobita-editor');
  if(!element) throw Error('Standard editor registration failed');
  const handle=api.mountNobitaComposer(document.querySelector('#host'),{onSend(){}});
  handle.focus();
  if(customElements.get('nobita-editor')!==element || !document.querySelector('#host button'))
    throw Error('Standard and lite editors could not coexist');
  handle.destroy();
 });
 const violations=await page.evaluate(()=>globalThis.violations);
 if(pageErrors.length||violations.length) throw Error(`Optimized consumer browser errors: ${JSON.stringify({pageErrors,violations})}`);
 // Exercise the measured version with all original exports, viewer and host links together.
 await page.goto(new URL('/linked',page.url()).href);
 await page.evaluate((bytes)=>{
  const resource=performance.getEntriesByName(new URL('/linked.js',location.href).href)[0];
  if(resource?.encodedBodySize!==bytes || globalThis.violations.length ||
     typeof globalThis.viewer?.mountConversationView!=='function' ||
     typeof globalThis.links?.createEntryUrl!=='function' ||
     Object.keys(globalThis.optional).length!==11) throw Error('Brotli full consumer failed');
 },brotli.linkedBytes);
 // Load the exact, measured monolith (including navigation and bookmarks).
 // The split viewer and linked consumer above never execute this combination.
 await page.goto(new URL('/bookmarks',page.url()).href);
 await page.evaluate(bytes => {
  const resource = performance.getEntriesByName(new URL('/bookmarks.js', location.href).href)[0];
  if (resource?.encodedBodySize !== bytes ||
      typeof globalThis.timelineNavigation?.bindHostNavigation !== 'function' ||
      typeof globalThis.bookmarkClient?.createBookmarkHttpStore !== 'function' ||
      typeof globalThis.historyKit?.api?.historyFeatures !== 'function')
    throw Error('Incomplete gzip bookmark consumer');
  const scope = {tenantId:'t', subject:{type:'ticket', id:'1'}};
  const accessVersion = 'test';
  const target = {entryId:'first', projectionVersion:1};
  const calls = [];
  const controls = globalThis.bookmarkKit.mark.mountBookmarkControls(document.querySelector('#host'), {
   scope, accessVersion, signal:new AbortController().signal,
   store:{async read() {
    calls.push('read');
    return {scope, accessVersion, revision:1, target};
   }},
   navigation:{async revealEntry(entry, options) {
    if (entry.entryId !== target.entryId || !options.revalidate || !options.clearFilter)
     throw Error('Invalid resume target');
    calls.push('reveal');
    return {status:'shown', changed:false};
   }},
   onAccessLost() { throw Error('Unexpected access change'); },
  });
  if (calls.length) throw Error('Bookmark was prefetched');
  globalThis.combined = {controls, calls};
 },configurations.bookmark.bytes);
 await page.getByRole('button', {name:'Resume bookmark'}).click();
 await page.getByText('Resumed', {exact:true}).waitFor();
 await page.evaluate(() => {
  const {controls, calls} = globalThis.combined;
  controls.destroy();
  if (calls.join(',') !== 'read,reveal' || document.querySelector('#host').childElementCount ||
      globalThis.violations.length) throw Error('Gzip bookmark resume failed');
 });
 if(pageErrors.length) throw Error(JSON.stringify(pageErrors));
 console.log(JSON.stringify({linkedBrotliLoaded:true,bookmarkGzipLoaded:true,sha,node:process.version,zlib:process.versions.zlib,noDuplicatePhysicalCoreModules:true,plainBundleExcludesNobita:true,optimizedFullBrowserLoaded:true,optimizedCspTrustedTypes:true,standardRegistration:true,browser:browser.version(),packedM3:true,packedM4:true,packedM5:true,packedM6:true,packedM7:true,viewerBrowsers,historyBrowser,bookmarkBrowser,configurations,metrics,brotli,gzipBest,gzip:{historyBytes,historyDelta,...sizes,terserOnly,allBytes,allDelta,linkedBytes,linkedDelta,delta:sizes.plus-sizes.plain,m3Delta:sizes["plus-m3"]-sizes.plain,m4Delta:sizes["plus-m4"]-sizes.plain,m5Delta:sizes["plus-m5"]-sizes.plain,m6Delta:sizes["plus-m6"]-sizes.plain,combinedDelta:sizes["plus-combined"]-sizes.plain,installedCombinedDelta:sizes["installed-combined"]-sizes["installed-plain"],installedFullDelta:sizes["installed-full"]-sizes["installed-plain"],optimizedPlain:optimized['installed-plain'],optimizedFull:optimized['installed-full'],optimizedFullDelta:optimizedDelta,optimizedBudget:163840,method:'esbuild minify, Node gzip default compression; TimeMachineKit element plus packed adapter; optimized values use static CSS minification and token substitution, Terser, optional Oxc minification and static property sharing'},result},null,2));
 if(Object.entries(result).some(([key,value])=>key!=='pasted' && !value)) process.exitCode=1;
} finally {await browser?.close(); if(browserServer?.listening) await new Promise((resolve,reject)=>browserServer.close(error=>error?reject(error):resolve())); await rm(temp,{recursive:true,force:true});}
