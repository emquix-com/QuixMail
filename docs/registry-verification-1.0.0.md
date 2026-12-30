# QuixMail 1.0.0 publication

Published on 2026-12-30 from commit 027b77c6dd789c2d525ef4a5569aa69734476ae6.

- [Public registry listing](https://plugins.emdashcms.com/plugins/@emquix.com/quixmail)
- Profile and release received the listing-passed assessment.
- Release CID `bafyreidsiyobtrldatlbemaw2r7ea6zs5fj7pnjyhrpimi6ibasi55dipm`
- Published archive SHA-256 `6c35ecdb29adf78ee2f145fa804edfc55045efb9eebb5c7ef9e2b535e3b5a5de` (135,288 bytes), verified by downloading the publisher blob.
- Icon, banner and both gallery images matched the committed files byte for byte.
- A clean local EmDash 1.3.1 instance with no preloaded QuixMail verified the profile and release CIDs (HTTP 200) and installed 1.0.0 from the registry (HTTP 201).
- 326 unit tests, 12 Node integration tests and 29 Cloudflare sandbox tests passed. GitHub Actions passed the build, formatting and test steps but failed the dependency audit. Local npm audit reported 37 development dependency findings, including two critical findings. The production-only audit reported zero.
- Live provider acceptance and inbox testing remain deferred. Installation does not establish delivery.
