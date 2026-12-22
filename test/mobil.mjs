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

  await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.6, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
  await ev(`location.reload(); 1`); await sleep(1500);
  console.log('pekskärm:', await ev(`matchMedia('(pointer: coarse)').matches`));
  await ev(`__ST.DB.current='OVNING_1_BUSSNING'; __ST.goArea('program'); __ST.S.sel=3; __ST.render(); __ST.S.sel=3; document.querySelector('.plist tr.sel').click(); 1`); await sleep(500);
  await shot('m1-form-knappsats');
  // pil ned 6 gånger -> X1, skriv 48, INPUT
  for (let i = 0; i < 6; i++) await ev(`document.querySelector('#curs [data-c="D"]').click(); 1`);
  console.log('fält efter 6 ▼:', await ev(`__ST.S.fieldK`));
  await ev(`for (const k of ['4','8','INPUT']) document.querySelector('#numpad [data-n="'+k+'"]').click(); 1`); await sleep(300);
  console.log('X1 =', await ev(`__ST.S.form.block.X1`), ' nästa fält:', await ev(`__ST.S.fieldK`), ' readonly:', await ev(`document.querySelector('#sMain input[data-k="X1"]').readOnly`));
  await ev(`document.querySelector('#curs [data-c="U"]').click(); document.querySelector('#curs [data-c="U"]').click(); document.querySelector('#curs [data-c="U"]').click(); 1`);
  console.log('fält:', await ev(`__ST.S.fieldK`)); await ev(`document.querySelector('#curs [data-c="R"]').click(); 1`);
  console.log('lage efter ▶:', await ev(`__ST.S.form.block.lage + ' / ' + __ST.S.form.block.sida`));
  await shot('m2-efter-pilar');
  await ev(`__ST.press('r',6); __ST.S.sel=0; __ST.render(); document.querySelector('.plist tr.sel').click(); 1`); await sleep(500);
  await shot('m3-programhuvud');
  await send('Emulation.setDeviceMetricsOverride', { width: 915, height: 412, deviceScaleFactor: 2.6, mobile: true });
  await ev(`dispatchEvent(new Event('resize')); 1`); await sleep(600); await shot('m4-liggande-huvud');
  await ev(`__ST.press('r',6); __ST.goArea('machine'); __ST.press('b',2); 1`); await sleep(400); await shot('m5-liggande-maskin');
  console.log('FEL:', logs.length ? logs.join('\n') : 'inga');
} catch (e) { console.error('PROVET FÖLL', e); console.log(logs.join('\n')); process.exitCode = 1; }
finally { try { ws && ws.close(); } catch (e) {} proc.kill(); }
