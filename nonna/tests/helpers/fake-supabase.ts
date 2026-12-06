import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

// Supabase falso para las pruebas: habla solo el REST que usa la PC. Nunca sale de 127.0.0.1.

export type FakeRequest = {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
};

type Credentials = { anonKey: string; email: string; password: string };

export async function startFakeSupabase({ anonKey, email, password }: Credentials) {
  const tables = new Map<string, Map<string, Record<string, unknown>>>();
  const requests: FakeRequest[] = [];
  let failures: { count: number; status: number } = { count: 0, status: 500 };

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const path = req.url ?? "";
      requests.push({ method: req.method ?? "", path, headers: req.headers, body });
      const reply = (status: number, json?: unknown) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(json === undefined ? undefined : JSON.stringify(json));
      };

      if (req.method === "POST" && path === "/auth/v1/token?grant_type=password") {
        const creds = JSON.parse(body || "{}") as { email?: string; password?: string };
        if (req.headers.apikey !== anonKey) return reply(401, { message: "Invalid API key" });
        if (creds.email !== email || creds.password !== password) {
          return reply(400, { error: "invalid_grant" });
        }
        return reply(200, {
          access_token: "fake-token",
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: "fake-refresh",
        });
      }

      const match = /^\/rest\/v1\/([a-z_]+)\?on_conflict=([a-z_]+)$/.exec(path);
      if (req.method === "POST" && match?.[1] && match[2]) {
        if (failures.count > 0) {
          failures = { ...failures, count: failures.count - 1 };
          return reply(failures.status, { message: "fallo simulado" });
        }
        if (req.headers.authorization !== "Bearer fake-token") return reply(401);
        if (!String(req.headers.prefer).includes("resolution=merge-duplicates")) return reply(400);
        const table = tables.get(match[1]) ?? new Map<string, Record<string, unknown>>();
        tables.set(match[1], table);
        for (const row of JSON.parse(body) as Record<string, unknown>[]) {
          table.set(String(row[match[2]]), row);
        }
        res.writeHead(201);
        return res.end();
      }
      return reply(404);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    rows: (table: string) => [...(tables.get(table)?.values() ?? [])],
    // Las próximas `count` subidas responden con `status`.
    failNext(count: number, status: number) {
      failures = { count, status };
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

export type FakeSupabase = Awaited<ReturnType<typeof startFakeSupabase>>;
