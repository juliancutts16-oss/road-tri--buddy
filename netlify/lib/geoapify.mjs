// Maps without Google: Geoapify (OpenStreetMap) for searching and routes, postcodes.io for postcodes, and AWTY's own
// landmark list. Being tried on the test server; Google is still there if Geoapify doesn't answer.
import { clip } from "./common.mjs";
import { LANDMARKS } from "./landmarks.mjs";

const MILE = 1609.344;
// Geoapify's times are for empty roads. On 8 trips checked against Google, a third longer was within 13%.
const BUSY = 1.3;
export const geoapifyKey = () => process.env.GEOAPIFY_API_KEY || "";

// Asks a map service. Null means it didn't answer (never logs the address: it holds the key and the place).
async function ask(name, url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (res.ok || res.status === 404) return { ok: res.ok, data: await res.json().catch(() => ({})) };
    console.warn(`${name} answered ${res.status}`);
  } catch (e) {
    console.warn(`${name} didn't answer (${e.name})`);
  }
  return null;
}
const geoapify = (path, params) => ask("Geoapify", `https://api.geoapify.com/v1/${path}?${new URLSearchParams({ ...params, apiKey: geoapifyKey() })}`);

// A place's ID is just where it is, so nothing has to be looked up again: geo_51.46281_-0.64774 as geo_5146281_-64774
export const geoId = (lat, lng) => `geo_${Math.round(lat * 1e5)}_${Math.round(lng * 1e5)}`;
export function fromGeoId(id) {
  const m = /^geo_(-?\d{1,7})_(-?\d{1,8})$/.exec(id || "");
  return m ? { lat: m[1] / 1e5, lng: m[2] / 1e5 } : null;
}

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/;
const asPostcode = (text) => {
  const p = text.toUpperCase().replace(/\s+/g, "");
  return POSTCODE.test(p) ? p : "";
};
// A whole postcode: where it is, "unknown" if there's no such postcode, or null if the service didn't answer
async function findPostcode(p) {
  const r = await ask("postcodes.io", `https://api.postcodes.io/postcodes/${p}`);
  if (!r) return null;
  const x = r.data.result;
  if (!r.ok || !Number.isFinite(x?.latitude) || !Number.isFinite(x?.longitude)) return "unknown";
  return { lat: x.latitude, lng: x.longitude, main: x.postcode, secondary: x.admin_district || x.country || "" };
}

// Landmarks whose name fits what's typed. "whole": the full name was typed, forgiving a slip or two in longer words
// ("Warwick Castel"). A single word is never forgiven, so "Oxford" can't bring up Orford Castle.
const words = (s) => s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);
function slips(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const NAMES = LANDMARKS.map((l) => ({ l, w: words(l.name) }));
export function landmarksNamed(text) {
  const typed = words(text), out = [];
  if (typed.join("").length < 5) return out;
  const close = (t, x) => t === x || (typed.length > 1 && t.length > 4 && t[0] === x[0] && slips(t, x) <= (t.length > 5 ? 2 : 1));
  for (const { l, w } of NAMES) {
    const whole = typed.length > 1 && typed.length === w.length && typed.every((t, i) => close(t, w[i]));
    const start = typed.length <= w.length && typed.every((t, i) => (i === typed.length - 1 ? w[i].startsWith(t) : t === w[i]));
    if (whole || start) out.push({ l, whole });
  }
  return out.sort((a, b) => b.whole - a.whole || b.l.fame - a.l.fame).slice(0, 2);
}

// "Berkshire" from "castle in Berkshire, England", so the parent can see which one it is
const COUNTRY = /^(England|Scotland|Wales|Northern Ireland|Great Britain|GB)$/i;
export function whereabouts(about) {
  const m = /\b(?:in|near|at) ([A-Z][^;.()]*)$/.exec(about || "");
  if (!m) return "";
  const parts = tidy(m[1].replace(/ (built|formed|by|on the site) .*$/, "").replace(/ in (the )?/g, ", "), 80).split(", ").filter((x) => !COUNTRY.test(x));
  const at = parts.slice(0, 2).join(", ");
  return at.length <= 45 && parts.every((x) => /^[A-Z]/.test(x) && !/ (or|and is|which|that) /.test(x)) ? at : "";
}

function metres(a, b) {
  const t = Math.PI / 180, dLat = (b.lat - a.lat) * t, dLng = (b.lng - a.lng) * t;
  return 12742017.6 * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLng / 2) ** 2));
}

// "Oxford, ENG, UK" reads better as "Oxford"
const tidy = (v, n) => clip(String(v || "").split(",").map((x) => x.trim()).filter((x) => x && !/^(ENG|SCT|WLS|NIR|UK|United Kingdom|yes)$/i.test(x)).join(", "), n);
const AREAS = ["county", "state", "country"];
const STREET = /\b(street|road|lane|avenue|close|drive|crescent|way)$/i;
// Which one of several towns it is: "Ashford, Kent", not "Ashford, Ashford" (left as it is when that adds nothing)
function whichOne(x, main, rest) {
  const said = `${main}, ${rest}`.toLowerCase();
  if (rest && rest.toLowerCase() !== main.toLowerCase() && x.result_type !== "city") return rest;
  const more = [x.county, x.state].map((v) => tidy(v, 60)).find((v) => v && !said.split(", ").includes(v.toLowerCase()));
  return [rest.toLowerCase() === main.toLowerCase() ? "" : rest, more].filter(Boolean).join(", ");
}

// Suggestions while the parent types, in the same shape as Google's. Null: Geoapify didn't answer.
export async function suggest(input, here) {
  const line = (lat, lng, main, secondary) => ({
    placeId: geoId(lat, lng), text: [main, secondary].filter(Boolean).join(", "), main, secondary,
    miles: here ? +(metres(here, { lat, lng }) / MILE).toFixed(1) : null,
  });
  const p = asPostcode(input);
  if (p) {
    const at = await findPostcode(p);
    if (at === "unknown") return [];
    if (at) return [line(at.lat, at.lng, at.main, at.secondary)];
  }
  const near = here && { lat: +here.lat.toFixed(2), lng: +here.lng.toFixed(2) }; // about 1 km: never the exact spot
  const search = async (extra) => {
    const r = await geoapify("geocode/autocomplete", {
      text: input, filter: "countrycode:gb", format: "json", lang: "en", limit: "8", ...(near ? { bias: `proximity:${near.lng},${near.lat}` } : {}), ...extra,
    });
    return r?.ok ? (r.data.results || []).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon)) : null;
  };
  let results = await search({});
  if (!results) return null;
  // A street came first for something with no house number: look for a town by that name ("Skegnes"), and for the street nearby
  if ((results[0]?.result_type === "street" || STREET.test(input)) && !/\d/.test(input)) {
    const [towns, streets] = await Promise.all([search({ type: "city", limit: "2" }), near ? search({ filter: `circle:${near.lng},${near.lat},30000|countrycode:gb` }) : null]);
    // (a town can come back under its district's name: Skegness as "East Lindsey")
    results = [...(towns || []).filter((x) => x.city && slips(input.toLowerCase(), x.city.toLowerCase()) <= 2).map((x) => ({ ...x, address_line1: x.city, address_line2: "" })), ...(streets?.length ? streets : results)];
  }
  // the town that was typed first, and whole counties last ("Oxford" brings up Oxfordshire)
  const rank = (x) => (AREAS.includes(x.result_type) ? 2 : x.result_type === "city" && words(tidy(x.address_line1, 100)).join() === words(input).join() ? 0 : 1);
  const found = results
    .map((x) => ({ x, r: rank(x) })).sort((a, b) => a.r - b.r)
    .map(({ x }) => {
      const main = tidy(x.address_line1 || x.name || x.formatted, 100), rest = tidy(x.address_line2, 150);
      return line(x.lat, x.lon, main, whichOne(x, main, rest));
    })
    .filter((s) => s.main);
  // Our own landmarks go last, as the app may pick the first match itself ("London" mustn't mean the London Eye). One goes
  // first only when its whole name was typed and Geoapify has nothing by that name, which happens when the spelling slips (never for a street name: a hill in the Lakes is called High Street).
  const ours = landmarksNamed(input).map(({ l, whole }) => ({ ...line(l.lat, l.lng, l.name, whereabouts(l.about)), first: whole && !STREET.test(l.name) && !found.some((f) => words(f.main).join() === words(l.name).join()) }));
  const list = [];
  for (const { first, ...s } of [...ours.filter((o) => o.first), ...found.slice(0, 5), ...ours.filter((o) => !o.first), ...found.slice(5)]) {
    if (list.some((o) => o.text === s.text || (o.main === s.main && metres(fromGeoId(o.placeId), fromGeoId(s.placeId)) < 1500))) continue;
    list.push(s);
  }
  // several of the same thing ("Tesco"): the nearest first
  if (here && list.length > 1 && list.every((s) => s.main === list[0].main)) list.sort((a, b) => a.miles - b.miles);
  return list.slice(0, 6);
}

// The town for a position already rounded to about 1 km. Null: Geoapify didn't answer.
export async function townAt(lat, lng) {
  const r = await geoapify("geocode/reverse", { lat, lon: lng, format: "json", lang: "en" });
  if (!r?.ok) return null;
  const x = r.data.results?.[0] || {};
  return x.city || x.town || x.village || x.suburb || x.county || "";
}

// Where something typed is: a postcode or an address. "unknown" when it can't be found.
export async function locate(text) {
  const p = asPostcode(text);
  if (p) {
    const at = await findPostcode(p);
    if (at) return at;
  }
  const find = async (path) => {
    const r = await geoapify(path, { text, filter: "countrycode:gb", format: "json", lang: "en", limit: "5" });
    return r?.ok ? (r.data.results || []).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon) && x.rank?.confidence !== 0) : null;
  };
  let results = await find("geocode/search");
  if (!results) return null;
  // The first answer isn't always the one that was typed: "St Ives, Cornwall" gave St Ives in Dorset. So the result with
  // the most of the typed words wins, and if the county or town after the comma isn't in it, the search box's lookup is tried too.
  const typed = words(tidy(text, 200)), after = words(tidy(text.split(",").slice(1).join(","), 200));
  const said = (x) => new Set(words([x.name, x.address_line1, x.formatted, x.city, x.suburb, x.district, x.county, x.state_district, x.state, x.country, x.postcode].filter(Boolean).join(" ")));
  const score = (x) => { const s = said(x); return typed.filter((w) => s.has(w)).length; };
  const best = (list) => list.reduce((a, b) => (a && score(a) >= score(b) ? a : b), null);
  let x = best(results);
  if (after.length && (!x || !after.every((w) => said(x).has(w)))) x = best([...(x ? [x] : []), ...((await find("geocode/autocomplete")) || [])]);
  return x ? { lat: x.lat, lng: x.lon } : "unknown";
}

// The drive: { metres, seconds, points: [[lat, lng]…], steps } with steps in the shape zonesFromSteps reads. Null: no route.
export async function drive(from, to) {
  const r = await geoapify("routing", { waypoints: `${from.lat},${from.lng}|${to.lat},${to.lng}`, mode: "drive", details: "route_details" });
  const f = r?.ok && r.data.features?.[0];
  if (!f) return null;
  const points = (f.geometry?.coordinates || []).flat().map(([lng, lat]) => [lat, lng]);
  if (points.length < 2 || !(f.properties?.time > 0)) return null;
  const steps = (f.properties.legs || []).flatMap((l) => l.steps || []).map((s) => {
    const mph = s.time > 0 ? s.distance / MILE / (s.time / 3600) : 0;
    // over 62 is a dual carriageway: 60 is the limit on any other A-road
    const fast = s.road_class === "motorway" || (s.road_class === "trunk" && mph > 62);
    return { distanceMeters: s.distance, staticDuration: `${Math.round((s.time || 0) * BUSY)}s`, navigationInstruction: { instructions: fast ? "motorway" : "" } };
  });
  return { metres: f.properties.distance, seconds: f.properties.time * BUSY, points, steps };
}
