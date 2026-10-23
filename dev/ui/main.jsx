// Development-only official renderer preview. None of this is shipped in the plugin.
import React from "react";
import { createRoot } from "react-dom/client";
import { BlockRenderer } from "@emdash-cms/blocks";
import "./style.css";
const page = new URLSearchParams(location.search).get("page") || "setup";
fetch(`/snapshots/${page}.json`)
  .then((r) => r.json())
  .then((response) => {
    createRoot(document.getElementById("root")).render(
      <main>
        <aside>
          <strong>EmDash</strong>
          <span>QuixMail</span>
          <small>
            Block Kit preview
            <br />
            Local review build
          </small>
        </aside>
        <article>
          <BlockRenderer
            blocks={response.blocks}
            onAction={() => {}}
            resolveLinkTarget={(target) =>
              target.kind === "external"
                ? target.url
                : target.kind === "plugin-page"
                  ? `/?page=${{ "/overview": "dashboard", "/setup": "setup", "/logs": "logs", "/diagnostics": "diagnostics", "/test": "test" }[target.path]}`
                  : "#"
            }
          />
          <footer>QuixMail 0.1.0 · Webtaculos · Native EmDash Block Kit</footer>
        </article>
      </main>,
    );
  });
