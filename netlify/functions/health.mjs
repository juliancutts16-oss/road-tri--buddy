// Tells the app which online services are switched on (never returns the keys themselves).
import { json, has } from "../lib/common.mjs";

export default async () =>
  json({
    maps: Boolean(process.env.GEOAPIFY_API_KEY || process.env.GOOGLE_MAPS_API_KEY),
    mapsBy: process.env.GEOAPIFY_API_KEY ? "geoapify" : "google",
    dvla: has("cars-houses") && Boolean(process.env.DVLA_API_KEY),
    ai: has("ai-stories") && Boolean(process.env.ANTHROPIC_API_KEY),
    passcode: Boolean(process.env.APP_PASSCODE),
  });

export const config = { path: "/api/health" };
