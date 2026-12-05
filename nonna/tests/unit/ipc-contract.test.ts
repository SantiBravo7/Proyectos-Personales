import { describe, expect, it } from "vitest";
import {
  ALL_CHANNELS_LISTED,
  fail,
  IPC_CHANNELS,
  type IpcHandlers,
  ok,
} from "../../src/shared/ipc.ts";

describe("contrato IPC", () => {
  it("lista cada canal exactamente una vez", () => {
    expect(new Set(IPC_CHANNELS).size).toBe(IPC_CHANNELS.length);
    expect(ALL_CHANNELS_LISTED).toBe(true);
  });

  it("ok y fail devuelven el sobre Result", () => {
    expect(ok({ a: 1 })).toEqual({ ok: true, data: { a: 1 } });
    expect(fail("NOT_FOUND", "No existe")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "No existe" },
    });
  });

  it("un mapa de handlers incompleto no compila (lo decide pnpm typecheck)", () => {
    // @ts-expect-error — falta al menos un canal del contrato
    const incomplete: IpcHandlers = {};
    expect(incomplete).toBeDefined();
  });
});
