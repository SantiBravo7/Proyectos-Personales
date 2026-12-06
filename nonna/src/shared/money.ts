// Dinero en centavos enteros. Sin Intl: la salida no depende del runtime.

export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const pesos = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, ".");
  const decimals = String(abs % 100).padStart(2, "0");
  return `${sign}$ ${pesos},${decimals}`;
}

// Miles opcionales con "." en grupos de tres y hasta dos decimales tras ",".
const PESOS = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

export function parsePesos(input: string): number | null {
  const match = PESOS.exec(input.replace(/^[\s$]+/, "").trimEnd());
  if (!match) return null;
  const [, whole = "", decimals = ""] = match;
  const cents = Number(whole.replaceAll(".", "")) * 100 + Number(decimals.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}
