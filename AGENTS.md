# QuixMail engineering rules

Keep runtime code genuinely sandboxed and typed with emdash/plugin. No Node imports,
global fetch, environment access, arbitrary URLs, public routes, or secret/body logging.
Use ctx.http.fetch, exact host allowlists, declared secret settings and indexed storage.
Unknown submission outcomes must never trigger retry or fallback. Provider acceptance
is not inbox delivery. Keep all admin writes behind settings:manage and host CSRF.
Run npm run check and npm run test:sandbox; document unavailable live checks honestly.
Do not publish, push a release, or substitute a real publisher identity without authorization.
