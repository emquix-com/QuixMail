These are genuine captures of the official @emdash-cms/blocks renderer displaying
responses from the Node EmDash/workerd integration test. Provider responses and
addresses are deterministic fixtures, not evidence of live delivery. The shell is
a development preview; no custom frontend code is included in the registry bundle.
Setup and dashboard ship in the bundle. API-access and log previews are in
docs/previews to keep the archive below the registry's 256 KiB total limit.

Recreate: npm run test:node, npm run preview:ui (one terminal), npm run screenshots
(second terminal). Chromium path defaults to /usr/bin/chromium; override with
CHROMIUM_PATH if needed. Review images before including them in a public listing.
