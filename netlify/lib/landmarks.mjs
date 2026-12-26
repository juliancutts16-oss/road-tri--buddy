// AWTY's own list of UK landmarks (from Wikidata, public domain), and picking the ones a trip passes.
// The list is made on the owner's computer (planning/landmarks); don't edit uk-landmarks.json by hand.
import LIST from "./uk-landmarks.json" with { type: "json" };
import { unsuitablePlace } from "./safety.mjs";

// To take a place out quickly, add its ID here (such as "place-Q12345"), then to block.txt so it stays out of the next list.
const REMOVED = new Set([]);
// Fine whatever its name sounds like: the Battlefield Line is a steam railway.
const NAME_IS_FINE = new Set(["place-Q4873112"]);
// The list is already filtered with these words when it's made (NEVER in 2-build.mjs); this is a second lock.
const NEVER = /\b(shipwreck|wreck|cemeter(y|ies)|graveyard|graves?|burials?|tombs?|barrows?|chambered cairn|mausoleum|crematorium|mortuary|morgue|ossuary|memorials?|cenotaph|prison|gaol|jail|hmp|prisoner|internment|concentration camp|hospital|hospice|asylum|workhouse|surgeons|operating theatre|medical|anatom\w*|ripper|murders?|massacres?|genocide|holocaust|slavery|slave|execution|gallows|gibbet|torture|dungeons?|hanged|plague|suicide|terroris\w*|disaster|bombing|witch\w*|hellfire|haunted|ghosts?|walking dead|saw|vagina|erotic|sex|phallic|naked|nude|nightclub|casino|gambling|pub|inn|tavern|brewery|distiller(y|ies)|whisky|whiskey|gin|beer|wine|tobacco|cannabis|courthouse|police|abortion|cerne abbas|traitors?\S*|brewdog|unknown warrior|unknown soldier|nuclear|missile|winehouse|funerary|funeral|quoit|burial chamber|tolbooth|untitled|cannibal\w*|beheading)\b/i;
export const LANDMARKS = LIST.filter((l) => !REMOVED.has(l.id) && (NAME_IS_FINE.has(l.id) || !unsuitablePlace(l.name, [])) && !NEVER.test(`${l.name} | ${l.about}`));

const NEAR = 3000; // metres from the road
// pts: [[lat, lng]…] along the road, cum: miles at each one
export function landmarksAlong(pts, cum, totalMiles) {
  const cells = new Map(); // points by map square (about 5 km), so each landmark only looks at the road near it
  const cell = (lat, lng) => `${Math.floor(lat * 20)},${Math.floor(lng * 12)}`;
  pts.forEach((p, i) => { const k = cell(p[0], p[1]); if (cells.has(k)) cells.get(k).push(i); else cells.set(k, [i]); });
  const found = [];
  for (const l of LANDMARKS) {
    const y = Math.floor(l.lat * 20), x = Math.floor(l.lng * 12), cos = Math.cos((l.lat * Math.PI) / 180);
    let best = -1, bd = NEAR;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of cells.get(`${y + a},${x + b}`) || []) {
      const d = 111195 * Math.hypot(pts[i][0] - l.lat, (pts[i][1] - l.lng) * cos);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) found.push({ mile: +cum[best].toFixed(1), l });
  }
  found.sort((a, b) => b.l.fame - a.l.fame);
  const picked = [];
  for (const f of found) {
    if (picked.length >= 8) break;
    if (f.mile < 1 || f.mile > totalMiles - 1) continue;
    if (f.l.kind === "stadium" && picked.some((o) => o.l.kind === "stadium")) continue; // one sports ground is plenty
    if (picked.some((o) => Math.abs(o.mile - f.mile) < 2 || o.l.name === f.l.name)) continue;
    picked.push(f);
  }
  return picked.sort((a, b) => a.mile - b.mile)
    .map(({ mile, l }, i) => ({ id: "p" + i, mile, name: l.name, placeId: l.id, kind: l.kind, emoji: l.emoji, summary: l.about || "" }));
}
