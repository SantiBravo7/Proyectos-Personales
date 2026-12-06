// Contrato IPC entre renderer y main. Única fuente de canales, tipos y códigos de error.

import type { Report, ReportPeriod } from "./reports.ts";

export const PAYMENT_METHODS = ["efectivo", "transferencia", "tarjeta"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const MENU_KINDS = ["dish", "garnish", "drink"] as const;
export type MenuKind = (typeof MENU_KINDS)[number];

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "NO_OPEN_SESSION"
  | "SESSION_ALREADY_OPEN"
  | "SESSION_CLOSED"
  | "INSUFFICIENT_CASH"
  | "ALREADY_VOIDED"
  | "DUPLICATE_NAME"
  | "INACTIVE_ITEM"
  | "SECURE_STORAGE_UNAVAILABLE"
  | "INTERNAL";

export type AppError = { code: ErrorCode; message: string };
export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(code: ErrorCode, message: string): Result<never> {
  return { ok: false, error: { code, message } };
}

export type MenuItem = {
  id: string;
  kind: MenuKind;
  name: string;
  priceCents: number;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type CashSession = {
  id: string;
  businessDate: string;
  openedAt: string;
  openingCents: number;
  closedAt: string | null;
  cashSalesCents: number | null;
  retirosCents: number | null;
  expectedCents: number | null;
  countedCents: number | null;
  differenceCents: number | null;
};

export type SessionSummary = {
  session: CashSession;
  byPayment: Record<PaymentMethod, number>;
  retirosCents: number;
  expectedCashCents: number;
  comandasCount: number;
};

export type Retiro = {
  id: string;
  sessionId: string;
  businessDate: string;
  createdAt: string;
  amountCents: number;
  reason: string;
};

export type ComandaLine = {
  id: string;
  position: number;
  itemId: string;
  itemKind: "dish" | "drink";
  itemName: string;
  itemUnitCents: number;
  garnishId: string | null;
  garnishName: string | null;
  garnishUnitCents: number;
  quantity: number;
  lineTotalCents: number;
};

export type Comanda = {
  id: string;
  sessionId: string;
  number: number;
  businessDate: string;
  createdAt: string;
  paymentMethod: PaymentMethod;
  totalCents: number;
  voidedAt: string | null;
  voidReason: string | null;
  sessionClosed: boolean;
  lines: ComandaLine[];
};

export type ComandaQuery = {
  fromDate: string | null;
  toDate: string | null;
  query: string;
  paymentMethod: PaymentMethod | null;
  includeVoided: boolean;
  limit: number;
  offset: number;
};

export type BackupStatus = {
  dir: string;
  latestFile: string | null;
  latestAt: string | null;
  count: number;
};

export type CloudConfigInput = { url: string; anonKey: string; email: string; password: string };
// Nunca incluye la contraseña ni la clave.
export type CloudConfigView = { configured: boolean; url: string; email: string };
export type SyncStatus = {
  configured: boolean;
  online: boolean;
  pendingCount: number;
  lastSuccessAt: string | null;
  lastError: string | null;
  nextAttemptAt: string | null;
};

export type IpcContract = {
  "app:version": { input: null; output: { version: string } };
  "menu:list": { input: { includeInactive: boolean }; output: MenuItem[] };
  "menu:create": { input: { kind: MenuKind; name: string; priceCents: number }; output: MenuItem };
  "menu:update": {
    input: { id: string; name: string; priceCents: number; sortOrder: number };
    output: MenuItem;
  };
  "menu:setActive": { input: { id: string; active: boolean }; output: MenuItem };
  "session:current": { input: null; output: SessionSummary | null };
  "session:open": { input: { openingCents: number }; output: SessionSummary };
  "session:close": { input: { countedCents: number }; output: CashSession };
  "session:list": { input: { limit: number }; output: CashSession[] };
  "retiro:create": { input: { amountCents: number; reason: string }; output: Retiro };
  "retiro:list": { input: { sessionId: string }; output: Retiro[] };
  "comanda:create": {
    input: {
      paymentMethod: PaymentMethod;
      lines: { itemId: string; garnishId: string | null; quantity: number }[];
    };
    output: Comanda;
  };
  "comanda:list": { input: ComandaQuery; output: { items: Comanda[]; total: number } };
  "comanda:get": { input: { id: string }; output: Comanda };
  "comanda:void": { input: { id: string; reason: string | null }; output: Comanda };
  "report:get": { input: { period: ReportPeriod; key: string }; output: Report };
  "backup:status": { input: null; output: BackupStatus };
  "backup:run": { input: null; output: BackupStatus };
  "backup:openFolder": { input: null; output: { opened: boolean } };
  "cloud:getConfig": { input: null; output: CloudConfigView };
  "cloud:setConfig": { input: CloudConfigInput; output: CloudConfigView };
  "sync:status": { input: null; output: SyncStatus };
  "sync:run": { input: null; output: SyncStatus };
};

export type IpcChannel = keyof IpcContract;
export type IpcInput<C extends IpcChannel> = IpcContract[C]["input"];
export type IpcOutput<C extends IpcChannel> = IpcContract[C]["output"];

// Agregar cada canal nuevo acá Y en IpcContract. Si falta en esta lista, ALL_CHANNELS_LISTED no compila.
export const IPC_CHANNELS = [
  "app:version",
  "menu:list",
  "menu:create",
  "menu:update",
  "menu:setActive",
  "session:current",
  "session:open",
  "session:close",
  "session:list",
  "retiro:create",
  "retiro:list",
  "comanda:create",
  "comanda:list",
  "comanda:get",
  "comanda:void",
  "report:get",
  "backup:status",
  "backup:run",
  "backup:openFolder",
  "cloud:getConfig",
  "cloud:setConfig",
  "sync:status",
  "sync:run",
] as const satisfies readonly IpcChannel[];

type MissingChannels = Exclude<IpcChannel, (typeof IPC_CHANNELS)[number]>;
export const ALL_CHANNELS_LISTED: [MissingChannels] extends [never] ? true : false = true;

export type IpcHandlers = {
  [C in IpcChannel]: (input: unknown) => Promise<Result<IpcOutput<C>>> | Result<IpcOutput<C>>;
};

export type NonnaBridge = {
  invoke<C extends IpcChannel>(channel: C, input: IpcInput<C>): Promise<Result<IpcOutput<C>>>;
};

declare global {
  interface Window {
    nonna: NonnaBridge;
  }
}
