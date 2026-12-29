import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createReferenceTimelineHost,createServer} from '../../../examples/host/src/index.ts';
const root=resolve(import.meta.dirname,'../../..'), nobita=process.env.NOBITA_DIR || resolve(import.meta.dirname, "../../../../Nobita");
const {build}=createRequire(nobita+'/packages/element/package.json')('esbuild');
const {chromium}=createRequire(root+'/package.json')('@playwright/test');
const temp=await mkdtemp(join(tmpdir(),'timeline-http-browser-'));
const scope={tenantId:'tenant_a',subject:{type:'incident',id:'INC-1'}};
const host=createReferenceTimelineHost({databasePath:join(temp,'host.sqlite')});
const access={scopes:[{subject:scope.subject,read:['participants','internal'],comment:['participants','internal'],viewResults:true}]};
const session=host.createSession({viewer:{tenantId:'tenant_a',viewerKey:'viewer_a',actor:{kind:'user',id:'user_a',label:'Alice'}},access});
const server=await createServer({host,port:0}); let browser;
try {
 await writeFile(join(temp,'entry.js'),`import * as adapter from ${JSON.stringify(root+'/adapters/nobita/dist/index.js')}; import {createRichHttpClient} from ${JSON.stringify(root+'/examples/host/src/rich-http-client.ts')}; globalThis.api={...adapter,createRichHttpClient};`);
 const bundle=await build({entryPoints:[join(temp,'entry.js')],bundle:true,format:'esm',platform:'browser',write:false,logLevel:'silent'});
 browser=await chromium.launch({headless:true}); const context=await browser.newContext();
 await context.addCookies([{name:'tk_session',value:session.token,url:server.url,httpOnly:true,sameSite:'Strict'}]);
 const page=await context.newPage(); await page.goto(server.url); await page.setContent('<div id="host"></div><div id="display"></div>'); await page.addScriptTag({type:'module',content:bundle.outputFiles[0].text});
 await page.evaluate(async ({scope,csrf})=>{
  const client=api.createRichHttpClient({baseUrl:location.origin,scope,csrfToken:csrf}); const caps=await client.capabilities();
  if(!caps.audiences.find(x=>x.audience==='internal')?.writable.length) throw Error('rich capability missing');
  globalThis.client=client; globalThis.states=[]; let nextId=0;
  globalThis.handle=api.mountManagedNobitaComposer(document.querySelector('#host'),{scope,audience:'internal',accessVersion:caps.accessVersion,newSubmissionId:()=> 'browser-rich-'+(++nextId),transport:client,onChange:s=>states.push(s.status)});
  handle.focus();
 },{scope,csrf:session.csrfToken});
 await page.keyboard.insertText('Real browser 日本語');
 await page.keyboard.press('Shift+Home'); await page.keyboard.press('Control+b'); await page.keyboard.press('Control+i');
 await page.getByRole('button',{name:'Send',exact:true}).click(); await page.waitForFunction(()=>states.includes('committed'));
 await page.evaluate(()=>handle.focus()); await page.keyboard.press('Control+z'); const clearedUndo=await page.evaluate(()=>handle.snapshot()===null); if(!clearedUndo) throw Error('sent draft restored by undo');
 await page.keyboard.insertText('Second message'); await page.getByRole('button',{name:'Send',exact:true}).click(); await page.waitForFunction(()=>states.filter(s=>s==='committed').length===2);
 const stored=await page.evaluate(async()=>{const r=await fetch('/api/v2/timeline?tenantId=tenant_a&subjectType=incident&subjectId=INC-1&limit=10');return r.json()});
 if(stored.entries.length!==2) throw Error('two sequential submissions were not stored');
 const body=stored.entries.find(x=>x.entry.content.body.plainText==='Real browser 日本語').entry.content.body;
 await page.reload(); await page.setContent('<div id="host"></div><div id="display"></div>'); await page.addScriptTag({type:'module',content:bundle.outputFiles[0].text});
 const display=await page.evaluate(body=>{api.renderRichBody(document.querySelector('#display'),body);return {text:document.querySelector('#display').textContent,bold:!!document.querySelector('#display strong'),italic:!!document.querySelector('#display em')};},body);
 if(display.text!=='Real browser 日本語' || !display.bold || !display.italic) throw Error('HTTP redisplay mismatch '+JSON.stringify(display));
 await page.evaluate(async({scope,csrf})=>{globalThis.client=api.createRichHttpClient({baseUrl:location.origin,scope,csrfToken:csrf}); const caps=await client.capabilities(); globalThis.handle=api.mountManagedNobitaComposer(document.querySelector('#host'),{scope,audience:'internal',accessVersion:caps.accessVersion,newSubmissionId:()=> 'browser-rich-2',transport:client}); handle.focus();},{scope,csrf:session.csrfToken});
 await page.keyboard.insertText('private draft');
 host.updateAccess(session,{scopes:[{subject:scope.subject,read:['participants'],comment:['participants'],viewResults:true}]});
 const cleared=await page.evaluate(async()=>{const caps=await client.capabilities(); handle.updateAccessVersion(caps.accessVersion); return handle.snapshot()===null && document.querySelector('#host').textContent==='';});
 if(!cleared) throw Error('access change retained draft');

 // A second viewer is drafting while Alice's comment is deleted.
 const bob=host.createSession({viewer:{tenantId:'tenant_a',viewerKey:'viewer_b',actor:{kind:'user',id:'user_b',label:'Bob'}},access});
 await context.addCookies([{name:'tk_session',value:bob.token,url:server.url,httpOnly:true,sameSite:'Strict'}]);
 const originalVersion=await page.evaluate(async({scope,csrf})=>{
   globalThis.client=api.createRichHttpClient({baseUrl:location.origin,scope,csrfToken:csrf});
   const caps=await client.capabilities();
   globalThis.handle=api.mountManagedNobitaComposer(document.querySelector('#host'),{
     scope,viewerKey:'viewer_b',audience:'internal',accessVersion:caps.accessVersion,
     newSubmissionId:()=> 'bob-draft',transport:client,
   });
   handle.focus();
   return caps.accessVersion;
 },{scope,csrf:bob.csrfToken});
 await page.keyboard.insertText('private draft');
 await page.keyboard.press('Shift+Home');
 await page.keyboard.press('Control+b');
 const draft=await page.evaluate(()=>handle.snapshot());
 if(draft?.plainText!=='private draft'||!draft.data.blocks[0].children[0].marks?.some(m=>m.type==='bold')) throw Error('Missing bold draft');
 const refresh=()=>page.evaluate(async()=>{
   const caps=await client.capabilities();
   const canPost=!!caps.audiences.find(x=>x.audience==='internal')?.writable.length;
   handle.updateAccessVersion(caps.accessVersion,{viewerKey:'viewer_b',scope:caps.scope,audience:'internal',canPost});
   return {version:caps.accessVersion,canPost,body:handle.snapshot(),empty:!document.querySelector('#host').childElementCount};
 });
 if(!host.redactEntry({scope,entryId:stored.entries[0].entry.id,mode:'deleted'}).updated) throw Error('Deletion failed');
 // The reference V2 host treats visible deletion as a delta. Redacting the
 // marker advances accessVersion without changing Bob's posting rights.
 if(!host.redactEntry({scope,entryId:stored.entries[0].entry.id,mode:'redacted'}).updated) throw Error('Redaction failed');
 const retained=await refresh();
 if(retained.version===originalVersion||!retained.canPost||JSON.stringify(retained.body)!==JSON.stringify(draft)) throw Error('Deletion did not preserve the formatted draft');
 host.updateAccess(bob,{scopes:[{subject:scope.subject,read:['participants'],comment:['participants'],viewResults:true}]});
 const denied=await refresh();
 if(denied.canPost||denied.body!==null||!denied.empty) throw Error('access change retained draft');
 console.log(JSON.stringify({browser:browser.version(),savedAndReloaded:display,twoSubmissions:true,oldUndoCleared:clearedUndo,peerDeletionPreservedDraft:true,accessChangeCleared:cleared},null,2));
} finally {await browser?.close(); await server.close(); host.close(); await rm(temp,{recursive:true,force:true});}
