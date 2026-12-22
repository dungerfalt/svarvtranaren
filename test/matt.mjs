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

  // MÄTPROV: simulerar programmen och mäter den färdiga detaljen mot programmets mått.
  const res = await ev(`(()=>{
    const out = []; let fel = 0;
    const kor = (namn, uteslut, verktyg, rpar) => {
      const p = typeof namn === 'string' ? JSON.parse(JSON.stringify(__ST.DB.programs[namn])) : namn;
      if (uteslut) p.blocks = p.blocks.filter(b => !uteslut.includes(b.cyc));
      const cv = document.createElement('canvas'); cv.width = 800; cv.height = 500;
      const s = new ST_Sim(cv, {}); s.load(p, verktyg || __ST.DB.tools, { rpar: rpar || {}, programs: __ST.DB.programs }); s.runToEnd();
      if (s.alarm) out.push('ALARM ' + namn + ': ' + s.alarm);
      return s;
    };
    const koll = (s, namn, vad, varde, ratt, tol = 0.1) => {
      const ok = varde != null && Math.abs(varde - ratt) <= tol;
      if (!ok) fel++;
      out.push((ok ? 'OK  ' : 'FEL ') + namn + ' ' + vad + ': mätt ' + (varde == null ? '-' : varde.toFixed(3)) + ' ska vara ' + ratt);
    };
    let s = kor('ECCENTRIC_R200_D35');
    koll(s, 'ECC', 'Ø vid Z-5', s.matYtter(-5), 47);
    koll(s, 'ECC', 'Ø vid Z-20 (orört ämne)', s.matYtter(-20), 55);
    koll(s, 'ECC', 'ansats Z vid Ø50', s.matPlan(25), -11.25);
    koll(s, 'ECC', 'planyta Z vid Ø40', s.matPlan(20), 0);
    koll(s, 'ECC', 'hål Ø vid Z-10 (inv svarv)', s.matHal(-10), 35);
    koll(s, 'ECC', 'hål Ø vid Z-30 (borr)', s.matHal(-30), 33);
    s = kor('OVNING_2_KONTUR', ['avst']);
    koll(s, 'KONTUR', 'planyta Z vid Ø10', s.matPlan(5), 0);
    koll(s, 'KONTUR', 'fas: Ø vid Z-0,5', s.matYtter(-0.5), 23);
    koll(s, 'KONTUR', 'Ø vid Z-5', s.matYtter(-5), 24);
    koll(s, 'KONTUR', 'kon: Ø vid Z-15', s.matYtter(-15), 28);
    koll(s, 'KONTUR', 'Ø vid Z-21', s.matYtter(-21), 32);
    koll(s, 'KONTUR', 'cirkel R4: Ø vid Z-27', s.matYtter(-27), 2 * (20 - Math.sqrt(12)));
    koll(s, 'KONTUR', 'Ø vid Z-33', s.matYtter(-33), 40);
    koll(s, 'KONTUR', 'ansats Z vid Ø44', s.matPlan(22), -38);
    s = kor('OVNING_1_BUSSNING', ['avst']);
    koll(s, 'BUSSN', 'planyta Z vid Ø24', s.matPlan(12), 0);
    koll(s, 'BUSSN', 'fas: Ø vid Z-0,5 (FS1=1)', s.matYtter(-0.5), 49);
    koll(s, 'BUSSN', 'Ø vid Z-21', s.matYtter(-21), 50);
    koll(s, 'BUSSN', 'spår Ø vid Z-24', s.matYtter(-24), 46);
    koll(s, 'BUSSN', 'Ø vid Z-35', s.matYtter(-35), 60);
    koll(s, 'BUSSN', 'ansats Z vid Ø54', s.matPlan(27), -30);
    koll(s, 'BUSSN', 'hål Ø vid Z-10', s.matHal(-10), 22);
    koll(s, 'BUSSN', 'hål Ø vid Z-30 (borr)', s.matHal(-30), 16.5);
    s = kor('OVNING_3_VINKEL');
    const t2 = Math.tan(2 * Math.PI / 180), t20 = Math.tan(20 * Math.PI / 180), t15 = Math.tan(15 * Math.PI / 180);
    koll(s, 'SV3', 'kon α1=2°: Ø vid Z-10', s.matYtter(-10), 36 + 2 * 10 * t2);
    koll(s, 'SV3', 'fas FS1: Ø vid Z-0,5', s.matYtter(-0.5), 2 * (17 + (18 + t2 - 17) * 0.5 / Math.hypot(1, t2) * Math.hypot(1, t2) / 1));
    koll(s, 'SV3', 'ansats α2=20°: Z vid Ø44', s.matPlan(22), -20 - (22 - (18 + 20 * t2)) * t20);
    koll(s, 'SV3', 'Ø vid Z-30', s.matYtter(-30), 50);
    koll(s, 'FRIST', 'botten Ø vid Z-38', s.matYtter(-38), 49.2);
    koll(s, 'FRIST', 'utlopp 15°: Ø vid Z-36,5', s.matYtter(-36.5), 50 - 2 * 0.5 * t15);
    koll(s, 'FRIST', 'Ø vid Z-35 (före fristicket)', s.matYtter(-35), 50);
    const H = (o) => Object.assign({ G: 'G54', amne: 'cyl', XA: 60, XI: 0, ZA: 1, ZI: 60, ZB: -45, XRA: 1, ZRA: 1, XT: 150, ZT: 150, SC: 1, S1: 3000 }, o || {});
    // G-kod
    s = kor({ typ: 'gkod', header: H(), blocks: [], text: ['T="FINSKAR_UTV" D1', 'G96 S180 LIMS=3000 M3', 'G0 X62 Z2', 'G1 Z0 F0.1', 'X-1.6', 'G0 X40 Z1', 'G1 Z-15 F0.15', 'G2 X50 Z-20 CR=5', 'G1 X62', 'G0 Z5', 'M30'].join('\\n') });
    koll(s, 'GKOD', 'planyta Z vid Ø20', s.matPlan(10), 0);
    koll(s, 'GKOD', 'Ø vid Z-10', s.matYtter(-10), 40);
    koll(s, 'GKOD', 'G2 CR=5: Ø vid Z-17,5', s.matYtter(-17.5), 2 * (25 - Math.sqrt(25 - 6.25)));
    koll(s, 'GKOD', 'Ø vid Z-30 (orört)', s.matYtter(-30), 60);
    // förslitning ΔX = -0.2 på finsvarvstålet
    const vt = JSON.parse(JSON.stringify(__ST.DB.tools)); vt.find((t) => t.name === 'FINSKAR_UTV').dx = -0.2;
    s = kor('ECCENTRIC_R200_D35', null, vt);
    koll(s, 'FÖRSL', 'ΔX -0,2: Ø vid Z-5 (47 - 0,2)', s.matYtter(-5), 46.8);
    // R-parameter i ett fält
    s = kor({ header: H({ XA: 50 }), blocks: [{ cyc: 'sv1', T: 'FINSKAR_UTV', F: 0.15, V: 150, vs: 'V', bearb: 'kompl', sida: 'utv', lage: 'längs', X0: 50, Z0: 0, X1: 'R7', Z1: -10, D: 2, UX: 0.1, UZ: 0.05 }] }, null, null, { R7: 44 });
    koll(s, 'RPAR', 'X1 = R7 = 44: Ø vid Z-5', s.matYtter(-5), 44);
    // Borra brotsch
    s = kor({ header: H(), blocks: [{ cyc: 'brotsch', T: 'krtholsbor16,5sva', F: 0.1, V: 600, vs: 'S', typ: 'brotsch', Z0: 0, Z1: -20, DT: 0.5, FR: 0.2 }] });
    koll(s, 'BROTSCH', 'hål Ø vid Z-10', s.matHal(-10), 16.5);
    koll(s, 'BROTSCH', 'inget hål vid Z-25', s.matHal(-25), 0);
    // Kontur-instick med stickstål
    const k2 = JSON.parse(JSON.stringify(__ST.DB.programs.OVNING_2_KONTUR));
    k2.blocks = [k2.blocks[0], k2.blocks[1], { cyc: 'kinst', T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', KN: 'AXELTAPP', bearb: 'kompl', X0: 50, UX: 0.1 }];
    s = kor(k2);
    koll(s, 'INSTICK', 'Ø vid Z-5', s.matYtter(-5), 24);
    koll(s, 'INSTICK', 'Ø vid Z-33', s.matYtter(-33), 40);
    return out.join('\\n') + '\\nANTAL FEL: ' + fel;
  })()`);
  console.log(res);
  console.log('FEL:', logs.length ? logs.join('\n') : 'inga');
} catch (e) { console.error('PROVET FÖLL', e); console.log(logs.join('\n')); process.exitCode = 1; }
finally { try { ws && ws.close(); } catch (e) {} proc.kill(); }
