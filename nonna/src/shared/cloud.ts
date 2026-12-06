// Mapeo fila local (drizzle, camelCase) → fila de nube (snake_case). Única fuente del mapeo.
// Las columnas se llaman igual que en SQLite; `synced_at` lo pone la nube.

export const CLOUD_TABLES = ["cash_sessions", "comandas", "comanda_lines", "retiros"] as const;
export type CloudTable = (typeof CLOUD_TABLES)[number];

export type CloudCashSession = {
  id: string;
  business_date: string;
  opened_at: string;
  opening_cents: number;
  closed_at: string | null;
  cash_sales_cents: number | null;
  retiros_cents: number | null;
  expected_cents: number | null;
  counted_cents: number | null;
  difference_cents: number | null;
  updated_at: string;
};
export type CloudComanda = {
  id: string;
  session_id: string;
  number: number;
  business_date: string;
  created_at: string;
  payment_method: string;
  total_cents: number;
  voided_at: string | null;
  void_reason: string | null;
  updated_at: string;
};
export type CloudComandaLine = {
  id: string;
  comanda_id: string;
  position: number;
  item_id: string;
  item_kind: string;
  item_name: string;
  item_unit_cents: number;
  garnish_id: string | null;
  garnish_name: string | null;
  garnish_unit_cents: number;
  quantity: number;
  line_total_cents: number;
};
export type CloudRetiro = {
  id: string;
  session_id: string;
  business_date: string;
  created_at: string;
  amount_cents: number;
  reason: string;
  updated_at: string;
};
export type CloudDeviceStatus = {
  device_id: string;
  last_sync_at: string;
  app_version: string;
  pending_count: number;
};

type Row = Record<string, unknown>;

// Cada mapeo lista las columnas a mano: una columna nueva no viaja a la nube por accidente.
const MAPPINGS: Record<CloudTable, readonly (readonly [cloud: string, local: string])[]> = {
  cash_sessions: [
    ["id", "id"],
    ["business_date", "businessDate"],
    ["opened_at", "openedAt"],
    ["opening_cents", "openingCents"],
    ["closed_at", "closedAt"],
    ["cash_sales_cents", "cashSalesCents"],
    ["retiros_cents", "retirosCents"],
    ["expected_cents", "expectedCents"],
    ["counted_cents", "countedCents"],
    ["difference_cents", "differenceCents"],
    ["updated_at", "updatedAt"],
  ],
  comandas: [
    ["id", "id"],
    ["session_id", "sessionId"],
    ["number", "number"],
    ["business_date", "businessDate"],
    ["created_at", "createdAt"],
    ["payment_method", "paymentMethod"],
    ["total_cents", "totalCents"],
    ["voided_at", "voidedAt"],
    ["void_reason", "voidReason"],
    ["updated_at", "updatedAt"],
  ],
  comanda_lines: [
    ["id", "id"],
    ["comanda_id", "comandaId"],
    ["position", "position"],
    ["item_id", "itemId"],
    ["item_kind", "itemKind"],
    ["item_name", "itemName"],
    ["item_unit_cents", "itemUnitCents"],
    ["garnish_id", "garnishId"],
    ["garnish_name", "garnishName"],
    ["garnish_unit_cents", "garnishUnitCents"],
    ["quantity", "quantity"],
    ["line_total_cents", "lineTotalCents"],
  ],
  retiros: [
    ["id", "id"],
    ["session_id", "sessionId"],
    ["business_date", "businessDate"],
    ["created_at", "createdAt"],
    ["amount_cents", "amountCents"],
    ["reason", "reason"],
    ["updated_at", "updatedAt"],
  ],
};

export function toCloudRow(entity: CloudTable, row: Row): Row {
  const out: Row = {};
  for (const [cloud, local] of MAPPINGS[entity]) {
    // null y no definido llegan a la nube como null: nunca se omite una columna.
    out[cloud] = row[local] ?? null;
  }
  return out;
}
