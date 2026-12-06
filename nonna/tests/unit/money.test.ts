import { describe, expect, it } from "vitest";
import { formatCents, parsePesos } from "../../src/shared/money.ts";

describe("dinero", () => {
  it("formatea centavos como pesos", () => {
    expect(formatCents(123450)).toBe("$ 1.234,50");
    expect(formatCents(0)).toBe("$ 0,00");
    expect(formatCents(5)).toBe("$ 0,05");
    expect(formatCents(-200000)).toBe("-$ 2.000,00");
    expect(formatCents(100_000_000)).toBe("$ 1.000.000,00");
  });

  it("interpreta lo que se escribe", () => {
    expect(parsePesos("1.234,5")).toBe(123450);
    expect(parsePesos("850")).toBe(85000);
    expect(parsePesos(" $ 9.500 ")).toBe(950000);
    expect(parsePesos(formatCents(123450))).toBe(123450);
  });

  it("rechaza lo ambiguo o inválido", () => {
    for (const input of ["1.5", "-3", "abc", "", "1,234", "12.34", "1.234.5"]) {
      expect(parsePesos(input), input).toBeNull();
    }
  });
});
