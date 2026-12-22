/* Cykeldefinitioner (formulärens fält) och banberäkning.
 * X är alltid DIAMETER (som i maskinen), Z med 0 på planytan och minus in mot chucken.
 * Detta är tränarens modell av ShopTurn-cyklerna: samma fält och samma logik,
 * men inte Siemens egen kod. Maskinens simulering är facit vid avvikelse. */
(function (root) {
  'use strict';

  const SYM = { grov: '▽', fin: '▽▽▽', kompl: '▽+▽▽▽' };

  const num = (k, label, unit, help, extra) => Object.assign({ k, label, unit, help, type: 'num' }, extra || {});
  const tog = (k, label, opts, help, extra) => Object.assign({ k, label, opts, help, type: 'toggle' }, extra || {});

  const T_F_V = [
    { k: 'T', label: 'T', type: 'tool', help: 'Verktyget. Tryck på Verktyg (höger) eller klicka i fältet för att välja ur verktygslistan.' },
    num('F', 'F', 'mm/v', 'Matning i mm per varv. Grovsvarv brukar ligga på 0,2–0,35, finsvarv 0,08–0,15.'),
    { k: 'V', label: 'V', type: 'vs', help: 'Skärhastighet V i m/min (varvtalet räknas om efter diametern) eller fast varvtal S i varv/min. Klicka på enheten för att byta.' },
  ];

  const isRough = b => b.bearb === 'grov' || b.bearb === 'kompl';

  const SV_FIELDS = (med2) => [
    ...T_F_V,
    tog('bearb', 'Bearbetning', [['grov', '▽'], ['fin', '▽▽▽'], ['kompl', '▽+▽▽▽']],
      'Tryck i fältet för att växla. ▽ = grovbearbetning, ▽▽▽ = finbearbetning, ▽+▽▽▽ = komplett (grov och fin i samma steg). Fler trianglar = finare yta.'),
    tog('sida', 'Läge', [['utv', 'utvändig'], ['inv', 'invändig']], 'Tryck i fältet för att växla. Utvändig: svarvar på ytterdiametern. Invändig: svarvar i ett hål (kräver att hålet finns).'),
    tog('lage', '', [['längs', 'längs'], ['plan', 'plan']], 'Längs: verktyget går i Z (längs detaljen). Plan: verktyget går i X (planar en yta).'),
    num('X0', 'X0', 'ABS', 'Startdiameter. Utvändigt: diametern där svarvningen börjar (ämnet). Invändigt: hålets diameter innan. Vid plan: diametern där planingen börjar (utanför ämnet).'),
    num('Z0', 'Z0', 'ABS', 'Start i Z. Oftast planytan, 0. Vid plan: ämnets framkant (övermått).'),
    num('X1', 'X1', 'ABS', 'Slutdiameter, det mått detaljen ska få. Vid plan: hur långt in mot centrum (under 0 = förbi centrum).'),
    num('Z1', 'Z1', 'ABS', 'Slut i Z. Längs: hur långt in ansatsen går (minus = mot chucken). Plan: den färdiga planytan.'),
    num('D', 'D', 'mm', 'Största skärdjup per grovskär. Längs: radiellt. Plan: i Z. Cykeln delar upp i lika stora skär.', { show: isRough }),
    num('UX', 'UX', 'mm', 'Finbearbetningsmån i X som grovningen lämnar kvar (i tränaren: per sida).', { show: isRough }),
    num('UZ', 'UZ', 'mm', 'Finbearbetningsmån i Z som grovningen lämnar kvar.', { show: isRough }),
    ...(med2 ? [
      num('FS1', 'FS1', '', 'Fas i första hörnet: vid Z0 på slutdiametern X1 (framkanten).', { show: b => b.lage === 'längs' }),
      num('R2', 'R2', '', 'Radie i inre hörnet, där X1 möter ansatsen vid Z1.', { show: b => b.lage === 'längs' }),
      num('FS3', 'FS3', '', 'Fas på ansatsens ytterkant (vid X0, Z1).', { show: b => b.lage === 'längs' }),
    ] : []),
  ];

  const CYCLES = {
    header: {
      name: 'Programhuvud',
      fields: [
        tog('G', '0-pkt.ff', [['G54', 'G54'], ['G55', 'G55'], ['G56', 'G56'], ['G57', 'G57']], 'Vilken nollpunktsförflyttning programmet använder. Den sätts i Maskin → 0-pkt operat.'),
        tog('amne', 'Ämne', [['cyl', 'Cylinder'], ['ror', 'Rör']], 'Ämnets form: massiv cylinder eller rör (med hål).'),
        num('XA', 'XA', 'ABS', 'Ämnets ytterdiameter.'),
        num('XI', 'XI', 'ABS', 'Rörets innerdiameter (hålet).', { show: h => h.amne === 'ror' }),
        num('ZA', 'ZA', 'ABS', 'Ämnets framkant. 1 betyder 1 mm övermått framför planytan (Z0).'),
        num('ZI', 'ZI', 'ink', 'Ämnets längd, räknat bakåt från ZA.'),
        num('ZB', 'ZB', 'ABS', 'Chuckbackarnas framkant. Längre in än så kan verktyget inte gå.'),
        num('XRA', 'XRA', 'ink', 'Återdrag i X utanför ämnet mellan stegen (radiellt).'),
        num('ZRA', 'ZRA', 'ink', 'Återdrag i Z framför ämnet mellan stegen.'),
        num('XT', 'XT', 'ABS', 'Verktygsväxlingspunkt X (diameter). Hit åker revolvern innan den byter verktyg.'),
        num('ZT', 'ZT', 'ABS', 'Verktygsväxlingspunkt Z.'),
        num('SC', 'SC', '', 'Säkerhetsavstånd. Snabbgången stannar så här långt från materialet innan matningen tar över.'),
        num('S1', 'S1', 'varv/min', 'Högsta tillåtna spindelvarvtal. Konstant skärhastighet (V) tar aldrig mer än så här, viktigt vid plansvarvning mot centrum.'),
        { k: 'ritning', label: 'Ritning', type: 'image', help: 'Bild på detaljens ritning. Visas med knappen RITNING till vänster om skärmen.' },
      ],
      summary: () => '',
    },
    sv1: { name: 'Svarvning 1', group: 'svarva', icon: 'sv', fields: SV_FIELDS(false), path: pathSvarv },
    sv2: { name: 'Svarvning 2', group: 'svarva', icon: 'sv', fields: SV_FIELDS(true), path: pathSvarv },
    spar: {
      name: 'Spår', group: 'svarva', icon: 'spar', path: pathSpar,
      fields: [
        ...T_F_V,
        tog('sida', 'Läge', [['utv', 'utvändig'], ['inv', 'invändig']], 'Utvändigt spår på ytterdiametern eller invändigt spår i ett hål.'),
        num('X0', 'X0', 'ABS', 'Diametern där spåret börjar (ytan).'),
        num('Z0', 'Z0', 'ABS', 'Spårets kant närmast planytan.'),
        num('B', 'B', 'mm', 'Spårets bredd. Är den större än stickstålet sticker cykeln flera gånger bredvid varandra.'),
        num('DJ', 'T', 'mm', 'Spårets djup, radiellt (per sida).'),
      ],
    },
    gang: {
      name: 'Gänga', group: 'svarva', icon: 'gang', path: pathGanga,
      fields: [
        { k: 'T', label: 'T', type: 'tool', help: 'Gängstålet.' },
        num('P', 'P', 'mm/v', 'Stigning. Matningen blir exakt en stigning per varv, det styrs av spindeln.'),
        { k: 'V', label: 'V', type: 'vs', help: 'Skärhastighet eller varvtal. Gänga med lugnt varvtal i början.' },
        tog('sida', 'Läge', [['utv', 'utvändig'], ['inv', 'invändig']], 'Utvändig gänga (skruv) eller invändig gänga (mutter).'),
        num('X0', 'X0', 'ABS', 'Utvändig: gängans ytterdiameter (t.ex. 50 för M50). Invändig: hålets diameter (kärnhålet).'),
        num('Z0', 'Z0', 'ABS', 'Gängans början.'),
        num('Z1', 'Z1', 'ABS', 'Gängans slut.'),
        num('H1', 'H1', 'mm', 'Gängdjup (per sida). Metrisk utvändig: cirka 0,613 × P.'),
        num('NN', 'NN', 'st', 'Antal skär. Djupet fördelas så att varje skär tar lika mycket material (minskande djup).'),
        num('LW', 'LW', 'mm', 'Inloppssträcka före Z0 så att spindeln och matningen hinner synkas.'),
      ],
    },
    avst: {
      name: 'Avstick', group: 'svarva', icon: 'avst', path: pathAvstick,
      fields: [
        ...T_F_V,
        num('Z0', 'Z0', 'ABS', 'Var detaljen sticks av: detaljens baksida. Stickstålets bredd hamnar bakom detta mått.'),
        num('X1', 'X1', 'ABS', 'Hur långt in stålet går. Under 0 = förbi centrum så att detaljen lossnar.'),
      ],
    },
    borr: {
      name: 'Borra centrum', group: 'borra', icon: 'borr', path: pathBorra,
      fields: [
        ...T_F_V,
        num('Z0', 'Z0', 'ABS', 'Var borrningen börjar, oftast planytan 0.'),
        num('Z1', 'Z1', 'ABS', 'Borrdjup (ABS). Minus = in i detaljen.'),
        tog('spon', 'Spånbrytning', [['nej', 'nej'], ['ja', 'ja']], 'Ja: borren backar en bit med jämna mellanrum så spånan bryts.'),
        num('DP', 'D', 'mm', 'Borrdjup mellan varje spånbrytning.', { show: b => b.spon === 'ja' }),
      ],
    },
    gcent: {
      name: 'Gänga centrum', group: 'borra', icon: 'gang', path: pathTapp,
      fields: [
        { k: 'T', label: 'T', type: 'tool', help: 'Gängtappen.' },
        num('P', 'P', 'mm/v', 'Stigning (t.ex. 1,5 för M10).'),
        { k: 'V', label: 'S', type: 'vs', help: 'Varvtal. Gängtappning körs med fast varvtal.' },
        num('Z0', 'Z0', 'ABS', 'Var gängningen börjar.'),
        num('Z1', 'Z1', 'ABS', 'Gängdjup (ABS).'),
      ],
    },
    verktyg: {
      name: 'Verktyg', group: 'rak', icon: 'verktyg', path: null,
      fields: [
        { k: 'T', label: 'T', type: 'tool', help: 'Verktyget som de följande Rak-stegen använder.' },
        { k: 'V', label: 'V', type: 'vs', help: 'Skärhastighet eller varvtal för de följande Rak-stegen.' },
      ],
    },
    rak: {
      name: 'Rak', group: 'rak', icon: 'rak', path: null,
      fields: [
        num('X', 'X', 'ABS', 'Målpunkt X (diameter).'),
        num('Z', 'Z', 'ABS', 'Målpunkt Z.'),
        tog('G', '', [['1', 'matning'], ['0', 'snabbgång']], 'Matning: skär med F. Snabbgång: åker fort och får ALDRIG gå genom material.'),
        num('F', 'F', 'mm/v', 'Matning.', { show: b => b.G !== '0' }),
      ],
    },
  };

  const DEFAULTS = {
    sv1: { T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 60, Z0: 0, X1: 50, Z1: -20, D: 2, UX: 0.2, UZ: 0.1 },
    sv2: { T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 60, Z0: 0, X1: 50, Z1: -20, D: 2, UX: 0.2, UZ: 0.1, FS1: 0.5, R2: 0, FS3: 0.5 },
    spar: { T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', sida: 'utv', X0: 50, Z0: -10, B: 3, DJ: 2 },
    gang: { T: 'Gängstål_UTV_3.0', P: 1.5, V: 100, vs: 'V', sida: 'utv', X0: 50, Z0: 0, Z1: -15, H1: 0.92, NN: 6, LW: 3 },
    avst: { T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', Z0: -40, X1: -1 },
    borr: { T: 'krtholsbor16,5sva', F: 0.1, V: 1000, vs: 'S', Z0: 0, Z1: -30, spon: 'nej', DP: 10 },
    gcent: { T: 'GÄNGTAPP_M10', P: 1.5, V: 300, vs: 'S', Z0: 0, Z1: -15 },
    verktyg: { T: 'FINSKAR_UTV', V: 150, vs: 'V' },
    rak: { X: 60, Z: 2, G: '0', F: 0.15 },
  };

  function fmtN(v) {
    if (v == null || v === '' || isNaN(v)) return '?';
    return String(Math.round(Number(v) * 1000) / 1000);
  }
  function vsTxt(b) { return b.vs === 'S' ? `S${fmtN(b.V)}` : `V${fmtN(b.V)}M`; }

  function summary(b) {
    switch (b.cyc) {
      case 'sv1': case 'sv2':
        return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} ${b.lage}${b.lage === 'plan' ? ' X0=' + fmtN(b.X0) : ''}${b.sida === 'inv' ? ' inv' : ''}`;
      case 'spar': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} B=${fmtN(b.B)} T=${fmtN(b.DJ)}`;
      case 'gang': return `T=${b.T} P=${fmtN(b.P)} ${vsTxt(b)} ${b.sida === 'inv' ? 'inv' : 'utv'} Z1=${fmtN(b.Z1)}`;
      case 'avst': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} Z0=${fmtN(b.Z0)}`;
      case 'borr': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} Z0=${fmtN(b.Z0)} Z1=${fmtN(b.Z1)}`;
      case 'gcent': return `T=${b.T} P=${fmtN(b.P)} ${vsTxt(b)} Z1=${fmtN(b.Z1)}`;
      case 'verktyg': return `T=${b.T} ${vsTxt(b)}`;
      case 'rak': return `X${fmtN(b.X)} Z${fmtN(b.Z)} ${b.G === '0' ? 'snabbgång' : 'F' + fmtN(b.F) + '/v'}`;
      default: return '';
    }
  }

  function listName(b) {
    if (b.cyc === 'sv1' || b.cyc === 'sv2' || b.cyc === 'spar' || b.cyc === 'gang' || b.cyc === 'avst') return 'Svarva';
    if (b.cyc === 'borr') return 'Borra centrum';
    if (b.cyc === 'gcent') return 'Gänga centrum';
    if (b.cyc === 'verktyg') return 'Verktyg';
    if (b.cyc === 'rak') return 'Rak';
    return b.cyc;
  }
  function listSym(b) { return b.bearb ? SYM[b.bearb] : ''; }

  // ---------------------------------------------------------------- banor
  // Varje bana är en lista med punkter {x, z, rapid, ...}. buildPath lägger
  // till framkörning, återdrag och verktygsväxling runt varje steg.

  function pathSvarv(b, H, t, warn, tag) {
    const pts = [];
    const SC = H.SC;
    const ext = b.sida !== 'inv';
    const dir = ext ? 1 : -1;
    const rough = b.bearb !== 'fin';
    const fin = b.bearb !== 'grov';
    const ux = b.bearb === 'fin' ? 0 : (+b.UX || 0);
    const uz = b.bearb === 'fin' ? 0 : (+b.UZ || 0);
    const D = +b.D;

    if (b.lage === 'plan') {
      if (!ext) { warn(`${tag}: invändig plansvarvning finns inte i tränaren.`); return pts; }
      if (!(b.Z0 > b.Z1)) warn(`${tag}: vid plan ska Z0 (ämnets framkant) ligga framför Z1 (färdig planyta).`);
      if (!(b.X0 > b.X1)) warn(`${tag}: vid utvändig plan ska X0 vara större än X1.`);
      const xOut = b.X0 + 2 * SC;
      if (rough) {
        const zf = b.Z1 + uz;
        const total = b.Z0 - zf;
        if (total > 1e-6) {
          if (!(D > 0)) { warn(`${tag}: D (skärdjup) saknas.`); return pts; }
          const n = Math.ceil(total / D - 1e-9), step = total / n;
          for (let i = 1; i <= n; i++) {
            const z = b.Z0 - step * i;
            pts.push({ x: xOut, z, rapid: true });
            pts.push({ x: b.X1, z, rapid: false });
            pts.push({ x: b.X1 + 1, z: z + 0.5, rapid: false });
            pts.push({ x: xOut, z: z + 0.5, rapid: true });
          }
        }
      }
      if (fin) {
        pts.push({ x: xOut, z: b.Z1, rapid: true });
        pts.push({ x: b.X1, z: b.Z1, rapid: false });
        pts.push({ x: b.X1, z: b.Z1 + SC, rapid: true });
      }
      return pts;
    }

    // längs
    if (ext && !(b.X1 < b.X0)) warn(`${tag}: vid utvändig svarvning ska X1 (slutdiameter) vara mindre än X0.`);
    if (!ext && !(b.X1 > b.X0)) warn(`${tag}: vid invändig svarvning ska X1 (slutdiameter) vara större än X0 (hålet).`);
    if (!(b.Z1 < b.Z0)) warn(`${tag}: Z1 ska ligga innanför Z0 (mer minus).`);
    if (b.Z1 < H.ZB) warn(`${tag}: Z1 = ${b.Z1} ligger bakom chuckbackarna (ZB = ${H.ZB}).`);

    if (rough) {
      const xs = b.X0, xf = b.X1 + dir * 2 * ux;
      const zs = b.Z0, zf = b.Z1 + uz;
      const total = ext ? (xs - xf) / 2 : (xf - xs) / 2;
      if (total > 1e-6) {
        if (!(D > 0)) { warn(`${tag}: D (skärdjup) saknas.`); return pts; }
        const n = Math.ceil(total / D - 1e-9), step = total / n;
        for (let i = 1; i <= n; i++) {
          const x = xs - dir * 2 * step * i;
          pts.push({ x, z: zs + SC, rapid: true });
          pts.push({ x, z: zf, rapid: false });
          pts.push({ x: x + dir * 1, z: zf + 0.5, rapid: false });
          pts.push({ x: x + dir * 1, z: zs + SC, rapid: true });
        }
      }
    }
    if (fin) {
      const fs1 = b.cyc === 'sv2' ? Math.max(0, +b.FS1 || 0) : 0;
      const r2 = b.cyc === 'sv2' ? Math.max(0, +b.R2 || 0) : 0;
      const fs3 = b.cyc === 'sv2' ? Math.max(0, +b.FS3 || 0) : 0;
      const xa = b.X1 - dir * 2 * fs1;
      pts.push({ x: xa, z: b.Z0 + SC, rapid: true });
      pts.push({ x: xa, z: b.Z0, rapid: false });
      if (fs1) pts.push({ x: b.X1, z: b.Z0 - fs1, rapid: false });
      pts.push({ x: b.X1, z: b.Z1 + r2, rapid: false });
      if (r2) {
        const rc = b.X1 / 2 + dir * r2, zc = b.Z1 + r2;
        for (let i = 1; i <= 8; i++) {
          const ph = (Math.PI / 2) * (i / 8);
          pts.push({ x: 2 * (rc - dir * r2 * Math.cos(ph)), z: zc - r2 * Math.sin(ph), rapid: false });
        }
      }
      pts.push({ x: b.X0 - dir * 2 * fs3, z: b.Z1, rapid: false });
      if (fs3) pts.push({ x: b.X0, z: b.Z1 - fs3, rapid: false });
      const zl = b.Z1 - fs3;
      const xo = ext ? b.X0 + 2 * SC : Math.max(0, b.X0 - 2 * SC);
      pts.push({ x: xo, z: zl, rapid: false });
    }
    return pts;
  }

  function pathSpar(b, H, t, warn, tag) {
    const pts = [];
    const ext = b.sida !== 'inv';
    const w = t.bredd || 3;
    if (t.typ !== 'stick') warn(`${tag}: ${t.name} är inget stickstål.`);
    if (b.B < w - 1e-6) warn(`${tag}: spåret (B=${b.B}) är smalare än stickstålet (${w} mm).`);
    const xo = ext ? b.X0 + 2 * H.SC : Math.max(0, b.X0 - 2 * H.SC);
    const xb = ext ? b.X0 - 2 * b.DJ : b.X0 + 2 * b.DJ;
    const first = b.Z0 - w / 2, last = b.Z0 - b.B + w / 2;
    const span = Math.max(0, first - last);
    const n = span > 1e-6 ? Math.ceil(span / (w * 0.8)) : 0;
    for (let i = 0; i <= n; i++) {
      const z = n ? first - span * (i / n) : first;
      pts.push({ x: xo, z, rapid: true });
      pts.push({ x: xb, z, rapid: false });
      pts.push({ x: xo, z, rapid: true });
    }
    return pts;
  }

  function pathGanga(b, H, t, warn, tag) {
    const pts = [];
    const ext = b.sida !== 'inv';
    if (t.typ !== 'ganga') warn(`${tag}: ${t.name} är inget gängstål.`);
    else if ((t.sida || 'utv') !== (ext ? 'utv' : 'inv')) warn(`${tag}: ${t.name} är ${t.sida === 'inv' ? 'invändigt' : 'utvändigt'} men Läge är ${ext ? 'utvändig' : 'invändig'}.`);
    const N = Math.max(1, Math.round(+b.NN || 1));
    const P = +b.P;
    if (!(P > 0)) { warn(`${tag}: stigning P saknas.`); return pts; }
    const zs = b.Z0 + (+b.LW || 2 * P);
    const xo = ext ? b.X0 + 2 * H.SC : Math.max(0, b.X0 - 2 * H.SC);
    for (let k = 1; k <= N; k++) {
      const d = b.H1 * Math.sqrt(k / N);
      const x = ext ? b.X0 - 2 * d : b.X0 + 2 * d;
      pts.push({ x: xo, z: zs, rapid: true });
      pts.push({ x, z: zs, rapid: true });
      pts.push({ x, z: b.Z1, rapid: false, thread: { P, zref: zs, sida: ext ? 'utv' : 'inv' } });
      pts.push({ x: xo, z: b.Z1, rapid: false, exit: true });
      pts.push({ x: xo, z: zs, rapid: true });
    }
    return pts;
  }

  function pathAvstick(b, H, t, warn, tag) {
    const w = t.bredd || 3;
    if (t.typ !== 'stick') warn(`${tag}: ${t.name} är inget stickstål.`);
    const z = b.Z0 - w / 2;
    const xo = H.XA + 2 * H.SC;
    return [
      { x: xo, z, rapid: true },
      { x: b.X1, z, rapid: false, partoff: b.Z0 },
      { x: xo, z, rapid: true },
    ];
  }

  function pathBorra(b, H, t, warn, tag) {
    const pts = [];
    if (t.typ !== 'borr') warn(`${tag}: ${t.name} är ingen borr.`);
    if (t.diam && t.diam >= H.XA) warn(`${tag}: borren (Ø${t.diam}) är större än ämnet (Ø${H.XA}).`);
    if (H.amne === 'ror' && t.diam && t.diam <= H.XI) warn(`${tag}: borren (Ø${t.diam}) är inte större än rörets hål (Ø${H.XI}) -- den skär ingenting.`);
    pts.push({ x: 0, z: b.Z0 + H.SC, rapid: true });
    if (b.spon === 'ja' && b.DP > 0) {
      let z = b.Z0;
      while (z - b.DP > b.Z1 + 1e-6) {
        z -= b.DP;
        pts.push({ x: 0, z, rapid: false });
        pts.push({ x: 0, z: z + 1, rapid: true });
        pts.push({ x: 0, z: z + 0.2, rapid: true });
      }
    }
    pts.push({ x: 0, z: b.Z1, rapid: false });
    pts.push({ x: 0, z: b.Z0 + H.SC, rapid: true });
    return pts;
  }

  function pathTapp(b, H, t, warn, tag) {
    if (t.typ !== 'tapp') warn(`${tag}: ${t.name} är ingen gängtapp.`);
    const P = +b.P || t.stigning || 1;
    return [
      { x: 0, z: b.Z0 + H.SC, rapid: true },
      { x: 0, z: b.Z1, rapid: false, tap: { P, zref: b.Z0 + H.SC } },
      { x: 0, z: b.Z0 + H.SC, rapid: false, fOverride: P },
    ];
  }

  function rpmFor(mv, H) {
    if (mv.S) return Math.min(mv.S, H.S1 || 1e9);
    const d = Math.max(Math.abs(mv.xAvg || mv.x), 1);
    return Math.min(((mv.V || 100) * 1000) / (Math.PI * d), H.S1 || 1e9);
  }

  function buildPath(prog, tools) {
    const H = prog.header;
    const toolMap = {};
    tools.forEach(t => { toolMap[t.name] = t; });
    const moves = [];
    const warnings = [];
    const start = { x: +H.XT, z: +H.ZT };
    let pos = { x: start.x, z: start.z };
    let curT = null;
    let ctx = { block: -1 };
    const zSafe = (+H.ZA) + (+H.ZRA || 1);

    const push = (x, z, rapid, extra) => {
      if (!isFinite(x) || !isFinite(z)) return;
      if (Math.abs(x - pos.x) < 1e-9 && Math.abs(z - pos.z) < 1e-9) return;
      moves.push(Object.assign({ x0: pos.x, z0: pos.z, x, z, rapid }, ctx, extra || {}));
      pos = { x, z };
    };
    const toChange = () => {
      if (pos.z < zSafe) push(pos.x, zSafe, true);
      push(start.x, start.z, true, { label: 'Verktygsväxling' });
    };
    const approach = (p) => {
      if (pos.z >= zSafe - 1e-9) {
        push(p.x, pos.z, true);
        push(p.x, p.z, true);
      } else {
        push(pos.x, zSafe, true);
        push(p.x, zSafe, true);
        push(p.x, p.z, true);
      }
    };

    prog.blocks.forEach((b, bi) => {
      const def = CYCLES[b.cyc];
      const N = 5 * (bi + 2);
      const tag = `N${N} ${def ? def.name : b.cyc}`;
      const warn = (m) => warnings.push({ block: bi, msg: m });
      if (!def) return;
      if (b.cyc === 'rak') {
        if (!curT) { warn(`${tag}: inget verktyg valt. Lägg ett Verktyg-steg (Rak Cirkel → Verktyg) före.`); return; }
        ctx = Object.assign({}, ctx, { block: bi, F: +b.F, label: b.G === '0' ? 'Snabbgång' : 'Rak' });
        push(+b.X, +b.Z, b.G === '0');
        return;
      }
      const t = toolMap[b.T];
      if (!t) { warn(`${tag}: verktyget "${b.T}" finns inte i verktygslistan.`); return; }
      if (b.vs !== 'S' && b.V > 450) warn(`${tag}: V = ${b.V} m/min är väldigt högt. Kontrollera skärdatan.`);
      if (b.F > 0.6) warn(`${tag}: F = ${b.F} mm/v är väldigt högt.`);
      if (curT !== t.name) {
        if (curT) toChange();
        curT = t.name;
      }
      ctx = {
        block: bi, tool: t.name, F: +b.F, sida: b.sida,
        V: b.vs === 'S' ? null : +b.V, S: b.vs === 'S' ? +b.V : null,
        label: def.name,
      };
      if (b.cyc === 'verktyg') return;
      const pts = def.path(b, H, t, warn, tag);
      if (!pts.length) return;
      approach(pts[0]);
      pts.forEach(p => {
        const extra = {};
        if (p.thread) { extra.thread = p.thread; extra.F = p.thread.P; }
        if (p.tap) { extra.tap = p.tap; extra.F = p.tap.P; }
        if (p.fOverride) extra.F = p.fOverride;
        if (p.partoff != null) extra.partoff = p.partoff;
        if (p.exit) { extra.exit = true; extra.F = 0.5; }
        push(p.x, p.z, p.rapid, extra);
      });
      if (pos.z < zSafe) push(pos.x, zSafe, true);
    });
    ctx = Object.assign({}, ctx, { label: 'Programslut' });
    if (curT) toChange();

    // tider
    let total = 0;
    moves.forEach(m => {
      const L = Math.hypot(m.z - m.z0, (m.x - m.x0) / 2);
      m.len = L;
      let rate;
      if (m.rapid) rate = 10000;
      else {
        m.xAvg = (Math.abs(m.x) + Math.abs(m.x0)) / 2;
        const n = rpmFor(m, H);
        m.rpm = n;
        rate = Math.max(1, (m.F || 0.1) * n);
      }
      m.dur = (L / rate) * 60;
      m.t0 = total;
      total += m.dur;
    });
    return { moves, warnings, start, total };
  }

  function newBlock(cyc) { return Object.assign({ cyc }, JSON.parse(JSON.stringify(DEFAULTS[cyc] || {}))); }

  const API = { CYCLES, DEFAULTS, SYM, buildPath, summary, listName, listSym, newBlock, fmtN };
  root.ST_CYCLES = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
