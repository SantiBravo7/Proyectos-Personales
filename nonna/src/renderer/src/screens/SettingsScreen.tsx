import { BackupSection } from "../components/BackupSection.tsx";
import { CloudSettingsSection } from "../components/CloudSettingsSection.tsx";
import { secondaryButton } from "../components/styles.ts";

type Props = { dark: boolean; onToggleTheme: () => void; onSyncChanged: () => unknown };

export function SettingsScreen({ dark, onToggleTheme, onSyncChanged }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">Ajustes</h2>
      <CloudSettingsSection onChanged={onSyncChanged} />
      <BackupSection />
      <section aria-label="Apariencia" className="rounded-card border border-border bg-surface p-4">
        <h3 className="mb-3 text-body font-semibold">Apariencia</h3>
        <button
          type="button"
          aria-pressed={dark}
          onClick={onToggleTheme}
          className={secondaryButton}
        >
          {dark ? "Modo claro" : "Modo oscuro"}
        </button>
      </section>
    </div>
  );
}
