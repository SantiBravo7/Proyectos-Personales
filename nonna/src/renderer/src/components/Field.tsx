import { inputClass } from "./styles.ts";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputMode?: "decimal" | "text";
  maxLength?: number;
};

export function Field({ label, value, onChange, inputMode = "text", maxLength }: Props) {
  return (
    <label className="block text-small text-fg-muted">
      {label}
      <input
        value={value}
        inputMode={inputMode}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      />
    </label>
  );
}
