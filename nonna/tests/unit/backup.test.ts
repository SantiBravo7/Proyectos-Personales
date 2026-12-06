import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DbHandle, openDatabase } from "../../src/main/db/client.ts";
import {
  BACKUP_RETENTION,
  backupFileName,
  getBackupStatus,
  runDailyBackup,
  runManualBackup,
} from "../../src/main/services/backup.ts";
import { createMenuItem } from "../../src/main/services/menu.ts";

const DAY = new Date(2026, 11, 5, 10, 0);

let dir: string;
let backupDir: string;
let handle: DbHandle;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nonna-backup-"));
  backupDir = join(dir, "backups");
  handle = openDatabase(join(dir, "nonna.db"), "drizzle");
});
afterEach(() => {
  handle.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

const args = (now = DAY) => ({ sqlite: handle.sqlite, backupDir, now });
const addItem = (name: string) =>
  createMenuItem(handle.db, { kind: "dish", name, priceCents: 100 }, DAY);
// Abrir una copia en WAL crea -wal/-shm al lado: solo se cuentan los .db.
const backups = () =>
  readdirSync(backupDir)
    .filter((name) => name.endsWith(".db"))
    .sort();
function itemNames(file: string): string[] {
  const copy = new Database(file, { readonly: true });
  try {
    return (
      copy.prepare("select name from menu_items order by name").all() as { name: string }[]
    ).map((row) => row.name);
  } finally {
    copy.close();
  }
}

describe("copias de seguridad", () => {
  it("nombra el archivo con la fecha local", () => {
    expect(backupFileName(DAY)).toBe("nonna-2026-12-05.db");
  });

  it("dos copias diarias el mismo día dejan un solo archivo", async () => {
    await runDailyBackup(args());
    await runDailyBackup(args(new Date(2026, 11, 5, 22, 0)));
    expect(backups()).toEqual(["nonna-2026-12-05.db"]);
  });

  it("la copia contiene las filas del momento", async () => {
    addItem("Milanesa");
    await runDailyBackup(args());
    expect(itemNames(join(backupDir, "nonna-2026-12-05.db"))).toEqual(["Milanesa"]);
  });

  it("la copia manual reemplaza la del día; la diaria no", async () => {
    addItem("Milanesa");
    await runDailyBackup(args());
    addItem("Pollo");
    await runDailyBackup(args());
    expect(itemNames(join(backupDir, "nonna-2026-12-05.db"))).toEqual(["Milanesa"]);
    await runManualBackup(args());
    expect(itemNames(join(backupDir, "nonna-2026-12-05.db"))).toEqual(["Milanesa", "Pollo"]);
    expect(backups()).toEqual(["nonna-2026-12-05.db"]);
  });

  it("conserva solo BACKUP_RETENTION copias y no toca otros archivos", async () => {
    await runDailyBackup(args(new Date(2026, 0, 1)));
    for (let day = 2; day <= BACKUP_RETENTION + 5; day += 1) {
      const name = `nonna-2026-02-${String(day).padStart(2, "0")}.db`;
      writeFileSync(join(backupDir, name), "x");
    }
    const strangers = ["notas.db", "nonna-2026-1-1.db", "nonna-2026-01-01.db.tmp"];
    for (const name of strangers) writeFileSync(join(backupDir, name), "x");

    await runManualBackup(args());
    const matching = backups().filter((name) => /^nonna-\d{4}-\d{2}-\d{2}\.db$/.test(name));
    expect(matching).toHaveLength(BACKUP_RETENTION);
    expect(matching).toContain("nonna-2026-12-05.db");
    expect(matching).not.toContain("nonna-2026-01-01.db");
    for (const name of strangers) expect(existsSync(join(backupDir, name))).toBe(true);
  });

  it("informa el estado, también sin carpeta", async () => {
    expect(getBackupStatus(backupDir)).toEqual({
      dir: backupDir,
      latestFile: null,
      latestAt: null,
      count: 0,
    });
    await runDailyBackup(args());
    const status = getBackupStatus(backupDir);
    expect(status).toMatchObject({ latestFile: "nonna-2026-12-05.db", count: 1 });
    expect(status.latestAt).not.toBeNull();
  });
});
