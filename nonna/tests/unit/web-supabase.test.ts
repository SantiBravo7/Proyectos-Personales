import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { supabaseAccessProbe } from "../../web/src/auth.ts";
import { createSupabaseSource } from "../../web/src/data.ts";

// El cliente real de Supabase con un `fetch` propio: se ven los pedidos que haría, sin red.
function fakeClient(reply: (url: URL) => { status?: number; body: unknown }) {
  const urls: URL[] = [];
  const client = createClient("https://proyecto.supabase.test", "anon-key-de-prueba", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        urls.push(url);
        const { status = 200, body } = reply(url);
        return new Response(JSON.stringify(body), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  });
  return { client, urls };
}

describe("createSupabaseSource", () => {
  it("pide las vistas por rango y convierte los bigint que llegan como texto", async () => {
    const { client, urls } = fakeClient(() => ({
      body: [
        {
          business_date: "2026-12-05",
          payment_method: "efectivo",
          comandas: 2,
          total_cents: "1700000",
        },
      ],
    }));
    const rows = await createSupabaseSource(client).dailyPayments("2026-12-01", "2026-12-31");
    expect(rows).toEqual([
      {
        businessDate: "2026-12-05",
        paymentMethod: "efectivo",
        comandas: 2,
        totalCents: 1_700_000,
      },
    ]);
    expect(urls[0]?.pathname).toBe("/rest/v1/report_daily_payments");
    expect(urls[0]?.searchParams.getAll("business_date")).toEqual([
      "gte.2026-12-01",
      "lte.2026-12-31",
    ]);
  });

  it("arma la comanda con sus líneas en orden y el estado de la caja", async () => {
    const line = (position: number) => ({
      id: `l${position}`,
      position,
      item_id: "i1",
      item_kind: "dish",
      item_name: `Plato ${position}`,
      item_unit_cents: 100,
      garnish_id: null,
      garnish_name: null,
      garnish_unit_cents: 0,
      quantity: 1,
      line_total_cents: 100,
    });
    const { client } = fakeClient(() => ({
      body: [
        {
          id: "c1",
          session_id: "s1",
          number: 1,
          business_date: "2026-12-05",
          created_at: "2026-12-05T15:00:00.000Z",
          payment_method: "tarjeta",
          total_cents: 200,
          voided_at: null,
          void_reason: null,
          comanda_lines: [line(2), line(1)],
          cash_sessions: { closed_at: "2026-12-05T23:00:00.000Z" },
        },
      ],
    }));
    const [comanda] = await createSupabaseSource(client).comandas("2026-12-05");
    expect(comanda?.lines.map((l) => l.position)).toEqual([1, 2]);
    expect(comanda?.sessionClosed).toBe(true);
    expect(comanda?.voidedAt).toBeNull();
  });

  it("sin filas de estado la última sincronización es null", async () => {
    const { client } = fakeClient(() => ({ body: [] }));
    expect(await createSupabaseSource(client).deviceStatus()).toEqual({ lastSyncAt: null });
  });

  it("propaga el rechazo de la nube", async () => {
    const { client } = fakeClient(() => ({ status: 401, body: { message: "sin permiso" } }));
    await expect(
      createSupabaseSource(client).dailyRetiros("2026-12-01", "2026-12-31"),
    ).rejects.toThrow("sin permiso");
  });
});

describe("supabaseAccessProbe", () => {
  it("sin sesión guardada dice que no hay sesión", async () => {
    const { client } = fakeClient(() => ({ body: null }));
    expect(await supabaseAccessProbe(client).getSession()).toBe(false);
  });

  it("lee el rol de nonna_role y trata un error como sin rol", async () => {
    const owner = fakeClient(() => ({ body: "owner" }));
    expect(await supabaseAccessProbe(owner.client).role()).toBe("owner");
    expect(owner.urls[0]?.pathname).toBe("/rest/v1/rpc/nonna_role");

    const broken = fakeClient(() => ({ status: 500, body: { message: "falló" } }));
    expect(await supabaseAccessProbe(broken.client).role()).toBeNull();
  });
});
