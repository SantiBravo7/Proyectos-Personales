import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";
import { businessDateOf } from "../../shared/dates.ts";
import type { BackupStatus } from "../../shared/ipc.ts";

// Copias de la base: una por día local, `nonna-YYYY-MM-DD.db`, con retención.
export const BACKUP_RETENTION = 30;

const BACKUP_PATTERN = /^nonna-\d{4}-\d{2}-\d{2}\.db$/;

type BackupArgs = { sqlite: Database.Database; backupDir: string; now: Date };

export const backupFileName = (d: Date): string => `nonna-${businessDateOf(d)}.db`;

// Los nombres llevan la fecha ISO: el orden alfabético es el cronológico.
function listBackups(backupDir: string): string[] {
  if (!existsSync(backupDir)) return [];
  return readdirSync(backupDir)
    .filter((name) => BACKUP_PATTERN.test(name))
    .sort();
}

function applyRetention(backupDir: string): void {
  const files = listBackups(backupDir);
  for (const name of files.slice(0, Math.max(0, files.length - BACKUP_RETENTION))) {
    rmSync(join(backupDir, name), { force: true });
  }
}

// Copia en línea (consistente con WAL) a un .tmp y renombra: nunca queda un archivo a medias.
async function writeBackup({ sqlite, backupDir, now }: BackupArgs): Promise<void> {
  mkdirSync(backupDir, { recursive: true });
  const target = join(backupDir, backupFileName(now));
  const temp = `${target}.tmp`;
  rmSync(temp, { force: true });
  await sqlite.backup(temp);
  renameSync(temp, target);
  applyRetention(backupDir);
}

export async function runDailyBackup(args: BackupArgs): Promise<void> {
  if (existsSync(join(args.backupDir, backupFileName(args.now)))) {
    applyRetention(args.backupDir);
    return;
  }
  await writeBackup(args);
}

export async function runManualBackup(args: BackupArgs): Promise<void> {
  await writeBackup(args);
}

export function getBackupStatus(backupDir: string): BackupStatus {
  const files = listBackups(backupDir);
  const latestFile = files.at(-1) ?? null;
  return {
    dir: backupDir,
    latestFile,
    latestAt: latestFile ? statSync(join(backupDir, latestFile)).mtime.toISOString() : null,
    count: files.length,
  };
}
