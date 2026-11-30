// Developer only: the fact library (lib/fact-library.mjs) for the dashboard's "Fact library" card and for
// tools/prefill-fact-library.ps1. Only answers with the dashboard key (STATS_KEY). On the test site it reads the test library.
//   GET              every saved place, age group and word level, with its sets of facts
//   POST {key, id}   removes one set, so no family hears it again
import { json, readBody } from "../lib/common.mjs";
import { listLibrary, removeFromLibrary, libraryKeyOk, setIdOk } from "../lib/fact-library.mjs";

export default async (req, context) => {
  const secret = process.env.STATS_KEY;
  if (!secret) return json({ error: "STATS_KEY isn't set in Netlify yet." }, 503);
  if (req.headers.get("x-stats-key") !== secret) return json({ error: "Wrong dashboard key." }, 401);
  if (req.method === "GET") return json({ entries: await listLibrary(context) });

  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return json({ error: e.message }, 400);
  }
  if (!libraryKeyOk(body.key) || !setIdOk(body.id)) return json({ error: "That isn't a saved set." }, 400);
  return json({ removed: await removeFromLibrary(context, body.key, body.id) });
};

export const config = { path: "/api/library" };
