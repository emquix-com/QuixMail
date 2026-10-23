import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Kysely } from "kysely";
import { createDialect } from "emdash/db/sqlite";
import { runMigrations } from "emdash/db";
import { OptionsRepository, type Database } from "emdash";
import { WorkerdSandboxRunner } from "@emdash-cms/sandbox-workerd";
let runner: WorkerdSandboxRunner;
let db: Kysely<Database>;
const network = vi.fn<typeof fetch>();
beforeAll(async () => {
  db = new Kysely<Database>({ dialect: createDialect({ url: ":memory:" }) });
  await runMigrations(db);
  runner = new WorkerdSandboxRunner({ db, httpFetch: network });
  await new OptionsRepository(db).set(
    "plugin:other:settings:key",
    "other-plugin-private",
  );
});
afterAll(async () => {
  await runner?.terminateAll();
  await db?.destroy();
});
it("enforces exact host permissions and plugin storage isolation in real workerd", async () => {
  const instance = await runner.load(
    {
      id: "isolation-probe",
      version: "0.1.0",
      capabilities: ["network:request"],
      allowedHosts: ["api.resend.com"],
      storage: {},
      hooks: [],
      routes: [],
      admin: {},
    },
    `export default {routes:{probe:async(_r,ctx)=>{const result={other:await ctx.settings.get('plugin:other:settings:key')};try{await ctx.http.fetch('https://attacker.example/');result.host='allowed';}catch{result.host='blocked';}try{await ctx.storage.attempts.query({});result.storage='allowed';}catch{result.storage='blocked';}try{const response=await fetch('https://api.resend.com/emails');result.direct=response.status;}catch{result.direct='blocked';}return result;}}};`,
  );
  expect(
    await instance.invokeRoute(
      "probe",
      {},
      {
        method: "POST",
        url: "https://site.test",
        headers: {},
        meta: { ip: null, geo: null, userAgent: null, referer: null },
      },
    ),
  ).toEqual({
    other: null,
    host: "blocked",
    storage: "blocked",
    direct: 401,
  });
  expect(network).not.toHaveBeenCalled();
});
