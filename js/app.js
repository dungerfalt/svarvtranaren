/* Svarvtränaren: skärmarna, softkeys och sparning. */
(function () {
  'use strict';
  const C = window.ST_CYCLES;
  const D = window.ST_DATA;
  const $ = (s) => document.querySelector(s);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f3 = (v) => (v == null || isNaN(v) ? '' : Number(v).toFixed(3));
  const gNum = (g) => ({ G54: 1, G55: 2, G56: 3, G57: 4 }[g] || 1);
  const parseNum = (s) => { const v = parseFloat(String(s).replace(',', '.').trim()); return isNaN(v) ? null : v; };

  // ------------------------------------------------------------ lagring
  const LS = 'svarvtranaren_v1';
  let DB;
  try { DB = JSON.parse(localStorage.getItem(LS)); } catch (e) { DB = null; }
  if (!DB || !DB.programs) {
    DB = {
      programs: clone(D.EXEMPEL), tools: clone(D.TOOLS),
      offsets: { G54: { X: 0, Z: 71.812 }, G55: { X: 0, Z: 0 }, G56: { X: 0, Z: 0 }, G57: { X: 0, Z: 0 } },
      current: 'ECCENTRIC_R200_D35',
      mach: { x: 63.701, z: 76.2, tool: 'FINSKAR_UTV', S: 200, sp: 'M5', faceZ: 70.458, inc: 0.1, zG: 'G54', z0: 0 },
    };
  }
  // nya exempelprogram läggs till hos den som redan har sparade program (egna program rörs inte)
  if (!DB.exempelSedda) DB.exempelSedda = ['ECCENTRIC_R200_D35', 'OVNING_1_BUSSNING'];
  Object.keys(D.EXEMPEL).forEach((n) => {
    if (DB.exempelSedda.includes(n)) return;
    DB.exempelSedda.push(n);
    if (!DB.programs[n]) DB.programs[n] = clone(D.EXEMPEL[n]);
  });
  Object.values(DB.programs).forEach((p) => { if (p && p.header) C.normHeader(p.header); });
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(DB)); return true; } catch (e) {
      setAlarm('Kunde inte spara: minnet i webbläsaren är fullt (för stor ritningsbild?).');
      return false;
    }
  }
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  const OPTS = () => ({ rpar: DB.rpar || {}, programs: DB.programs });
  const prog = () => DB.programs[DB.current] || DB.programs[Object.keys(DB.programs)[0]];

  // ------------------------------------------------------------ läge
  const S = {
    area: 'program', view: 'list', menu: null, menuSelect: false,
    sel: 0, form: null, fieldK: null, toolSel: 0, pmSel: 0, tlSel: 0,
    tview: 'list', mview: 'manual', clip: null, dialog: null,
    msg: '', alarm: '', simSub: false, confirmDel: false,
  };
  let sim = null;

  function setMsg(m) { S.msg = m || ''; $('#sInfo').textContent = S.msg; }
  function setAlarm(a) { S.alarm = a || ''; const el = $('#sAlarm'); el.textContent = S.alarm; el.className = ''; }

  // ------------------------------------------------------------ softkeys
  const bottomEl = $('#sBottom'), rightEl = $('#sRight');
  let BK = [], RK = [];

  // ------------------------------------------------------------ förklaring av varje knapp
  const SKH = {
    'Rak\nCirkel': 'Meny för fria rörelser: Verktyg, Rak (rak linje), Cirkel mittp. och Cirkel radie. Valen kommer i högra kolumnen.',
    'Borra': 'Meny för borrcykler i centrum: Borra centrum och Gänga centrum.',
    'Svarva': 'Meny för svarvcykler: Svarvning 1/2/3, Spår, Fristick, Gänga och Avstick.',
    'Kontur\nsvarvn': 'Meny för konturer: Ny kontur (rita profilen) och Svarvning (grova/finsvarva efter konturen).',
    'Diver-\nse': 'Övrigt: Programhuvud (ämne, återdrag, verktygsväxlingspunkt), inställningar, upprepa och underprogram.',
    'Simula\ntion': 'Öppnar simuleringen: programmet körs på skärmen och verktyget skär bort materialet. Inget händer på maskinen.',
    'Bear-\nbeta': 'Redigera programmet: ändra, kopiera, klistra in, klipp ut, radera och flytta steg.',
    'Verktyg': 'Nytt steg Verktyg: väljer verktyg och skärdata för de Rak- och Cirkel-steg som kommer efter.',
    'Rak': 'Nytt steg Rak: rak rörelse till en punkt X/Z, med matning eller snabbgång.',
    'Cirkel\nmittp.': 'Nytt steg Cirkel mittp.: cirkelbåge till X/Z där mittpunkten anges med I och K.',
    'Cirkel\nradie': 'Nytt steg Cirkel radie: cirkelbåge till X/Z med radien R.',
    'Polär': 'Nytt steg Rak polär: rak rörelse till en punkt som anges med avstånd L och vinkel α från en pol (mittpunkt).',
    'Kör till/\nKör från': 'Nytt steg Kör från: kör verktyget i snabbgång till återdragsplanet eller till verktygsväxlingspunkten.',
    'Borra\ncentrum': 'Nytt steg Borra centrum: borrar i mitten av detaljen till ett djup, med eller utan spånbrytning.',
    'Gänga\ncentrum': 'Nytt steg Gänga centrum: gängtappning i mitten med fast varvtal.',
    'Borra\nBrotsch': 'Nytt steg Borra/Brotscha i centrum med uppehållstid i botten. Brotscha backar ut med matning.',
    'Positio-\nner': 'Borrning utanför centrum med C-axel och drivna verktyg. Kan inte simuleras i tränaren (detaljen ritas som rund).',
    'Svarvning\n1': 'Nytt steg Svarvning 1: en enkel ansats (rektangel) längs eller plan, utan faser.',
    'Svarvning\n2': 'Nytt steg Svarvning 2: ansats med fas/radie i hörnen (FS1, R2, FS3).',
    'Svarvning\n3': 'Nytt steg Svarvning 3: ansats med konvinkel α1, lutande ansats α2 och fas eller radie i tre hörn.',
    'Spår': 'Nytt steg Spår: sticker ett spår med stickstål, flera stick bredvid varandra om spåret är bredare än stålet.',
    'Fri-\nstick': 'Nytt steg Fristick: frigång vid en ansats (form E/F enligt DIN 509) eller gängfrigång. Måtten tar du från ritningen.',
    'Gänga': 'Nytt steg Gänga: svarvar en gänga i flera skär med minskande djup.',
    'Avstick': 'Nytt steg Avstick: sticker av detaljen från ämnet.',
    'Ny\nkontur': 'Öppnar kontureditorn: ge konturen ett namn, en startpunkt och bygg profilen med raka linjer och cirklar.',
    'Svarvning': 'Nytt steg Svarvning efter kontur: grovar och/eller finsvarvar en kontur som ligger före i programmet.',
    'Kontur-\ninstick': 'Nytt steg Kontur-instick: stickstålet sticker bredvid varandra ner till konturen och finsticker längs den.',
    'Instick-\nsvarvning': 'Nytt steg Instick-svarvning: sticker ner och svarvar i sidled med stickstålet efter konturen.',
    'Program-\nhuvud': 'Öppnar programhuvudet: ämnets mått, nollpunkt, återdrag, verktygsväxlingspunkt och maxvarvtal.',
    'Inställ-\nningar': 'Nytt steg Inställningar: ändrar säkerhetsavstånd, återdrag och varvtalsgräns från och med här.',
    'Upprepa': 'Nytt steg Upprepa: kör en grupp steg (från N till N) en eller flera gånger till.',
    'Under-\nprogram': 'Nytt steg Underprogram: kör stegen i ett annat program här.',
    'Ändra': 'Öppnar det markerade steget så att du kan ändra värdena.',
    'Kopiera': 'Kopierar det markerade steget. Klistra in lägger kopian efter den rad som är markerad då.',
    'Klistra\nin': 'Klistrar in det kopierade steget efter den markerade raden.',
    'Klipp\nut': 'Tar bort det markerade steget och sparar det så att det kan klistras in någon annanstans.',
    'Radera': 'Raderar det markerade.',
    'Flytta\nupp': 'Flyttar det markerade steget en rad upp.',
    'Flytta\nner': 'Flyttar det markerade steget en rad ner.',
    'Anta': 'Sparar värdena i formuläret och går tillbaka till programmet.',
    'Avbrott': 'Avbryter utan att spara ändringarna.',
    'Till\nprogram': 'Tar det markerade verktyget till steget.',
    'Start': 'Startar simuleringen (eller fortsätter efter stopp).',
    'Stopp': 'Pausar simuleringen.',
    'Återställ': 'Börjar om simuleringen från början med ett nytt ämne.',
    'Sidovy': 'Visar detaljen från sidan, i snitt, båda halvorna.',
    'Halv-\nsnitt': 'Visar bara övre halvan, större.',
    'Frontvy': 'Visar detaljen framifrån vid verktygets Z-läge: diameter och hål.',
    '3D-vy': 'Visar detaljen i 3D som en svarvad kropp. Dra i bilden för att vrida den. Har detaljen hål visas den med en bortskuren bit.',
    'Snitt\npå/av': 'Slår av eller på den bortskurna kvartsbiten i 3D-vyn, så att du ser in i hålen.',
    'Detal-\njer': 'Zoom, hastighet och enkelblock för simuleringen.',
    'Slut': 'Stänger simuleringen och går tillbaka till programmet.',
    'Zoom\n+': 'Zoomar in. Dra i bilden för att flytta den.',
    'Zoom\n−': 'Zoomar ut.',
    'Auto-\nzoom': 'Visar hela detaljen igen.',
    'Snabbare': 'Dubblar simuleringens hastighet.',
    'Lång-\nsammare': 'Halverar simuleringens hastighet.',
    'Enkel-\nblock': 'Stannar efter varje steg i programmet. Tryck Start för nästa, som enkelblock på maskinen.',
    'Tillbaka': 'Tillbaka till förra menyn.',
    'T,S,M': 'Byt verktyg (T), ställ varvtal (S) och starta/stoppa spindeln (M3/M4/M5).',
    '0-pkt\noperat': 'Sätt nollpunkten i Z: kör fram skäret mot planytan och tryck Sätt 0-pkt.ff.',
    'Mät\nverkt.': 'Mät in verktygets längd: nudda en känd diameter (X) eller planyta (Z) och tryck Sätt längd.',
    'Posi-\ntion': 'Skriv in en position X/Z och kör dit med Cykel start.',
    'Skrubb': 'Plana bort material från planytan direkt i manuellt läge (anges i mm).',
    'Nollpkt.\nförflyttn.': 'Visar tabellen med nollpunktsförflyttningar G54–G57.',
    'Sätt\n0-pkt.ff': 'Sätter nollpunkten: där skäret står nu blir Z0. Gör det när skäret nuddar planytan.',
    'Cykel\nstart': 'Utför T,S,M: byter verktyg och startar/stoppar spindeln.',
    'Verkt.\nlista': 'Visar verktygslistan med längder, radier och vinklar.',
    'Verkt.\nförsl.': 'Förslitningstabellen ΔX/ΔZ per verktyg. Värdena flyttar verktyget i simuleringen precis som på maskinen.',
    'Mag-\nsin': 'Revolverns platser: vilket verktyg som sitter på vilken plats.',
    '0-pkt\nförfl.': 'Visar och ändrar nollpunktsförflyttningarna G54–G57.',
    'R-para\nmeter': 'R-parametrar R0–R49. Skriv t.ex. R5 i ett fält i ett steg så används värdet härifrån.',
    'Nytt\nverktyg': 'Lägger till ett nytt verktyg. Välj typ i nästa meny.',
    'Mät\nverktyg': 'Går till Maskin → Mät verktyg för att mäta in verktygets längd.',
    'Skärstål': 'Visar verktygets skär (D-nummer). I tränaren har varje verktyg ett skär, D1.',
    'Sortera': 'Sorterar verktygslistan i bokstavsordning.',
    'Svarvstål\nutv.': 'Nytt utvändigt svarvstål.', 'Slätstål\ninv.': 'Nytt invändigt svarvstål (borrstång).',
    'Stickstål': 'Nytt stickstål.', 'Borr': 'Ny borr.', 'Gängstål': 'Nytt gängstål.', 'Gängtapp': 'Ny gängtapp.',
    'Nytt': 'Skapa ett nytt program. Välj programtyp i nästa meny.',
    'ShopTurn\nprogram': 'Nytt ShopTurn-program (arbetssteg som på maskinen). Du får ange namnet.',
    'G-kod\nprogram': 'Nytt program i G-kod (G0, G1, G2, G3 ...). Du skriver koden själv och simulerar den.',
    'Öppna': 'Öppnar det markerade programmet.',
    'Byt\nnamn': 'Byter namn på det markerade programmet.',
    'Spara\nfil': 'Sparar alla program och verktyg till en fil, för att flytta dem till en annan dator eller telefon.',
    'Läs in\nfil': 'Läser in program och verktyg från en fil som sparats med Spara fil.',
    'OK': 'Godkänner.',
    'Rak\nZ': 'Nytt konturelement: rak linje längs Z (X ändras inte).',
    'Rak\nX': 'Nytt konturelement: rak linje i X (Z ändras inte), till exempel en planyta eller ansats.',
    'Rak\nXZ': 'Nytt konturelement: sned rak linje (X och Z ändras).',
    'Cirkel': 'Nytt konturelement: cirkelbåge med radie R och riktning G2/G3.',
    'Radera\nelement': 'Tar bort det markerade konturelementet.',
    'Maskin': 'Byter till maskinområdet (manuell körning och nollpunkt).',
    'Program': 'Byter till programmet.',
    'Verktyg\nnollp.': 'Byter till verktygslistan och nollpunkterna.',
    'Program-\nhanterare': 'Byter till programhanteraren (alla program).',
    'Hjälp': 'Visar hjälpen för tränaren.',
    'Ritning': 'Visar ritningen bredvid skärmen.',
    'Sätt\nlängd': 'Räknar ut och sparar verktygets längd från där skäret står och det mått du skrivit in.',
    'Ämne': 'Öppnar programhuvudet (ämnets mått, nollpunkt, återdrag).',
    'Flytta\nupp ': 'Flyttar verktyget en plats upp i revolvern.',
    'Exempel-\nkod': 'Ersätter G-koden med exempelkoden.',
    'Tryck\ndirekt': 'Av/på: knapparna utförs direkt vid första trycket (som på maskinen) i stället för att först markeras och förklaras.',
  };
  const HK_HELP = {
    ritning: 'RITNING: visar eller döljer ritningen till programmet. Ladda upp ett foto av ritningen där.',
    machine: 'MASKIN: manuell körning, T,S,M och nollpunktssättning.',
    program: 'PROGRAM: programmets steg. Här bygger du programmet.',
    tools: 'VERKTYG NOLLP.: verktygslistan och nollpunkterna G54–G57.',
    pm: 'PROGRAM-HANTER.: alla program. Nytt, öppna, kopiera, byt namn, radera.',
    help: 'HJÄLP: förklaring av tränaren, och valet att trycka direkt.',
  };
  function markSet(side, i) {
    const k = side === 'b' ? BK[i] : RK[i];
    if (!k || !k.t) return false;
    S.mark = { side, i };
    document.querySelectorAll('.sk.mk').forEach((x) => x.classList.remove('mk'));
    const el = document.querySelector(`.sk[data-side="${side}"][data-i="${i}"]`);
    if (el) el.classList.add('mk');
    const info = $('#sInfo');
    info.textContent = `${k.t.replace(/-\n/g, '').replace(/\n/g, ' ')}: ${k.h || SKH[k.t] || ''}  ➜ tryck igen eller OK`;
    info.classList.add('mkinfo');
    return true;
  }
  function markClear() { S.mark = null; document.querySelectorAll('.sk.mk').forEach((x) => x.classList.remove('mk')); $('#sInfo').classList.remove('mkinfo'); }
  function tap(side, i) {
    if (DB.direkt || (S.mark && S.mark.side === side && S.mark.i === i)) { markClear(); S.lastMark = { side, i }; press(side, i); return; }
    markSet(side, i);
  }
  function markMove(dir) {
    if (!S.mark && S.lastMark) {
      const lm = S.lastMark; S.lastMark = null;
      if ((dir === 'U' || dir === 'D') && lm.side === 'b') { for (let i = 0; i < 8; i++) if (RK[i] && RK[i].t) return markSet('r', i); }
      if (markSet(lm.side, lm.i)) return;
    }
    if (!S.mark) { for (let i = 0; i < 8; i++) if (BK[i] && BK[i].t) return markSet('b', i); for (let i = 0; i < 8; i++) if (RK[i] && RK[i].t) return markSet('r', i); return; }
    let { side, i } = S.mark;
    for (let n = 0; n < 17; n++) {
      if (side === 'b') {
        if (dir === 'L') i = (i + 7) % 8; else if (dir === 'R') i = (i + 1) % 8;
        else if (dir === 'U' || dir === 'D') { side = 'r'; i = dir === 'U' ? 7 : 0; }
      } else {
        if (dir === 'U') { if (i === 0) { side = 'b'; i = 7; } else i--; }
        else if (dir === 'D') { if (i === 7) { side = 'b'; i = 7; } else i++; }
        else if (dir === 'L' || dir === 'R') { side = 'b'; i = dir === 'L' ? 6 : 0; }
      }
      const k = side === 'b' ? BK[i] : RK[i];
      if (k && k.t) return markSet(side, i);
      if (side === 'b' && (dir === 'U' || dir === 'D')) dir = 'R';
    }
  }
  function markOk() { if (S.mark) { const { side, i } = S.mark; markClear(); S.lastMark = { side, i }; press(side, i); } }

  // små ikoner på softkeys, som på maskinen
  const SV = (w, h, inner) => `<svg class="ski" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`;
  const SKI = {
    'Rak\nCirkel': SV(16, 18, '<path d="M2 16L9 2" stroke="#d11" stroke-width="2.4"/><rect x="9" y="9" width="5" height="7" fill="#1d4fb0"/>'),
    'Borra': SV(18, 14, '<rect x="1" y="4" width="10" height="6" fill="#1d6fd0"/><path d="M11 4l5 3-5 3z" fill="#1d6fd0"/><rect x="1" y="2" width="5" height="10" fill="#e33"/>'),
    'Svarva': SV(16, 18, '<rect x="1" y="9" width="14" height="8" fill="#2a74d8"/><path d="M5 1h4v8H5z" fill="#d22"/>'),
    'Kontur\nsvarvn': SV(16, 18, '<rect x="1" y="9" width="14" height="8" fill="#2a74d8"/><path d="M8 1h3v8H8z" fill="#d22"/>'),
    'Diver-\nse': SV(16, 18, '<rect x="1" y="1" width="6" height="4" fill="#e33"/><rect x="1" y="7" width="6" height="4" fill="#2a74d8"/><rect x="1" y="13" width="6" height="4" fill="#8a3ad8"/><rect x="9" y="1" width="6" height="4" fill="#2a9a3a"/><rect x="9" y="7" width="6" height="4" fill="#e9a320"/><rect x="9" y="13" width="6" height="4" fill="#2a74d8"/>'),
    'Simula\ntion': SV(16, 18, '<path d="M1 16h14V9H8V5H1z" fill="#2a74d8"/><path d="M5 1v8M1 5h8" stroke="#e22" stroke-width="2"/>'),
    'Bear-\nbeta': SV(18, 18, '<rect x="1" y="1" width="16" height="16" fill="#fff" stroke="#333"/><text x="3" y="8" font-size="6" font-family="Arial" font-weight="bold">NC</text><path d="M3 11h12M3 14h12" stroke="#2a74d8" stroke-width="1.5"/>'),
    'T,S,M': SV(18, 16, '<rect x="1" y="5" width="9" height="9" fill="#2a74d8"/><path d="M10 9h6M13 6v6" stroke="#333" stroke-width="1.6"/>'),
    '0-pkt\noperat': SV(14, 18, '<rect x="4" y="1" width="6" height="12" fill="#d22"/><path d="M4 13l3 4 3-4z" fill="#333"/>'),
    'Mät\nverkt.': SV(16, 18, '<rect x="2" y="1" width="5" height="12" fill="#d22"/><path d="M10 4v12M8 4h4M8 16h4" stroke="#333"/>'),
    'Posi-\ntion': SV(16, 18, '<path d="M3 15L13 3" stroke="#d22" stroke-width="3"/><circle cx="13" cy="3" r="2" fill="#333"/>'),
    'Skrubb': SV(18, 16, '<rect x="1" y="8" width="16" height="7" fill="#2a74d8"/><rect x="4" y="2" width="10" height="5" fill="#2a74d8" opacity=".6"/>'),
    'Verkt.\nlista': SV(16, 18, '<rect x="1" y="1" width="14" height="16" fill="#fff" stroke="#333"/><path d="M3 5h10M3 9h10M3 13h10" stroke="#2a74d8"/>'),
    'Verkt.\nförsl.': SV(16, 18, '<path d="M3 2l10 14" stroke="#555" stroke-width="3"/><rect x="2" y="1" width="5" height="5" fill="#d22"/>'),
    'Mag-\nsin': SV(18, 18, '<rect x="1" y="2" width="16" height="4" fill="#c33"/><rect x="1" y="8" width="16" height="4" fill="#d55"/><rect x="1" y="14" width="16" height="3" fill="#2a74d8"/>'),
    '0-pkt\nförfl.': SV(16, 16, '<path d="M8 1v14M1 8h14" stroke="#333" stroke-width="2"/><circle cx="8" cy="8" r="3" fill="#333"/>'),
    'R-para\nmeter': SV(14, 16, '<rect x="1" y="1" width="12" height="14" fill="#fff" stroke="#333"/><text x="3.5" y="12" font-size="10" font-family="Arial" font-weight="bold">R</text>'),
    'Avbrott': SV(16, 14, '<path d="M2 1l12 12M14 1L2 13" stroke="#e01010" stroke-width="2.6"/>'),
    'Anta': SV(18, 14, '<path d="M2 7l5 5L16 2" stroke="#18a028" stroke-width="2.6" fill="none"/>'),
    'Start': SV(22, 22, '<rect x="0" y="0" width="22" height="22" fill="#2fbf3f"/><path d="M11 3l8 8-8 8-8-8z" fill="none" stroke="#063" stroke-width="2"/><path d="M11 7v8" stroke="#063" stroke-width="2"/>'),
    'Stopp': SV(22, 22, '<rect x="2" y="2" width="18" height="18" fill="#111"/>'),
    'Återställ': SV(20, 18, '<rect x="1" y="1" width="18" height="16" fill="#ddd" stroke="#333"/><path d="M5 9a5 5 0 1 0 2-4" fill="none" stroke="#333" stroke-width="1.6"/><path d="M6 2v4h4" fill="none" stroke="#333" stroke-width="1.6"/>'),
    'Sidovy': SV(30, 14, '<rect x="1" y="2" width="28" height="10" fill="#57b6e0" stroke="#124"/>'),
    'Halv-\nsnitt': SV(30, 14, '<rect x="1" y="2" width="28" height="10" fill="#fff" stroke="#124"/><rect x="1" y="2" width="28" height="5" fill="#57b6e0"/>'),
    'rakZ': SV(20, 10, '<path d="M1 5h18" stroke="#1d3d6b" stroke-width="2.4"/>'),
    'rakX': SV(10, 18, '<path d="M5 1v16" stroke="#1d3d6b" stroke-width="2.4"/>'),
    'rakXZ': SV(18, 16, '<path d="M1 15L17 1" stroke="#1d3d6b" stroke-width="2.4"/>'),
    'cirkel': SV(18, 16, '<path d="M1 15A15 15 0 0 1 17 1" fill="none" stroke="#1d3d6b" stroke-width="2.4"/>'),
    'Rak': SV(18, 16, '<path d="M1 15L17 1" stroke="#d11" stroke-width="2.4"/>'),
    'Cirkel\nmittp.': SV(18, 16, '<path d="M1 15A15 15 0 0 1 17 1" fill="none" stroke="#d11" stroke-width="2.2"/><circle cx="17" cy="15" r="2" fill="#333"/>'),
    'Cirkel\nradie': SV(18, 16, '<path d="M1 15A15 15 0 0 1 17 1" fill="none" stroke="#d11" stroke-width="2.2"/><path d="M17 15L6 5" stroke="#333"/>'),
    'Ny\nkontur': SV(18, 16, '<path d="M1 15V8h6l3-4h7" fill="none" stroke="#111" stroke-width="2"/>'),
    'Svarvning': SV(18, 16, '<rect x="1" y="9" width="16" height="6" fill="#2a74d8"/><path d="M1 5h16M1 2h16" stroke="#d22" stroke-dasharray="2 2"/>'),
    '3D-vy': SV(26, 16, '<ellipse cx="5" cy="8" rx="3" ry="6.5" fill="#57b6e0" stroke="#124"/><path d="M5 1.5h16M5 14.5h16" stroke="#124"/><ellipse cx="21" cy="8" rx="3" ry="6.5" fill="#9ed3ec" stroke="#124"/>'),
    'Frontvy': SV(18, 18, '<circle cx="9" cy="9" r="7.5" fill="#fff" stroke="#124"/>'),
  };
  function keys(bottom, right, opt) {
    BK = (bottom || []).concat(Array(8).fill(null)).slice(0, 8);
    RK = (right || []).concat(Array(8).fill(null)).slice(0, 8);
    const subRight = opt && opt.subRight;
    const mk = (k, i, side) => {
      if (!k || !k.t) return `<button class="sk empty" data-side="${side}" data-i="${i}"></button>`;
      const ic = SKI[k.ic || k.t];
      const lbl = `<span class="skt">${esc(k.t)}</span>`;
      const inner = ic ? (side === 'b' ? `<span class="skrow">${ic}${lbl}</span>` : `<span class="skcol">${ic}${lbl}</span>`) : lbl;
      const sub = side === 'r' && (k.sub || (subRight && k.sub !== false)) ? '<span class="sksub">▶</span>' : '';
      return `<button class="sk ${k.cls || ''} ${k.on ? 'on' : ''}" data-side="${side}" data-i="${i}">${inner}${sub}</button>`;
    };
    bottomEl.innerHTML = BK.map((k, i) => mk(k, i, 'b')).join('');
    rightEl.innerHTML = RK.map((k, i) => mk(k, i, 'r')).join('');
    if (S.mark) { const m = S.mark; S.mark = null; if (!markSet(m.side, m.i)) markClear(); }
  }
  function press(side, i) {
    const k = side === 'b' ? BK[i] : RK[i];
    S.mark = null; $('#sInfo').classList.remove('mkinfo');
    if (k && k.a) { k.a(); }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.sk');
    if (b) { if (!b.classList.contains('empty')) tap(b.dataset.side, +b.dataset.i); return; }
    const p = e.target.closest('.pk');
    if (p && p.dataset.side) { tap(p.dataset.side, +p.dataset.i); }
  });

  // fysiska knappar runt skärmen
  $('#rkeys').innerHTML = Array.from({ length: 8 }, (_, i) => `<button class="pk" data-side="r" data-i="${i}" aria-label="Höger softkey ${i + 1}"></button>`).join('');
  $('#bkeys').innerHTML = `<button class="pk nav" id="kRecall" title="Tillbaka">^</button>` +
    Array.from({ length: 8 }, (_, i) => `<button class="pk" data-side="b" data-i="${i}" aria-label="Nedre softkey ${i + 1}"></button>`).join('') +
    `<button class="pk nav" title="Fler">&gt;</button><button class="pk menu" id="kMenu">MENU<br>SELECT</button>`;
  $('#kRecall').addEventListener('click', recall);
  $('#kMenu').addEventListener('click', () => { S.menuSelect = !S.menuSelect; render(); });
  $('#mRecall').addEventListener('click', recall);
  document.querySelectorAll('#curs [data-c]').forEach((b) => b.addEventListener('click', () => padPress(b.dataset.c)));
  $('#mMenu').addEventListener('click', () => { S.menuSelect = !S.menuSelect; render(); });
  document.querySelectorAll('#lkeys .hk[data-area]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.area;
    markClear();
    if (a === 'ritning') { toggleRitning(); setMsg(HK_HELP.ritning); $('#sInfo').textContent = HK_HELP.ritning; return; }
    goArea(a);
    $('#sInfo').textContent = HK_HELP[a] || '';
  }));

  function goArea(a) {
    stopSim();
    S.menuSelect = false; S.menu = null; S.dialog = null; S.confirmDel = false; S.pmSub = null; S.tSub = null;
    setAlarm('');
    if (a === 'program') { S.area = 'program'; S.view = 'list'; S.form = null; }
    else if (a === 'machine') { S.area = 'machine'; S.mview = 'manual'; }
    else if (a === 'tools') { S.area = 'tools'; S.tview = 'list'; }
    else if (a === 'pm') { S.area = 'pm'; S.pmSel = Math.max(0, Object.keys(DB.programs).indexOf(DB.current)); }
    else if (a === 'help') { S.area = 'help'; }
    setMsg('');
    render();
  }

  function recall() {
    if (S.menuSelect) { S.menuSelect = false; return render(); }
    if (S.dialog) { S.dialog = null; return render(); }
    if (S.pmSub) { S.pmSub = null; return render(); }
    if (S.tSub) { S.tSub = null; return render(); }
    if (S.area === 'program') {
      if (S.view === 'toolpick') { S.view = 'form'; return render(); }
      if (S.view === 'form') return formCancel();
      if (S.view === 'sim') { if (S.simSub) { S.simSub = false; return render(); } return simEnd(); }
      if (S.menu) { S.menu = null; return render(); }
    }
    if (S.area === 'machine' && S.mview !== 'manual') { S.mview = 'manual'; return render(); }
    if (S.area === 'tools' && S.tview !== 'list') { S.tview = 'list'; return render(); }
  }

  // ------------------------------------------------------------ ikoner
  function icon(b) {
    const s = (inner) => `<svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="#1d3d6b" stroke-width="1.6">${inner}</svg>`;
    if (!b) return s('<text x="5" y="15" font-size="13" fill="#1d3d6b" stroke="none" font-weight="bold">P</text>');
    switch (b.cyc) {
      case 'sv1': case 'sv2': case 'sv3':
        return b.lage === 'plan' ? s('<path d="M3 3h6v14H3"/><path d="M14 2v16" stroke="#c33"/>')
          : (b.sida === 'inv' ? s('<path d="M2 4h18M2 16h18"/><path d="M2 8h10v4H2" stroke="#c33"/>')
            : s('<path d="M2 17h18M2 13h8l2-3h8" /><path d="M2 9h18" stroke="#c33" stroke-dasharray="2 2"/>'));
      case 'spar': return s('<path d="M2 6h7v8h4V6h7"/>');
      case 'frist': return s('<path d="M2 6h9l2 4h3V2"/><path d="M2 16h18"/>');
      case 'gang': return s('<path d="M2 6l2 4 2-4 2 4 2-4 2 4 2-4 2 4 2-4"/><path d="M2 15h18"/>');
      case 'avst': return s('<path d="M2 5h18M2 15h18"/><path d="M11 1v18" stroke="#c33"/>');
      case 'borr': case 'gcent': return s('<path d="M2 10h12l5-3v6l-5-3"/><path d="M4 7h9M4 13h9"/>');
      case 'verktyg': return s('<path d="M3 17l8-8 3 3-8 8z"/><path d="M12 8l5-5 2 2-5 5"/>');
      case 'rak': return s('<path d="M3 16L19 4"/>');
      case 'cirm': case 'cirr': return s('<path d="M3 17A14 14 0 0 1 19 3"/>');
      case 'polar': return s('<circle cx="4" cy="16" r="1.8" fill="#1d3d6b"/><path d="M4 16L18 4M10 16a6 6 0 0 0-2-4"/>');
      case 'korfran': return s('<path d="M4 16V5M4 5l-3 4M4 5l3 4M10 10h9M19 10l-4-3M19 10l-4 3"/>');
      case 'kinst': return s('<path d="M2 5h4v8h3V5h3v6h3V5h5"/>');
      case 'inst': return s('<circle cx="11" cy="10" r="4"/><path d="M11 2v3M11 15v3M3 10h3M16 10h3"/>');
      case 'upprepa': return s('<path d="M5 6h10a4 4 0 0 1 0 8H6"/><path d="M8 11l-3 3 3 3"/>');
      case 'uprog': return s('<rect x="3" y="3" width="16" height="14"/><path d="M7 7h8M7 11h8M7 15h5"/>');
      case 'kontur': return s('<path d="M2 17V9h6l3-4h9" stroke="#111"/><circle cx="2" cy="17" r="1.6" fill="#c33" stroke="none"/>');
      case 'ksvarv': return s('<path d="M2 17V9h6l3-4h9" stroke="#1d3d6b"/><path d="M2 5h8M2 2h18" stroke="#c33" stroke-dasharray="2 2"/>');
      default: return s('');
    }
  }

  // ------------------------------------------------------------ program: lista
  const PROG_BOTTOM = () => [
    { t: 'Rak\nCirkel', on: S.menu === 'rak', a: () => setMenu('rak') },
    { t: 'Borra', on: S.menu === 'borra', a: () => setMenu('borra') },
    { t: 'Svarva', on: S.menu === 'svarva', a: () => setMenu('svarva') },
    { t: 'Kontur\nsvarvn', on: S.menu === 'kontur', a: () => setMenu('kontur') },
    null,
    { t: 'Diver-\nse', on: S.menu === 'diverse', a: () => setMenu('diverse') },
    { t: 'Simula\ntion', on: S.view === 'sim', a: () => openSim() },
    { t: 'Bear-\nbeta', on: S.menu === 'bearbeta', a: () => setMenu('bearbeta') },
  ];

  function setMenu(m) {
    if (S.view === 'form' || S.view === 'toolpick') { setMsg('Tryck Anta eller Avbrott först.'); return; }
    if (S.view === 'sim') { stopSim(); S.view = 'list'; S.simSub = false; }
    S.menu = S.menu === m ? null : m;
    setMsg('');
    render();
  }

  function newCycle(cyc) {
    const p = prog();
    const b = C.newBlock(cyc);
    // ta verktyg/data från närmaste likadana steg ovanför
    const insertAt = Math.min(S.sel, p.blocks.length); // S.sel 0 = huvudet -> efter huvudet
    const konturer = p.blocks.filter((x) => x.cyc === 'kontur').map((x) => x.namn);
    if (cyc === 'kontur') { let n = 1; while (konturer.includes('KONTUR_' + n)) n++; b.namn = 'KONTUR_' + n; b.X0 = 0; b.Z0 = 0; b.X0 = 0; b.Z0 = 0; }
    if (cyc === 'kinst' || cyc === 'kinsv') {
      const ovan = p.blocks.slice(0, insertAt).filter((x) => x.cyc === 'kontur');
      b.KN = ovan.length ? ovan[ovan.length - 1].namn : (konturer[0] || ''); b.X0 = p.header.XA;
    }
    if (cyc === 'inst') Object.assign(b, { SC: p.header.SC, XRA: p.header.XRA, ZRA: p.header.ZRA, S1: p.header.S1 });
    if (cyc === 'upprepa') { b.TILL = 5 * (insertAt + 1); b.FRAN = Math.min(b.TILL, 10); }
    if (cyc === 'uprog') b.P = Object.keys(DB.programs).find((n) => n !== DB.current && DB.programs[n].typ !== 'gkod') || '';
    if (cyc === 'ksvarv') {
      const ovan = p.blocks.slice(0, insertAt).filter((x) => x.cyc === 'kontur');
      b.KN = ovan.length ? ovan[ovan.length - 1].namn : (konturer[0] || '');
      b.X0 = p.header.XA;
      if (!b.KN) setTimeout(() => setMsg('Det finns ingen kontur än. Gör först Kontur svarvn → Ny kontur.'), 0);
    }
    S.form = { block: b, isNew: true, index: insertAt, orig: null, elSel: cyc === 'kontur' ? -1 : null };
    S.view = 'form'; S.menu = null; S.fieldK = null;
    setMsg(`Nytt steg: ${C.CYCLES[cyc].name}. Fyll i fälten och tryck Anta.`);
    render();
  }
  const notYet = (what) => () => setMsg(`${what} finns inte i tränaren än. Det kommer i en senare version.`);

  function menuRight() {
    switch (S.menu) {
      case 'rak': return [
        { t: 'Verktyg', a: () => newCycle('verktyg') }, { t: 'Rak', a: () => newCycle('rak') },
        { t: 'Cirkel\nmittp.', a: () => newCycle('cirm') }, { t: 'Cirkel\nradie', a: () => newCycle('cirr') },
        { t: 'Polär', a: () => newCycle('polar') }, { t: 'Kör till/\nKör från', a: () => newCycle('korfran') }];
      case 'borra': return [
        { t: 'Borra\ncentrum', a: () => newCycle('borr') }, { t: 'Gänga\ncentrum', a: () => newCycle('gcent') },
        { t: 'Borra\nBrotsch', a: () => newCycle('brotsch') }, { t: 'Positio-\nner', a: () => setMsg('Positioner borrar hål utanför centrum med C-axel och drivna verktyg. Tränarens simulering bygger på att detaljen är rund (svarvad), så den här kan inte visas rätt och finns därför inte.') }];
      case 'svarva': return [
        { t: 'Svarvning\n1', a: () => newCycle('sv1') }, { t: 'Svarvning\n2', a: () => newCycle('sv2') },
        { t: 'Svarvning\n3', a: () => newCycle('sv3') }, { t: 'Spår', a: () => newCycle('spar') },
        { t: 'Fri-\nstick', a: () => newCycle('frist') }, { t: 'Gänga', a: () => newCycle('gang') },
        { t: 'Avstick', a: () => newCycle('avst') }];
      case 'kontur': return [{ t: 'Ny\nkontur', a: () => newCycle('kontur') }, { t: 'Svarvning', a: () => newCycle('ksvarv') }, { t: 'Kontur-\ninstick', a: () => newCycle('kinst') }, { t: 'Instick-\nsvarvning', a: () => newCycle('kinsv') }];
      case 'diverse': return [
        { t: 'Program-\nhuvud', a: () => { S.sel = 0; openForm(); } },
        { t: 'Inställ-\nningar', a: () => newCycle('inst') }, { t: 'Upprepa', a: () => newCycle('upprepa') },
        { t: 'Under-\nprogram', a: () => newCycle('uprog') }];
      case 'bearbeta': return [
        { t: 'Ändra', a: () => openForm() },
        { t: 'Kopiera', a: () => { const b = selBlock(); if (b) { S.clip = clone(b); setMsg('Steget kopierat.'); } } },
        { t: 'Klistra\nin', a: paste },
        { t: 'Klipp\nut', a: () => { const b = selBlock(); if (b) { S.clip = clone(b); delSel(); setMsg('Steget urklippt.'); } } },
        { t: 'Radera', h: 'Raderar det markerade steget i programmet.', cls: 'red', a: () => { if (selBlock()) { delSel(); setMsg('Steget raderat.'); } } },
        { t: 'Flytta\nupp', a: () => move(-1) }, { t: 'Flytta\nner', a: () => move(1) }];
      default: return [];
    }
  }
  const selBlock = () => (S.sel > 0 ? prog().blocks[S.sel - 1] : null);
  function delSel() { const p = prog(); if (S.sel > 0 && S.sel <= p.blocks.length) { p.blocks.splice(S.sel - 1, 1); S.sel = Math.min(S.sel, p.blocks.length); save(); render(); } }
  function paste() { if (!S.clip) return setMsg('Inget att klistra in.'); const p = prog(); p.blocks.splice(S.sel, 0, clone(S.clip)); S.sel++; save(); render(); }
  function move(d) {
    const p = prog(); const i = S.sel - 1; const j = i + d;
    if (i < 0 || j < 0 || j >= p.blocks.length) return;
    [p.blocks[i], p.blocks[j]] = [p.blocks[j], p.blocks[i]]; S.sel += d; save(); render();
  }

  const GKOD_MALL = [
    '; G-kod, Siemens-stil. Allt efter ; är kommentar.',
    'T="FINSKAR_UTV" D1        ; byt verktyg',
    'G96 S180 LIMS=3000 M3     ; konstant skärhastighet 180 m/min, max 3000 varv',
    'G0 X62 Z2                 ; snabbgång fram',
    'G1 Z0 F0.1                ; matning till planytan',
    'X-1.6                     ; plana mot centrum',
    'G0 X40 Z1',
    'G1 Z-15 F0.15             ; svarva Ø40',
    'G2 X50 Z-20 CR=5          ; radie 5 medurs',
    'G1 X62',
    'G0 Z5',
    'M30                       ; programslut',
  ].join('\n');
  function renderGedit() {
    const p = prog();
    const r = C.buildPath(p, DB.tools, OPTS());
    const lines = (p.text || '').split('\n');
    const varn = r.warnings.map((w) => `<div>⚠ ${esc(w.msg)}</div>`).join('');
    $('#sMain').innerHTML = `<div class="gedit"><div class="gnr" id="gNr"></div><textarea id="gTxt" spellcheck="false" autocapitalize="characters" autocomplete="off"></textarea></div>
      <div class="gvarn" id="gVarn">${varn || '<div class="gok">Inga fel hittade. Tryck Simulation för att köra koden.</div>'}</div>`;
    const ta = $('#gTxt'); ta.value = p.text || '';
    const nr = () => { const n = ta.value.split('\n').length; $('#gNr').innerHTML = Array.from({ length: n }, (_, i) => `<div>${i + 1}</div>`).join(''); $('#gNr').scrollTop = ta.scrollTop; };
    nr();
    let tm = null;
    ta.addEventListener('input', () => {
      p.text = ta.value; nr();
      clearTimeout(tm); tm = setTimeout(() => { save(); const w = C.buildPath(p, DB.tools, OPTS()).warnings; $('#gVarn').innerHTML = w.map((x) => `<div>⚠ ${esc(x.msg)}</div>`).join('') || '<div class="gok">Inga fel hittade. Tryck Simulation för att köra koden.</div>'; }, 400);
    });
    ta.addEventListener('scroll', () => { $('#gNr').scrollTop = ta.scrollTop; });
    $('#sSubL').textContent = DB.current + '  (G-kod)';
    $('#sInfo').textContent = S.msg || 'G0 snabbgång · G1 matning · G2/G3 cirkel (CR= eller I/K) · T="NAMN" · G96 S = m/min · F = mm/v · M30 slut'; S.msg = '';
    void lines;
  }
  function renderList() {
    const p = prog();
    const warn = C.buildPath(p, DB.tools, OPTS()).warnings;
    const wb = new Set(warn.map((w) => w.block));
    const rows = [];
    rows.push(`<tr data-i="0" class="${S.sel === 0 ? 'sel' : ''}"><td class="ic">${icon(null)}</td><td class="n">N5</td><td class="nm">${esc(DB.current)}</td><td class="sym"></td><td class="tx">0-pkt.ff ${gNum(p.header.G)} ${esc(p.header.G)}</td></tr>`);
    p.blocks.forEach((b, i) => {
      rows.push(`<tr data-i="${i + 1}" class="${S.sel === i + 1 ? 'sel' : ''} ${wb.has(i) ? 'warn' : ''}"><td class="ic">${icon(b)}</td><td class="n">N${5 * (i + 2)}</td><td class="nm">${esc(C.listName(b))}</td><td class="sym">${esc(C.listSym(b))}</td><td class="tx">${esc(C.summary(b))}</td></tr>`);
    });
    rows.push(`<tr data-i="${p.blocks.length + 1}" class="${S.sel === p.blocks.length + 1 ? 'sel' : ''}"><td class="ic"><b style="font-size:10px">END</b></td><td class="n"></td><td class="nm">Programslut</td><td class="sym"></td><td class="tx">N=1</td></tr>`);
    $('#sMain').innerHTML = `<div class="plist"><table>${rows.join('')}</table></div>`;
    $('#sMain').querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => { const i = +tr.dataset.i; if (i === S.sel && i <= prog().blocks.length && TOUCH) { openForm(); return; } S.sel = i; renderList(); listInfo(); });
      tr.addEventListener('dblclick', () => { S.sel = +tr.dataset.i; openForm(); });
    });
    const cur = $('#sMain').querySelector('tr.sel'); if (cur) cur.scrollIntoView({ block: 'nearest' });
    listInfo(warn);
  }
  function listInfo(warn) {
    warn = warn || C.buildPath(prog(), DB.tools, OPTS()).warnings;
    const w = warn.find((x) => x.block === S.sel - 1);
    if (w) { $('#sInfo').textContent = '⚠ ' + w.msg; return; }
    if (S.msg) { $('#sInfo').textContent = S.msg; return; }
    $('#sInfo').textContent = S.sel === 0 ? 'Programhuvud: ämne, återdrag och verktygsväxlingspunkt. Dubbelklicka eller Bearbeta → Ändra.'
      : 'Dubbelklicka på ett steg för att öppna det. Nya steg läggs in efter den markerade raden.';
  }

  function openForm() {
    const p = prog();
    if (S.sel === p.blocks.length + 1) return setMsg('Programslut kan inte ändras.');
    if (S.sel === 0) S.form = { block: clone(p.header), isHeader: true, index: -1 };
    else S.form = { block: clone(p.blocks[S.sel - 1]), isNew: false, index: S.sel - 1 };
    S.view = 'form'; S.menu = null; S.fieldK = null;
    setMsg('');
    render();
  }
  function formCancel() { S.form = null; S.view = 'list'; setMsg(''); render(); }
  function formAccept() {
    const p = prog(); const F = S.form;
    if (!F.isHeader && F.block.cyc === 'kontur') {
      const k = F.block;
      const nn = cleanName(k.namn);
      if (!nn) { setMsg('Konturen behöver ett namn.'); return render(); }
      const old = F.isNew ? null : p.blocks[F.index].namn;
      if (p.blocks.some((x, i) => x.cyc === 'kontur' && x.namn === nn && (F.isNew || i !== F.index))) { setMsg(`Det finns redan en kontur som heter ${nn}.`); return render(); }
      if (!(k.el || []).length) { setMsg('Konturen har inga element. Lägg till med Rak Z, Rak X, Rak XZ eller Cirkel.'); return render(); }
      k.namn = nn;
      if (old && old !== nn) p.blocks.forEach((x) => { if (x.cyc === 'ksvarv' && x.KN === old) x.KN = nn; });
    }
    // kontrollera tomma tal
    const def = F.isHeader ? C.CYCLES.header : C.CYCLES[F.block.cyc];
    for (const fd of def.fields) {
      if (fd.show && !fd.show(F.block)) continue;
      if ((fd.type === 'num' || fd.type === 'vs') && (F.block[fd.k] == null || (isNaN(F.block[fd.k]) && !/^R\d+$/.test(String(F.block[fd.k]))))) {
        S.fieldK = fd.k; setMsg(`Fältet ${fd.label || fd.k} saknar ett giltigt värde.`); return render();
      }
    }
    if (F.isHeader) { p.header = F.block; }
    else if (F.isNew) { p.blocks.splice(F.index, 0, F.block); S.sel = F.index + 1; }
    else { p.blocks[F.index] = F.block; }
    save();
    S.form = null; S.view = 'list';
    const w = C.buildPath(p, DB.tools, OPTS()).warnings.find((x) => x.block === S.sel - 1);
    setMsg(w ? '⚠ ' + w.msg : 'Steget sparat.');
    render();
  }

  // ------------------------------------------------------------ program: formulär
  function renderForm() {
    if (S.form && !S.form.isHeader && S.form.block.cyc === 'kontur') return renderContour();
    const F = S.form, b = F.block, p = prog();
    const def = F.isHeader ? C.CYCLES.header : C.CYCLES[b.cyc];
    const fields = def.fields.filter((fd) => !fd.show || fd.show(b));
    if (!S.fieldK || !fields.find((f) => f.k === S.fieldK && f.type !== 'rubrik')) S.fieldK = fields.find((f) => f.type !== 'rubrik').k;
    const strip = [`<div class="${F.isHeader ? 'cur' : ''}">P</div>`]
      .concat(p.blocks.map((x, i) => `<div class="${!F.isHeader && !F.isNew && F.index === i ? 'cur' : ''}">${icon(x).replace('width="22"', 'width="18"').replace('height="20"', 'height="16"')}</div>`))
      .concat(F.isNew ? ['<div class="cur">+</div>'] : []).concat(['<div>END</div>']).join('');

    const rows = fields.map((fd) => {
      if (fd.type === 'rubrik') return `<div class="frow rubrik"><span class="fl" style="width:auto">${esc(fd.label)}</span></div>`;
      const cur = fd.k === S.fieldK ? 'cur' : '';
      const v = b[fd.k];
      let ctl = '', unit = fd.unit || '';
      if (fd.type === 'num') ctl = `<input inputmode="decimal" data-k="${fd.k}" value="${esc(fmtField(fd, v))}">`;
      else if (fd.type === 'tool') { ctl = `<span class="tool" data-k="T">${esc(v || '— välj —')}</span>`; unit = 'D1'; }
      else if (fd.type === 'toggle') { const o = fd.opts.find((x) => x[0] === v) || fd.opts[0]; ctl = `<span class="tog" data-k="${fd.k}">${esc(o[1])}</span>`; }
      else if (fd.type === 'pref') ctl = `<span class="tog" data-k="${fd.k}">${esc(v || '— välj program —')}</span>`;
      else if (fd.type === 'kref') ctl = `<span class="tog" data-k="${fd.k}">${esc(v || '— ingen kontur —')}</span>`;
      else if (fd.type === 'vs') { ctl = `<input inputmode="decimal" data-k="V" value="${esc(v == null ? '' : String(v))}">`; unit = `<span class="click" data-vs="1">${b.vs === 'S' ? 'v/min' : 'm/min'}</span>`; }
      else if (fd.type === 'image') ctl = `${v ? `<img src="${v}" alt="">` : ''}<button data-img="1">${v ? 'Byt' : 'Välj bild'}</button>${v ? '<button data-imgdel="1">Ta bort</button>' : ''}`;
      const lbl = fd.type === 'vs' ? (b.vs === 'S' ? 'S' : 'V') : (fd.type === 'toggle' && fd.label && fd.label.length > 3 && !fd.label.endsWith(':') ? fd.label + ':' : (fd.label || ''));
      return `<div class="frow ${cur} ${fd.type === 'image' ? 'img' : ''}" data-row="${fd.k}"><span class="fl">${esc(lbl)}</span><span class="fv">${ctl}</span><span class="fu ${fd.type === 'vs' ? 'click' : ''}">${fd.type === 'vs' ? unit : esc(unit)}</span></div>`;
    }).join('');

    $('#sMain').innerHTML = `<div class="form"><div class="fstrip">${strip}</div><div class="fgfx"><canvas id="fCv"></canvas></div>
      <div class="fpanel"><div class="fhead">${esc(def.name)}</div>${rows}</div></div>`;

    const main = $('#sMain');
    main.querySelectorAll('.frow').forEach((r) => r.addEventListener('click', (e) => {
      const k = r.dataset.row; S.fieldK = k; markField();
      const fd = fields.find((x) => x.k === k);
      if (e.target.closest('.tog') && fd.type === 'pref') {
        const L = Object.keys(DB.programs).filter((n) => n !== DB.current && DB.programs[n].typ !== 'gkod');
        if (!L.length) { setMsg('Det finns inget annat ShopTurn-program att anropa.'); markField(); return; }
        b[k] = L[(L.indexOf(b[k]) + 1) % L.length]; renderForm();
      } else if (e.target.closest('.tog') && fd.type === 'kref') {
        const L = p.blocks.filter((x) => x.cyc === 'kontur').map((x) => x.namn);
        if (!L.length) { setMsg('Det finns ingen kontur i programmet. Gör Kontur svarvn → Ny kontur först.'); markField(); return; }
        b[k] = L[(L.indexOf(b[k]) + 1) % L.length]; renderForm();
      } else if (e.target.closest('.tog')) { const i = fd.opts.findIndex((o) => o[0] === b[k]); b[k] = fd.opts[(i + 1) % fd.opts.length][0]; renderForm(); }
      else if (e.target.closest('.tool')) { openToolPick(); }
      else if (e.target.closest('[data-vs]')) { b.vs = b.vs === 'S' ? 'V' : 'S'; renderForm(); }
      else if (e.target.closest('[data-img]')) { $('#hdrImg').click(); }
      else if (e.target.closest('[data-imgdel]')) { b.ritning = null; renderForm(); }
      else { S.fresh = true; const inp = r.querySelector('input'); if (inp && e.target !== inp && !TOUCH) inp.focus(); }
    }));
    main.querySelectorAll('input[data-k]').forEach((inp) => {
      if (TOUCH) { inp.readOnly = true; inp.setAttribute('inputmode', 'none'); }
      inp.addEventListener('focus', () => { S.fieldK = inp.dataset.k; S.fresh = true; markField(); if (!TOUCH) inp.select(); });
      inp.addEventListener('input', () => { const tv = inp.value.trim(); b[inp.dataset.k] = /^R\d+$/i.test(tv) ? tv.toUpperCase() : parseNum(tv); drawFormGfx(); });
      inp.addEventListener('blur', () => { const fd = fields.find((x) => x.k === inp.dataset.k); if (fd && fd.type === 'num') inp.value = fmtField(fd, b[inp.dataset.k]); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); fieldMove(1); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); fieldMove(e.key === 'ArrowDown' ? 1 : -1); }
      });
    });
    markField();
    requestAnimationFrame(drawFormGfx);
  }
  function fmtField(fd, v) {
    if (typeof v === 'string' && /^R\d+$/.test(v)) return v;
    if (v == null || v === '' || isNaN(v)) return '';
    if (fd.unit === 'varv/min' || fd.unit === 'st') return String(v);
    return Number(v).toFixed(3);
  }
  function markField() {
    const F = S.form; if (!F) return;
    const def = F.isHeader ? C.CYCLES.header : C.CYCLES[F.block.cyc];
    $('#sMain').querySelectorAll('.frow').forEach((r) => r.classList.toggle('cur', r.dataset.row === S.fieldK));
    const fd = def.fields.find((x) => x.k === S.fieldK);
    $('#sSubR').textContent = fd ? (fd.type === 'tool' ? 'Verktygsnamn' : (fd.label || fd.k)) : '';
    $('#sInfo').textContent = S.msg || (fd ? fd.help : '');
    S.msg = '';
  }

  $('#hdrImg').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file || !S.form) return;
    const url = await shrinkImage(file);
    S.form.block.ritning = url; renderForm();
  });

  // Formulärets bild som på maskinen: ram med skalor, råämnet som kontur, stegets slutkontur och pilar.
  function plotRam(c, W, Hh, zLo, zHi, xLo, xHi) {
    const L = 46, B = 30, T = 8, R = 10;
    c.fillStyle = '#dfe6ef'; c.fillRect(0, 0, W, Hh);
    const pw = W - L - R, ph = Hh - T - B;
    const sc = Math.min(pw / (zHi - zLo), ph / (xHi - xLo));
    const zc = (zLo + zHi) / 2, xc = (xLo + xHi) / 2;
    const ox = L + pw / 2 - zc * sc, oy = T + ph / 2 + xc * sc;
    const X = (z) => ox + z * sc, Y = (x) => oy - x * sc;
    const z0 = zc - pw / 2 / sc, z1 = zc + pw / 2 / sc, x0 = xc - ph / 2 / sc, x1 = xc + ph / 2 / sc;
    c.fillStyle = '#e9eef5'; c.fillRect(L, T, pw, ph);
    c.strokeStyle = '#222'; c.lineWidth = 1; c.strokeRect(L + 0.5, T + 0.5, pw, ph);
    c.fillStyle = '#111'; c.font = '11px "Lucida Console", monospace';
    const sz = niceStep((z1 - z0) / 4), sx = niceStep((x1 - x0) / 5);
    const fz = (v, st) => (st >= 10 ? Math.round(v).toString() : v.toFixed(1));
    for (let z = Math.ceil(z0 / sz) * sz; z <= z1 + 1e-9; z += sz) { const px = X(z); c.fillRect(px, T + ph, 1, 4); const t = fz(z, sz); c.fillText(t, px - c.measureText(t).width / 2, T + ph + 15); }
    for (let x = Math.ceil(x0 / sx) * sx; x <= x1 + 1e-9; x += sx) { const py = Y(x); c.fillRect(L - 4, py, 4, 1); c.fillText(fz(x, sx), 2, py + 4); }
    c.font = '10px Arial'; c.fillText('Xø', 4, Hh - 14); c.fillText('Z', 22, Hh - 3);
    c.beginPath(); c.moveTo(10, Hh - 22); c.lineTo(10, Hh - 6); c.lineTo(22, Hh - 6); c.stroke();
    c.save(); c.beginPath(); c.rect(L + 1, T + 1, pw - 1, ph - 1); c.clip();
    return { X, Y, sc, restore: () => c.restore() };
  }
  function pil(c, x1, y1, x2, y2, farg) {
    const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1);
    if (L < 2) return;
    c.strokeStyle = farg; c.fillStyle = farg; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 8 * Math.cos(a - 0.4), y2 - 8 * Math.sin(a - 0.4)); c.lineTo(x2 - 8 * Math.cos(a + 0.4), y2 - 8 * Math.sin(a + 0.4)); c.closePath(); c.fill();
  }
  function drawFormGfx() {
    const cv = $('#fCv'); if (!cv || !S.form) return;
    if (!S.form.isHeader && S.form.block.cyc === 'kontur') return;
    cv.width = Math.round(cv.parentElement.offsetWidth); cv.height = Math.round(cv.parentElement.offsetHeight);
    const c = cv.getContext('2d'); const W = cv.width, Hh = cv.height;
    const F = S.form; const p = prog();
    const H = C.normHeader(Object.assign({}, F.isHeader ? F.block : p.header));
    const ok = (v) => typeof v === 'number' && isFinite(v);
    if (![H.XA, H.ZA, H.ZI, H.ZB].every(ok)) { c.fillStyle = '#dfe6ef'; c.fillRect(0, 0, W, Hh); return; }
    const rIn = H.amne === 'ror' ? (H.XI || 0) : 0;

    if (F.isHeader) {
      // hela råämnet, båda halvorna, streckat
      const zLen = Math.max(10, H.ZA - H.ZI), m = Math.max(zLen, H.XA) * 0.35;
      const g = plotRam(c, W, Hh, Math.min(H.ZI, H.ZB) - m, Math.max(H.ZA, 0) + m, -H.XA - m, H.XA + m);
      const hatch = (xa, xb) => {
        const x1 = g.X(H.ZI), x2 = g.X(H.ZA), y1 = g.Y(xb), y2 = g.Y(xa);
        c.save(); c.beginPath(); c.rect(x1, y1, x2 - x1, y2 - y1); c.clip();
        c.strokeStyle = '#c33'; c.lineWidth = 0.8;
        for (let i = -Hh; i < W; i += 6) { c.beginPath(); c.moveTo(i, y2); c.lineTo(i + (y2 - y1), y1); c.stroke(); }
        c.restore(); c.strokeStyle = '#c22'; c.lineWidth = 1.2; c.strokeRect(x1, y1, x2 - x1, y2 - y1);
      };
      hatch(rIn, H.XA); hatch(-H.XA, -rIn);
      c.strokeStyle = '#555'; c.setLineDash([12, 3, 2, 3]); c.beginPath(); c.moveTo(0, g.Y(0)); c.lineTo(W, g.Y(0)); c.stroke();
      c.beginPath(); c.moveTo(g.X(0), 0); c.lineTo(g.X(0), Hh); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#1f2c86'; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(g.X(H.ZB), g.Y(H.XA + 12)); c.lineTo(g.X(H.ZB), g.Y(-H.XA - 12)); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#1f2c86'; c.font = '10px Arial'; c.fillText('ZB', g.X(H.ZB) + 3, g.Y(H.XA + 8));
      g.restore();
      return;
    }

    // slutkontur (finbearbetning) + grovområde
    let fin = null, all = null, warns = [];
    const b = F.block;
    try {
      const prev = p.blocks.slice(0, F.index);
      const me = prev.length;
      const fb = Object.assign({}, b); if (fb.bearb) fb.bearb = 'fin';
      const r1 = C.buildPath({ header: H, blocks: prev.concat([fb]) }, DB.tools, OPTS());
      fin = r1.moves.filter((m) => m.block === me);
      const r2 = C.buildPath({ header: H, blocks: prev.concat([b]) }, DB.tools, OPTS());
      all = r2.moves.filter((m) => m.block === me);
      warns = r2.warnings.filter((w) => w.block === me);
    } catch (e) { fin = []; all = []; }
    const zSafe = Math.max(H.ZRA, H.ZA + 0.5);
    let zA = Infinity, zB = -Infinity, xA = Infinity, xB = -Infinity;
    const inc = (z, x) => { zA = Math.min(zA, z); zB = Math.max(zB, z); xA = Math.min(xA, x); xB = Math.max(xB, x); };
    const ute = (z, x) => z > zSafe + 0.01 || x > H.XA + 4 * (H.SC || 1) + 0.01;
    (all || []).forEach((m) => { if (m.rapid && (ute(m.z, m.x) || ute(m.z0, m.x0))) return; inc(m.z0, m.x0); inc(m.z, m.x); });
    ['X0', 'X1', 'X'].forEach((k) => { if (ok(b[k])) xB = Math.max(xB, b[k]), xA = Math.min(xA, b[k]); });
    ['Z0', 'Z1', 'Z'].forEach((k) => { if (ok(b[k])) zB = Math.max(zB, b[k]), zA = Math.min(zA, b[k]); });
    if (!isFinite(zA)) { zA = H.ZI; zB = H.ZA; xA = 0; xB = H.XA; }
    const mz = Math.max(3, (zB - zA) * 0.3), mx = Math.max(6, (xB - xA) * 0.35);
    const g = plotRam(c, W, Hh, zA - mz, zB + mz, Math.max(-2, xA - mx), xB + mx);
    // råämnet: tunn kontur (övre halvan)
    c.strokeStyle = '#333'; c.lineWidth = 1;
    c.strokeRect(g.X(H.ZI), g.Y(H.XA), (H.ZA - H.ZI) * g.sc, (H.XA - rIn) * g.sc);
    c.strokeStyle = '#777'; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(g.X(0), 0); c.lineTo(g.X(0), Hh); c.stroke(); c.setLineDash([]);
    // grovningens område (streckat rött)
    if (ok(b.X0) && ok(b.X1) && ok(b.Z0) && ok(b.Z1) && b.cyc !== 'gang') {
      c.strokeStyle = '#d33'; c.setLineDash([4, 3]); c.lineWidth = 1;
      c.strokeRect(g.X(Math.min(b.Z0, b.Z1)), g.Y(Math.max(b.X0, b.X1)), Math.abs(b.Z0 - b.Z1) * g.sc, Math.abs(b.X0 - b.X1) * g.sc);
      c.setLineDash([]);
    }
    // slutkontur
    const feed = (fin || []).filter((m) => !m.rapid && !m.exit);
    c.strokeStyle = '#000'; c.lineWidth = 1.8;
    feed.forEach((m) => { c.beginPath(); c.moveTo(g.X(m.z0), g.Y(m.x0)); c.lineTo(g.X(m.z), g.Y(m.x)); c.stroke(); });
    // pilar: röd = framkörning/start, grön = bearbetningens riktning
    if (feed.length) {
      const f0 = feed[0];
      const appr = (fin || []).filter((m) => m.rapid && m.t0 <= f0.t0).pop();
      if (appr) pil(c, g.X(appr.z0 + (appr.z - appr.z0) * 0.4), g.Y(appr.x0 + (appr.x - appr.x0) * 0.4), g.X(appr.z), g.Y(appr.x), '#d11');
      const mid = feed[Math.floor(feed.length / 2)];
      const dz = mid.z - mid.z0, dx = mid.x - mid.x0, L = Math.hypot(g.sc * dz, g.sc * dx) || 1;
      const ux = (g.sc * dz) / L, uy = -(g.sc * dx) / L;
      const cx = g.X((mid.z + mid.z0) / 2), cy = g.Y((mid.x + mid.x0) / 2);
      pil(c, cx - ux * 14 - uy * 8, cy - uy * 14 + ux * 8, cx + ux * 14 - uy * 8, cy + uy * 14 + ux * 8, '#1a9a3a');
    }
    g.restore();
    if (warns.length) { c.fillStyle = '#b00'; c.font = 'bold 12px Arial'; warns.slice(0, 3).forEach((w, i) => c.fillText('⚠ ' + w.msg.replace(/^N\d+ [^:]+: /, ''), 52, 22 + i * 16)); }
  }
  function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x))); const n = x / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; }


  // ------------------------------------------------------------ pilar genom fälten + sifferknappsats
  const iForm = () => S.area === 'program' && S.view === 'form' && S.form;
  function fieldRows() { return [...document.querySelectorAll('#sMain .frow[data-row]')]; }
  function fieldMark() { if (S.form && !S.form.isHeader && S.form.block.cyc === 'kontur') markC(); else markField(); const r = fieldRows().find((x) => x.dataset.row === S.fieldK); if (r) r.scrollIntoView({ block: 'nearest' }); if (r && !TOUCH) { const i = r.querySelector('input'); if (i) i.focus(); else if (document.activeElement) document.activeElement.blur(); } }
  function fieldMove(d) {
    const rows = fieldRows(); if (!rows.length) return;
    let i = rows.findIndex((r) => r.dataset.row === S.fieldK);
    i = Math.max(0, Math.min(rows.length - 1, (i < 0 ? 0 : i + d)));
    S.fieldK = rows[i].dataset.row; S.fresh = true; fieldMark();
  }
  function fieldToggle() {
    const r = fieldRows().find((x) => x.dataset.row === S.fieldK); if (!r) return;
    const t = r.querySelector('.tog, .tool, [data-vs]'); if (t) t.click();
  }
  let lastInput = null;
  document.addEventListener('pointerdown', (e) => { const i = e.target.closest && e.target.closest('#sMain input'); if (i && !i.closest('.dlg') && !i.closest('.tlist')) { lastInput = i; if (TOUCH) { i.readOnly = true; i.setAttribute('inputmode', 'none'); } S.fresh = true; document.querySelectorAll('#sMain input.npcur').forEach((x) => x.classList.remove('npcur')); i.classList.add('npcur'); } }, true);
  function numTarget() {
    if (iForm()) return document.querySelector(`#sMain input[data-k="${S.fieldK}"]`);
    return lastInput && document.body.contains(lastInput) ? lastInput : null;
  }
  function numKey(k) {
    const inp = numTarget();
    if (k === 'INPUT') {
      if (inp) { inp.dispatchEvent(new Event('change')); inp.dispatchEvent(new Event('blur')); }
      if (iForm()) fieldMove(1);
      return;
    }
    if (!inp) { if (iForm()) setMsg('Det här fältet växlas med ◀ ▶ (eller tryck i fältet).'), markField(); return; }
    let v = S.fresh ? '' : inp.value;
    S.fresh = false;
    if (k === '⌫') v = v.slice(0, -1);
    else if (k === '-') v = v.startsWith('-') ? v.slice(1) : '-' + v;
    else if (k === '.') { if (!v.includes('.')) v = (v === '' || v === '-' ? v + '0' : v) + '.'; }
    else if (k === 'R') v = 'R';
    else v += k;
    inp.value = v;
    inp.dispatchEvent(new Event('input'));
  }
  document.querySelectorAll('#numpad [data-n]').forEach((b) => b.addEventListener('click', () => numKey(b.dataset.n)));
  function padPress(c) {
    if (iForm() && !S.mark) {
      if (c === 'U') return fieldMove(-1);
      if (c === 'D') return fieldMove(1);
      if (c === 'L' || c === 'R') return fieldToggle();
      if (c === 'OK') return numKey('INPUT');
    }
    if (c === 'OK') markOk(); else markMove(c);
  }

  // ------------------------------------------------------------ kontureditor
  const EL_NAMN = { Z: 'Rak Z', X: 'Rak X', XZ: 'Rak XZ', cirkel: 'Cirkel' };
  const elKind = (e) => (e.typ === 'cirkel' ? 'cirkel' : e.dir || 'XZ');
  function elIcon(e) {
    const s = (inner) => `<svg width="18" height="16" viewBox="0 0 18 16" fill="none" stroke="#1d3d6b" stroke-width="1.8">${inner}</svg>`;
    switch (elKind(e)) {
      case 'Z': return s('<path d="M2 8h14"/>');
      case 'X': return s('<path d="M9 2v12"/>');
      case 'cirkel': return s('<path d="M2 14A12 12 0 0 1 16 2"/>');
      default: return s('<path d="M2 14L16 2"/>');
    }
  }
  function prevPoint(k, i) { return i < 0 ? { X: k.X0, Z: k.Z0 } : { X: k.el[i].X, Z: k.el[i].Z }; }
  function addEl(kind) {
    const k = S.form.block; const i = S.form.elSel;
    const pp = prevPoint(k, i);
    const X = +pp.X || 0, Z = +pp.Z || 0;
    let e;
    if (kind === 'Z') e = { typ: 'rak', dir: 'Z', X, Z: Z - 10, ov: '', ovv: 0 };
    else if (kind === 'X') e = { typ: 'rak', dir: 'X', X: X + 10, Z, ov: '', ovv: 0 };
    else if (kind === 'XZ') e = { typ: 'rak', dir: 'XZ', X: X + 10, Z: Z - 10, ov: '', ovv: 0 };
    else e = { typ: 'cirkel', X: X + 10, Z: Z - 5, R: 5, dir: 'G2', ov: '', ovv: 0 };
    k.el = k.el || [];
    k.el.splice(i + 1, 0, e);
    S.form.elSel = i + 1; S.fieldK = null;
    setMsg(`${EL_NAMN[kind]} tillagt. Ange slutpunkten.`);
    renderContour();
  }
  function contourKeys() {
    return [
      { t: 'Rak\nZ', ic: 'rakZ', a: () => addEl('Z') }, { t: 'Rak\nX', ic: 'rakX', a: () => addEl('X') },
      { t: 'Rak\nXZ', ic: 'rakXZ', a: () => addEl('XZ') }, { t: 'Cirkel', ic: 'cirkel', a: () => addEl('cirkel') },
      { t: 'Radera\nelement', a: () => {
        const F = S.form; if (F.elSel < 0) return setMsg('Startpunkten kan inte raderas.');
        F.block.el.splice(F.elSel, 1); F.elSel = Math.min(F.elSel, F.block.el.length - 1); renderContour();
      } },
      null,
      { t: 'Avbrott', a: formCancel }, { t: 'Anta', a: formAccept }];
  }
  function renderContour() {
    const F = S.form, k = F.block, p = prog();
    k.el = k.el || [];
    if (F.elSel == null || F.elSel >= k.el.length) F.elSel = k.el.length - 1;
    const sel = F.elSel;
    const strip = [`<div class="${sel === -1 ? 'cur' : ''}" data-el="-1">S</div>`]
      .concat(k.el.map((e, i) => `<div class="${sel === i ? 'cur' : ''}" data-el="${i}">${elIcon(e)}</div>`))
      .concat(['<div>END</div>']).join('');
    let rows = '', head = '';
    const row = (key, lbl, ctl, unit) => `<div class="frow ${S.fieldK === key ? 'cur' : ''}" data-row="${key}"><span class="fl">${esc(lbl)}</span><span class="fv">${ctl}</span><span class="fu">${esc(unit || '')}</span></div>`;
    const inp = (scope, key, v, txt) => `<input ${txt ? '' : 'inputmode="decimal"'} data-scope="${scope}" data-k="${key}" value="${esc(v == null ? '' : txt ? v : Number(v).toFixed(3))}">`;
    rows += row('namn', 'Kontur', inp('k', 'namn', k.namn, true), '');
    if (sel === -1) {
      head = 'Startpunkt';
      rows += row('X0', 'X', inp('k', 'X0', k.X0), 'ABS') + row('Z0', 'Z', inp('k', 'Z0', k.Z0), 'ABS');
    } else {
      const e = k.el[sel];
      head = `${EL_NAMN[elKind(e)]}  (element ${sel + 1})`;
      rows += row('X', 'X', inp('e', 'X', e.X), 'ABS') + row('Z', 'Z', inp('e', 'Z', e.Z), 'ABS');
      if (e.typ === 'cirkel') {
        rows += row('R', 'R', inp('e', 'R', e.R), 'mm');
        rows += row('dir', 'Riktning:', `<span class="tog" data-scope="e" data-k="dir">${e.dir === 'G3' ? 'G3 moturs' : 'G2 medurs'}</span>`, '');
      }
      const ovTxt = { '': '— ingen —', FS: 'Fas FS', R: 'Radie R' }[e.ov || ''];
      rows += row('ov', 'Övergång:', `<span class="tog" data-scope="e" data-k="ov">${ovTxt}</span>`, '');
      if (e.ov) rows += row('ovv', e.ov, inp('e', 'ovv', e.ovv), 'mm');
    }
    $('#sMain').innerHTML = `<div class="form"><div class="fstrip">${strip}</div><div class="fgfx"><canvas id="fCv"></canvas></div>
      <div class="fpanel"><div class="fhead">${esc(head)}</div>${rows}</div></div>`;
    const main = $('#sMain');
    main.querySelectorAll('.fstrip [data-el]').forEach((d) => d.addEventListener('click', () => { F.elSel = +d.dataset.el; S.fieldK = null; renderContour(); }));
    const target = (scope) => (scope === 'k' ? k : k.el[F.elSel]);
    main.querySelectorAll('.frow[data-row]').forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('.tog')) return; S.fieldK = r.dataset.row; S.fresh = true; markC(); const i = r.querySelector('input'); if (i && !TOUCH && e.target !== i) i.focus(); }));
    main.querySelectorAll('input[data-k]').forEach((el) => {
      if (TOUCH) { el.readOnly = true; el.setAttribute('inputmode', 'none'); }
      el.addEventListener('focus', () => { S.fieldK = el.dataset.k; S.fresh = true; markC(); if (!TOUCH) el.select(); });
      el.addEventListener('input', () => {
        const o = target(el.dataset.scope);
        o[el.dataset.k] = el.dataset.k === 'namn' ? el.value : parseNum(el.value);
        drawContourGfx();
      });
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); fieldMove(1); }
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopPropagation(); fieldMove(ev.key === 'ArrowDown' ? 1 : -1); }
      });
    });
    main.querySelectorAll('.tog[data-k]').forEach((el) => el.addEventListener('click', () => {
      const o = target(el.dataset.scope);
      if (el.dataset.k === 'dir') o.dir = o.dir === 'G3' ? 'G2' : 'G3';
      if (el.dataset.k === 'ov') { const L = ['', 'FS', 'R']; o.ov = L[(L.indexOf(o.ov || '') + 1) % 3]; if (o.ov && !o.ovv) o.ovv = 1; }
      S.fieldK = el.dataset.k; renderContour();
    }));
    markC();
    requestAnimationFrame(drawContourGfx);
  }
  const CHELP = {
    namn: 'Konturens namn. Svarvningssteget (Kontur svarvn → Svarvning) hämtar konturen med det här namnet.',
    X0: 'Konturens startpunkt X (diameter). Börjar konturen i centrum på planytan: X 0.',
    Z0: 'Konturens startpunkt Z. Oftast planytan, 0.',
    X: 'Elementets slutpunkt X (diameter, ABS).', Z: 'Elementets slutpunkt Z (ABS).',
    R: 'Cirkelns radie. Positiv = korta bågen, negativ = långa bågen.',
    dir: 'Tryck i fältet för att växla. G2 = medurs, G3 = moturs, sett med X uppåt och Z åt höger.',
    ov: 'Tryck i fältet för att växla. Fas eller radie i hörnet där elementet slutar (mot nästa raka element).',
    ovv: 'Fasens längd (FS) eller radiens storlek (R) i hörnet.',
  };
  function markC() {
    $('#sMain').querySelectorAll('.frow').forEach((r) => r.classList.toggle('cur', r.dataset.row === S.fieldK));
    $('#sSubR').textContent = S.fieldK ? ({ namn: 'Konturnamn', ov: 'Övergång', ovv: 'Övergång', dir: 'Rotationsriktning' }[S.fieldK] || S.fieldK) : '';
    $('#sInfo').textContent = S.msg || CHELP[S.fieldK] || 'Lägg till element med knapparna till höger. Tryck på ett element i vänsterkanten för att ändra det.';
    S.msg = '';
  }
  function drawContourGfx() {
    const cv = $('#fCv'); if (!cv || !S.form) return;
    cv.width = cv.parentElement.offsetWidth; cv.height = cv.parentElement.offsetHeight;
    const c = cv.getContext('2d'), W = cv.width, Hh = cv.height, H = prog().header, k = S.form.block;
    c.fillStyle = '#dfe6ef'; c.fillRect(0, 0, W, Hh);
    let cp; try { cp = C.contourPoints(k); } catch (e) { return; }
    const P = cp.pts.filter((q) => isFinite(q.z) && isFinite(q.r));
    let zLo = Math.min(H.ZA - 5, ...P.map((q) => q.z)) - 3, zHi = Math.max(H.ZA, ...P.map((q) => q.z)) + 4;
    zLo = Math.max(zLo, H.ZI - 2);
    const rHi = Math.max(H.XA / 2, ...P.map((q) => q.r)) + 4;
    const pad = 46;
    const sc = Math.min((W - pad - 14) / (zHi - zLo), (Hh - pad - 14) / rHi);
    const ox = pad - zLo * sc, oy = Hh - pad;
    const X = (z) => ox + z * sc, Y = (r) => oy - r * sc;
    c.fillStyle = '#d0d8e3'; c.strokeStyle = '#7d8aa0';
    const rIn = H.amne === 'ror' ? (H.XI || 0) / 2 : 0;
    c.fillRect(X(H.ZI), Y(H.XA / 2), (H.ZA - H.ZI) * sc, (H.XA / 2 - rIn) * sc);
    c.strokeRect(X(H.ZI), Y(H.XA / 2), (H.ZA - H.ZI) * sc, (H.XA / 2 - rIn) * sc);
    c.strokeStyle = '#333'; c.beginPath(); c.moveTo(pad, oy); c.lineTo(W - 8, oy); c.moveTo(pad, oy); c.lineTo(pad, 8); c.stroke();
    c.fillStyle = '#123'; c.font = '11px monospace';
    const stZ = niceStep((zHi - zLo) / 5), stR = niceStep(rHi / 4);
    for (let z = Math.ceil(zLo / stZ) * stZ; z <= zHi; z += stZ) { c.fillRect(X(z), oy, 1, 4); c.fillText(z.toFixed(1), X(z) - 14, oy + 16); }
    for (let r = 0; r <= rHi; r += stR) { c.fillRect(pad - 4, Y(r), 4, 1); c.fillText((2 * r).toFixed(1), 4, Y(r) + 4); }
    c.fillText('Xø', pad - 30, 14); c.fillText('Z', W - 16, oy - 6);
    // konturen
    c.lineWidth = 2.2; c.lineJoin = 'round';
    for (let i = 1; i < P.length; i++) {
      c.strokeStyle = P[i].el === S.form.elSel ? '#e8641e' : '#10233f';
      c.beginPath(); c.moveTo(X(P[i - 1].z), Y(P[i - 1].r)); c.lineTo(X(P[i].z), Y(P[i].r)); c.stroke();
    }
    c.lineWidth = 1;
    const s0 = P[0]; c.fillStyle = S.form.elSel === -1 ? '#e8641e' : '#c22'; c.beginPath(); c.arc(X(s0.z), Y(s0.r), 4, 0, 7); c.fill();
    if (cp.warns.length) { c.fillStyle = '#b00'; c.font = 'bold 12px Arial'; cp.warns.slice(0, 3).forEach((w, i) => c.fillText('⚠ ' + w, pad + 4, 18 + i * 16)); }
  }

  // ------------------------------------------------------------ verktygsval
  function openToolPick() {
    const cur = S.form.block.T;
    S.toolSel = Math.max(0, DB.tools.findIndex((t) => t.name === cur));
    S.view = 'toolpick'; render();
  }
  const TYP = { ytter: 'Svarvstål utv.', inv: 'Slätstål inv.', stick: 'Stickstål', borr: 'Borr', ganga: 'Gängstål', tapp: 'Gängtapp' };
  const TYPICON = { ytter: '◣', inv: '◤', stick: '▮', borr: '⇤', ganga: '▼', tapp: '⇶' };
  function renderToolPick() {
    const rows = DB.tools.map((t, i) => `<tr data-i="${i}" class="${i === S.toolSel ? 'sel' : ''}"><td class="ty">${TYPICON[t.typ] || ''}</td><td>${esc(t.name)}</td><td>1</td><td>${f3(t.lx)}</td><td>${f3(t.lz)}</td><td>${t.typ === 'borr' || t.typ === 'tapp' ? 'Ø' + f3(t.diam) : f3(t.r)}</td><td>${esc(TYP[t.typ] || t.typ)}</td></tr>`).join('');
    $('#sMain').innerHTML = `<div class="tlist"><table><tr><th>Typ</th><th>Verktygsnamn</th><th>DP</th><th>Längd X</th><th>Längd Z</th><th>Radie/Ø</th><th>Sort</th></tr>${rows}</table></div>`;
    $('#sMain').querySelectorAll('tr[data-i]').forEach((tr) => {
      tr.addEventListener('click', () => { const i = +tr.dataset.i; if (i === S.toolSel && matchMedia('(pointer: coarse)').matches) { pickTool(); return; } S.toolSel = i; renderToolPick(); });
      tr.addEventListener('dblclick', () => { S.toolSel = +tr.dataset.i; pickTool(); });
    });
    $('#sInfo').textContent = 'Välj verktyg och tryck "Till program". Verktygslistan ändras under VERKTYG NOLLP.';
  }
  function pickTool() { const t = DB.tools[S.toolSel]; if (t) S.form.block.T = t.name; S.view = 'form'; S.fieldK = 'T'; render(); }

  // ------------------------------------------------------------ simulering
  function openSim() {
    if (S.view === 'form' || S.view === 'toolpick') { setMsg('Tryck Anta eller Avbrott först.'); return; }
    S.view = 'sim'; S.menu = null; S.simSub = false;
    render();
  }
  function stopSim() { if (sim) sim.stop(); }
  function simEnd() { stopSim(); S.view = 'list'; S.simSub = false; setAlarm(''); render(); }

  function renderSim() {
    const p = prog();
    $('#sMain').innerHTML = `<div class="simv"><canvas id="simCv"></canvas>
      <div class="simstat"><div id="ssX"></div><div id="ssP"></div><div id="ssB"></div><div id="ssT"></div>
      <div id="ssZ"></div><div>0-pkt.ff ${gNum(p.header.G)} ${esc(p.header.G)}</div><div id="ssTool"></div><div>D1</div></div>
      <div class="simmsg" id="ssMsg"></div><div id="ssWarn"></div>
      <div class="simspeed"><span>Hastighet</span><button data-sp="-">−</button><input type="range" id="spR" min="0" max="${SPEEDS.length - 1}" step="1"><button data-sp="+">+</button><b id="spT"></b></div></div>`;
    const cv = $('#simCv');
    cv.width = cv.offsetWidth; cv.height = cv.offsetHeight;
    sim = new window.ST_Sim(cv, { onUpdate: simStatus, onDone: () => { simStatus(sim.status()); render(); } });
    sim.load(p, DB.tools, OPTS());
    const setSp = (i) => {
      i = Math.max(0, Math.min(SPEEDS.length - 1, i)); DB.simSpeed = i; save();
      sim.speed = SPEEDS[i] === 'MAX' ? 100000 : SPEEDS[i];
      $('#spR').value = i; $('#spT').textContent = SPEEDS[i] === 'MAX' ? 'MAX' : '×' + SPEEDS[i];
      sim.emit();
    };
    setSp(DB.simSpeed == null ? 5 : DB.simSpeed);
    $('#spR').addEventListener('input', (e) => setSp(+e.target.value));
    document.querySelectorAll('.simspeed [data-sp]').forEach((b) => b.addEventListener('click', () => setSp(DB.simSpeed + (b.dataset.sp === '+' ? 1 : -1))));
    if (sim.warnings.length) {
      $('#ssWarn').innerHTML = `<div class="simwarn"><b>Kontrollera programmet:</b><br>${sim.warnings.map((w) => '⚠ ' + esc(w.msg)).join('<br>')}</div>`;
    }
    setupPan(cv);
    simStatus(sim.status());
  }
  const SPEEDS = [1, 2, 5, 10, 20, 50, 100, 250, 500, 'MAX'];
  function fmtTime(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; }
  function simStatus(st) {
    if (!$('#ssX')) return;
    $('#ssX').textContent = `X ${f3(st.x)}`;
    $('#ssZ').textContent = `Z ${f3(st.z)}`;
    $('#ssP').textContent = DB.current;
    $('#ssB').textContent = st.done ? 'Programslut' : st.block >= 0 ? (prog().typ === 'gkod' ? `Rad ${st.block + 1} ${st.label}` : `N${5 * (st.block + 2)} ${st.label}`) : st.label;
    $('#ssTool').textContent = st.tool ? `T=${st.tool}` : '';
    $('#ssT').textContent = fmtTime(st.time);
    const m = $('#ssMsg');
    if (st.alarm) { m.textContent = st.alarm; m.className = 'simmsg alarm'; setAlarm('Simulering stoppad: krock'); }
    else {
      m.className = 'simmsg';
      m.textContent = st.done ? `Simulering klar. Bearbetningstid ${fmtTime(st.total)}.`
        : st.running ? `Simulering pågår  ${st.speed >= 100000 ? 'MAX' : '×' + st.speed}${st.single ? '  enkelblock' : ''}`
          : (st.time > 0 ? 'Simulering stoppad. Tryck ◇ för att fortsätta.' : 'Simulering startberedd');
    }
    if (S.view === 'sim' && !S.simSub) {
      // uppdatera start/stopp-knappens utseende
      const k = RK[0]; if (k) { const want = st.running ? 'Stopp' : 'Start'; if (k.t !== want) render(); }
    }
  }
  function setupPan(cv) {
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, px: sim.pan.x, py: sim.pan.y, yaw: sim.yaw, tilt: sim.tilt }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const k = cv.width / cv.getBoundingClientRect().width;
      if (sim.view === '3d') {
        sim.yaw = drag.yaw + (e.clientX - drag.x) * 0.01;
        sim.tilt = Math.max(-1.4, Math.min(1.4, drag.tilt + (e.clientY - drag.y) * 0.01));
      } else { sim.pan.x = drag.px + (e.clientX - drag.x) * k; sim.pan.y = drag.py + (e.clientY - drag.y) * k; }
      sim.draw();
    });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); sim.zoom *= e.deltaY < 0 ? 1.15 : 1 / 1.15; sim.draw(); }, { passive: false });
  }
  function simRight() {
    if (!sim) return [];
    if (S.simSub) return [
      { t: 'Zoom\n+', a: () => { sim.zoom *= 1.3; sim.draw(); } },
      { t: 'Zoom\n−', a: () => { sim.zoom /= 1.3; sim.draw(); } },
      { t: 'Auto-\nzoom', a: () => { sim.zoom = 1; sim.pan = { x: 0, y: 0 }; sim.draw(); } },
      { t: 'Snabbare', a: () => { const b = document.querySelector('.simspeed [data-sp="+"]'); if (b) b.click(); } },
      { t: 'Lång-\nsammare', a: () => { const b = document.querySelector('.simspeed [data-sp="-"]'); if (b) b.click(); } },
      { t: 'Enkel-\nblock', on: sim.single, a: () => { sim.single = !sim.single; sim.emit(); render(); } },
            { t: 'Snitt\npå/av', a: () => { const harHal = (sim._p3 || []).some((p) => p.ro != null && p.ri > 0.3); sim.cut3d = !(sim.cut3d == null ? harHal : sim.cut3d); sim.draw(); } },
      { t: 'Tillbaka', a: () => { S.simSub = false; render(); } },
    ];
    const st = sim.status();
    return [
      { t: st.running ? 'Stopp' : 'Start', cls: 'simk', a: () => { if (sim.done || sim.alarm) { sim.reset(); setAlarm(''); } sim.toggle(); render(); } },
      { t: 'Återställ', a: () => { sim.reset(); setAlarm(''); render(); } },
      { t: 'Sidovy', on: sim.view === 'side', a: () => { sim.view = 'side'; sim.draw(); render(); } },
      { t: 'Halv-\nsnitt', on: sim.view === 'half', a: () => { sim.view = 'half'; sim.draw(); render(); } },
      { t: 'Frontvy', on: sim.view === 'front', a: () => { sim.view = 'front'; sim.draw(); render(); } },
      { t: '3D-vy', on: sim.view === '3d', a: () => { sim.view = '3d'; sim.zoom = 1; sim.pan = { x: 0, y: 0 }; sim.draw(); render(); } },
      { t: 'Detal-\njer', a: () => { S.simSub = true; render(); } },
      { t: 'Slut', a: simEnd },
    ];
  }

  // ------------------------------------------------------------ maskin
  const mach = () => DB.mach;
  function curXA() { const p = prog(); return p ? p.header.XA : 60; }
  function g() { return DB.offsets[mach().zG] || DB.offsets.G54; }

  function renderMachine() {
    const M = mach(); const t = DB.tools.find((x) => x.name === M.tool) || DB.tools[0];
    const wz = M.z - DB.offsets.G54.Z;
    const low = S.mview === 'zero' ? zeroPanel() : S.mview === 'tsm' ? tsmPanel() : S.mview === 'mat' ? matPanel() : S.mview === 'pos' ? posPanel() : S.mview === 'skrubb' ? skrubbPanel() : `<div class="body" style="align-items:center;justify-content:center;color:#456;padding:20px;font:14px Arial">
      Tryck <b>&nbsp;0-pkt operat&nbsp;</b> för att sätta nollpunkten i Z med skrapmetoden, eller <b>&nbsp;T,S,M&nbsp;</b> för att byta verktyg och starta spindeln.</div>`;
    $('#sMain').innerHTML = `<div class="mach">
      <div class="mpos"><div class="mhead"><span>Operat  ø</span><span>Position  [mm]</span></div>
        <div class="ax"><b>X</b><span>${f3(M.x)}</span></div><div class="ax"><b>Z</b><span>${f3(wz)}</span></div>
        <div style="padding:0 10px;font-size:11px;color:#567">Maskin Z ${f3(M.z)}  ·  G54 Z ${f3(DB.offsets.G54.Z)}</div></div>
      <div class="mtfs"><div class="mhead"><span>T,F,S</span><span></span></div>
        <div class="r"><b>T</b><span style="flex:1">${esc(t.name)}<br><small>${DB.tools.indexOf(t) + 1}   ${t.r != null ? f3(t.r) : ''}</small></span><span>D1</span></div>
        <div class="r"><b>F</b><span style="flex:1;text-align:right">0.000<br>0.000</span><span>95%<br>mm/min</span></div>
        <div class="r"><b>S</b><span style="flex:1;text-align:right">${M.sp === 'M5' ? '0.0' : f3(M.S).replace(/0+$/, '0')}<br>${f3(M.S).replace(/0+$/, '0')}</span><span>${M.sp === 'M5' ? 'stopp' : M.sp === 'M3' ? '↻ M3' : '↺ M4'}<br>100%</span></div>
      </div>
      <div class="mlow">${low}</div></div>`;
    if (S.mview === 'zero') { drawZeroGfx(); bindZero(); }
    if (S.mview === 'tsm') bindTsm();
    if (S.mview === 'mat' || S.mview === 'pos' || S.mview === 'skrubb') bindMach();
    $('#sInfo').textContent = S.msg || ({
      zero: 'Kör fram verktyget med knapparna under skärmen tills skäret nuddar planytan, skriv Z0 och tryck Sätt 0-pkt.ff.',
      mat: 'Mät verktyg: tryck på Axel för att välja Z (planytan) eller X (en diameter). Nudda, skriv måttet, tryck Sätt längd.',
      pos: 'Position: skriv X och Z och tryck Cykel start. Snabbgång rakt dit.',
      skrubb: 'Skrubb: planar bort material från planytan. Spindeln måste gå.',
      tsm: 'T,S,M: välj verktyg, varvtal och spindelriktning och tryck Cykel start.',
    }[S.mview] || 'Manuell drift. Använd knapparna under skärmen för att köra axlarna.');
    S.msg = '';
  }
  function contactState() {
    const M = mach(); const d = M.z - M.faceZ; const inside = M.x < curXA();
    if (!inside) return { cls: 'info', txt: 'Verktyget är utanför ämnets diameter i X. Kör in i X (X −) så att skäret står framför planytan.' };
    if (d > 0.5) return { cls: 'info', txt: 'Skäret står framför planytan. Kör närmare i Z −. Byt till mindre steg när du är nära.' };
    if (d > 0.01) return { cls: 'info', txt: 'Nära nu. Gå ner till steg 0,01 eller 0,001.' };
    if (d >= -0.005) return { cls: 'ok', txt: M.sp === 'M5' ? 'Skäret nuddar planytan. (På riktigt: starta spindeln och skrapa lätt.) Sätt 0-pkt.ff nu.' : 'Skäret skrapar planytan. Sätt 0-pkt.ff nu.' };
    return { cls: 'bad', txt: `Skäret har gått ${f3(-d)} mm in i ytan. Backa (Z +) och nudda igen.` };
  }
  function zeroPanel() {
    const M = mach(); const cs = contactState();
    return `<div class="mhead kant"><span>Kant</span><span>Operatkant</span></div><div class="body"><canvas id="zCv"></canvas>
      <div class="zf"><div class="row"><span>0-pkt.ff</span><span class="tag" id="zG">${gNum(M.zG)}</span><span>${esc(M.zG)}</span></div>
      <div class="row"><span>Z0</span><input id="zZ0" inputmode="decimal" value="${f3(M.z0 || 0)}"><span>ABS</span></div>
      <div class="row" style="margin-top:20px"><span>0-pkt.ff</span><span>${esc(M.zG)}</span></div>
      <div class="row"><span>Z0</span><span><b>${f3(g().Z)}</b></span></div>
      <div class="contact ${cs.cls}">${esc(cs.txt)}</div></div></div>`;
  }
  function bindZero() {
    $('#zG').addEventListener('click', () => { const L = ['G54', 'G55', 'G56', 'G57']; mach().zG = L[(L.indexOf(mach().zG) + 1) % 4]; save(); render(); });
    $('#zZ0').addEventListener('input', (e) => { const v = parseNum(e.target.value); if (v != null) { mach().z0 = v; save(); } });
  }
  function setZero() {
    const M = mach(); const old = g().Z; const nz = +(M.z - (M.z0 || 0)).toFixed(3);
    g().Z = nz; save();
    const cs = contactState();
    setMsg(`${M.zG} Z: ${f3(old)} → ${f3(nz)} (ändrat ${f3(Math.abs(nz - old))} mm).` + (cs.cls === 'ok' ? ' Rätt -- skäret låg mot planytan.' : ' OBS: skäret låg inte mot planytan, nollpunkten blev fel!'));
    render();
  }
  function drawZeroGfx() {
    const cv = $('#zCv'); if (!cv) return;
    cv.width = cv.offsetWidth; cv.height = cv.offsetHeight;
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, M = mach();
    c.fillStyle = '#dde6ef'; c.fillRect(0, 0, W, H);
    const faceX = W * 0.55, cy = H * 0.62, rpx = H * 0.32;
    c.fillStyle = '#1f2c86'; c.fillRect(faceX - 190, cy - rpx - 26, 60, 26); c.fillRect(faceX - 190, cy + rpx, 60, 26);
    c.fillStyle = '#fff'; c.strokeStyle = '#333'; c.fillRect(faceX - 160, cy - rpx, 160, 2 * rpx); c.strokeRect(faceX - 160, cy - rpx, 160, 2 * rpx);
    c.setLineDash([10, 3, 2, 3]); c.beginPath(); c.moveTo(10, cy); c.lineTo(W - 10, cy); c.stroke(); c.setLineDash([]);
    // verktyg: avståndet förstoras nära ytan
    const d = M.z - M.faceZ;
    const sgn = Math.sign(d) || 0;
    const vis = sgn * Math.min(W * 0.35, Math.log10(1 + Math.abs(d) * 1000) * 38);
    const tx = faceX + vis;
    const xr = M.x / 2, inside = M.x < curXA();
    const ty = inside ? cy - rpx * Math.min(1, xr / (curXA() / 2)) : cy - rpx - Math.min(70, (xr - curXA() / 2) * 6 + 8);
    c.fillStyle = '#8f99a6'; c.fillRect(tx + 2, ty - 70, 14, 62);
    c.fillStyle = '#f2c230'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + 10, ty - 3); c.lineTo(tx + 12, ty - 14); c.lineTo(tx + 3, ty - 10); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#123'; c.font = '12px monospace'; c.fillText('Z', faceX - 4, H - 8);
    if (Math.abs(d) <= 0.01 && inside) { c.fillStyle = '#f80'; for (let i = 0; i < 6; i++) { c.fillRect(tx - 2 - Math.random() * 10, ty + Math.random() * 12 - 6, 3, 2); } }
  }
  function tsmPanel() {
    const M = mach();
    const opts = DB.tools.map((t) => `<option ${t.name === M.tool ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    return `<div class="mhead"><span>T, S, M</span><span></span></div><div class="body"><div class="zf">
      <div class="row"><span>T</span><select id="tsT" style="font:bold 14px monospace;height:26px">${opts}</select><span>D1</span></div>
      <div class="row"><span>S</span><input id="tsS" inputmode="decimal" value="${M.S}"><span>varv/min</span></div>
      <div class="row"><span>Spindel</span><span class="tag" id="tsM">${M.sp}</span><span>M3 medurs · M4 moturs · M5 stopp</span></div>
      <p style="font:13px Arial;color:#456">Tryck "Cykel start" för att byta verktyg och starta spindeln.</p></div></div>`;
  }
  let tsmPending = null;
  function bindTsm() {
    const M = mach(); tsmPending = tsmPending || { tool: M.tool, S: M.S, sp: M.sp };
    $('#tsT').value = tsmPending.tool; $('#tsS').value = tsmPending.S; $('#tsM').textContent = tsmPending.sp;
    $('#tsT').addEventListener('change', (e) => { tsmPending.tool = e.target.value; });
    $('#tsS').addEventListener('input', (e) => { const v = parseNum(e.target.value); if (v != null) tsmPending.S = v; });
    $('#tsM').addEventListener('click', () => { const L = ['M3', 'M4', 'M5']; tsmPending.sp = L[(L.indexOf(tsmPending.sp) + 1) % 3]; $('#tsM').textContent = tsmPending.sp; });
  }
  function machineKeys() {
    const b = [
      { t: 'T,S,M', on: S.mview === 'tsm', a: () => { S.mview = S.mview === 'tsm' ? 'manual' : 'tsm'; tsmPending = null; render(); } },
      null,
      { t: '0-pkt\noperat', on: S.mview === 'zero', a: () => { S.mview = S.mview === 'zero' ? 'manual' : 'zero'; render(); } },
      { t: 'Mät\nverkt.', on: S.mview === 'mat', a: () => { S.mview = S.mview === 'mat' ? 'manual' : 'mat'; render(); } }, null,
      { t: 'Posi-\ntion', on: S.mview === 'pos', a: () => { S.mview = S.mview === 'pos' ? 'manual' : 'pos'; render(); } },
      { t: 'Skrubb', on: S.mview === 'skrubb', a: () => { S.mview = S.mview === 'skrubb' ? 'manual' : 'skrubb'; render(); } }, null];
    let r = [null, { t: 'Nollpkt.\nförflyttn.', a: () => { goArea('tools'); S.tview = 'offsets'; render(); } }];
    if (S.mview === 'zero') r = r.concat([null, null, null, null, { t: 'Avbrott', a: () => { S.mview = 'manual'; render(); } }, { t: 'Sätt\n0-pkt.ff', a: setZero }]);
    if (S.mview === 'tsm') r = r.concat([null, null, null, null, { t: 'Avbrott', a: () => { S.mview = 'manual'; render(); } },
      { t: 'Cykel\nstart', cls: 'go', a: () => { const M = mach(); Object.assign(M, { tool: tsmPending.tool, S: tsmPending.S, sp: tsmPending.sp }); tsmPending = null; save(); S.mview = 'manual'; setMsg(`T=${M.tool} inväxlat, S${M.S} ${M.sp}.`); render(); } }]);
    const avb = { t: 'Avbrott', a: () => { S.mview = 'manual'; render(); } };
    if (S.mview === 'mat') r = r.concat([null, null, null, null, avb, { t: 'Sätt\nlängd', a: matSatt }]);
    if (S.mview === 'pos') r = r.concat([null, null, null, null, avb, { t: 'Cykel\nstart', a: posStart }]);
    if (S.mview === 'skrubb') r = r.concat([null, null, null, null, avb, { t: 'Cykel\nstart', a: skrubbStart }]);
    return [b, r];
  }

  // ---- Mät verktyg, Position, Skrubb
  const curTool = () => DB.tools.find((x) => x.name === mach().tool) || DB.tools[0];
  function matPanel() {
    const M = mach(), t = curTool(); M.matAx = M.matAx || 'Z';
    return `<div class="mhead"><span>Mät verktyg</span><span>${esc(t.name)}</span></div><div class="body"><div class="zf" style="width:100%">
      <div class="row"><span>Axel</span><span class="tag" id="mAx">${M.matAx}</span><span>${M.matAx === 'Z' ? 'skäret mot planytan' : 'skäret mot en uppmätt diameter'}</span></div>
      <div class="row"><span>${M.matAx === 'Z' ? 'Z0' : 'Ø'}</span><input id="mRef" inputmode="decimal" value="${f3(M.matAx === 'Z' ? (M.matZ || 0) : (M.matD || curXA()))}"><span>${M.matAx === 'Z' ? 'planytans läge (ABS)' : 'diametern du mätt med skjutmått'}</span></div>
      <div class="row"><span>Längd X</span><b>${f3(t.lx)}</b><span>Längd Z</span><b>${f3(t.lz)}</b></div>
      <p style="font:13px Arial;color:#345;margin:6px 0">Kör fram med knapparna under skärmen tills skäret nuddar ${M.matAx === 'Z' ? 'planytan' : 'diametern'}, skriv in måttet och tryck <b>Sätt längd</b>. Står skäret rätt ändras längden inte.</p></div></div>`;
  }
  function matSatt() {
    const M = mach(), t = curTool(), ref = parseNum($('#mRef').value);
    if (ref == null) return setMsg('Skriv in ett mått först.');
    if (M.matAx === 'Z') { const old = t.lz; M.matZ = ref; t.lz = +(t.lz + (M.z - (DB.offsets.G54.Z + ref))).toFixed(3); setMsg(`${t.name}: Längd Z ${f3(old)} → ${f3(t.lz)}.` + (Math.abs(M.z - M.faceZ) > 0.01 ? ' OBS: skäret låg inte mot planytan!' : '')); }
    else { const old = t.lx; M.matD = ref; t.lx = +(t.lx + (M.x - ref)).toFixed(3); setMsg(`${t.name}: Längd X ${f3(old)} → ${f3(t.lx)}.` + (Math.abs(M.x - curXA()) > 0.01 || M.z > M.faceZ ? ' OBS: skäret låg inte mot diametern!' : '')); }
    save(); render();
  }
  function posPanel() {
    const M = mach();
    return `<div class="mhead"><span>Position</span><span>snabbgång</span></div><div class="body"><div class="zf" style="width:100%">
      <div class="row"><span>X</span><input id="pX" inputmode="decimal" value="${f3(M.x)}"><span>ABS (diameter)</span></div>
      <div class="row"><span>Z</span><input id="pZ" inputmode="decimal" value="${f3(M.z - DB.offsets.G54.Z)}"><span>ABS (mot G54)</span></div>
      <p style="font:13px Arial;color:#345;margin:6px 0">Skriv in målet och tryck <b>Cykel start</b>. Verktyget åker i snabbgång rakt dit, så se till att vägen är fri.</p></div></div>`;
  }
  function posStart() {
    const M = mach(), x = parseNum($('#pX').value), zw = parseNum($('#pZ').value);
    if (x == null || zw == null) return setMsg('Fyll i X och Z.');
    const z = zw + DB.offsets.G54.Z, XA = curXA();
    for (let i = 1; i <= 100; i++) {
      const xi = M.x + (x - M.x) * i / 100, zi = M.z + (z - M.z) * i / 100;
      if (xi < XA - 0.001 && zi < M.faceZ - 0.001) { M.x = +(M.x + (x - M.x) * (i - 1) / 100).toFixed(3); M.z = +(M.z + (z - M.z) * (i - 1) / 100).toFixed(3); save(); setAlarm('KROCK: snabbgången går genom ämnet. Kör först ut i X eller Z.'); return render(); }
    }
    M.x = x; M.z = z; save(); setAlarm(''); setMsg('Positionen nådd.'); render();
  }
  function skrubbPanel() {
    return `<div class="mhead"><span>Skrubb</span><span>plana planytan</span></div><div class="body"><div class="zf" style="width:100%">
      <div class="row"><span>Djup</span><input id="sD" inputmode="decimal" value="0.500"><span>mm att plana bort</span></div>
      <p style="font:13px Arial;color:#345;margin:6px 0">Planar bort material från planytan med aktuellt verktyg. Spindeln måste gå (T,S,M → M3). Efteråt ligger planytan längre in, och nollpunkten behöver sättas om.</p></div></div>`;
  }
  function skrubbStart() {
    const M = mach(), d = parseNum($('#sD').value);
    if (!(d > 0)) return setMsg('Djupet måste vara större än 0.');
    if (M.sp === 'M5') { setAlarm('Spindeln står still. Starta den med T,S,M (M3) först.'); return render(); }
    M.faceZ = +(M.faceZ - d).toFixed(3); M.z = Math.max(M.z, M.faceZ + 2); save(); setAlarm('');
    setMsg(`Planat ${f3(d)} mm. Planytan ligger nu ${f3(M.faceZ - DB.offsets.G54.Z)} mot G54. Sätt om nollpunkten med 0-pkt operat.`); render();
  }
  function bindMach() {
    const ax = $('#mAx'); if (ax) ax.addEventListener('click', () => { const M = mach(); M.matAx = M.matAx === 'Z' ? 'X' : 'Z'; save(); render(); });
  }

  // jogg
  document.querySelectorAll('#jog [data-inc]').forEach((b) => b.addEventListener('click', () => { mach().inc = +b.dataset.inc; save(); updJog(); }));
  document.querySelectorAll('#jog [data-sp]').forEach((b) => b.addEventListener('click', () => { mach().sp = b.dataset.sp; save(); updJog(); if (S.area === 'machine') render(); }));
  document.querySelectorAll('#jog [data-jog]').forEach((b) => b.addEventListener('click', () => jog(b.dataset.jog)));
  function jog(dir) {
    if (S.area !== 'machine') return;
    const M = mach(); const inc = M.inc || 0.1;
    let nx = M.x, nz = M.z;
    if (dir === 'X-') nx -= 2 * inc; if (dir === 'X+') nx += 2 * inc;
    if (dir === 'Z-') nz -= inc; if (dir === 'Z+') nz += inc;
    nx = +nx.toFixed(3); nz = +nz.toFixed(3);
    const XA = curXA();
    // krock: in i ämnet
    if (nx < XA && nz < M.faceZ - 0.05) {
      if (M.x >= XA && nz < M.faceZ) { setAlarm('KROCK: verktyget kördes in i ämnets mantelyta (X).'); }
      else setAlarm('KROCK: verktyget kördes in i ämnet. Använd mindre steg nära ytan!');
      M.z = Math.max(nz, M.faceZ - 0.05); if (M.x >= XA) M.x = Math.max(nx, XA);
      save(); render(); return;
    }
    if (nx < 0) nx = 0;
    M.x = nx; M.z = nz; setAlarm(''); save(); render();
  }
  function updJog() {
    const M = mach();
    document.querySelectorAll('#jog [data-inc]').forEach((b) => b.classList.toggle('on', +b.dataset.inc === M.inc));
    document.querySelectorAll('#jog [data-sp]').forEach((b) => b.classList.toggle('on', b.dataset.sp === M.sp));
    $('#jog').classList.toggle('off', S.area !== 'machine');
  }
  document.addEventListener('keydown', (e) => {
    if (S.mark || S.area !== 'machine' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const m = { ArrowLeft: 'Z-', ArrowRight: 'Z+', ArrowUp: 'X+', ArrowDown: 'X-' }[e.key];
    if (m) { e.preventDefault(); jog(m); }
  });

  // ------------------------------------------------------------ verktyg och nollpunkter
  function renderTools() {
    if (S.tview === 'wear') {
      const rows = DB.tools.map((t, i) => `<tr data-i="${i}" class="${i === S.tlSel ? 'sel' : ''}"><td class="ty">${TOOLSVG(t)}</td><td>${esc(t.name)}</td><td class="c">1</td>
        <td><input class="num" data-w="dx" data-i="${i}" value="${f3(t.dx || 0)}"></td><td><input class="num" data-w="dz" data-i="${i}" value="${f3(t.dz || 0)}"></td></tr>`).join('');
      $('#sMain').innerHTML = `<div class="tlist tl2"><table><tr><th>Typ</th><th>Verktygsnamn</th><th>D</th><th>Δ Längd X</th><th>Δ Längd Z</th></tr>${rows}</table>
        <p style="padding:8px;font:13px Arial;color:#345">Förslitning: blir detaljen för stor med ett verktyg, skriv in skillnaden här i stället för att ändra programmet. ΔX = −0.100 gör diametern 0,1 mm mindre (i diameter). Värdena används i simuleringen.</p></div>`;
      $('#sSubL').textContent = 'Verktygsförslitning';
      $('#sMain').querySelectorAll('input[data-w]').forEach((inp) => inp.addEventListener('change', () => { const v = parseNum(inp.value); if (v != null) { DB.tools[+inp.dataset.i][inp.dataset.w] = v; save(); } }));
      $('#sInfo').textContent = S.msg || 'Verktygsförslitning ΔX/ΔZ. Negativt ΔX = mindre diameter, negativt ΔZ = längre in mot chucken.'; S.msg = '';
      return;
    }
    if (S.tview === 'mag') {
      const rows = DB.tools.map((t, i) => `<tr data-i="${i}" class="${i === S.tlSel ? 'sel' : ''}"><td class="c"><b>${i + 1}</b></td><td class="ty">${TOOLSVG(t)}</td><td>${esc(t.name)}</td><td>${esc(TYP[t.typ] || '')}</td><td class="c">${mach().tool === t.name ? '◀ i spindeln' : ''}</td></tr>`).join('');
      $('#sMain').innerHTML = `<div class="tlist tl2"><table><tr><th>Plats</th><th>Typ</th><th>Verktygsnamn</th><th>Sort</th><th></th></tr>${rows}</table></div>`;
      $('#sSubL').textContent = 'Magasin (revolver)';
      $('#sMain').querySelectorAll('tr[data-i]').forEach((tr) => tr.addEventListener('click', () => { S.tlSel = +tr.dataset.i; renderTools(); }));
      $('#sInfo').textContent = S.msg || 'Revolverns platser. Markera ett verktyg och flytta det upp eller ner. Platsnumret är T-numret i G-kod (T1, T2 ...).'; S.msg = '';
      return;
    }
    if (S.tview === 'rpar') {
      DB.rpar = DB.rpar || {};
      let rows = '';
      for (let i = 0; i < 50; i++) rows += `<tr><td><b>R${i}</b></td><td><input class="num" data-r="R${i}" value="${f3(DB.rpar['R' + i] || 0)}"></td><td style="color:#567">${DB.rpar['R' + i] ? '' : ''}</td></tr>`;
      $('#sMain').innerHTML = `<div class="tlist tl2"><table><tr><th>Parameter</th><th>Värde</th><th></th></tr>${rows}</table>
        <p style="padding:8px;font:13px Arial;color:#345">Skriv t.ex. <b>R1</b> i stället för ett tal i ett fält i ett steg (X1, Z1, F ...). Då används värdet härifrån när programmet simuleras.</p></div>`;
      $('#sSubL').textContent = 'R-parametrar';
      $('#sMain').querySelectorAll('input[data-r]').forEach((inp) => inp.addEventListener('change', () => { const v = parseNum(inp.value); if (v != null) { DB.rpar[inp.dataset.r] = v; save(); } }));
      $('#sInfo').textContent = 'R-parametrar R0–R49.';
      return;
    }
    if (S.tview === 'offsets') {
      const rows = ['G54', 'G55', 'G56', 'G57'].map((k) => `<tr><td><b>${k}</b></td><td><input class="num" data-o="${k}" data-a="X" value="${f3(DB.offsets[k].X)}"></td><td><input class="num" data-o="${k}" data-a="Z" value="${f3(DB.offsets[k].Z)}"></td></tr>`).join('');
      $('#sMain').innerHTML = `<div class="tlist"><table><tr><th>Nollpunktsförflyttning</th><th>X [mm]</th><th>Z [mm]</th></tr>${rows}</table>
        <p style="padding:8px;font:13px Arial;color:#345">G54 Z sätts enklast i Maskin → 0-pkt operat genom att skrapa planytan. Här kan du läsa och skriva värdena direkt.</p></div>`;
      $('#sMain').querySelectorAll('input[data-o]').forEach((inp) => inp.addEventListener('change', () => {
        const v = parseNum(inp.value); if (v != null) { DB.offsets[inp.dataset.o][inp.dataset.a] = v; save(); }
      }));
      $('#sInfo').textContent = 'Nollpunktsförflyttningar G54–G57.';
      return;
    }
    const n = (t, k, d = 3) => `<input class="num" data-f="${k}" value="${t[k] == null ? '' : Number(t[k]).toFixed(d)}">`;
    const rows = DB.tools.map((t, i) => {
      const svarv = t.typ === 'ytter' || t.typ === 'inv';
      const rad = t.typ === 'borr' || t.typ === 'tapp' ? n(t, 'diam') : n(t, 'r');
      const pil = svarv || t.typ === 'stick' ? '←' : '';
      const vink = svarv ? n(t, 'vinkel', 1) : t.typ === 'stick' ? n(t, 'bredd') : t.typ === 'borr' ? n(t, 'spets', 1) : t.typ === 'tapp' ? n(t, 'stigning') : '';
      const platt = svarv ? n(t, 'platt', 0) : '';
      const pl = svarv || t.typ === 'stick' ? n(t, 'plattl', 1) : '';
      return `<tr data-i="${i}" class="${i === S.tlSel ? 'sel' : ''}"><td class="ty" title="${esc(TYP[t.typ] || '')}">${TOOLSVG(t)}</td><td><input class="name" data-f="name" value="${esc(t.name)}"></td><td class="c">1</td>
        <td>${n(t, 'lx')}</td><td>${n(t, 'lz')}</td><td>${rad}</td><td class="c">${pil}</td><td>${vink}</td><td class="pv">${platt}</td><td>${pl}</td><td class="c x">${t.typ === 'ganga' || t.typ === 'tapp' ? '' : 'X'}</td></tr>`;
    }).join('');
    $('#sMain').innerHTML = `<div class="tlist tl2"><table>
      <tr><th rowspan="2">Typ</th><th rowspan="2">Verktygsnamn</th><th rowspan="2">DP</th><th colspan="3">1:a skär</th><th rowspan="2"></th><th colspan="2" class="c">${TOOLSVG({ typ: 'platta' })}</th><th rowspan="2">Platt<br>längd</th><th rowspan="2" class="c">1</th></tr>
      <tr><th>Längd X</th><th>Längd Z</th><th>Radie</th><th></th><th></th></tr>${rows}</table></div>`;
    $('#sSubL').textContent = 'Verktygslista';
    $('#sMain').querySelectorAll('tr[data-i]').forEach((tr) => {
      const i = +tr.dataset.i;
      tr.addEventListener('click', (e) => {
        if (S.tlSel !== i) { S.tlSel = i; tr.parentElement.querySelectorAll('tr').forEach((x) => x.classList.toggle('sel', x === tr)); }
        if (e.target.closest('td.ty')) {
          const L = Object.keys(TYP); const t = DB.tools[i]; t.typ = L[(L.indexOf(t.typ) + 1) % L.length];
          if ((t.typ === 'borr' || t.typ === 'tapp') && !t.diam) t.diam = 10;
          if (t.typ === 'stick' && !t.bredd) t.bredd = 3;
          save(); setMsg(`${t.name}: typ ${TYP[t.typ]}. Tryck på typikonen igen för att byta.`); renderTools();
        }
      });
      tr.querySelectorAll('input').forEach((el) => el.addEventListener('focus', () => {
        const lab = { name: 'Verktygsnamn', lx: 'Längd X', lz: 'Längd Z', r: 'Radie', diam: 'Diameter', vinkel: 'Hållarvinkel', bredd: 'Skärbredd', spets: 'Spetsvinkel', stigning: 'Stigning', platt: 'Plattvinkel', plattl: 'Plattlängd' }[el.dataset.f] || '';
        $('#sSubR').textContent = lab;
      }));
      tr.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('change', () => {
        const t = DB.tools[i]; const f = el.dataset.f;
        if (f === 'name') {
          const nn = el.value.trim(); if (!nn) return;
          Object.values(DB.programs).forEach((p) => p.blocks.forEach((b) => { if (b.T === t.name) b.T = nn; }));
          if (DB.mach.tool === t.name) DB.mach.tool = nn;
          t.name = nn;
        } else { const v = parseNum(el.value); if (v != null) t[f] = v; }
        save();
      }));
    });
    $('#sInfo').textContent = S.msg || 'Verktygslista. Ändra direkt i fälten. Tryck på typikonen för att byta verktygstyp.';
    S.msg = '';
  }
  function TOOLSVG(t) {
    const w = (inner) => `<svg width="20" height="18" viewBox="0 0 20 18">${inner}</svg>`;
    switch (t.typ) {
      case 'ytter': return w('<rect x="1" y="1" width="18" height="16" fill="#fff" stroke="#556"/><path d="M4 14l4-9 7 0-3 9z" fill="#2b2b2b"/>');
      case 'inv': return w('<rect x="1" y="1" width="18" height="16" fill="#fff" stroke="#556"/><path d="M3 4h10l3 4-4 6-2-6H3z" fill="#2b2b2b"/>');
      case 'stick': return w('<rect x="1" y="1" width="18" height="16" fill="#fff" stroke="#556"/><path d="M7 2h6v14H7z" fill="#2b2b2b"/>');
      case 'borr': return w('<rect x="1" y="1" width="18" height="16" fill="#fff" stroke="#556"/><path d="M2 6h11l5 3-5 3H2z" fill="none" stroke="#2b2b2b" stroke-width="1.4"/>');
      case 'ganga': return w('<rect x="1" y="1" width="18" height="16" fill="#fff" stroke="#556"/><path d="M6 3h8l-4 12z" fill="#2b2b2b"/>');
      case 'tapp': return w('<rect x="1" y="1" width="18" height="16" fill="#fff" stroke="#556"/><path d="M2 9h14M4 6l2 6 2-6 2 6 2-6 2 6" fill="none" stroke="#2b2b2b"/>');
      case 'platta': return `<svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 1l9 7-4 13H6L2 8z" fill="#eef" stroke="#556"/><circle cx="11" cy="11" r="3" fill="none" stroke="#556"/></svg>`;
      default: return '';
    }
  }
  function toolsKeys() {
    const b = [
      { t: 'Verkt.\nlista', on: S.tview === 'list', a: () => { S.tview = 'list'; S.tSub = null; render(); } },
      { t: 'Verkt.\nförsl.', on: S.tview === 'wear', a: () => { S.tview = 'wear'; S.tSub = null; render(); } }, null,
      { t: 'Mag-\nsin', on: S.tview === 'mag', a: () => { S.tview = 'mag'; S.tSub = null; render(); } },
      { t: '0-pkt\nförfl.', on: S.tview === 'offsets', a: () => { S.tview = 'offsets'; S.tSub = null; render(); } },
      { t: 'R-para\nmeter', on: S.tview === 'rpar', a: () => { S.tview = 'rpar'; S.tSub = null; render(); } }];
    if (S.tview === 'list' && S.tSub === 'nytt') {
      const mk = (typ, extra) => () => {
        DB.tools.push(Object.assign({ name: 'NYTT_' + typ.toUpperCase() + '_' + (DB.tools.length + 1), typ, lx: 0, lz: 0 }, extra));
        S.tlSel = DB.tools.length - 1; S.tSub = null; save(); setMsg('Nytt verktyg tillagt längst ner. Skriv in namn och mått.'); render();
      };
      return [b, [
        { t: 'Svarvstål\nutv.', a: mk('ytter', { r: 0.8, vinkel: 93, platt: 55, plattl: 11 }) },
        { t: 'Slätstål\ninv.', a: mk('inv', { r: 0.4, vinkel: 93, platt: 55, plattl: 11, minhal: 16 }) },
        { t: 'Stickstål', a: mk('stick', { r: 0.2, bredd: 3, plattl: 26 }) },
        { t: 'Borr', a: mk('borr', { diam: 10, spets: 118 }) },
        { t: 'Gängstål', a: mk('ganga', { r: 0, sida: 'utv' }) },
        { t: 'Gängtapp', a: mk('tapp', { diam: 10, stigning: 1.5 }) },
        { t: 'Avbrott', a: () => { S.tSub = null; render(); } }]];
    }
    if (S.tview === 'mag') return [b, [
      { t: 'Flytta\nupp', a: () => { const i = S.tlSel; if (i > 0) { [DB.tools[i - 1], DB.tools[i]] = [DB.tools[i], DB.tools[i - 1]]; S.tlSel--; save(); render(); } } },
      { t: 'Flytta\nner', a: () => { const i = S.tlSel; if (i < DB.tools.length - 1) { [DB.tools[i + 1], DB.tools[i]] = [DB.tools[i], DB.tools[i + 1]]; S.tlSel++; save(); render(); } } }]];
    const r = S.tview === 'list' ? [
      { t: 'Nytt\nverktyg', sub: true, a: () => { S.tSub = 'nytt'; render(); } },
      { t: 'Mät\nverktyg', a: () => { const t = DB.tools[S.tlSel]; if (t) mach().tool = t.name; save(); goArea('machine'); S.mview = 'mat'; render(); } }, null,
      { t: 'Radera', h: 'Raderar det markerade verktyget ur verktygslistan.', cls: 'red', a: () => {
        const t = DB.tools[S.tlSel]; if (!t) return;
        const used = Object.entries(DB.programs).filter(([, p]) => p.blocks.some((bb) => bb.T === t.name)).map(([nn]) => nn);
        if (used.length && !S.confirmDel) { S.confirmDel = true; setMsg(`${t.name} används i ${used.join(', ')}. Tryck Radera igen för att ta bort ändå.`); render(); return; }
        S.confirmDel = false; DB.tools.splice(S.tlSel, 1); S.tlSel = Math.max(0, S.tlSel - 1); save(); render();
      } },
      null,
      { t: 'Skärstål', a: () => { const t = DB.tools[S.tlSel]; setMsg(`${t ? t.name : 'Verktyget'} har ett skär: D1. På maskinen kan ett verktyg ha flera skär (D1, D2 ...) med egna längder, t.ex. ett stickstål som mäts in på båda hörnen. Tränaren använder alltid D1.`); render(); } },
      { t: 'Sortera', a: () => { DB.tools.sort((x, y) => x.name.localeCompare(y.name, 'sv')); save(); render(); } }] : [];
    return [b, r];
  }

  // ------------------------------------------------------------ programhanterare
  function renderPM() {
    const names = Object.keys(DB.programs);
    if (S.dialog) {
      $('#sMain').innerHTML = `<div class="dlg"><div class="t">${esc(S.dialog.title)}</div><div class="b"><p>${esc(S.dialog.text || '')}</p>
        <input id="dlgIn" value="${esc(S.dialog.value || '')}"></div></div>`;
      const inp = $('#dlgIn'); inp.focus(); inp.select();
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') dialogOk(); });
      $('#sInfo').textContent = 'Skriv namnet och tryck OK. Använd bara bokstäver A–Z, siffror och _.';
      return;
    }
    const rows = names.map((n, i) => {
      const p = DB.programs[n];
      return `<tr data-i="${i}" class="${i === S.pmSel ? 'sel' : ''}"><td class="ic">${icon(null)}</td><td class="nm" style="width:46%">${esc(n)}${n === DB.current ? ' ◂' : ''}${p.header.ritning ? ' 📄' : ''}</td><td>${p.typ === 'gkod' ? 'MPF G-kod' : 'MPF'}</td><td>${p.blocks.length + 2} rader</td><td>${esc(p.datum || '2026-12-22')}</td></tr>`;
    }).join('');
    $('#sMain').innerHTML = `<div class="plist"><table><tr style="background:#c4d1df;cursor:default"><td class="ic"></td><td>Namn</td><td>Typ</td><td>Längd</td><td>Datum</td></tr>${rows}</table></div>`;
    $('#sMain').querySelectorAll('tr[data-i]').forEach((tr) => {
      tr.addEventListener('click', () => { S.pmSel = +tr.dataset.i; S.confirmDel = false; renderPM(); });
      tr.addEventListener('dblclick', () => { S.pmSel = +tr.dataset.i; pmOpen(); });
    });
    $('#sInfo').textContent = S.msg || (S.pmSub === 'nytt' ? 'Välj programtyp. ShopTurn-program = arbetsstegsprogram som på maskinen.' : 'Programhanteraren. Nytt = skapa program. Dubbelklicka eller Öppna för att arbeta i ett program.');
    S.msg = '';
  }
  const pmName = () => Object.keys(DB.programs)[S.pmSel];
  function pmOpen() { const n = pmName(); if (!n) return; DB.current = n; save(); S.sel = 0; goArea('program'); }
  const cleanName = (s) => String(s || '').toUpperCase().replace(/[ÅÄ]/g, 'A').replace(/Ö/g, 'O').replace(/[^A-Z0-9_]/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  function dialogOk() {
    const v = cleanName($('#dlgIn').value);
    if (!v) { setMsg('Namnet är tomt.'); return; }
    if (DB.programs[v] && S.dialog.kind !== 'same') { setMsg(`Det finns redan ett program som heter ${v}.`); renderPM(); return; }
    const d = S.dialog; S.dialog = null; d.ok(v); save(); render();
  }
  function pmKeys() {
    if (S.dialog) return [[], [null, null, null, null, null, null, { t: 'Avbrott', a: () => { S.dialog = null; render(); } }, { t: 'OK', a: dialogOk }]];
    if (S.pmSub === 'nytt') return [[], [
      { t: 'ShopTurn\nprogram', a: () => { S.pmSub = null; S.dialog = { title: 'Nytt ShopTurn-program', text: 'Ange namn på det nya programmet:', value: '', ok: (n) => { DB.programs[n] = { header: D.header(), blocks: [], datum: new Date().toISOString().slice(0, 10) }; DB.current = n; S.sel = 0; S.area = 'program'; S.view = 'list'; openForm(); setMsg('Fyll i programhuvudet: ämne, mått och återdrag. Tryck sedan Anta.'); } }; render(); } },
      { t: 'G-kod\nprogram', a: () => { S.pmSub = null; S.dialog = { title: 'Nytt G-kodprogram', text: 'Ange namn på det nya programmet:', value: '', ok: (n) => { DB.programs[n] = { typ: 'gkod', header: D.header(), blocks: [], text: GKOD_MALL, datum: new Date().toISOString().slice(0, 10) }; DB.current = n; S.sel = 0; S.area = 'program'; S.view = 'list'; setMsg('Skriv G-koden. Ämnet ställer du in med Ämne till höger. Simulation kör koden.'); } }; render(); } },
      null, null, null, null,
      { t: 'Avbrott', a: () => { S.pmSub = null; render(); } }]];
    return [[], [
      { t: 'Nytt', a: () => { S.pmSub = 'nytt'; S.confirmDel = false; render(); } },
      { t: 'Öppna', a: pmOpen },
      { t: 'Kopiera', a: () => { const n = pmName(); if (!n) return; S.dialog = { title: 'Kopiera program', value: n + '_KOPIA', ok: (nn) => { DB.programs[nn] = clone(DB.programs[n]); S.pmSel = Object.keys(DB.programs).indexOf(nn); } }; render(); } },
      { t: 'Byt\nnamn', a: () => { const n = pmName(); if (!n) return; S.dialog = { title: 'Byt namn', value: n, ok: (nn) => { const p = DB.programs[n]; delete DB.programs[n]; DB.programs[nn] = p; if (DB.current === n) DB.current = nn; S.pmSel = Object.keys(DB.programs).indexOf(nn); } }; render(); } },
      { t: 'Radera', h: 'Raderar det markerade programmet. Du får bekräfta med ett tryck till.', cls: 'red', a: () => {
        const n = pmName(); if (!n) return;
        if (Object.keys(DB.programs).length === 1) return setMsg('Det sista programmet kan inte raderas.');
        if (!S.confirmDel) { S.confirmDel = true; setMsg(`Radera ${n}? Tryck Radera igen för att bekräfta. Det går inte att ångra.`); return renderPM(); }
        S.confirmDel = false; delete DB.programs[n]; if (DB.current === n) DB.current = Object.keys(DB.programs)[0]; S.pmSel = 0; save(); render();
      } },
      null,
      { t: 'Spara\nfil', a: exportAll },
      { t: 'Läs in\nfil', a: () => $('#importFile').click() }]];
  }
  function exportAll() {
    const blob = new Blob([JSON.stringify({ programs: DB.programs, tools: DB.tools, offsets: DB.offsets }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'svarvtranaren-program.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setMsg('Alla program och verktyg sparade i filen svarvtranaren-program.json. Läs in den på en annan enhet med "Läs in fil".');
    renderPM();
  }
  $('#importFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d.programs) throw new Error('fel format');
      Object.assign(DB.programs, d.programs); if (d.tools) DB.tools = d.tools; if (d.offsets) DB.offsets = d.offsets;
      save(); setMsg(`Inläst: ${Object.keys(d.programs).length} program.`); render();
    } catch (err) { setMsg('Filen gick inte att läsa: ' + err.message); }
  });

  // ------------------------------------------------------------ hjälp
  function renderHelp() {
    $('#sMain').innerHTML = `<div class="help">
      <h3>Så här fungerar tränaren</h3>
      <ul><li><b>PROGRAM</b>: stegen i programmet (som på maskinen). Nedre raden: <code>Rak Cirkel</code>, <code>Borra</code>, <code>Svarva</code> ger nya steg i höger kolumn.
      Dubbelklicka på ett steg för att ändra det. <code>Simulation</code> kör programmet.</li>
      <li><b>Kontur svarvn</b> → <code>Ny kontur</code>: rita detaljens profil med startpunkt och element (Rak Z, Rak X, Rak XZ, Cirkel) med fas eller radie i hörnen. Lägg sedan <code>Kontur svarvn → Svarvning</code> efter konturen för att grova och finsvarva den.</li>
      <li><b>Rak Cirkel</b>: <code>Verktyg</code> först, sedan <code>Rak</code>, <code>Cirkel mittp.</code> (mittpunkt I/K, inkrementellt, I i radie) eller <code>Cirkel radie</code> (R). G2 = medurs, G3 = moturs i simuleringens vy.</li>
      <li><b>Simulation</b>: <code>◇ Start</code> kör, <code>Detaljer</code> ger zoom, hastighet och enkelblock. Röd streckad linje = snabbgång, grön = matning.
      Går en snabbgång genom material eller in i chucken stannar simuleringen med KROCK.</li>
      <li><b>MASKIN</b> → <code>0-pkt operat</code>: öva att sätta nollpunkten. Kör med knapparna under skärmen (eller piltangenterna) tills skäret nuddar planytan och tryck <code>Sätt 0-pkt.ff</code>.</li>
      <li><b>VERKTYG NOLLP.</b>: verktygslistan och G54–G57.</li>
      <li><b>PROGRAM-HANTER.</b>: nya program, kopiera, byt namn. <code>Spara fil</code> / <code>Läs in fil</code> flyttar dina program mellan dator och mobil.</li>
      <li><b>RITNING</b>: ladda upp ett foto av detaljens ritning och ha den bredvid skärmen medan du programmerar.</li>
      <li><b>^</b> under skärmen = tillbaka.</li></ul>
      <h3>Bra att kunna</h3>
      <ul><li>▽ = grovbearbetning, ▽▽▽ = finbearbetning, ▽+▽▽▽ = båda.</li>
      <li>X är alltid diameter. Z = 0 på planytan, minus in mot chucken.</li>
      <li>Konstant skärhastighet (V m/min): varvtalet stiger när diametern minskar, upp till S1 i programhuvudet.</li>
      <li>Varvtal = V × 1000 / (π × diameter). Ex: V 140 på Ø47 ≈ 948 varv/min.</li></ul>
      <h3>Ärligt om tränaren</h3>
      <p>Cyklerna följer ShopTurns fält och logik, men beräkningen är tränarens egen och inte Siemens kod. Vid minsta tvekan är maskinens egen simulering och provkörning i enkelblock facit.</p>
    </div>`;
    $('#sInfo').textContent = 'Hjälp';
  }

  // ------------------------------------------------------------ ritning
  async function shrinkImage(file) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const max = 1600, s = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.82);
  }
  function toggleRitning(force) {
    const el = $('#ritning'); const show = force != null ? force : el.hidden;
    el.hidden = !show;
    document.querySelector('[data-area="ritning"]').classList.toggle('on', show);
    if (show) showRitning();
  }
  function showRitning() {
    const r = prog().header.ritning;
    $('#rtImg').src = r || ''; $('#rtImg').style.display = r ? '' : 'none'; $('#rtEmpty').style.display = r ? 'none' : '';
  }
  $('#rtClose').addEventListener('click', () => toggleRitning(false));
  $('#rtZoom').addEventListener('click', () => $('#rtImg').classList.toggle('full'));
  $('#rtDel').addEventListener('click', () => { prog().header.ritning = null; save(); showRitning(); });
  $('#rtFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    prog().header.ritning = await shrinkImage(f);
    if (!save()) prog().header.ritning = null;
    showRitning();
    if (S.area === 'pm') render();
  });

  // ------------------------------------------------------------ huvudritning
  function render() {
    const areaNames = { program: 'Program', machine: 'MANUELL', tools: 'Verktyg', pm: 'Prog.hant.', help: 'Hjälp' };
    $('#sArea').textContent = areaNames[S.area];
    $('#sProg').textContent = S.area === 'pm' ? 'Programhanterare' : S.area === 'tools' ? (S.tview === 'offsets' ? 'Nollpunktsförflyttning' : 'Verktygslista') : S.area === 'machine' ? 'RESET' : DB.current;
    if (!S.alarm) { $('#sAlarm').textContent = S.area === 'program' ? 'M: Fastspännare 4: OK' : ''; $('#sAlarm').className = 'ok'; }
    $('#sSubL').textContent = S.area === 'program' ? DB.current : S.area === 'machine' ? 'Operat' : '';
    $('#sSubR').textContent = '';
    document.body.classList.toggle('omr-maskin', S.area === 'machine');
    document.body.classList.toggle('np', TOUCH && ((S.area === 'program' && S.view === 'form') || (S.area === 'machine' && S.mview !== 'manual')));
    document.querySelectorAll('#lkeys .hk').forEach((b) => b.classList.toggle('on', b.dataset.area === S.area || (b.dataset.area === 'ritning' && !$('#ritning').hidden)));

    if (S.menuSelect) {
      keys([
        { t: 'Maskin', a: () => goArea('machine') }, null,
        { t: 'Program', a: () => goArea('program') }, { t: 'Verktyg\nnollp.', a: () => goArea('tools') },
        { t: 'Program-\nhanterare', a: () => goArea('pm') }, null,
        { t: 'Hjälp', a: () => goArea('help') }, { t: 'Ritning', a: () => { S.menuSelect = false; toggleRitning(true); render(); } }], []);
      updJog();
      return;
    }

    if (S.area === 'program') {
      if (S.view === 'list' && prog().typ === 'gkod') {
        renderGedit();
        keys([null, null, null, null, null, null, { t: 'Simula\ntion', a: () => openSim() }, null],
          [{ t: 'Ämne', a: () => { S.sel = 0; openForm(); } }, { t: 'Exempel-\nkod', h: 'Ersätter texten med exempelkoden (det du skrivit försvinner).', a: () => { prog().text = GKOD_MALL; save(); render(); } }]);
      } else if (S.view === 'list') { renderList(); keys(PROG_BOTTOM(), menuRight(), { subRight: S.menu && S.menu !== 'bearbeta' }); }
      else if (S.view === 'form') {
        renderForm();
        if (!S.form.isHeader && S.form.block.cyc === 'kontur') keys(PROG_BOTTOM(), contourKeys());
        else keys(PROG_BOTTOM(), [null, S.form.isHeader || C.CYCLES[S.form.block.cyc].group === 'rak' && S.form.block.cyc !== 'verktyg' ? null : { t: 'Verktyg', h: 'Öppnar verktygslistan så att du kan välja verktyg till steget.', a: openToolPick }, null, null, null, null,
          { t: 'Avbrott', a: formCancel }, { t: 'Anta', a: formAccept }]);
      } else if (S.view === 'toolpick') {
        renderToolPick();
        keys(PROG_BOTTOM(), [null, null, null, null, null, null, { t: 'Avbrott', a: () => { S.view = 'form'; render(); } }, { t: 'Till\nprogram', a: pickTool }]);
      } else if (S.view === 'sim') {
        if (!$('#simCv')) renderSim();
        keys(PROG_BOTTOM(), simRight());
      }
    } else if (S.area === 'machine') {
      renderMachine(); const [b, r] = machineKeys(); keys(b, r);
    } else if (S.area === 'tools') {
      renderTools(); const [b, r] = toolsKeys(); keys(b, r);
    } else if (S.area === 'pm') {
      renderPM(); const [b, r] = pmKeys(); keys(b, r);
    } else if (S.area === 'help') {
      renderHelp(); keys([], [{ t: 'Tryck\ndirekt', on: !!DB.direkt, a: () => { DB.direkt = !DB.direkt; save(); setMsg(DB.direkt ? 'Knapparna utförs nu direkt, som på maskinen.' : 'Knapparna markeras nu först och förklaras. Tryck igen eller OK för att utföra.'); render(); } }]);
    }
    updJog();
  }

  function listInfoSafe() { if (S.area === 'program' && S.view === 'list') listInfo(); else $('#sInfo').textContent = ''; }
  // tangentbord i programlistan
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') { if (e.key === 'Escape') { e.target.blur(); recall(); } return; }
    if (!S.mark && iForm() && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); padPress({ ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' }[e.key]); return; }
    if (S.mark || e.key === 'Tab') {
      const d = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', Tab: 'R' }[e.key];
      if (d) { e.preventDefault(); e.stopImmediatePropagation(); markMove(d); return; }
      if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); markOk(); return; }
      if (e.key === 'Escape') { e.stopImmediatePropagation(); markClear(); listInfoSafe(); return; }
    }
    if (e.key === 'Escape') { recall(); return; }
    if (S.area === 'program' && S.view === 'list' && !S.menuSelect) {
      const n = prog().blocks.length + 1;
      if (e.key === 'ArrowDown') { S.sel = Math.min(n, S.sel + 1); renderList(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { S.sel = Math.max(0, S.sel - 1); renderList(); e.preventDefault(); }
      if (e.key === 'Enter') { openForm(); e.preventDefault(); }
    }
    if (S.area === 'program' && S.view === 'toolpick') {
      if (e.key === 'ArrowDown') { S.toolSel = Math.min(DB.tools.length - 1, S.toolSel + 1); renderToolPick(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { S.toolSel = Math.max(0, S.toolSel - 1); renderToolPick(); e.preventDefault(); }
      if (e.key === 'Enter') { pickTool(); e.preventDefault(); }
    }
  });

  // ------------------------------------------------------------ skalning
  function fit() {
    const p = $('#panel');
    const W = window.innerWidth, H = window.innerHeight;
    const mob = W < 760 || H < 560;
    const land = mob && W > H;
    const was = document.body.className;
    document.body.classList.toggle('mob', mob && !land);
    document.body.classList.toggle('mobl', land);
    const pw = p.offsetWidth, ph = p.offsetHeight;
    const s = Math.min(W / pw, H / ph);
    p.style.transform = `scale(${s})`;
    p.style.left = Math.max(0, (W - pw * s) / 2) + 'px';
    p.style.top = Math.max(0, (H - ph * s) / 2) + 'px';
    if (was !== document.body.className) {
      // skärmens storlek ändrades: rita om (simuleringen byggs om i rätt storlek)
      if (S.view === 'sim') { stopSim(); $('#sMain').innerHTML = ''; }
      render();
    }
  }
  window.addEventListener('resize', () => { fit(); if (S.view === 'form') { if (S.form && S.form.block.cyc === 'kontur') drawContourGfx(); else drawFormGfx(); } });
  fit();
  render();

  window.__ST = { S, DB, render, press, goArea, getSim: () => sim, save }; // för prov
})();
