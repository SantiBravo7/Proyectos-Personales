// Fechas en hora local del equipo, sin Intl: la salida no depende del runtime.

const CLOCK_TOLERANCE_MS = 5 * 60 * 1000;
const pad = (value: number) => String(value).padStart(2, "0");

export function businessDateOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type Period = "day" | "month" | "year";

// Rango inclusivo. key: "2026-12-05" (day), "2026-12" (month) o "2026" (year).
export function rangeFor(period: Period, key: string): { from: string; to: string } {
  if (period === "day") return { from: key, to: key };
  if (period === "year") return { from: `${key}-01-01`, to: `${key}-12-31` };
  const [year = 0, month = 0] = key.split("-").map(Number);
  // El día 0 del mes siguiente es el último día de este mes.
  const lastDay = new Date(year, month, 0).getDate();
  return { from: `${key}-01`, to: `${key}-${pad(lastDay)}` };
}

// true si el reloj del equipo atrasó respecto de la última comanda registrada.
export function isClockBehind(now: Date, latestIso: string | null): boolean {
  if (latestIso === null) return false;
  return now.getTime() < Date.parse(latestIso) - CLOCK_TOLERANCE_MS;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${formatTime(iso)}`;
}
