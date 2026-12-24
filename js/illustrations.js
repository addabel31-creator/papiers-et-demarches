/* =========================================================
   Illustrations de l'accueil, dessinées en SVG (à plat, sans contour).
   Palette d'illustration : les verts du site, des teintes de peau
   variées, du sable pour le mobilier, un orange de signal pour
   « problème », un jaune doux pour les vêtements.
   Jamais de bleu-blanc-rouge ni d'emblème de l'État.
   Toutes décoratives (aria-hidden) : le texte voisin dit l'essentiel.
   ========================================================= */
const ART = (() => {
  const C = {
    g: "#0b6b61", gDark: "#08564e", gDeep: "#064a43", gMid: "#2f8a7f", gLight: "#9fd0c7", gTint: "#e5f1ef",
    s1: "#f1c7a1", s2: "#c68a5e", s3: "#8a5a3c", s4: "#5e3b26", tan: "#cf9566", olive: "#e6b48c", hair: "#2a1d17", hair2: "#3b2a20",
    sand: "#d8c4a0", sandDark: "#bfa77c", orange: "#e2622b", yellow: "#f2c14e", cream: "#efe6d4",
    ink: "#131820", line: "#c9d3d9", grey: "#9aa6b2", floor: "#e9edf0", white: "#fff",
  };
  const svg = (vb, body, cls = "") => `<svg class="art ${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
  const eyes = (x1, x2, y, col = C.ink) => `<circle cx="${x1}" cy="${y}" r="3" fill="${col}"/><circle cx="${x2}" cy="${y}" r="3" fill="${col}"/>`;
  const smile = (x, y, w, col = C.ink) => `<path d="M${x} ${y}q${w / 2} ${w * .45} ${w} 0" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`;

  /* ---------- Le guichet : deux conseillers derrière un comptoir ---------- */
  const guichet = () => svg("0 0 560 400", `
    <rect x="24" y="24" width="512" height="300" rx="22" fill="${C.gMid}"/>
    <circle cx="98" cy="92" r="30" fill="${C.white}"/>
    <path d="M98 92V72M98 92l13 8" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="98" cy="92" r="3.5" fill="${C.ink}"/>
    <g transform="translate(-372 80)">
    <rect x="410" y="64" width="16" height="46" rx="3" fill="${C.yellow}"/>
    <rect x="430" y="56" width="16" height="54" rx="3" fill="${C.white}"/>
    <rect x="450" y="68" width="16" height="42" rx="3" fill="${C.gLight}"/>
    <rect x="474" y="70" width="16" height="40" rx="3" fill="${C.gTint}" transform="rotate(14 482 110)"/>
    <rect x="400" y="110" width="112" height="8" rx="3" fill="${C.gDark}"/>
    </g>

    <path d="M126 300c0-60 32-94 74-94s74 34 74 94z" fill="${C.white}"/>
    <path d="M186 210l14 18 14-18" fill="none" stroke="${C.line}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
    <rect x="228" y="246" width="18" height="22" rx="4" fill="${C.gLight}"/>
    <rect x="189" y="188" width="22" height="26" rx="9" fill="#b97d52"/>
    <circle cx="166" cy="168" r="7" fill="${C.tan}"/><circle cx="234" cy="168" r="7" fill="${C.tan}"/>
    <circle cx="200" cy="164" r="34" fill="${C.tan}"/>
    <path d="M167 166c-5-20 1-38 15-46 6-10 22-12 32-5 13 2 23 14 22 30l-2 20c-3-9-6-15-11-18-9 3-20 3-29-1-6 3-12 6-16 10l-5 14z" fill="${C.hair}"/>
    <path d="M186 122c8-8 22-9 30-2-9-1-17 1-24 6z" fill="#4a3428"/>
    ${eyes(188, 212, 168)}${smile(190, 182, 20)}

    <path d="M288 300c0-60 32-94 72-94s72 34 72 94z" fill="${C.yellow}"/>
    <path d="M404 238c14-10 26-28 31-50" stroke="${C.yellow}" stroke-width="22" stroke-linecap="round" fill="none"/>
    <circle cx="437" cy="178" r="13" fill="${C.olive}"/>
    <path d="M458 164q6 8 0 16M467 157q10 13 0 30" stroke="${C.gTint}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M316 172c0-32 19-53 44-53s44 21 44 53c0 22-8 38-21 47l-23 7-23-7c-13-9-21-25-21-47z" fill="${C.cream}"/>
    <path d="M334 136c7-11 16-17 26-17s19 6 26 17c-8-5-17-7-26-7s-18 2-26 7z" fill="#e2d6bf"/>
    <ellipse cx="360" cy="170" rx="24" ry="28" fill="${C.olive}"/>
    ${eyes(349, 371, 167)}${smile(351, 182, 18)}

    <rect x="160" y="268" width="66" height="18" rx="3" fill="${C.white}" transform="rotate(-4 193 277)"/>
    <circle cx="168" cy="282" r="10" fill="${C.tan}"/><circle cx="222" cy="280" r="10" fill="${C.tan}"/>
    <rect x="318" y="264" width="64" height="22" rx="5" fill="${C.gDeep}"/>
    <path d="M478 286l6-28h32l6 28z" fill="${C.sand}"/>
    <path d="M500 258c-4-26 6-42 22-48-2 18-8 36-22 48z" fill="${C.gLight}"/>
    <path d="M500 258c-10-18-26-26-40-24 6 14 22 24 40 24z" fill="#3fa293"/>
    <rect x="0" y="286" width="560" height="20" rx="4" fill="${C.gTint}"/>
    <rect x="12" y="306" width="536" height="94" fill="${C.gDark}"/>
    <rect x="12" y="306" width="536" height="6" fill="${C.gDeep}"/>`, "art-guichet");

  /* ---------- Le mur : une petite scène par situation ---------- */
  const v = (body) => svg("0 0 120 84", body, "art-sit");
  const sit = {
    traduction: () => v(`
      <rect x="18" y="14" width="44" height="58" rx="4" fill="${C.white}" stroke="${C.line}" stroke-width="2"/>
      <path d="M26 26h26M26 34h28M26 42h20" stroke="${C.grey}" stroke-width="3" stroke-linecap="round"/>
      <rect x="62" y="20" width="44" height="58" rx="4" fill="${C.white}" stroke="${C.line}" stroke-width="2"/>
      <path d="M98 32H72M98 40H70M98 48H78" stroke="${C.green || C.teal || "#0b6b61"}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="94" cy="66" r="9" fill="${C.orange}"/><path d="M90 66l3 3 5-6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`),
    courrier: () => v(`
      <rect x="22" y="30" width="76" height="46" rx="6" fill="${C.floor}"/>
      <rect x="32" y="10" width="56" height="44" rx="3" fill="${C.white}" stroke="${C.line}" stroke-width="2"/>
      <path d="M40 20h28M40 28h40M40 36h32" stroke="${C.grey}" stroke-width="3" stroke-linecap="round"/>
      <path d="M22 40l38 22 38-22v30a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z" fill="${C.white}" stroke="${C.line}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="98" cy="20" r="13" fill="${C.orange}"/>
      <path d="M93.6 16.6a4.6 4.6 0 1 1 6.2 4.3c-1.4.6-1.8 1.5-1.8 3.1" stroke="${C.white}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="98" cy="28.6" r="1.9" fill="${C.white}"/>`),
    titre: () => v(`
      <rect x="16" y="18" width="76" height="50" rx="7" fill="${C.white}"/>
      <rect x="24" y="27" width="22" height="30" rx="3" fill="${C.gLight}"/>
      <circle cx="35" cy="38" r="5.5" fill="${C.g}"/><path d="M27 57c0-7 4-11 8-11s8 4 8 11z" fill="${C.g}"/>
      <path d="M54 32h28M54 41h22M54 50h26" stroke="${C.line}" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="92" cy="62" r="16" fill="${C.orange}"/>
      <path d="M92 62v-9M92 62l6 4" stroke="${C.white}" stroke-width="3" stroke-linecap="round"/>`),
    famille: () => v(`
      <rect x="14" y="74" width="92" height="4" rx="2" fill="${C.line}"/>
      <path d="M28 74c0-19 7-31 16-31s16 12 16 31z" fill="${C.g}"/><circle cx="44" cy="31" r="9" fill="${C.s2}"/>
      <path d="M36 28c0-7 4-11 8-11s9 4 8 12c-2-4-5-5-8-5s-6 1-8 4z" fill="${C.hair}"/>
      <path d="M62 74c0-20 7-33 16-33s16 13 16 33z" fill="${C.yellow}"/><circle cx="78" cy="29" r="9" fill="${C.s1}"/>
      <path d="M69 31c-1-9 3-15 9-15s10 6 9 15l-2 8h-14z" fill="${C.hair2}"/><circle cx="78" cy="30" r="7" fill="${C.s1}"/>
      <path d="M51 74c0-12 4-19 10-19s10 7 10 19z" fill="${C.gLight}"/><circle cx="61" cy="49" r="7" fill="${C.s3}"/>`),
    nationalite: () => v(`
      <rect x="30" y="10" width="56" height="66" rx="4" fill="${C.white}"/>
      <path d="M40 24h36M40 32h36M40 40h22" stroke="${C.line}" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M68 68l-3 14 6-3 3 5 2-14z" fill="${C.gDark}"/><path d="M80 68l3 14-6-3-3 5-2-14z" fill="${C.gDark}"/>
      <circle cx="74" cy="60" r="13" fill="${C.g}"/><circle cx="74" cy="60" r="7.5" fill="none" stroke="${C.gLight}" stroke-width="2"/>`),
    argent: () => v(`
      <rect x="26" y="10" width="54" height="66" rx="4" fill="${C.white}"/>
      <path d="M63 34a12 12 0 1 0 0 18" stroke="${C.g}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M44 40h15M44 47h15" stroke="${C.g}" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M36 64h34" stroke="${C.line}" stroke-width="3.5" stroke-linecap="round"/>
      <g transform="rotate(12 90 28)"><rect x="70" y="19" width="40" height="18" rx="4" fill="${C.orange}"/><path d="M78 28h24" stroke="${C.white}" stroke-width="3" stroke-linecap="round"/></g>`),
    caf: () => v(`
      <rect x="10" y="74" width="100" height="4" rx="2" fill="${C.line}"/>
      <path d="M18 74c0-20 7-32 16-32s16 12 16 32z" fill="${C.g}"/><circle cx="34" cy="30" r="9" fill="${C.s3}"/>
      <path d="M25 29c0-8 4-12 9-12s9 4 9 12c-2-4-5-5-9-5s-7 1-9 5z" fill="${C.hair}"/>
      <path d="M48 74c0-12 4-19 10-19s10 7 10 19z" fill="${C.yellow}"/><circle cx="58" cy="49" r="7" fill="${C.s1}"/>
      <ellipse cx="92" cy="68" rx="15" ry="5" fill="#d9a92f"/><rect x="77" y="60" width="30" height="8" fill="${C.yellow}"/><ellipse cx="92" cy="60" rx="15" ry="5" fill="#f6d27a"/>
      <ellipse cx="92" cy="54" rx="15" ry="5" fill="#d9a92f"/><rect x="77" y="46" width="30" height="8" fill="${C.yellow}"/><ellipse cx="92" cy="46" rx="15" ry="5" fill="#f6d27a"/>
      <circle cx="96" cy="22" r="12" fill="${C.white}" stroke="${C.g}" stroke-width="3"/>
      <path d="M100 17a6 6 0 1 0 0 10M89 21h8M89 25h8" stroke="${C.g}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
    impots: () => v(`
      <rect x="20" y="8" width="58" height="70" rx="4" fill="${C.white}"/>
      <rect x="20" y="8" width="58" height="12" rx="4" fill="${C.gDark}"/><rect x="20" y="15" width="58" height="5" fill="${C.gDark}"/>
      <path d="M30 30h38M30 38h30M30 46h34M30 54h22" stroke="${C.line}" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="30" y="62" width="18" height="8" rx="2" fill="${C.gTint}"/>
      <rect x="70" y="36" width="36" height="44" rx="6" fill="${C.g}"/>
      <rect x="75" y="41" width="26" height="10" rx="2" fill="${C.gTint}"/>
      ${[0, 1, 2].map(r => [0, 1, 2].map(c => `<rect x="${76 + c * 9}" y="${55 + r * 8}" width="6" height="5" rx="1.2" fill="${r === 2 && c === 2 ? C.yellow : C.white}"/>`).join("")).join("")}`),
    vehicule: () => v(`
      <rect x="12" y="76" width="96" height="3" rx="1.5" fill="${C.line}"/>
      <path d="M28 52l8-20c2-5 5-7 10-7h28c5 0 8 2 10 7l8 20z" fill="${C.g}"/>
      <path d="M39 49l5-14c1-3 3-4 6-4h20c3 0 5 1 6 4l5 14z" fill="${C.gTint}"/>
      <rect x="28" y="66" width="13" height="11" rx="3" fill="${C.ink}"/><rect x="79" y="66" width="13" height="11" rx="3" fill="${C.ink}"/>
      <rect x="22" y="49" width="76" height="22" rx="8" fill="${C.g}"/>
      <circle cx="35" cy="60" r="5" fill="${C.yellow}"/><circle cx="85" cy="60" r="5" fill="${C.yellow}"/>
      <rect x="48" y="56" width="24" height="9" rx="2" fill="${C.white}"/>`),
    travail: () => v(`
      <g transform="rotate(8 84 36)"><rect x="64" y="10" width="38" height="50" rx="3" fill="${C.white}"/>
        <circle cx="76" cy="23" r="5" fill="${C.gLight}"/><path d="M85 20h11M85 27h8M71 38h25M71 46h20" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M40 36v-6a5 5 0 0 1 5-5h14a5 5 0 0 1 5 5v6" stroke="${C.gDark}" stroke-width="5" fill="none"/>
      <rect x="20" y="35" width="64" height="40" rx="7" fill="${C.gDark}"/>
      <rect x="20" y="49" width="64" height="4" fill="${C.gDeep}"/>
      <rect x="48" y="46" width="9" height="10" rx="2" fill="${C.yellow}"/>`),
    retraite: () => v(`
      <rect x="20" y="18" width="50" height="52" rx="6" fill="${C.white}"/>
      <rect x="20" y="18" width="50" height="13" rx="6" fill="${C.g}"/><rect x="20" y="26" width="50" height="5" fill="${C.g}"/>
      ${[0, 1, 2].map(r => [0, 1, 2].map(c => `<rect x="${28 + c * 13}" y="${37 + r * 10}" width="8" height="6" rx="1.5" fill="${r === 2 && c === 2 ? C.g : C.line}"/>`).join("")).join("")}
      <path d="M90 74c0-16 5-26 12-26s12 10 12 26z" fill="${C.gMid}"/>
      <circle cx="102" cy="38" r="9" fill="${C.s1}"/>
      <path d="M93 37c0-8 4-12 9-12s9 4 9 12c-3-4-6-5-9-5s-6 1-9 5z" fill="#d3d7dc"/>
      <path d="M84 74V54a4 4 0 0 1 8 0" stroke="${C.sandDark}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`),
    logement: () => v(`
      <rect x="12" y="74" width="96" height="3" rx="1.5" fill="${C.line}"/>
      <path d="M26 44l30-24 30 24" fill="${C.g}"/>
      <rect x="32" y="42" width="48" height="32" fill="${C.white}"/>
      <path d="M24 46l32-26 32 26" stroke="${C.gDark}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="50" y="54" width="13" height="20" rx="2" fill="${C.gMid}"/>
      <rect x="37" y="50" width="9" height="9" rx="1.5" fill="${C.gLight}"/><rect x="67" y="50" width="9" height="9" rx="1.5" fill="${C.gLight}"/>
      <circle cx="96" cy="40" r="7" fill="none" stroke="${C.yellow}" stroke-width="4"/>
      <path d="M96 47v18M96 58h5M96 64h4" stroke="${C.yellow}" stroke-width="4" stroke-linecap="round"/>`),
    appel: () => v(`
      <rect x="26" y="16" width="34" height="60" rx="7" fill="${C.ink}"/>
      <rect x="30" y="22" width="26" height="46" rx="3" fill="${C.gLight}"/>
      <path d="M64 14h38a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H84l-11 9v-9h-9a8 8 0 0 1-8-8V22a8 8 0 0 1 8-8z" fill="${C.white}"/>
      <circle cx="73" cy="31" r="3.2" fill="${C.g}"/><circle cx="83" cy="31" r="3.2" fill="${C.g}"/><circle cx="93" cy="31" r="3.2" fill="${C.g}"/>`),
    // Une feuille de CV : photo, nom, lignes, et un crayon
    cv: () => v(`
      <rect x="28" y="8" width="54" height="70" rx="4" fill="${C.white}" stroke="${C.line}" stroke-width="2"/>
      <rect x="36" y="16" width="16" height="18" rx="3" fill="${C.gLight}"/>
      <circle cx="44" cy="23" r="4" fill="${C.s2}"/><path d="M38 34c0-5 3-7 6-7s6 2 6 7z" fill="${C.g}"/>
      <path d="M57 19h18M57 27h12" stroke="${C.g}" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M36 44h38M36 52h32M36 60h36M36 68h24" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>
      <g transform="rotate(35 92 46)"><rect x="87" y="22" width="10" height="40" rx="2" fill="${C.yellow}"/>
        <path d="M87 62h10l-5 9z" fill="${C.sand}"/><path d="M90.5 68.5h3l-1.5 2.6z" fill="${C.ink}"/><rect x="87" y="18" width="10" height="6" rx="2" fill="${C.orange}"/></g>`),
    // Santé : une carte de soins et une croix (verte, pas d'emblème officiel)
    sante: () => v(`
      <rect x="14" y="26" width="64" height="42" rx="7" fill="${C.white}" stroke="${C.line}" stroke-width="2"/>
      <rect x="14" y="34" width="64" height="7" fill="${C.gLight}"/>
      <path d="M22 52h26M22 60h18" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>
      <rect x="56" y="48" width="14" height="12" rx="2" fill="${C.yellow}"/>
      <circle cx="90" cy="34" r="20" fill="${C.g}"/>
      <path d="M90 24v20M80 34h20" stroke="${C.white}" stroke-width="6" stroke-linecap="round"/>
      <path d="M80 70c6-6 10-6 14 0s8 6 14 0" stroke="${C.gMid}" stroke-width="3" fill="none" stroke-linecap="round"/>`),
    // Justice : une balance
    justice: () => v(`
      <rect x="42" y="72" width="36" height="6" rx="3" fill="${C.gDark}"/>
      <rect x="57" y="18" width="6" height="56" rx="3" fill="${C.gDark}"/>
      <circle cx="60" cy="16" r="5" fill="${C.yellow}"/>
      <path d="M24 26h72" stroke="${C.gDark}" stroke-width="5" stroke-linecap="round"/>
      <path d="M30 26l-12 26M30 26l12 26M90 26l-12 26M90 26l12 26" stroke="${C.grey}" stroke-width="2"/>
      <path d="M14 52h32a16 10 0 0 1-32 0z" fill="${C.gLight}"/>
      <path d="M74 52h32a16 10 0 0 1-32 0z" fill="${C.gLight}"/>`),
    // Créer son entreprise : une boutique avec son auvent et un panneau « ouvert »
    entreprise: () => v(`
      <rect x="12" y="76" width="96" height="3" rx="1.5" fill="${C.line}"/>
      <rect x="22" y="34" width="76" height="42" fill="${C.white}"/>
      <path d="M18 22h84l6 14H12z" fill="${C.g}"/>
      ${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${12 + i * 16} 36h16a8 8 0 0 1-16 0z" fill="${i % 2 ? C.white : C.g}" stroke="${C.g}" stroke-width="1.5"/>`).join("")}
      <rect x="30" y="50" width="26" height="26" rx="2" fill="${C.gMid}"/>
      <rect x="64" y="50" width="26" height="16" rx="2" fill="${C.gTint}"/>
      <rect x="68" y="54" width="18" height="8" rx="2" fill="${C.yellow}"/>
      <circle cx="51" cy="64" r="1.8" fill="${C.yellow}"/>`),
  };

  /* ---------- L'histoire : quatre moments ---------- */
  const s = (body) => svg("0 0 360 240", body, "art-story");
  const story = [
    // 1. La lettre
    () => s(`
      <rect x="236" y="30" width="80" height="64" rx="6" fill="${C.gTint}" stroke="${C.gLight}" stroke-width="5"/>
      <path d="M276 30v64M236 62h80" stroke="${C.gLight}" stroke-width="5"/>
      <rect x="0" y="196" width="360" height="44" fill="${C.floor}"/>
      <path d="M70 196c0-50 22-78 50-78s50 28 50 78z" fill="${C.g}"/>
      <circle cx="120" cy="92" r="28" fill="${C.s3}"/>
      <path d="M92 90c0-22 12-34 28-34s30 12 28 32c-6-10-16-14-28-14s-22 6-28 16z" fill="${C.hair}"/>
      <path d="M107 93l7 2M133 93l-7 2" stroke="#1d120c" stroke-width="3" stroke-linecap="round"/>
      <path d="M114 109h12" stroke="#1d120c" stroke-width="3" stroke-linecap="round"/>
      <rect x="40" y="160" width="250" height="12" rx="6" fill="${C.sand}"/>
      <rect x="58" y="172" width="10" height="58" fill="${C.sandDark}"/><rect x="262" y="172" width="10" height="58" fill="${C.sandDark}"/>
      <g transform="rotate(-8 192 146)"><rect x="156" y="120" width="74" height="52" rx="4" fill="${C.white}"/>
        <rect x="204" y="128" width="20" height="7" rx="2" fill="${C.orange}"/>
        <path d="M166 144h46M166 153h38M166 162h28" stroke="${C.grey}" stroke-width="3.5" stroke-linecap="round"/></g>
      <circle cx="160" cy="160" r="9" fill="${C.s3}"/>
      <rect x="248" y="136" width="20" height="24" rx="4" fill="${C.white}"/><path d="M268 142h4a5 5 0 0 1 0 10h-4" stroke="${C.white}" stroke-width="3.5" fill="none"/>
      <circle cx="194" cy="68" r="20" fill="${C.white}"/>
      <path d="M188 62a6 6 0 1 1 8 5.6c-1.8.8-2 2-2 4" stroke="${C.orange}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <circle cx="194" cy="78" r="2.3" fill="${C.orange}"/>`),
    // 2. L'appel
    () => s(`
      <defs><clipPath id="artClipConseiller"><circle cx="270" cy="112" r="62"/></clipPath></defs>
      <path d="M50 240c0-62 26-96 60-96s60 34 60 96z" fill="${C.yellow}"/>
      <path d="M78 104c0-30 14-46 32-46s32 16 32 46v34H78z" fill="${C.hair2}"/>
      <circle cx="110" cy="98" r="28" fill="${C.s1}"/>
      <path d="M82 96c0-22 12-36 28-36s28 14 28 34c-8-12-18-18-30-18-10 0-20 8-26 20z" fill="${C.hair2}"/>
      ${eyes(100, 120, 101)}${smile(102, 112, 16)}
      <path d="M150 196c8-24 6-50-6-76" stroke="${C.yellow}" stroke-width="20" stroke-linecap="round" fill="none"/>
      <rect x="132" y="80" width="14" height="30" rx="4" fill="${C.ink}" transform="rotate(14 139 95)"/>
      <circle cx="143" cy="113" r="10" fill="${C.s1}"/>
      <path d="M162 80q10 13 0 28M173 72q17 21 0 44" stroke="${C.g}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="270" cy="112" r="62" fill="${C.gTint}"/>
      <g clip-path="url(#artClipConseiller)">
        <path d="M222 196c0-44 21-66 48-66s48 22 48 66z" fill="${C.white}"/>
        <circle cx="270" cy="104" r="22" fill="${C.s2}"/>
        <path d="M248 102c0-18 10-28 22-28s24 10 22 28c-6-8-14-12-22-12s-16 4-22 12z" fill="${C.hair}"/>
        ${eyes(262, 278, 106)}${smile(263, 115, 14)}
        <path d="M246 104a24 24 0 0 1 48 0" stroke="${C.ink}" stroke-width="4" fill="none"/>
        <rect x="242" y="98" width="8" height="15" rx="3" fill="${C.ink}"/>
        <path d="M246 113q2 13 15 13" stroke="${C.ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
      </g>
      <circle cx="270" cy="112" r="62" fill="none" stroke="${C.gLight}" stroke-width="4"/>`),
    // 3. Le dossier
    () => s(`
      <rect x="0" y="176" width="360" height="12" rx="6" fill="${C.sand}"/>
      <rect x="88" y="40" width="180" height="118" rx="10" fill="${C.ink}"/>
      <rect x="98" y="50" width="160" height="98" rx="4" fill="${C.white}"/>
      <path d="M66 160h224l-14 16H80z" fill="${C.line}"/>
      ${[70, 96].map(y => `<circle cx="120" cy="${y}" r="9" fill="${C.g}"/><path d="M115.5 ${y}l3 3 6-6" stroke="${C.white}" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M138 ${y}h96" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/>`).join("")}
      <circle cx="120" cy="122" r="8" fill="none" stroke="${C.line}" stroke-width="2.5"/><path d="M138 122h70" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/>
      <g transform="rotate(10 306 94)"><rect x="282" y="62" width="48" height="62" rx="3" fill="${C.white}"/>
        <rect x="290" y="72" width="16" height="20" rx="2" fill="${C.gLight}"/><path d="M290 102h32M290 111h24" stroke="${C.line}" stroke-width="3.5" stroke-linecap="round"/></g>
      <path d="M296 40c-16-14-34-14-48-2" stroke="${C.g}" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="1 9"/>
      <path d="M244 30l2 12 11-4" stroke="${C.g}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`),
    // 4. La réponse
    () => s(`
      <rect x="0" y="200" width="360" height="40" fill="${C.floor}"/>
      <path d="M70 216c0-56 26-86 60-86s60 30 60 86z" fill="${C.gMid}"/>
      <circle cx="130" cy="100" r="28" fill="${C.s4}"/>
      <path d="M102 96c0-22 12-34 28-34s28 12 28 34c-6-8-16-12-28-12s-22 4-28 12z" fill="#d3d7dc"/>
      <path d="M104 104c2 18 12 26 26 26s24-8 26-26c-6 8-14 12-26 12s-20-4-26-12z" fill="#d3d7dc"/>
      <circle cx="120" cy="100" r="2.6" fill="#0d0806"/><circle cx="140" cy="100" r="2.6" fill="#0d0806"/>
      <circle cx="120" cy="100" r="8.5" fill="none" stroke="${C.ink}" stroke-width="2.8"/><circle cx="140" cy="100" r="8.5" fill="none" stroke="${C.ink}" stroke-width="2.8"/>
      <path d="M128.5 100h3" stroke="${C.ink}" stroke-width="2.8"/>
      <path d="M123 117q7 5 14 0" stroke="#3a2a20" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <rect x="40" y="196" width="250" height="10" rx="5" fill="${C.sand}"/>
      <g transform="rotate(6 182 160)"><rect x="148" y="114" width="70" height="88" rx="4" fill="${C.white}"/>
        <path d="M158 132h48M158 141h40M158 150h44M158 159h30" stroke="${C.grey}" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="200" cy="184" r="8" fill="${C.g}"/></g>
      <circle cx="150" cy="168" r="9" fill="${C.s4}"/><circle cx="214" cy="176" r="9" fill="${C.s4}"/>
      <path d="M246 34h80a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10h-48l-14 12v-12h-18a10 10 0 0 1-10-10V44a10 10 0 0 1 10-10z" fill="${C.white}"/>
      <circle cx="268" cy="57" r="4" fill="${C.g}"/><circle cx="286" cy="57" r="4" fill="${C.g}"/><circle cx="304" cy="57" r="4" fill="${C.g}"/>`),
  ];

  /* ---------- Notre histoire : trois moments ---------- */
  const BRIQUE = "#d9876a", BRIQUE2 = "#c56f52"; // la brique rose de Toulouse
  // Ouverture : à la table de la cuisine, face à une lettre qui inquiète
  const souci = () => s(`
    <rect x="232" y="26" width="92" height="74" rx="6" fill="${C.gTint}" stroke="${C.gLight}" stroke-width="5"/>
    <path d="M278 26v74M232 63h92" stroke="${C.gLight}" stroke-width="5"/>
    <path d="M296 100h18l-3-14h-12z" fill="${C.sand}"/><path d="M305 86c-3-16 3-26 12-30-1 12-5 22-12 30z" fill="#3fa293"/><path d="M305 86c-7-11-16-15-24-14 4 9 13 14 24 14z" fill="${C.gLight}"/>
    <rect x="0" y="206" width="360" height="34" fill="${C.floor}"/>
    <path d="M78 164c0-54 26-84 62-84s62 30 62 84z" fill="${C.gLight}"/>
    <circle cx="140" cy="40" r="13" fill="${C.hair}"/>
    <circle cx="140" cy="70" r="27" fill="${C.olive}"/>
    <path d="M113 68c0-20 12-32 27-32s28 12 27 32c-5-9-15-14-27-14s-22 5-27 14z" fill="${C.hair}"/>
    <path d="M126 64l8-2M154 64l-8-2" stroke="${C.ink}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="131" cy="72" r="2.6" fill="${C.ink}"/><circle cx="149" cy="72" r="2.6" fill="${C.ink}"/>
    <path d="M133 86h12" stroke="${C.ink}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M184 128c-4-18-10-30-20-38" stroke="${C.gLight}" stroke-width="18" stroke-linecap="round" fill="none"/>
    <circle cx="163" cy="88" r="9" fill="${C.olive}"/>
    <rect x="28" y="160" width="304" height="12" rx="6" fill="${C.sand}"/>
    <rect x="46" y="172" width="10" height="56" fill="${C.sandDark}"/><rect x="304" y="172" width="10" height="56" fill="${C.sandDark}"/>
    <path d="M100 128c4 14 10 24 18 30" stroke="${C.gLight}" stroke-width="16" stroke-linecap="round" fill="none"/>
    <g transform="rotate(-6 176 146)"><rect x="140" y="122" width="74" height="40" rx="3" fill="${C.white}"/>
      <rect x="188" y="128" width="20" height="7" rx="2" fill="${C.orange}"/>
      <path d="M148 142h44M148 150h34" stroke="${C.grey}" stroke-width="3" stroke-linecap="round"/></g>
    <circle cx="122" cy="156" r="8" fill="${C.olive}"/>
    <path d="M222 160l8-22h36l-6 22z" fill="${C.white}" opacity=".85"/><path d="M230 138l18 12 18-12" stroke="${C.line}" stroke-width="2.5" fill="none"/>
    <rect x="276" y="136" width="20" height="24" rx="4" fill="${C.white}"/><path d="M296 142h4a5 5 0 0 1 0 10h-4" stroke="${C.white}" stroke-width="3.5" fill="none"/>`);

  const histoire = [
    // 1. Le bureau de Toulouse, une personne arrive avec sa lettre
    () => s(`
      <rect x="0" y="210" width="360" height="30" fill="${C.floor}"/>
      <rect x="34" y="18" width="240" height="192" fill="${BRIQUE}"/>
      ${[[50, 30], [124, 26], [200, 32], [244, 102], [40, 104]].map(([x, y]) => `<path d="M${x} ${y}h22M${x + 10} ${y + 8}h22" stroke="${BRIQUE2}" stroke-width="3" stroke-linecap="round"/>`).join("")}
      ${[66, 138, 210].map(x => `<path d="M${x} 92V58a16 16 0 0 1 32 0v34z" fill="${C.cream}"/><path d="M${x + 5} 88V60a11 11 0 0 1 22 0v28z" fill="${C.gDeep}"/><path d="M${x + 16} 50v38" stroke="${C.cream}" stroke-width="3"/>`).join("")}
      <rect x="104" y="100" width="100" height="16" rx="4" fill="${C.g}"/>
      <circle cx="118" cy="108" r="5" fill="${C.white}"/><path d="M128 108h62" stroke="${C.gLight}" stroke-width="4" stroke-linecap="round"/>
      <path d="M44 120h220l-10 20H54z" fill="${C.g}"/>
      ${[0, 1, 2, 3, 4].map(i => `<path d="M${70 + i * 40} 120l-5 20h18l5-20z" fill="${C.white}" opacity=".9"/>`).join("")}
      <rect x="54" y="142" width="132" height="68" fill="${C.gTint}"/>
      <path d="M96 210c0-30 12-44 28-44s28 14 28 44z" fill="${C.white}"/>
      <circle cx="124" cy="160" r="14" fill="${C.s2}"/>
      <path d="M110 158c0-12 6-18 14-18s15 6 14 18c-4-5-9-7-14-7s-10 2-14 7z" fill="${C.hair}"/>
      <circle cx="119" cy="161" r="1.8" fill="${C.ink}"/><circle cx="129" cy="161" r="1.8" fill="${C.ink}"/>
      <path d="M119 167q5 4 10 0" stroke="${C.ink}" stroke-width="2" fill="none" stroke-linecap="round"/>
      <rect x="54" y="192" width="132" height="18" fill="${C.sand}"/>
      <rect x="54" y="142" width="132" height="68" fill="none" stroke="${C.cream}" stroke-width="5"/>
      <rect x="200" y="144" width="56" height="66" rx="3" fill="${C.gDark}"/>
      <rect x="208" y="152" width="40" height="26" rx="2" fill="${C.gLight}" opacity=".6"/>
      <circle cx="246" cy="190" r="3.5" fill="${C.yellow}"/>
      <path d="M282 240c0-50 14-76 34-76s34 26 34 76z" fill="${C.yellow}"/>
      <circle cx="316" cy="140" r="20" fill="${C.s3}"/>
      <path d="M296 140c-2-16 8-28 20-28s22 12 20 28c-2-10-10-16-20-16s-18 6-20 16z" fill="${C.hair2}"/>
      <path d="M304 142l5 1M328 142l-5 1" stroke="${C.ink}" stroke-width="2.6" stroke-linecap="round"/>
      ${smile(309, 151, 14)}
      <path d="M292 200c-8-14-10-24-6-34" stroke="${C.yellow}" stroke-width="14" stroke-linecap="round" fill="none"/>
      <g transform="rotate(-12 284 176)"><rect x="266" y="162" width="36" height="26" rx="2" fill="${C.white}"/><path d="M271 170h24M271 177h18" stroke="${C.grey}" stroke-width="2.4" stroke-linecap="round"/></g>
      <circle cx="286" cy="182" r="6" fill="${C.s3}"/>`),
    // 2. Le terrain : des classeurs, un conseiller explique un papier
    () => s(`
      ${[C.g, C.yellow, C.gLight, C.orange, C.gMid, C.cream, C.gDark].map((col, i) => `<rect x="${30 + i * 20}" y="${i % 3 ? 30 : 24}" width="16" height="${i % 3 ? 40 : 46}" rx="2" fill="${col}"/>`).join("")}
      <rect x="22" y="70" width="150" height="8" rx="3" fill="${C.sandDark}"/>
      ${[C.gMid, C.cream, C.g, C.yellow, C.gLight, C.gDark].map((col, i) => `<rect x="${34 + i * 22}" y="${i % 2 ? 88 : 82}" width="18" height="${i % 2 ? 36 : 42}" rx="2" fill="${col}"/>`).join("")}
      <rect x="22" y="124" width="150" height="8" rx="3" fill="${C.sandDark}"/>
      <rect x="0" y="182" width="360" height="12" rx="6" fill="${C.sand}"/>
      <rect x="20" y="194" width="10" height="46" fill="${C.sandDark}"/><rect x="330" y="194" width="10" height="46" fill="${C.sandDark}"/>
      <path d="M44 182c0-48 20-74 48-74s48 26 48 74z" fill="${C.white}"/>
      <path d="M80 112l12 14 12-14" fill="none" stroke="${C.line}" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="92" cy="82" r="24" fill="${C.s1}"/>
      <path d="M68 80c0-18 10-30 24-30s26 12 24 30c-6-10-14-14-24-14s-18 4-24 14z" fill="${C.hair2}"/>
      ${eyes(84, 100, 84)}${smile(85, 94, 14)}
      <path d="M126 150c18-4 34-10 50-18" stroke="${C.white}" stroke-width="16" stroke-linecap="round" fill="none"/>
      <circle cx="180" cy="130" r="8" fill="${C.s1}"/>
      <g transform="rotate(-4 200 160)"><rect x="166" y="138" width="70" height="44" rx="3" fill="${C.white}"/>
        <rect x="174" y="146" width="18" height="6" rx="2" fill="${C.orange}"/>
        <path d="M174 160h52M174 168h40" stroke="${C.grey}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="222" cy="149" r="7" fill="${C.g}"/><path d="M218.5 149l2.5 2.5 4.5-4.5" stroke="${C.white}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
      <path d="M232 182c0-50 22-78 52-78s52 28 52 78z" fill="${C.gMid}"/>
      <path d="M252 84c0-26 14-42 32-42s32 16 32 42c0 18-6 30-16 36l-16 5-16-5c-10-6-16-18-16-36z" fill="${C.cream}"/>
      <ellipse cx="284" cy="84" rx="19" ry="22" fill="${C.s4}"/>
      ${eyes(276, 292, 82, "#0d0806")}
      <path d="M277 94q7 5 14 0" stroke="#0d0806" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M248 150c-8 10-12 20-12 30" stroke="${C.gMid}" stroke-width="14" stroke-linecap="round" fill="none"/>
      <circle cx="238" cy="176" r="7" fill="${C.s4}"/>`),
    // 3. Aujourd'hui : de Toulouse à toute la France, depuis le téléphone
    () => s(`
      <path d="M148 18L170 28L196 42L214 56L240 64L232 96L226 112L214 128L220 142L230 160L240 186L214 196L196 198L176 196L154 212L128 220L104 214L80 206L92 172L88 148L76 128L70 116L48 106L18 96L28 80L54 80L74 72L80 56L100 66L116 56L132 38z"
        fill="${C.gTint}" stroke="${C.gLight}" stroke-width="4" stroke-linejoin="round"/>
      ${[[158, 34], [146, 76], [224, 74], [198, 140], [194, 190], [94, 156], [78, 118], [34, 92]].map(([x, y]) =>
        `<path d="M122 188Q${(122 + x) / 2 - 14} ${(188 + y) / 2 - 10} ${x} ${y}" stroke="${C.g}" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="2 7"/><circle cx="${x}" cy="${y}" r="6" fill="${C.gMid}"/>`).join("")}
      <circle cx="122" cy="190" r="18" fill="${C.g}" opacity=".18"/>
      <path d="M122 194c-10-12-14-19-14-25a14 14 0 0 1 28 0c0 6-4 13-14 25z" fill="${C.orange}"/>
      <circle cx="122" cy="169" r="5" fill="${C.white}"/>
      <rect x="258" y="56" width="78" height="152" rx="14" fill="${C.ink}"/>
      <rect x="265" y="70" width="64" height="124" rx="4" fill="${C.white}"/>
      <rect x="288" y="62" width="18" height="4" rx="2" fill="#3a434e"/>
      <path d="M272 82h38a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-26l-8 7v-7h-4a6 6 0 0 1-6-6v-10a6 6 0 0 1 6-6z" fill="${C.gTint}"/>
      <path d="M278 92h28" stroke="${C.gMid}" stroke-width="3" stroke-linecap="round"/>
      <path d="M322 116h-38a6 6 0 0 0-6 6v10a6 6 0 0 0 6 6h26l8 7v-7h4a6 6 0 0 0 6-6v-10a6 6 0 0 0-6-6z" fill="${C.g}"/>
      <path d="M286 126h28" stroke="${C.white}" stroke-width="3" stroke-linecap="round"/>
      <path d="M272 152h38a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-26l-8 7v-7h-4a6 6 0 0 1-6-6v-10a6 6 0 0 1 6-6z" fill="${C.gTint}"/>
      <circle cx="284" cy="163" r="3" fill="${C.gMid}"/><circle cx="294" cy="163" r="3" fill="${C.gMid}"/><circle cx="304" cy="163" r="3" fill="${C.gMid}"/>`),
  ];

  return { guichet, sit, story, histoire, souci };
})();
