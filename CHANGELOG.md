# AWTY server changelog (test server)

This is the `test` branch: the test server used by the full test version of the app (`test--roadtripbuddy.netlify.app`). Its `EDITION` is `"full"`, so stories, answers and the number plate lookup are switched on. See `RELEASING.md` for how releases work.

## Unreleased
_Changes waiting for the next release go here. Deploy only when the owner says so._
- Trying maps without Google: address search and routes come from Geoapify, whole postcodes from postcodes.io, and landmarks from AWTY's own list of 3,225 UK places, checked by the Safety reviewer. If Geoapify doesn't answer, Google steps in. Needs `GEOAPIFY_API_KEY` in Netlify; `/api/health` and each route say which one was used (`mapsBy`). The app itself doesn't change.
- The test site now only serves the AWTY app: a simple home page, the privacy policy, the dashboard and the sounds the app downloads. Files the app doesn't use are removed, and `sw.js` clears an older saved copy of the site from phones that still have one. The server helpers are unchanged.
- README and release checklist are now the same as the live server's.

## 0.3.2 and earlier
Kept in the owner's private records.
