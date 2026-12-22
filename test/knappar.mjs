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

  const res = { v: [] };
  const steg = async (namn, js, bild) => {
    try { const r = await ev(`(()=>{ ${js}; return document.querySelector('#sInfo').textContent + ' | alarm: ' + document.querySelector('#sAlarm').textContent; })()`); res.v.push('OK  ' + namn + ' :: ' + r.slice(0, 140)); }
    catch (e) { res.v.push('FEL ' + namn + ' :: ' + e.message); }
    await sleep(250); if (bild) await shot(bild);
  };
  const ny = (meny, i, cyc) => `__ST.goArea('program'); __ST.DB.current='OVNING_2_KONTUR'; __ST.S.sel=3; __ST.render(); __ST.S.menu=null; __ST.press('b',${meny}); __ST.press('r',${i}); if(!__ST.S.form || __ST.S.form.block.cyc!=='${cyc}') throw new Error('fel formulär: '+(__ST.S.form&&__ST.S.form.block.cyc));`;
  await steg('Rak polär', ny(0, 4, 'polar') + "__ST.press('r',7)", 'k01-polar');
  await steg('Kör från', ny(0, 5, 'korfran') + "__ST.press('r',7)");
  await steg('Borra Brotsch', ny(1, 2, 'brotsch'), 'k02-brotsch');
  await steg('  anta', "__ST.press('r',7)");
  await steg('Positioner (förklaring)', "__ST.S.menu=null; __ST.press('b',1); __ST.press('r',3)");
  await steg('Kontur-instick', ny(3, 2, 'kinst') + "__ST.press('r',7)", 'k03-kinst');
  await steg('Instick-svarvning', ny(3, 3, 'kinsv') + "__ST.press('r',7)");
  await steg('Inställningar', ny(5, 1, 'inst') + "__ST.press('r',7)");
  await steg('Upprepa', ny(5, 2, 'upprepa'), 'k04-upprepa');
  await steg('  anta', "__ST.press('r',7)");
  await steg('Underprogram', ny(5, 3, 'uprog') + "__ST.press('r',7)");
  await steg('lista efter nya steg', "__ST.S.menu=null; __ST.render()", 'k05-lista');
  await steg('simulera med nya steg', "__ST.press('b',6); const s=__ST.getSim(); s.runToEnd(); __ST.render(); if (s.alarm) throw new Error(s.alarm)", 'k06-sim');
  await steg('Maskin Mät verkt.', "__ST.press('r',7); __ST.goArea('machine'); __ST.press('b',3)", 'k07-matverkt');
  await steg('  Sätt längd', "__ST.press('r',7)");
  await steg('Maskin Position', "__ST.press('b',5); document.querySelector('#pX').value='80'; document.querySelector('#pZ').value='10'; __ST.press('r',7)", 'k08-position');
  await steg('Maskin Skrubb utan spindel', "__ST.press('b',6); __ST.press('r',7)");
  await steg('Maskin Skrubb med spindel', "__ST.DB.mach.sp='M3'; __ST.setAlarmTom && 0; __ST.press('b',6); __ST.press('b',6); __ST.press('r',7)", 'k09-skrubb');
  await steg('Verkt. förslitning', "__ST.goArea('tools'); __ST.press('b',1)", 'k10-forslitning');
  await steg('Magasin', "__ST.press('b',3); __ST.press('r',1)", 'k11-magasin');
  await steg('R-parametrar', "__ST.press('b',5)", 'k12-rpar');
  await steg('Skärstål', "__ST.press('b',0); __ST.press('r',5)");
  await steg('Mät verktyg (från listan)', "__ST.press('r',1)");
  await steg('Nytt G-kodprogram', "__ST.goArea('pm'); __ST.press('r',0); __ST.press('r',1); document.querySelector('#dlgIn').value='GKOD_PROV'; __ST.press('r',7)", 'k13-gkod');
  await steg('G-kod simulering', "__ST.press('b',6); const s=__ST.getSim(); s.runToEnd(); __ST.render(); if (s.alarm) throw new Error(s.alarm); if(!s.done) throw new Error('inte klar')", 'k14-gkod-sim');
  await steg('G-kod Ämne', "__ST.press('r',7); __ST.press('r',0); if(!__ST.S.form||!__ST.S.form.isHeader) throw new Error('inget huvud'); __ST.press('r',6)");
  await steg('städa', "delete __ST.DB.programs.GKOD_PROV; __ST.DB.current='ECCENTRIC_R200_D35'; __ST.save(); __ST.goArea('program')");
  const resTxt = res.v.join('\n') + '\nANTAL FEL: ' + res.v.filter((x) => x.startsWith('FEL')).length;
  console.log(resTxt);

  console.log('FEL:', logs.length ? logs.join('\n') : 'inga');
} catch (e) { console.error('PROVET FÖLL', e); console.log(logs.join('\n')); process.exitCode = 1; }
finally { try { ws && ws.close(); } catch (e) {} proc.kill(); }
