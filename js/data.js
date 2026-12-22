/* Grunddata: verktygslistan (som på maskinen) och två exempelprogram. */
(function (root) {
  'use strict';

  // typ: ytter (utvändigt svarvstål), inv (invändigt/slätstål), stick (stick/avstick),
  //      borr (kortholsborr/spiralborr), ganga (gängstål), tapp (gängtapp)
  const TOOLS = [
    { name: 'GROVSKAR', typ: 'ytter', lx: 56.182, lz: 6.450, r: 1.2, vinkel: 93, platt: 80, plattl: 11 },
    { name: 'FINSKAR_UTV', typ: 'ytter', lx: 70.343, lz: 11.746, r: 0.8, vinkel: 93, platt: 35, plattl: 14 },
    { name: 'ECO_Cut', typ: 'ytter', lx: 17.603, lz: 68.908, r: 0.8, vinkel: 93, platt: 55, plattl: 11 },
    { name: 'STICKSTÅL_3mm_L26', typ: 'stick', lx: 72.868, lz: 1.418, r: 0.2, bredd: 3, plattl: 26 },
    { name: 'KORTHOLSBORR_33', typ: 'borr', lx: 40.0, lz: 164.0, diam: 33, spets: 180 },
    { name: 'Gängstål_UTV_3.0', typ: 'ganga', lx: 46.771, lz: -0.1, r: 0, sida: 'utv' },
    { name: 'SLÄTSTÅL_INV_20', typ: 'inv', lx: 17.418, lz: 84.0, r: 0.8, vinkel: 93, platt: 55, plattl: 11, minhal: 20 },
    { name: '45grader_utv', typ: 'ytter', lx: 27.740, lz: 7.026, r: 0.8, vinkel: 45, platt: 45, plattl: 11 },
    { name: 'KORTHOLSBORR25SVAR', typ: 'borr', lx: 27.728, lz: 129.673, diam: 25, spets: 180 },
    { name: 'krtholsbor16,5sva', typ: 'borr', lx: 21.875, lz: 82.752, diam: 16.5, spets: 180 },
    { name: 'SLÄTSTÅL_inv_10', typ: 'inv', lx: 28.217, lz: 35.411, r: 0.4, vinkel: 93, platt: 55, plattl: 11, minhal: 10 },
    { name: 'SLÄTSTÅL_INV_40', typ: 'inv', lx: 6.616, lz: 241.247, r: 0.4, vinkel: 93, platt: 55, plattl: 11, minhal: 40 },
    { name: 'SLÄTSTÅL_inv_8', typ: 'inv', lx: 28.396, lz: 44.364, r: 0.4, vinkel: 93, platt: 55, plattl: 6, minhal: 8 },
    { name: 'Gängstål_INV_1.5', typ: 'ganga', lx: 20.5, lz: 60.0, r: 0, sida: 'inv', minhal: 16 },
    { name: 'GÄNGTAPP_M10', typ: 'tapp', lx: 0, lz: 95.0, diam: 10, stigning: 1.5 },
    { name: 'SPIRALBORR_8,5', typ: 'borr', lx: 0, lz: 120.0, diam: 8.5, spets: 118 },
  ];

  // Exemplen skrivs med ZI = längd och ZRA = avstånd; header() gör om dem till ABS (version 2).
  function header(o) {
    const h = Object.assign({
      G: 'G54', amne: 'cyl', XA: 60, XI: 0, ZA: 1, ZI: 70, ZB: -45,
      XRA: 1, ZRA: 1, XT: 150, ZT: 150, SC: 1, S1: 3000, ritning: null,
      ater: 'enkel', dubb: 'nej', vtp: 'WKS',
    }, o || {});
    h.ZI = h.ZA - h.ZI; h.ZRA = h.ZA + h.ZRA; h.hv = 2;
    return h;
  }

  // Programmet från bilderna (ECCENTRIC_R200_D35). Ämnet och djupen syns inte på
  // bilderna -- de är gissade så att programmet går att simulera.
  const EXEMPEL = {
    'ECCENTRIC_R200_D35': {
      header: header({ amne: 'ror', XA: 55, XI: 30, ZA: 1, ZI: 60, ZB: -38, S1: 2500 }),
      blocks: [
        { cyc: 'sv1', T: 'FINSKAR_UTV', F: 0.2, V: 60, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'plan', X0: 57, Z0: 1, X1: 28, Z1: 0, D: 1, UX: 0, UZ: 0 },
        { cyc: 'sv2', T: 'FINSKAR_UTV', F: 0.15, V: 140, vs: 'V', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 55, Z0: -0.75, X1: 47, Z1: -11.25, D: 1.5, UX: 0.2, UZ: 0.1, FS1: 0.4, R2: 0, FS3: 0.4 },
        { cyc: 'sv2', T: 'FINSKAR_UTV', F: 0.15, V: 140, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'längs', X0: 55, Z0: -0.75, X1: 47, Z1: -11.25, D: 1.5, UX: 0.2, UZ: 0.1, FS1: 0.4, R2: 0, FS3: 0.4 },
        { cyc: 'borr', T: 'KORTHOLSBORR_33', F: 0.2, V: 800, vs: 'S', Z0: 0, Z1: -35, spon: 'nej', DP: 5 },
        { cyc: 'sv1', T: 'SLÄTSTÅL_INV_20', F: 0.2, V: 70, vs: 'V', bearb: 'kompl', sida: 'inv', lage: 'längs', X0: 33, Z0: 0, X1: 35, Z1: -25, D: 1, UX: 0.1, UZ: 0.05 },
      ],
    },
    'OVNING_2_KONTUR': {
      header: header({ amne: 'cyl', XA: 50, XI: 0, ZA: 1, ZI: 70, ZB: -48 }),
      blocks: [
        { cyc: 'sv1', T: 'FINSKAR_UTV', F: 0.1, V: 200, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'plan', X0: 52, Z0: 1, X1: -1.6, Z1: 0, D: 1, UX: 0, UZ: 0 },
        { cyc: 'kontur', namn: 'AXELTAPP', X0: 0, Z0: 0, el: [
          { typ: 'rak', dir: 'X', X: 24, Z: 0, ov: 'FS', ovv: 1 },
          { typ: 'rak', dir: 'Z', X: 24, Z: -12, ov: 'R', ovv: 1 },
          { typ: 'rak', dir: 'XZ', X: 32, Z: -18, ov: '', ovv: 0 },
          { typ: 'rak', dir: 'Z', X: 32, Z: -25, ov: '', ovv: 0 },
          { typ: 'cirkel', X: 40, Z: -29, R: 4, dir: 'G2', ov: '', ovv: 0 },
          { typ: 'rak', dir: 'Z', X: 40, Z: -38, ov: '', ovv: 0 },
          { typ: 'rak', dir: 'X', X: 50, Z: -38, ov: '', ovv: 0 }] },
        { cyc: 'ksvarv', T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', KN: 'AXELTAPP', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 50, D: 2, UX: 0.2, UZ: 0.1 },
        { cyc: 'ksvarv', T: 'FINSKAR_UTV', F: 0.1, V: 220, vs: 'V', KN: 'AXELTAPP', bearb: 'fin', sida: 'utv', lage: 'längs', X0: 50, D: 2, UX: 0.2, UZ: 0.1 },
        { cyc: 'avst', T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', Z0: -42, X1: -1 },
      ],
    },
    'OVNING_3_VINKEL': {
      header: header({ amne: 'cyl', XA: 60, XI: 0, ZA: 1, ZI: 75, ZB: -50 }),
      blocks: [
        { cyc: 'sv1', T: 'FINSKAR_UTV', F: 0.1, V: 200, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'plan', X0: 62, Z0: 1, X1: -1.6, Z1: 0, D: 1, UX: 0, UZ: 0 },
        { cyc: 'sv1', T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'kompl', sida: 'utv', lage: 'längs', X0: 60, Z0: 0, X1: 50, Z1: -40, D: 2, UX: 0.2, UZ: 0.1 },
        { cyc: 'sv3', T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 50, Z0: 0, X1: 36, Z1: -20, A1: 2, A2: 20, K1: 'FS', V1: 1, K2: 'R', V2: 1, K3: 'FS', V3: 0.5, D: 2, UX: 0.2, UZ: 0.1 },
        { cyc: 'sv3', T: 'FINSKAR_UTV', F: 0.1, V: 220, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'längs', X0: 50, Z0: 0, X1: 36, Z1: -20, A1: 2, A2: 20, K1: 'FS', V1: 1, K2: 'R', V2: 1, K3: 'FS', V3: 0.5, D: 2, UX: 0.2, UZ: 0.1 },
        { cyc: 'frist', T: 'FINSKAR_UTV', F: 0.08, V: 150, vs: 'V', typ: 'E', X0: 50, Z0: -40, B: 4, DJ: 0.4, DJ2: 0.2, R: 1, A: 15 },
      ],
    },
    'OVNING_1_BUSSNING': {
      header: header({ amne: 'cyl', XA: 60, XI: 0, ZA: 1, ZI: 80, ZB: -50 }),
      blocks: [
        { cyc: 'sv1', T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'grov', sida: 'utv', lage: 'plan', X0: 62, Z0: 1, X1: -2.4, Z1: 0, D: 1, UX: 0, UZ: 0.1 },
        { cyc: 'sv1', T: 'FINSKAR_UTV', F: 0.1, V: 200, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'plan', X0: 62, Z0: 0.1, X1: -1.6, Z1: 0, D: 1, UX: 0, UZ: 0 },
        { cyc: 'sv2', T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 60, Z0: 0, X1: 50, Z1: -30, D: 2, UX: 0.2, UZ: 0.1, FS1: 1, R2: 0.8, FS3: 0.5 },
        { cyc: 'sv2', T: 'FINSKAR_UTV', F: 0.12, V: 200, vs: 'V', bearb: 'fin', sida: 'utv', lage: 'längs', X0: 60, Z0: 0, X1: 50, Z1: -30, D: 2, UX: 0.2, UZ: 0.1, FS1: 1, R2: 0.8, FS3: 0.5 },
        { cyc: 'borr', T: 'krtholsbor16,5sva', F: 0.1, V: 1200, vs: 'S', Z0: 0, Z1: -45, spon: 'ja', DP: 10 },
        { cyc: 'sv2', T: 'SLÄTSTÅL_inv_10', F: 0.12, V: 150, vs: 'V', bearb: 'kompl', sida: 'inv', lage: 'längs', X0: 16.5, Z0: 0, X1: 22, Z1: -20, D: 1, UX: 0.1, UZ: 0.05, FS1: 0.8, R2: 0, FS3: 0 },
        { cyc: 'spar', T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', sida: 'utv', X0: 50, Z0: -22, B: 4, DJ: 2 },
        { cyc: 'gang', T: 'Gängstål_UTV_3.0', P: 1.5, V: 100, vs: 'V', sida: 'utv', X0: 50, Z0: 0, Z1: -20, H1: 0.92, NN: 6, LW: 3 },
        { cyc: 'avst', T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', Z0: -40, X1: -1 },
      ],
    },
  };

  root.ST_DATA = { TOOLS, EXEMPEL, header };
  if (typeof module !== 'undefined') module.exports = root.ST_DATA;
})(typeof window !== 'undefined' ? window : globalThis);
