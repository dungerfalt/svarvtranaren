// Provkör appen i osynlig Edge via DevTools-protokollet och tar skärmdumpar.
// node test/browser.mjs <utkatalog>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve(process.argv[2] || 'test/out');
mkdirSync(out, { recursive: true });
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9337;
const url = process.env.URL || 'file:///' + resolve('index.html').replace(/\\/g, '/');
const proc = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${out}/profil`, '--window-size=1400,1100', '--no-first-run', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((x) => x.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch (e) {}
    await sleep(200);
  }
  throw new Error('Edge svarar inte');
}
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${out}/${name}.png`, Buffer.from(r.data, 'base64')); console.log('bild', name); };

try {
  ws = new WebSocket(await connect());
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } else if (d.method === 'Runtime.exceptionThrown') logs.push('UNDANTAG ' + d.params.exceptionDetails.exception?.description); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') logs.push('KONSOL ' + d.params.args.map((a) => a.value).join(' ')); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url }); await sleep(1200);
  await ev(`localStorage.clear(); location.reload(); 1`); await sleep(1200);

  await shot('01-programlista');
  await ev(`__ST.S.sel=2; __ST.render(); document.querySelector('.plist tr.sel').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); 1`); await sleep(400);
  await shot('02-svarvning2-form');
  await ev(`__ST.press('r',1); 1`); await sleep(300); await shot('03-verktygsval');
  await ev(`__ST.press('r',6); __ST.press('r',6); 1`); await sleep(300);
  await ev(`__ST.press('b',2); 1`); await sleep(300); await shot('04-svarva-meny');
  await ev(`__ST.press('b',2); __ST.press('b',6); 1`); await sleep(500); await shot('05-sim-start');
  const res = await ev(`(()=>{const s=__ST.getSim(); s.runToEnd(); return JSON.stringify({done:s.done, alarm:s.alarm, warn:s.warnings.map(w=>w.msg), time:s.time.toFixed(1)});})()`);
  console.log('ECCENTRIC sim', res);
  await ev(`__ST.render(); 1`); await sleep(300); await shot('06-sim-klar');
  await ev(`__ST.press('r',4); 1`); await sleep(300); await shot('07-sim-halvsnitt');
  await ev(`__ST.press('r',7); __ST.DB.current='OVNING_1_BUSSNING'; __ST.S.sel=0; __ST.render(); __ST.press('b',6); 1`); await sleep(400);
  const res2 = await ev(`(()=>{const s=__ST.getSim(); s.runToEnd(); s.draw(); return JSON.stringify({done:s.done, alarm:s.alarm, warn:s.warnings.map(w=>w.msg), time:s.time.toFixed(1)});})()`);
  console.log('OVNING sim', res2);
  await ev(`__ST.render(); 1`); await sleep(300); await shot('08-ovning-klar');
  // halvvägs i animationen
  await ev(`(()=>{const s=__ST.getSim(); s.reset(); s.step(60); s.draw(); s.emit(); return 1})()`); await sleep(300); await shot('09-ovning-mitt');
  // krock: snabbgång genom material
  await ev(`(()=>{const p=__ST.DB.programs.OVNING_1_BUSSNING; p.blocks.splice(4,0,{cyc:'verktyg',T:'GROVSKAR',V:150,vs:'V'},{cyc:'rak',X:30,Z:-10,G:'0',F:0.1}); __ST.press('r',7); __ST.press('b',6); const s=__ST.getSim(); s.runToEnd(); return 1})()`); await sleep(300);
  console.log('krock', await ev(`__ST.getSim().alarm`));
  await ev(`__ST.render(); 1`); await shot('10-krock');
  await ev(`__ST.DB.programs.OVNING_1_BUSSNING.blocks.splice(4,2); __ST.save(); __ST.press('r',7); 1`);
  // maskin nollpunkt
  await ev(`__ST.goArea('machine'); __ST.press('b',2); 1`); await sleep(300); await shot('11-maskin-nollpunkt');
  await ev(`(()=>{const M=__ST.DB.mach; M.inc=1; for(let i=0;i<3;i++) document.querySelector('[data-jog="X-"]').click(); for(let i=0;i<5;i++) document.querySelector('[data-jog="Z-"]').click(); M.inc=0.1; for(let i=0;i<7;i++) document.querySelector('[data-jog="Z-"]').click(); M.inc=0.001; let n=0; while(M.z>M.faceZ+0.0005 && n++<200) document.querySelector('[data-jog="Z-"]').click(); return M.z})()`).then((z) => console.log('jogg z', z));
  await ev(`__ST.press('r',7); 1`); await sleep(300); await shot('12-nollpunkt-satt');
  console.log('G54', await ev(`__ST.DB.offsets.G54.Z`), 'info:', await ev(`document.querySelector('#sInfo').textContent`));
  await ev(`__ST.goArea('tools'); 1`); await sleep(300); await shot('13-verktygslista');
  await ev(`__ST.goArea('pm'); 1`); await sleep(300); await shot('14-programhanterare');
  await ev(`__ST.goArea('program'); __ST.S.sel=0; __ST.render(); document.querySelector('.plist tr.sel').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); 1`); await sleep(400); await shot('15-programhuvud');
  // kontur och cirkel
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false });
  await ev(`dispatchEvent(new Event('resize')); __ST.DB.current='OVNING_2_KONTUR'; __ST.goArea('program'); __ST.S.sel=2; __ST.render(); document.querySelector('.plist tr.sel').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); 1`); await sleep(400);
  await shot('17-kontureditor');
  await ev(`document.querySelector('.fstrip [data-el="4"]').click(); 1`); await sleep(300); await shot('18-kontur-cirkelelement');
  await ev(`__ST.press('r',6); __ST.press('b',6); 1`); await sleep(400);
  console.log('KONTUR sim', await ev(`(()=>{const s=__ST.getSim(); s.runToEnd(); s.draw(); return JSON.stringify({done:s.done, alarm:s.alarm, warn:s.warnings.map(w=>w.msg), time:s.time.toFixed(1)});})()`));
  await ev(`__ST.render(); 1`); await sleep(300); await shot('19-kontur-sim');
  await ev(`(()=>{const s=__ST.getSim(); s.reset(); s.step(35); s.draw(); s.emit(); return 1})()`); await sleep(200); await shot('20-kontur-sim-grov');
  await ev(`__ST.press('r',7); __ST.S.sel=3; __ST.render(); __ST.press('b',3); 1`); await sleep(300); await shot('21-kontur-meny');
  await ev(`__ST.press('r',0); __ST.press('r',0); __ST.press('r',3); 1`); await sleep(300); await shot('22-ny-kontur');
  await ev(`__ST.press('r',7); 1`); await sleep(300);
  console.log('ny kontur', await ev(`__ST.DB.programs.OVNING_2_KONTUR.blocks.map(b=>b.cyc+(b.namn?':'+b.namn+':'+b.el.length:'')).join(' ')`));
  await ev(`__ST.S.sel=7; __ST.render(); __ST.press('b',0); __ST.press('r',0); __ST.press('r',7); __ST.press('b',0); __ST.press('r',1); document.querySelector('input[data-k="X"]').value='52'; document.querySelector('input[data-k="X"]').dispatchEvent(new Event('input')); __ST.press('r',7); __ST.press('b',0); __ST.press('r',3); 1`); await sleep(300); await shot('23-cirkel-radie');
  console.log('cirkel', await ev(`__ST.DB.programs.OVNING_2_KONTUR.blocks.map(b=>b.cyc).join(' ')`));
  await ev(`__ST.DB.current='OVNING_3_VINKEL'; __ST.goArea('program'); __ST.S.sel=3; __ST.render(); document.querySelector('.plist tr.sel').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); 1`); await sleep(400); await shot('26-svarvning3-form');
  await ev(`__ST.press('r',6); __ST.S.sel=5; __ST.render(); document.querySelector('.plist tr.sel').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); 1`); await sleep(400); await shot('27-fristick-form');
  await ev(`__ST.press('r',6); __ST.press('b',6); 1`); await sleep(400);
  console.log('VINKEL sim', await ev(`(()=>{const s=__ST.getSim(); s.runToEnd(); s.draw(); return JSON.stringify({done:s.done, alarm:s.alarm, warn:s.warnings.map(w=>w.msg)});})()`));
  await ev(`__ST.getSim().zoom=1; __ST.render(); 1`); await sleep(300); await shot('28-vinkel-sim');
  await ev(`__ST.press('r',5); 1`); await sleep(500); await shot('29-3d-vinkel');
  await ev(`__ST.press('r',7); __ST.DB.current='OVNING_1_BUSSNING'; __ST.render(); __ST.press('b',6); __ST.press('r',5); const s=__ST.getSim(); s.runToEnd(); s._p3=null; s.draw(); 1`); await sleep(500); await shot('30-3d-bussning');
  await ev(`(()=>{const s=__ST.getSim(); s.reset(); s.view='3d'; s.step(70); s._p3=null; s.draw(); return 1})()`); await sleep(300); await shot('31-3d-mitt');
  await ev(`__ST.press('r',7); 1`);
  // blå markering + förklaring
  await ev(`__ST.DB.current='ECCENTRIC_R200_D35'; __ST.goArea('program'); 1`); await sleep(300);
  await ev(`document.querySelector('.sk[data-side="b"][data-i="2"]').click(); 1`); await sleep(200);
  console.log('markerad', await ev(`(document.querySelector('.sk.mk')||{}).textContent + ' | ' + document.querySelector('#sInfo').textContent`));
  await shot('24-markerad-svarva');
  await ev(`document.querySelector('.sk[data-side="b"][data-i="2"]').click(); 1`); await sleep(200);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})); 1`);
  await ev(`document.querySelector('#curs [data-c="D"]').click(); 1`); await sleep(200);
  console.log('pil', await ev(`(document.querySelector('.sk.mk')||{}).textContent + ' | ' + document.querySelector('#sInfo').textContent`));
  await shot('25-pil-svarvning2');
  await ev(`document.querySelector('#curs [data-c="OK"]').click(); 1`); await sleep(300);
  console.log('ok ->', await ev(`__ST.S.view + ' ' + (__ST.S.form && __ST.S.form.block.cyc)`));
  await ev(`__ST.press('r',6); 1`);
  // mobil, liggande
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await ev(`dispatchEvent(new Event('resize')); __ST.goArea('program'); 1`); await sleep(400); await shot('16-mobil-liggande');
  console.log('FEL:', logs.length ? logs.join('\n') : 'inga');
} catch (e) { console.error('PROVET FÖLL', e); console.log(logs.join('\n')); process.exitCode = 1; }
finally { try { ws && ws.close(); } catch (e) {} proc.kill(); }
