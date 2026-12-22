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
    num('D', 'D', 'INK', 'Största skärdjup per grovskär. Längs: radiellt. Plan: i Z. Cykeln delar upp i lika stora skär.', { show: isRough }),
    num('UX', 'UX', 'INK', 'Finbearbetningsmån i X som grovningen lämnar kvar (i tränaren: per sida).', { show: isRough }),
    num('UZ', 'UZ', 'INK', 'Finbearbetningsmån i Z som grovningen lämnar kvar.', { show: isRough }),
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
        tog('G', 'NF', [['G54', '1   G54'], ['G55', '2   G55'], ['G56', '3   G56'], ['G57', '4   G57']], 'Nollpunktsförflyttning (NF) som programmet använder. Den sätts i Maskin → 0-pkt operat.', { unit: 'mm' }),
        tog('amne', 'Råämne', [['cyl', 'Cylinder'], ['ror', 'Rör']], 'Tryck för att växla. Råämnets form: massiv cylinder eller rör.'),
        num('XA', 'XY', 'ABS', 'Råämnets ytterdiameter.'),
        num('XI', 'XI', 'ABS', 'Rörets innerdiameter (hålet).', { show: h => h.amne === 'ror' }),
        num('ZA', 'ZY', 'ABS', 'Råämnets framkant i Z. 1.000 betyder 1 mm övermått framför planytan (Z0).'),
        num('ZI', 'ZI', 'ABS', 'Råämnets bakre ände i Z (ABS), t.ex. -36.300.'),
        num('ZB', 'ZB', 'ABS', 'Bearbetningsmått: hur långt in i Z det får bearbetas (chuckbackarnas framkant).'),
        tog('ater', 'Återgång', [['enkel', 'enkel'], ['utokad', 'utökad']], 'Tryck för att växla. Hur verktyget drar sig tillbaka mellan stegen. Tränaren använder samma återdrag i båda lägena.'),
        num('XRA', 'XÅY', 'INK', 'Återdrag i X utanför råämnet mellan stegen (INK, räknat från råämnets yta).'),
        num('ZRA', 'ZÅY', 'ABS', 'Återdragsplan i Z (ABS). Mellan stegen åker verktyget hit framför detaljen.'),
        tog('dubb', 'Dubbdocka', [['nej', 'Nej'], ['ja', 'Ja']], 'Tryck för att växla. Om dubbdockan används. Tränaren ritar ingen dubbdocka.'),
        tog('vtp', 'VT-växelpkt', [['WKS', 'WKS'], ['MKS', 'MKS']], 'Tryck för att växla. WKS = verktygsväxlingspunkten anges mot nollpunkten. MKS = mot maskinens nollpunkt (i tränaren räknas den som WKS).'),
        num('XT', 'XT', 'ABS', 'Verktygsväxlingspunkt X (diameter). Hit åker revolvern innan den byter verktyg.'),
        num('ZT', 'ZT', 'ABS', 'Verktygsväxlingspunkt Z.'),
        { k: '_sc', label: 'Säkerhetsavstånd:', type: 'rubrik' },
        num('SC', 'SC', 'INK', 'Säkerhetsavstånd. Snabbgången stannar så här långt från materialet innan matningen tar över.'),
        { k: '_s', label: 'Varvtalsgränser', type: 'rubrik' },
        num('S1', 'S', 'v/min', 'Högsta tillåtna spindelvarvtal. Konstant skärhastighet tar aldrig mer än så här, viktigt vid plansvarvning mot centrum.'),
        { k: 'ritning', label: 'Ritning', type: 'image', help: 'Bild på detaljens ritning. Visas med knappen RITNING.' },
      ],
      summary: () => '',
    },
    sv1: { name: 'Svarvning 1', group: 'svarva', icon: 'sv', fields: SV_FIELDS(false), path: pathSvarv },
    sv2: { name: 'Svarvning 2', group: 'svarva', icon: 'sv', fields: SV_FIELDS(true), path: pathSvarv },
    sv3: {
      name: 'Svarvning 3', group: 'svarva', icon: 'sv', path: pathSv3,
      fields: [
        ...T_F_V,
        tog('bearb', 'Bearbetning', [['grov', '▽'], ['fin', '▽▽▽'], ['kompl', '▽+▽▽▽']], 'Tryck i fältet för att växla. ▽ = grov, ▽▽▽ = fin, ▽+▽▽▽ = båda.'),
        tog('sida', 'Läge', [['utv', 'utvändig'], ['inv', 'invändig']], 'Tryck i fältet för att växla. Utvändig ansats eller invändig (i ett hål).'),
        tog('lage', '', [['längs', 'längs'], ['plan', 'plan']], 'Längs: skären går i Z. (Plan finns inte i tränaren än.)'),
        num('X0', 'X0', 'ABS', 'Startdiameter: ämnets diameter (utvändigt) eller hålets diameter (invändigt).'),
        num('Z0', 'Z0', 'ABS', 'Ansatsens början i Z, oftast planytan 0.'),
        num('X1', 'X1', 'ABS', 'Diametern vid Z0 (där den koniska/cylindriska ytan börjar).'),
        num('Z1', 'Z1', 'ABS', 'Där ytan slutar och ansatsen börjar.'),
        num('A1', 'α1', '°', 'Konvinkel för ytan mellan Z0 och Z1. 0 = cylindrisk. Positiv: diametern växer in mot ansatsen (utvändigt) / minskar (invändigt).'),
        num('A2', 'α2', '°', 'Ansatsens lutning från lodrätt. 0 = rak (90°) ansats. Positiv: ansatsen lutar in mot chucken.'),
        tog('K1', 'Hörn 1', [['FS', 'FS1 fas'], ['R', 'R1 radie']], 'Tryck för att växla mellan fas och radie i hörn 1 (vid Z0 på X1).'),
        num('V1', 'FS1/R1', 'mm', 'Fasens längd eller radiens storlek i hörn 1. 0 = skarpt hörn.'),
        tog('K2', 'Hörn 2', [['FS', 'FS2 fas'], ['R', 'R2 radie']], 'Tryck för att växla mellan fas och radie i hörn 2 (där ytan möter ansatsen).'),
        num('V2', 'FS2/R2', 'mm', 'Fasens längd eller radiens storlek i hörn 2. 0 = skarpt hörn.'),
        tog('K3', 'Hörn 3', [['FS', 'FS3 fas'], ['R', 'R3 radie']], 'Tryck för att växla mellan fas och radie i hörn 3 (ansatsens ytterkant).'),
        num('V3', 'FS3/R3', 'mm', 'Fasens längd eller radiens storlek i hörn 3. 0 = skarpt hörn.'),
        num('D', 'D', 'INK', 'Största skärdjup per grovskär (radiellt).', { show: isRough }),
        num('UX', 'UX', 'INK', 'Finbearbetningsmån i X (per sida i tränaren).', { show: isRough }),
        num('UZ', 'UZ', 'INK', 'Finbearbetningsmån i Z.', { show: isRough }),
      ],
    },
    frist: {
      name: 'Fristick', group: 'svarva', icon: 'frist', path: pathFristick,
      fields: [
        ...T_F_V,
        tog('typ', 'Form', [['E', 'Form E (DIN 509)'], ['F', 'Form F (DIN 509)'], ['G', 'Gängfrigång']], 'Tryck för att växla. E: frigång i cylindern vid en ansats. F: även in i ansatsens planyta. Gängfrigång: där en gänga ska ta slut.'),
        num('X0', 'X0', 'ABS', 'Cylinderns diameter där fristicket ligger.'),
        num('Z0', 'Z0', 'ABS', 'Ansatsens planyta (där fristicket slutar).'),
        num('B', 'B', 'mm', 'Fristickets bredd i Z, mätt från ansatsen. Ta måttet från ritningen eller DIN-tabellen.'),
        num('DJ', 't1', 'mm', 'Djup i cylindern (radiellt). Från ritningen eller DIN-tabellen.'),
        num('DJ2', 't2', 'mm', 'Djup in i ansatsens planyta (form F).', { show: (b) => b.typ === 'F' }),
        num('R', 'R', 'mm', 'Radie i botten mot ansatsen.'),
        num('A', 'α', '°', 'Utloppets vinkel mot detaljens axel (DIN 509: 15°). Kontrollera mot ritningen.'),
      ],
    },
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
    cirm: {
      name: 'Cirkel mittp.', group: 'rak', icon: 'cirkel', path: null,
      fields: [
        num('X', 'X', 'ABS', 'Cirkelns slutpunkt X (diameter).'),
        num('Z', 'Z', 'ABS', 'Cirkelns slutpunkt Z.'),
        num('I', 'I', 'ink', 'Mittpunktens läge i X, räknat från startpunkten och i RADIE (inte diameter), som i G-kod.'),
        num('K', 'K', 'ink', 'Mittpunktens läge i Z, räknat från startpunkten.'),
        tog('dir', 'Riktning', [['G2', 'G2 medurs'], ['G3', 'G3 moturs']], 'G2 = medurs, G3 = moturs, sett i simuleringens vy (X uppåt, Z åt höger).'),
        num('F', 'F', 'mm/v', 'Matning.'),
      ],
    },
    cirr: {
      name: 'Cirkel radie', group: 'rak', icon: 'cirkel', path: null,
      fields: [
        num('X', 'X', 'ABS', 'Cirkelns slutpunkt X (diameter).'),
        num('Z', 'Z', 'ABS', 'Cirkelns slutpunkt Z.'),
        num('R', 'R', 'mm', 'Cirkelns radie. Positiv = den korta bågen, negativ = den långa.'),
        tog('dir', 'Riktning', [['G2', 'G2 medurs'], ['G3', 'G3 moturs']], 'G2 = medurs, G3 = moturs, sett i simuleringens vy (X uppåt, Z åt höger).'),
        num('F', 'F', 'mm/v', 'Matning.'),
      ],
    },
    kontur: {
      name: 'Kontur', group: 'kontur', icon: 'kontur', path: null,
      fields: [], // egen editor i appen
    },
    ksvarv: {
      name: 'Svarvning', group: 'kontur', icon: 'ksvarv', path: pathKontur,
      fields: [
        ...T_F_V,
        { k: 'KN', label: 'Kontur', type: 'kref', help: 'Vilken kontur som ska svarvas. Konturen måste ligga före i programmet (Kontur svarvn → Ny kontur).' },
        tog('bearb', 'Bearbetning', [['grov', '▽'], ['fin', '▽▽▽'], ['kompl', '▽+▽▽▽']], 'Tryck i fältet för att växla. ▽ = grov, ▽▽▽ = fin längs konturen, ▽+▽▽▽ = båda.'),
        tog('sida', 'Läge', [['utv', 'utvändig'], ['inv', 'invändig']], 'Tryck i fältet för att växla. Utvändig kontur eller invändig (i ett hål).'),
        tog('lage', '', [['längs', 'längs'], ['plan', 'plan']], 'Längs: skären går i Z. (Plan finns inte i tränaren än.)'),
        num('X0', 'XA', 'ABS', 'Råämnets diameter där grovningen börjar. Utvändig: ytterdiametern. Invändig: hålets diameter.', { show: isRough }),
        num('D', 'D', 'INK', 'Största skärdjup per grovskär (radiellt).', { show: isRough }),
        num('UX', 'UX', 'mm', 'Finbearbetningsmån i X som grovningen lämnar (per sida i tränaren).', { show: isRough }),
        num('UZ', 'UZ', 'mm', 'Finbearbetningsmån i Z som grovningen lämnar.', { show: isRough }),
      ],
    },
    polar: {
      name: 'Rak polär', group: 'rak', icon: 'polar', path: null,
      fields: [
        num('XP', 'X pol', 'ABS', 'Polens (mittpunktens) X, diameter.'),
        num('ZP', 'Z pol', 'ABS', 'Polens Z.'),
        num('L', 'L', 'mm', 'Avståndet från polen till målpunkten (radie i polärkoordinater).'),
        num('A', 'α', '°', 'Vinkeln till målpunkten, räknat från Z+ (åt höger) och moturs (uppåt = 90°).'),
        tog('G', '', [['1', 'matning'], ['0', 'snabbgång']], 'Matning eller snabbgång.'),
        num('F', 'F', 'mm/v', 'Matning.', { show: (b) => b.G !== '0' }),
      ],
    },
    korfran: {
      name: 'Kör från', group: 'rak', icon: 'korfran', path: null,
      fields: [
        tog('M', 'Kör till', [['Z', 'Återdrag i Z (ZRA)'], ['XZ', 'Återdrag i Z och X'], ['T', 'Verktygsväxlingspunkt']], 'Tryck för att växla. Var verktyget ska åka i snabbgång, t.ex. efter Rak/Cirkel-steg innan nästa cykel.'),
      ],
    },
    brotsch: {
      name: 'Borra Brotsch', group: 'borra', icon: 'borr', path: pathBrotsch,
      fields: [
        ...T_F_V,
        tog('typ', 'Bearbetning', [['borra', 'Borra'], ['brotsch', 'Brotscha']], 'Borra: backar ut i snabbgång. Brotscha: backar ut med matning så att hålets yta inte repas.'),
        num('Z0', 'Z0', 'ABS', 'Var bearbetningen börjar, oftast planytan 0.'),
        num('Z1', 'Z1', 'ABS', 'Djup (ABS).'),
        num('DT', 'DT', 's', 'Uppehållstid i botten (sekunder), så att botten blir ren.'),
        num('FR', 'F ut', 'mm/v', 'Matning ut ur hålet vid brotschning.', { show: (b) => b.typ === 'brotsch' }),
      ],
    },
    kinst: {
      name: 'Kontur-instick', group: 'kontur', icon: 'kinst', path: (b, H, t, w, tag, pc) => pathInstick(b, H, t, w, tag, pc, false),
      fields: [
        ...T_F_V,
        { k: 'KN', label: 'Kontur', type: 'kref', help: 'Konturen som ska stickas (Kontur svarvn → Ny kontur).' },
        tog('bearb', 'Bearbetning', [['grov', '▽'], ['fin', '▽▽▽'], ['kompl', '▽+▽▽▽']], 'Tryck för att växla. ▽ = stick bredvid varandra, ▽▽▽ = fin längs konturen.'),
        num('X0', 'XA', 'ABS', 'Diametern där stickningen börjar (ytan).'),
        num('UX', 'UX', 'mm', 'Mån som grovstickningen lämnar (radiellt).', { show: isRough }),
      ],
    },
    kinsv: {
      name: 'Instick-svarvning', group: 'kontur', icon: 'kinst', path: (b, H, t, w, tag, pc) => pathInstick(b, H, t, w, tag, pc, true),
      fields: [
        ...T_F_V,
        { k: 'KN', label: 'Kontur', type: 'kref', help: 'Konturen som ska bearbetas (Kontur svarvn → Ny kontur).' },
        tog('bearb', 'Bearbetning', [['grov', '▽'], ['fin', '▽▽▽'], ['kompl', '▽+▽▽▽']], 'Tryck för att växla. ▽ = sticka och svarva i sidled, ▽▽▽ = fin längs konturen.'),
        num('X0', 'XA', 'ABS', 'Diametern där bearbetningen börjar (ytan).'),
        num('UX', 'UX', 'mm', 'Mån som grovningen lämnar (radiellt).', { show: isRough }),
      ],
    },
    inst: {
      name: 'Inställningar', group: 'diverse', icon: 'inst', path: null,
      fields: [
        num('SC', 'SC', 'mm', 'Nytt säkerhetsavstånd från och med detta steg.'),
        num('XRA', 'XÅY', 'INK', 'Nytt återdrag i X.'),
        num('ZRA', 'ZÅY', 'ABS', 'Nytt återdragsplan i Z (ABS).'),
        num('S1', 'S1', 'varv/min', 'Ny varvtalsgräns.'),
      ],
    },
    upprepa: {
      name: 'Upprepa', group: 'diverse', icon: 'upprepa', path: null,
      fields: [
        num('FRAN', 'Från N', '', 'Första steget som ska upprepas (N-numret i listan).'),
        num('TILL', 'Till N', '', 'Sista steget som ska upprepas.'),
        num('ANT', 'Antal', 'gånger', 'Hur många gånger stegen körs en gång till.'),
      ],
    },
    uprog: {
      name: 'Underprogram', group: 'diverse', icon: 'uprog', path: null,
      fields: [
        { k: 'P', label: 'Program', type: 'pref', help: 'Programmet som anropas. Dess steg körs här, med det här programmets ämne.' },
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
    sv3: { T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', bearb: 'kompl', sida: 'utv', lage: 'längs', X0: 60, Z0: 0, X1: 44, Z1: -20, A1: 3, A2: 15, K1: 'FS', V1: 1, K2: 'R', V2: 1, K3: 'FS', V3: 0.5, D: 2, UX: 0.2, UZ: 0.1 },
    frist: { T: 'FINSKAR_UTV', F: 0.08, V: 150, vs: 'V', typ: 'E', X0: 40, Z0: -20, B: 4, DJ: 0.4, DJ2: 0.2, R: 1, A: 15 },
    spar: { T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', sida: 'utv', X0: 50, Z0: -10, B: 3, DJ: 2 },
    gang: { T: 'Gängstål_UTV_3.0', P: 1.5, V: 100, vs: 'V', sida: 'utv', X0: 50, Z0: 0, Z1: -15, H1: 0.92, NN: 6, LW: 3 },
    avst: { T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', Z0: -40, X1: -1 },
    borr: { T: 'krtholsbor16,5sva', F: 0.1, V: 1000, vs: 'S', Z0: 0, Z1: -30, spon: 'nej', DP: 10 },
    gcent: { T: 'GÄNGTAPP_M10', P: 1.5, V: 300, vs: 'S', Z0: 0, Z1: -15 },
    verktyg: { T: 'FINSKAR_UTV', V: 150, vs: 'V' },
    polar: { XP: 0, ZP: 0, L: 30, A: 90, G: '1', F: 0.1 },
    korfran: { M: 'Z' },
    brotsch: { T: 'krtholsbor16,5sva', F: 0.1, V: 600, vs: 'S', typ: 'brotsch', Z0: 0, Z1: -20, DT: 0.5, FR: 0.2 },
    kinst: { T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', KN: '', bearb: 'kompl', X0: 60, UX: 0.1 },
    kinsv: { T: 'STICKSTÅL_3mm_L26', F: 0.05, V: 100, vs: 'V', KN: '', bearb: 'kompl', X0: 60, UX: 0.1 },
    inst: { SC: 1, XRA: 1, ZRA: 2, S1: 3000 },
    upprepa: { FRAN: 10, TILL: 10, ANT: 1 },
    uprog: { P: '' },
    cirm: { X: 50, Z: -20, I: 0, K: -5, dir: 'G2', F: 0.1 },
    cirr: { X: 50, Z: -20, R: 5, dir: 'G2', F: 0.1 },
    kontur: { namn: 'KONTUR_1', X0: 0, Z0: 0, el: [
      { typ: 'rak', dir: 'X', X: 40, Z: 0, ov: 'FS', ovv: 1 },
      { typ: 'rak', dir: 'Z', X: 40, Z: -20, ov: '', ovv: 0 },
      { typ: 'rak', dir: 'X', X: 50, Z: -20, ov: '', ovv: 0 },
      { typ: 'rak', dir: 'Z', X: 50, Z: -35, ov: '', ovv: 0 },
      { typ: 'rak', dir: 'X', X: 60, Z: -35, ov: '', ovv: 0 }] },
    ksvarv: { T: 'GROVSKAR', F: 0.25, V: 180, vs: 'V', KN: '', bearb: 'grov', sida: 'utv', lage: 'längs', X0: 60, D: 2, UX: 0.2, UZ: 0.1 },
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
      case 'sv3': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} ${b.lage} α1=${fmtN(b.A1)} α2=${fmtN(b.A2)}${b.sida === 'inv' ? ' inv' : ''}`;
      case 'frist': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} form ${b.typ === 'G' ? 'gänga' : b.typ} Z0=${fmtN(b.Z0)}`;
      case 'gang': return `T=${b.T} P=${fmtN(b.P)} ${vsTxt(b)} ${b.sida === 'inv' ? 'inv' : 'utv'} Z1=${fmtN(b.Z1)}`;
      case 'avst': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} Z0=${fmtN(b.Z0)}`;
      case 'borr': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} Z0=${fmtN(b.Z0)} Z1=${fmtN(b.Z1)}`;
      case 'gcent': return `T=${b.T} P=${fmtN(b.P)} ${vsTxt(b)} Z1=${fmtN(b.Z1)}`;
      case 'verktyg': return `T=${b.T} ${vsTxt(b)}`;
      case 'polar': return `pol X${fmtN(b.XP)} Z${fmtN(b.ZP)} L=${fmtN(b.L)} α=${fmtN(b.A)}° ${b.G === '0' ? 'snabbgång' : 'F' + fmtN(b.F) + '/v'}`;
      case 'korfran': return { Z: 'återdrag Z', XZ: 'återdrag X och Z', T: 'till verktygsväxlingspunkten' }[b.M] || '';
      case 'brotsch': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} ${b.typ === 'brotsch' ? 'brotscha' : 'borra'} Z1=${fmtN(b.Z1)} DT=${fmtN(b.DT)}s`;
      case 'kinst': case 'kinsv': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} ${b.KN || '?'}`;
      case 'inst': return `SC=${fmtN(b.SC)} XRA=${fmtN(b.XRA)} ZRA=${fmtN(b.ZRA)} S1=${fmtN(b.S1)}`;
      case 'upprepa': return `N${fmtN(b.FRAN)} – N${fmtN(b.TILL)}  ${fmtN(b.ANT)} gång(er) till`;
      case 'uprog': return `${b.P || '?'}`;
      case 'rak': return `X${fmtN(b.X)} Z${fmtN(b.Z)} ${b.G === '0' ? 'snabbgång' : 'F' + fmtN(b.F) + '/v'}`;
      case 'cirm': return `${b.dir} X${fmtN(b.X)} Z${fmtN(b.Z)} I${fmtN(b.I)} K${fmtN(b.K)} F${fmtN(b.F)}/v`;
      case 'cirr': return `${b.dir} X${fmtN(b.X)} Z${fmtN(b.Z)} R${fmtN(b.R)} F${fmtN(b.F)}/v`;
      case 'kontur': return `${b.namn}  start X${fmtN(b.X0)} Z${fmtN(b.Z0)}  ${(b.el || []).length} element`;
      case 'ksvarv': return `T=${b.T} F${fmtN(b.F)}/v ${vsTxt(b)} ${b.lage} ${b.KN || '?'}${b.sida === 'inv' ? ' inv' : ''}`;
      default: return '';
    }
  }

  function listName(b) {
    if (b.cyc === 'sv1' || b.cyc === 'sv2' || b.cyc === 'sv3' || b.cyc === 'frist' || b.cyc === 'spar' || b.cyc === 'gang' || b.cyc === 'avst') return 'Svarva';
    if (b.cyc === 'borr') return 'Borra centrum';
    if (b.cyc === 'gcent') return 'Gänga centrum';
    if (b.cyc === 'verktyg') return 'Verktyg';
    if (b.cyc === 'polar') return 'Rak polär';
    if (b.cyc === 'korfran') return 'Kör från';
    if (b.cyc === 'brotsch') return b.typ === 'brotsch' ? 'Brotscha' : 'Borra';
    if (b.cyc === 'kinst') return 'Instick';
    if (b.cyc === 'kinsv') return 'Instick-svarv';
    if (b.cyc === 'inst') return 'Inställningar';
    if (b.cyc === 'upprepa') return 'Upprepa';
    if (b.cyc === 'uprog') return 'Underprogram';
    if (b.cyc === 'rak') return 'Rak';
    if (b.cyc === 'cirm' || b.cyc === 'cirr') return 'Cirkel';
    if (b.cyc === 'kontur') return 'Kontur';
    if (b.cyc === 'ksvarv') return 'Svarva';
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


  // ---------------------------------------------------------------- geometri
  // Punkter i (z, r): z åt höger, r (radie) uppåt. G2 = medurs i den vyn.
  function arcByRadius(a, b, R, dir) {
    const dz = b.z - a.z, dr = b.r - a.r, L = Math.hypot(dz, dr);
    const Ra = Math.abs(R);
    if (!(L > 1e-9) || !(Ra > 0) || L > 2 * Ra + 1e-6) return null;
    const h = Math.sqrt(Math.max(0, Ra * Ra - (L / 2) * (L / 2)));
    const nz = -dr / L, nr = dz / L; // vänsternormal
    let sgn = dir === 'G2' ? -1 : 1;
    if (R < 0) sgn = -sgn;
    const c = { z: (a.z + b.z) / 2 + sgn * nz * h, r: (a.r + b.r) / 2 + sgn * nr * h };
    return arcByCenter(a, b, c, dir);
  }
  function arcByCenter(a, b, c, dir) {
    const R = Math.hypot(a.z - c.z, a.r - c.r);
    let a1 = Math.atan2(a.r - c.r, a.z - c.z), a2 = Math.atan2(b.r - c.r, b.z - c.z);
    if (dir === 'G2') { while (a2 >= a1 - 1e-9) a2 -= 2 * Math.PI; } else { while (a2 <= a1 + 1e-9) a2 += 2 * Math.PI; }
    const n = Math.max(2, Math.ceil(Math.abs(a2 - a1) / (Math.PI / 36)));
    const pts = [];
    for (let i = 1; i <= n; i++) { const t = a1 + (a2 - a1) * (i / n); pts.push({ z: c.z + R * Math.cos(t), r: c.r + R * Math.sin(t) }); }
    pts[pts.length - 1] = { z: b.z, r: b.r };
    return { pts, c, R, endErr: Math.abs(Math.hypot(b.z - c.z, b.r - c.r) - R) };
  }

  // Konturen som polylinje med fas/radie i hörnen mellan raka element.
  function contourPoints(k) {
    const warns = [];
    const segs = [];
    let cur = { z: +k.Z0, r: (+k.X0) / 2 };
    (k.el || []).forEach((e, i) => {
      const b = { z: +e.Z, r: (+e.X) / 2 };
      if (!isFinite(b.z) || !isFinite(b.r)) { warns.push(`Element ${i + 1}: X eller Z saknas.`); return; }
      if (e.typ === 'cirkel') {
        const arc = arcByRadius(cur, b, +e.R, e.dir || 'G2');
        if (!arc) { warns.push(`Element ${i + 1} (cirkel): radien R=${e.R} räcker inte mellan punkterna.`); segs.push({ type: 'line', a: cur, b, el: i, ov: e.ov, ovv: e.ovv }); }
        else segs.push({ type: 'arc', a: cur, b, pts: arc.pts, el: i, ov: e.ov, ovv: e.ovv });
      } else segs.push({ type: 'line', a: cur, b, el: i, ov: e.ov, ovv: +e.ovv || 0 });
      cur = b;
    });
    // hörn
    const out = [{ z: +k.Z0, r: (+k.X0) / 2, el: -1 }];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], nx = segs[i + 1];
      let end = s.b, extra = [];
      if (nx && s.ov && s.ovv > 0) {
        if (s.type === 'line' && nx.type === 'line') {
          const L1 = Math.hypot(s.b.z - s.a.z, s.b.r - s.a.r), L2 = Math.hypot(nx.b.z - nx.a.z, nx.b.r - nx.a.r);
          const u = { z: (s.b.z - s.a.z) / L1, r: (s.b.r - s.a.r) / L1 }, v = { z: (nx.b.z - nx.a.z) / L2, r: (nx.b.r - nx.a.r) / L2 };
          const cr = u.z * v.r - u.r * v.z, dot = Math.max(-1, Math.min(1, u.z * v.z + u.r * v.r));
          const phi = Math.acos(dot);
          if (phi > 1e-3) {
            const t = s.ov === 'R' ? s.ovv * Math.tan(phi / 2) : s.ovv;
            if (t < L1 - 1e-6 && t < L2 - 1e-6) {
              end = { z: s.b.z - u.z * t, r: s.b.r - u.r * t };
              const nb = { z: s.b.z + v.z * t, r: s.b.r + v.r * t };
              if (s.ov === 'R') {
                const sg = cr > 0 ? 1 : -1;
                const c = { z: end.z + sg * -u.r * s.ovv, r: end.r + sg * u.z * s.ovv };
                const arc = arcByCenter(end, nb, c, cr > 0 ? 'G3' : 'G2');
                extra = arc.pts;
              } else extra = [nb];
              nx.a = nb;
            } else warns.push(`Element ${s.el + 1}: ${s.ov === 'R' ? 'radien' : 'fasen'} ${s.ovv} får inte plats.`);
          }
        } else warns.push(`Element ${s.el + 1}: fas/radie mot en cirkel finns inte i tränaren, hörnet blir skarpt.`);
      }
      if (s.type === 'arc') {
        // båge: om startpunkten flyttats av föregående övergång, räkna om
        s.pts.forEach((p, j) => { if (j < s.pts.length - 1) out.push(Object.assign({ el: s.el }, p)); });
        out.push(Object.assign({ el: s.el }, end));
      } else out.push(Object.assign({ el: s.el }, end));
      extra.forEach((p) => out.push(Object.assign({ el: s.el, ov: true }, p)));
    }
    return { pts: out, warns };
  }

  function pathKontur(b, H, t, warn, tag, prog) {
    const pts = [];
    const k = (prog.blocks || []).find((x) => x.cyc === 'kontur' && x.namn === b.KN);
    if (!k) { warn(`${tag}: konturen "${b.KN || ''}" finns inte. Lägg en kontur före (Kontur svarvn → Ny kontur).`); return pts; }
    if (b.lage === 'plan') { warn(`${tag}: konturplansvarvning finns inte i tränaren än, välj längs.`); return pts; }
    const cp = contourPoints(k);
    cp.warns.forEach((w) => warn(`${tag} (${k.namn}): ${w}`));
    const P = cp.pts;
    if (P.length < 2) { warn(`${tag}: konturen har inga element.`); return pts; }
    return contourCut(P, b, H, warn, tag, {});
  }

  // Grov- och finsvarvning efter en polylinje P (z, r). Används av Kontur svarvn och Svarvning 3.
  function contourCut(P, b, H, warn, tag, o) {
    const pts = [];
    const ext = b.sida !== 'inv';
    const dir = ext ? 1 : -1;
    const SC = H.SC;
    const rough = b.bearb !== 'fin', fin = b.bearb !== 'grov';
    const ux = b.bearb === 'fin' ? 0 : (+b.UX || 0), uz = b.bearb === 'fin' ? 0 : (+b.UZ || 0);
    const zFront = Math.max(...P.map((p) => p.z)) + SC;
    // ficka? (utvändigt: radien får inte minska inåt)
    for (let i = 1; i < P.length && !o.ingenFicka; i++) {
      if (P[i].z < P[i - 1].z - 1e-6 && dir * (P[i].r - P[i - 1].r) < -1e-6) { warn(`${tag}: konturen har en ficka (underskärning). Grovningen lämnar material där, finsvarvningen tar resten.`); break; }
    }
    const f = (p, rr) => (ext ? p.r + ux - rr : rr - (p.r - ux));
    const zStop = (rr) => {
      if (f(P[0], rr) >= 0) return null;
      for (let i = 1; i < P.length; i++) {
        const fa = f(P[i - 1], rr), fb = f(P[i], rr);
        if (fa < 0 && fb >= 0) { const q = -fa / (fb - fa); return P[i - 1].z + q * (P[i].z - P[i - 1].z); }
      }
      return P[P.length - 1].z;
    };
    if (rough) {
      const D = +b.D;
      if (!(D > 0)) { warn(`${tag}: D (skärdjup) saknas.`); return pts; }
      const rStock = (+b.X0) / 2;
      const rLim = o.rLim != null ? o.rLim + (ext ? ux : -ux) : (ext ? Math.min(...P.map((p) => p.r)) + ux : Math.max(...P.map((p) => p.r)) - ux);
      const total = ext ? rStock - rLim : rLim - rStock;
      if (total > 1e-6) {
        const n = Math.ceil(total / D - 1e-9), step = total / n;
        for (let i = 1; i <= n; i++) {
          const rr = rStock - dir * step * i;
          const zs = zStop(rr);
          if (zs == null) continue;
          const zEnd = zs + uz;
          if (zEnd >= zFront - SC - 1e-6) continue;
          const x = 2 * rr;
          pts.push({ x, z: zFront, rapid: true });
          pts.push({ x, z: zEnd, rapid: false });
          pts.push({ x: x + dir * 1, z: zEnd + 0.5, rapid: false });
          pts.push({ x: x + dir * 1, z: zFront, rapid: true });
        }
      } else if (total < -1e-6) warn(`${tag}: XA (råämnet) ligger redan innanför konturen.`);
    }
    if (fin) {
      pts.push({ x: 2 * P[0].r, z: P[0].z + SC, rapid: true });
      if (o.startFas) pts.push({ x: 2 * P[0].r, z: P[0].z, rapid: false });
      P.forEach((p) => pts.push({ x: 2 * p.r, z: p.z, rapid: false }));
      const last = P[P.length - 1];
      pts.push({ x: Math.max(0, 2 * last.r + dir * 2 * SC), z: last.z, rapid: false });
    }
    return pts;
  }


  // Svarvning 3: ansats med konvinkel α1, ansatsvinkel α2 och fas/radie i tre hörn.
  function sv3Kontur(b) {
    const ext = b.sida !== 'inv', dir = ext ? 1 : -1;
    const tan = (g) => Math.tan(((+g || 0) * Math.PI) / 180);
    const r0 = b.X0 / 2, r1 = b.X1 / 2, L = b.Z0 - b.Z1;
    const r1e = r1 + dir * L * tan(b.A1);
    const z3 = b.Z1 - Math.abs(r0 - r1e) * tan(b.A2);
    const c1 = +b.V1 || 0, c3 = +b.V3 || 0;
    const rs = Math.max(0, r1 - dir * (c1 + 0.5));
    return {
      namn: 'SV3', X0: 2 * rs, Z0: b.Z0, el: [
        { typ: 'rak', X: b.X1, Z: b.Z0, ov: c1 > 0 ? b.K1 : '', ovv: c1 },
        { typ: 'rak', X: 2 * r1e, Z: b.Z1, ov: (+b.V2 || 0) > 0 ? b.K2 : '', ovv: +b.V2 || 0 },
        { typ: 'rak', X: b.X0, Z: z3, ov: c3 > 0 ? b.K3 : '', ovv: c3 },
        { typ: 'rak', X: b.X0, Z: z3 - (c3 + 1), ov: '', ovv: 0 },
      ], r1e, z3,
    };
  }
  function pathSv3(b, H, t, warn, tag) {
    if (b.lage === 'plan') { warn(`${tag}: Svarvning 3 plan finns inte i tränaren än, välj längs.`); return []; }
    const ext = b.sida !== 'inv';
    if (!(b.Z1 < b.Z0)) warn(`${tag}: Z1 ska ligga innanför Z0 (mer minus).`);
    const k = sv3Kontur(b);
    if (ext ? !(2 * k.r1e < b.X0) : !(2 * k.r1e > b.X0)) { warn(`${tag}: med α1=${b.A1}° når ytan förbi X0 innan Z1. Minska α1.`); return []; }
    const cp = contourPoints(k);
    cp.warns.forEach((w) => warn(`${tag}: ${w.replace(/Element (\d)/, 'Hörn $1')}`));
    return contourCut(cp.pts, b, H, warn, tag, { rLim: Math.min(b.X1, 2 * k.r1e) / 2 * (ext ? 1 : 0) + (ext ? 0 : Math.max(b.X1, 2 * k.r1e) / 2), ingenFicka: true, startFas: true });
  }

  // Fristick: frigång i hörnet mellan en cylinder (X0) och en ansats (Z0). Skärs i flera varv.
  function pathFristick(b, H, t, warn, tag) {
    const pts = [];
    const rs = b.X0 / 2, T1 = +b.DJ, B = +b.B, R = Math.max(0, +b.R || 0);
    const T2 = b.typ === 'F' ? Math.max(0, +b.DJ2 || 0) : 0;
    const ang = Math.max(5, Math.min(85, +b.A || 15));
    if (!(T1 > 0) || !(B > 0)) { warn(`${tag}: B och t1 måste vara större än 0.`); return pts; }
    const run = T1 / Math.tan((ang * Math.PI) / 180);
    if (run + Math.min(R, T1) > B + 1e-6) warn(`${tag}: utloppet (${run.toFixed(2)} mm vid ${ang}°) och radien får inte plats i bredden B=${B}.`);
    if (t.typ !== 'ytter') warn(`${tag}: ${t.name} är inget utvändigt svarvstål.`);
    const n = Math.max(1, Math.ceil(T1 / 0.25));
    const zA = b.Z0 + B;
    const xo = b.X0 + 2 * H.SC;
    const tag2 = { nocol: true, colMax: rs };
    for (let k = 1; k <= n; k++) {
      const q = k / n, d = T1 * q, zf = b.Z0 - T2 * q, Rd = Math.min(R, d);
      pts.push({ x: xo, z: zA + 0.5, rapid: true });
      pts.push(Object.assign({ x: b.X0, z: zA + 0.5, rapid: false }, tag2));
      pts.push(Object.assign({ x: b.X0, z: zA, rapid: false }, tag2));
      const zb = Math.max(zf + Rd, zA - d / Math.tan((ang * Math.PI) / 180));
      pts.push(Object.assign({ x: 2 * (rs - d), z: zb, rapid: false }, tag2));
      pts.push(Object.assign({ x: 2 * (rs - d), z: zf + Rd, rapid: false }, tag2));
      if (Rd > 0) {
        const arc = arcByCenter({ z: zf + Rd, r: rs - d }, { z: zf, r: rs - d + Rd }, { z: zf + Rd, r: rs - d + Rd }, 'G2');
        arc.pts.forEach((p) => pts.push(Object.assign({ x: 2 * p.r, z: p.z, rapid: false }, tag2)));
      }
      pts.push(Object.assign({ x: b.X0, z: zf, rapid: false }, tag2));
      if (T2 > 0) pts.push(Object.assign({ x: b.X0, z: b.Z0 + 0.3, rapid: false }, tag2));
      pts.push({ x: xo, z: T2 > 0 ? b.Z0 + 0.3 : zf, rapid: false, exit: true });
    }
    return pts;
  }


  function pathBrotsch(b, H, t, warn, tag) {
    if (t.typ !== 'borr') warn(`${tag}: ${t.name} är ingen borr/brotsch.`);
    const pts = [{ x: 0, z: b.Z0 + H.SC, rapid: true }, { x: 0, z: b.Z1, rapid: false }];
    if (+b.DT > 0) pts.push({ dwell: +b.DT });
    if (b.typ === 'brotsch') pts.push({ x: 0, z: b.Z0 + H.SC, rapid: false, fOverride: +b.FR || b.F });
    else pts.push({ x: 0, z: b.Z0 + H.SC, rapid: true });
    return pts;
  }

  // Kontur-instick och instickssvarvning med stickstål efter en kontur (utvändigt).
  function pathInstick(b, H, t, warn, tag, prog, sidled) {
    const pts = [];
    const k = (prog.blocks || []).find((x) => x.cyc === 'kontur' && x.namn === b.KN);
    if (!k) { warn(`${tag}: konturen "${b.KN || ''}" finns inte. Lägg en kontur före.`); return pts; }
    if (t.typ !== 'stick') { warn(`${tag}: ${t.name} är inget stickstål.`); return pts; }
    const P = contourPoints(k).pts;
    if (P.length < 2) return pts;
    const w = t.bredd || 3, rs = (+b.X0) / 2, SC = H.SC, xo = b.X0 + 2 * SC;
    const zHi = Math.max(...P.map((p) => p.z)), zLo = Math.min(...P.map((p) => p.z));
    if (zHi - zLo < w - 1e-6) warn(`${tag}: konturen är smalare än stickstålet (${w} mm).`);
    // största konturradie inom stålets bredd runt zc
    const rAt = (z) => { let r = null; for (let i = 1; i < P.length; i++) { const a = P[i - 1], c = P[i]; const lo = Math.min(a.z, c.z), hi = Math.max(a.z, c.z); if (z >= lo - 1e-9 && z <= hi + 1e-9) { const rr = hi - lo < 1e-9 ? Math.max(a.r, c.r) : a.r + ((z - a.z) / (c.z - a.z)) * (c.r - a.r); r = r == null ? rr : Math.max(r, rr); } } return r; };
    const rWin = (zc) => { let r = -Infinity; for (let i = 0; i <= 20; i++) { const z = zc - w / 2 + (w * i) / 20; const v = rAt(Math.min(zHi, Math.max(zLo, z))); if (v != null) r = Math.max(r, v); } P.forEach((p) => { if (p.z >= zc - w / 2 && p.z <= zc + w / 2) r = Math.max(r, p.r); }); return r; };
    const rough = b.bearb !== 'fin', fin = b.bearb !== 'grov';
    const ux = b.bearb === 'fin' ? 0 : (+b.UX || 0);
    const first = zHi - w / 2, last = zLo + w / 2;
    if (rough) {
      const n = Math.max(0, Math.ceil((first - last) / (0.8 * w)));
      const lista = [];
      for (let i = 0; i <= n; i++) lista.push(n ? first - ((first - last) * i) / n : first);
      let prev = null;
      lista.forEach((zc, i) => {
        const rt = rWin(zc) + ux;
        if (!(rt < rs)) { prev = null; return; }
        if (sidled && prev) { pts.push({ x: 2 * Math.max(rt, prev.rt), z: zc, rapid: false }); pts.push({ x: 2 * rt, z: zc, rapid: false }); }
        else { pts.push({ x: xo, z: zc, rapid: true }); pts.push({ x: 2 * rt, z: zc, rapid: false }); }
        if (!sidled || i === lista.length - 1) pts.push({ x: xo, z: zc, rapid: true });
        else pts.push({ x: 2 * rt + 1, z: zc, rapid: false });
        prev = { rt };
      });
      if (sidled && pts.length && !pts[pts.length - 1].rapid) pts.push({ x: xo, z: pts[pts.length - 1].z, rapid: true });
    }
    if (fin) {
      const steg = Math.max(2, Math.ceil((first - last) / 0.2));
      pts.push({ x: xo, z: first, rapid: true });
      for (let i = 0; i <= steg; i++) { const zc = first - ((first - last) * i) / steg; const rt = rWin(zc); if (rt < rs) pts.push({ x: 2 * rt, z: zc, rapid: false }); }
      pts.push({ x: xo, z: last, rapid: true });
    }
    return pts;
  }

  function rpmFor(mv, H) {
    if (mv.S) return Math.min(mv.S, H.S1 || 1e9);
    const d = Math.max(Math.abs(mv.xAvg || mv.x), 1);
    return Math.min(((mv.V || 100) * 1000) / (Math.PI * d), H.S1 || 1e9);
  }

  // Programhuvud version 2: ZI = råämnets bakre ände (ABS), ZRA = återdragsplan (ABS).
  function normHeader(h) {
    if (!h || h.hv === 2) return h;
    const ZA = +h.ZA || 0;
    h.ZI = ZA - (+h.ZI || 0);
    h.ZRA = ZA + (h.ZRA == null ? 1 : +h.ZRA);
    if (!h.ater) h.ater = 'enkel'; if (!h.dubb) h.dubb = 'nej'; if (!h.vtp) h.vtp = 'WKS';
    h.hv = 2;
    return h;
  }
  // R-parametrar: ett fält kan innehålla "R5" i stället för ett tal.
  function resolveR(b, rpar) {
    const o = {};
    for (const k in b) {
      const v = b[k];
      if (typeof v === 'string' && /^R\d+$/i.test(v)) o[k] = +((rpar || {})[v.toUpperCase()] || 0);
      else o[k] = v;
    }
    return o;
  }

  function buildPath(prog, tools, opts) {
    opts = opts || {};
    let H = normHeader(Object.assign({}, prog.header));
    const toolMap = {};
    tools.forEach(t => { toolMap[t.name] = t; });
    const moves = [];
    const warnings = [];
    const start = { x: +H.XT, z: +H.ZT };
    let pos = { x: start.x, z: start.z };   // programmerad position
    let act = { x: start.x, z: start.z };   // verklig (med förslitning)
    let curT = null;
    let ctx = { block: -1 };
    let zSafe = Math.max(+H.ZRA, +H.ZA + 0.5);
    const wear = () => { const t = ctx.tool && toolMap[ctx.tool]; return t ? { dx: +t.dx || 0, dz: +t.dz || 0 } : { dx: 0, dz: 0 }; };

    const push = (x, z, rapid, extra) => {
      if (!isFinite(x) || !isFinite(z)) return;
      const w = wear();
      const ax = x + w.dx, az = z + w.dz;
      if (Math.abs(ax - act.x) < 1e-9 && Math.abs(az - act.z) < 1e-9) { pos = { x, z }; return; }
      moves.push(Object.assign({ x0: act.x, z0: act.z, x: ax, z: az, rapid }, ctx, extra || {}));
      pos = { x, z }; act = { x: ax, z: az };
    };
    const dwell = (sek) => { if (sek > 0) moves.push(Object.assign({ x0: act.x, z0: act.z, x: act.x, z: act.z, rapid: false, dwell: sek }, ctx, { label: 'Uppehåll' })); };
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
    const needTool = (warn, tag) => { if (!curT) { warn(`${tag}: inget verktyg valt. Lägg ett Verktyg-steg (Rak Cirkel → Verktyg) före.`); return false; } return true; };

    function doBlock(b0, bi, pc, djup, prefix) {
      const b = resolveR(b0, opts.rpar);
      const def = CYCLES[b.cyc];
      const N = 5 * (bi + 2);
      const tag = `${prefix || ''}N${N} ${def ? def.name : b.cyc}`;
      const warn = (m) => warnings.push({ block: bi, msg: m });
      if (!def) return;
      if (b.cyc === 'rak') {
        if (!needTool(warn, tag)) return;
        ctx = Object.assign({}, ctx, { block: bi, F: +b.F, label: b.G === '0' ? 'Snabbgång' : 'Rak' });
        push(+b.X, +b.Z, b.G === '0');
        return;
      }
      if (b.cyc === 'polar') {
        if (!needTool(warn, tag)) return;
        ctx = Object.assign({}, ctx, { block: b0 === b ? bi : bi, F: +b.F, label: b.G === '0' ? 'Snabbgång polär' : 'Rak polär' });
        const a = ((+b.A || 0) * Math.PI) / 180;
        push(+b.XP + 2 * (+b.L) * Math.sin(a), +b.ZP + (+b.L) * Math.cos(a), b.G === '0');
        return;
      }
      if (b.cyc === 'cirm' || b.cyc === 'cirr') {
        if (!needTool(warn, tag)) return;
        ctx = Object.assign({}, ctx, { block: bi, F: +b.F, label: 'Cirkel' });
        const a = { z: pos.z, r: pos.x / 2 }, e = { z: +b.Z, r: (+b.X) / 2 };
        let arc;
        if (b.cyc === 'cirm') {
          arc = arcByCenter(a, e, { z: a.z + (+b.K), r: a.r + (+b.I) }, b.dir);
          if (arc.endErr > 0.01) warn(`${tag}: slutpunkten ligger ${arc.endErr.toFixed(3)} mm utanför cirkeln. Kontrollera X, Z, I och K.`);
        } else {
          arc = arcByRadius(a, e, +b.R, b.dir);
          if (!arc) { warn(`${tag}: radien R=${b.R} räcker inte från startpunkten till slutpunkten.`); push(+b.X, +b.Z, false); return; }
        }
        arc.pts.forEach((p) => push(2 * p.r, p.z, false));
        return;
      }
      if (b.cyc === 'korfran') {
        if (!needTool(warn, tag)) return;
        ctx = Object.assign({}, ctx, { block: bi, label: 'Kör från' });
        if (b.M === 'T') toChange();
        else { if (pos.z < zSafe) push(pos.x, zSafe, true); if (b.M === 'XZ') push(Math.max(pos.x, +H.XA + 2 * (+H.XRA || 1)), zSafe, true); }
        return;
      }
      if (b.cyc === 'inst') {
        ['SC', 'XRA', 'ZRA', 'S1'].forEach((k) => { if (b[k] != null && isFinite(b[k])) H[k] = +b[k]; });
        zSafe = Math.max(+H.ZRA, +H.ZA + 0.5);
        return;
      }
      if (b.cyc === 'upprepa') {
        const fran = Math.round(+b.FRAN / 5) - 2, till = Math.round(+b.TILL / 5) - 2, n = Math.max(0, Math.min(50, Math.round(+b.ANT || 0)));
        if (!(fran >= 0 && till >= fran && till < bi)) { warn(`${tag}: Från N${b.FRAN} till N${b.TILL} måste vara steg som ligger före detta steg.`); return; }
        for (let k = 0; k < n; k++) for (let j = fran; j <= till; j++) { if (pc.blocks[j].cyc !== 'upprepa') doBlock(pc.blocks[j], j, pc, djup, prefix); }
        return;
      }
      if (b.cyc === 'uprog') {
        const sub = (opts.programs || {})[b.P];
        if (!sub) { warn(`${tag}: programmet "${b.P || ''}" finns inte.`); return; }
        if (djup >= 3 || sub === prog) { warn(`${tag}: underprogram i för många nivåer (eller anropar sig själv).`); return; }
        if (sub.typ === 'gkod') { warn(`${tag}: G-kodprogram kan inte anropas som underprogram i tränaren.`); return; }
        sub.blocks.forEach((sb) => doBlock(sb, bi, sub, djup + 1, `${b.P}/`));
        return;
      }
      if (b.cyc === 'kontur') return;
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
      const pts = def.path(b, H, t, warn, tag, pc);
      if (!pts.length) return;
      approach(pts[0]);
      pts.forEach(p => {
        if (p.dwell) { dwell(p.dwell); return; }
        const extra = {};
        if (p.thread) { extra.thread = p.thread; extra.F = p.thread.P; }
        if (p.tap) { extra.tap = p.tap; extra.F = p.tap.P; }
        if (p.fOverride) extra.F = p.fOverride;
        if (p.partoff != null) extra.partoff = p.partoff;
        if (p.exit) { extra.exit = true; extra.F = 0.5; }
        if (p.nocol) { extra.nocol = true; extra.colMax = p.colMax; }
        push(p.x, p.z, p.rapid, extra);
      });
      if (pos.z < zSafe) push(pos.x, zSafe, true);
    }

    if (prog.typ === 'gkod') gkod(prog.text || '', { push, toolMap, warnings, H, start, setCtx: (c) => { ctx = Object.assign({}, ctx, c); }, getCtx: () => ctx, getPos: () => pos, setTool: (n) => { curT = n; }, dwell });
    else prog.blocks.forEach((b, bi) => doBlock(b, bi, prog, 0, ''));
    ctx = Object.assign({}, ctx, { label: 'Programslut' });
    if (curT && prog.typ !== 'gkod') toChange();

    // tider
    let total = 0;
    moves.forEach(m => {
      const L = Math.hypot(m.z - m.z0, (m.x - m.x0) / 2);
      m.len = L;
      let rate;
      if (m.dwell) { m.dur = m.dwell; m.t0 = total; total += m.dur; return; }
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

  // ---------------------------------------------------------------- G-kod (DIN/ISO, Siemens-stil)
  // Stöd: G0 G1 G2 G3, G90/G91, X Z (diameter), I K (inkrementellt, I i radie), CR= / R, F (mm/v),
  // S, G96 S (m/min), G97, LIMS=, T="NAMN" / T1, M3 M4 M5 M30, G4 F (uppehåll), N, ; kommentar.
  function gkod(text, k) {
    const lines = text.split(/\r?\n/);
    let modal = 'G0', abs = true, F = 0.1, V = null, S = null, tool = null;
    const warn = (li, m) => k.warnings.push({ block: li, line: li, msg: `Rad ${li + 1}: ${m}` });
    for (let li = 0; li < lines.length; li++) {
      let L = lines[li].replace(/;.*$/, '').trim().toUpperCase();
      if (!L) continue;
      L = L.replace(/^N\d+\s*/, '');
      if (/^(M30|M2|M02)\b/.test(L)) break;
      if (/CYCLE|POCKET|SLOT|LONGHOLE|HOLES|CONTPRON/.test(L)) { warn(li, `cykelanrop (${L.split(/[\s(]/)[0]}) finns inte i tränarens G-kod.`); continue; }
      const tm = L.match(/T\s*=\s*"([^"]+)"/) || L.match(/\bT(\d+)\b/);
      if (tm) {
        let name = tm[1];
        if (/^\d+$/.test(name)) { const t = Object.values(k.toolMap)[+name - 1]; name = t ? t.name : null; }
        else { const t = Object.values(k.toolMap).find((x) => x.name.toUpperCase() === name); name = t ? t.name : null; }
        if (!name) warn(li, `verktyget ${tm[0]} finns inte i verktygslistan.`);
        else { tool = name; k.setTool(name); k.setCtx({ tool: name, block: li, label: 'T=' + name }); }
        L = L.replace(tm[0], ' ');
      }
      const lm = L.match(/LIMS\s*=\s*([-\d.]+)/); if (lm) { k.H.S1 = +lm[1]; L = L.replace(lm[0], ' '); }
      const crm = L.match(/CR\s*=\s*([-\d.]+)/); let CR = null; if (crm) { CR = +crm[1]; L = L.replace(crm[0], ' '); }
      const words = {}; const gs = [];
      L.replace(/([A-Z])\s*(=?\s*[-+]?\d*\.?\d+)/g, (_, a, v) => { v = +String(v).replace('=', ''); if (a === 'G') gs.push(v); else words[a] = v; return ''; });
      let g96 = false;
      gs.forEach((g) => {
        if ([0, 1, 2, 3].includes(g)) modal = 'G' + g;
        else if (g === 90) abs = true; else if (g === 91) abs = false;
        else if (g === 96) g96 = true; else if (g === 97) g96 = false;
        else if (g === 4) { if (words.F != null) k.dwell(+words.F); delete words.F; }
      });
      if (words.F != null) F = words.F;
      if (words.S != null) { if (g96 || gs.includes(96)) { V = words.S; S = null; } else if (gs.includes(97) || V == null) { S = words.S; V = null; } else V = words.S; }
      if (words.X == null && words.Z == null) continue;
      if (!tool) { warn(li, 'rörelse utan verktyg. Byt in ett verktyg med T="NAMN" först.'); continue; }
      const p = k.getPos();
      const x = words.X != null ? (abs ? words.X : p.x + words.X) : p.x;
      const z = words.Z != null ? (abs ? words.Z : p.z + words.Z) : p.z;
      k.setCtx({ block: li, F, V, S, label: modal === 'G0' ? 'Snabbgång' : modal, tool });
      if (modal === 'G0' || modal === 'G1') { k.push(x, z, modal === 'G0'); continue; }
      const a = { z: p.z, r: p.x / 2 }, e = { z, r: x / 2 };
      let arc;
      if (words.I != null || words.K != null) {
        arc = arcByCenter(a, e, { z: a.z + (words.K || 0), r: a.r + (words.I || 0) }, modal);
        if (arc.endErr > 0.01) warn(li, `slutpunkten ligger ${arc.endErr.toFixed(3)} mm utanför cirkeln (kontrollera I och K).`);
      } else if (CR != null || words.R != null) {
        arc = arcByRadius(a, e, CR != null ? CR : words.R, modal);
        if (!arc) { warn(li, 'radien räcker inte mellan punkterna.'); k.push(x, z, false); continue; }
      } else { warn(li, `${modal} saknar I/K eller CR=.`); k.push(x, z, false); continue; }
      arc.pts.forEach((q) => k.push(2 * q.r, q.z, false));
    }
  }

  function newBlock(cyc) { return Object.assign({ cyc }, JSON.parse(JSON.stringify(DEFAULTS[cyc] || {}))); }

  const API = { normHeader, CYCLES, DEFAULTS, SYM, buildPath, summary, listName, listSym, newBlock, fmtN, contourPoints };
  root.ST_CYCLES = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
