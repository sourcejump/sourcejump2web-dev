// Run Next against the public beta without forwarding credentials or allowing writes.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const beta = "https://beta.sourcejump.net";
const upstream = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, beta);
    if (url.origin !== beta || !url.pathname.startsWith("/v1/")) {
      res.writeHead(404).end();
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    if (/^\/v1\/(auth|staff)(\/|$)/i.test(decodeURIComponent(url.pathname))) {
      res.writeHead(403).end();
      return;
    }
    const result = await fetch(url, {
      method: req.method,
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
      headers: req.headers.range ? { Range: req.headers.range } : {},
    });
    for (const key of [
      "content-type",
      "content-range",
      "accept-ranges",
      "cache-control",
      "location",
    ]) {
      const value = result.headers.get(key);
      if (value) res.setHeader(key, value);
    }
    res.statusCode = result.status;
    if (result.body) await pipeline(Readable.fromWeb(result.body), res);
    else res.end();
  } catch {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  }
});

upstream.listen(0, "127.0.0.1", () => {
  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        SJ_API_URL: `http://127.0.0.1:${upstream.address().port}`,
      },
    },
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => child.kill(signal));
  child.once("exit", (code) => {
    upstream.close();
    upstream.closeAllConnections();
    process.exitCode = code ?? 0;
  });
});
