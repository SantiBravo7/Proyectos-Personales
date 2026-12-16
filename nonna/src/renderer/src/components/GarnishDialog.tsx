import type { MenuItem } from "../../../shared/ipc.ts";
import { formatCents } from "../../../shared/money.ts";
import { Dialog } from "./Dialog.tsx";
import { secondaryButton } from "./styles.ts";

type Props = {
  garnishes: MenuItem[];
  onPick: (garnish: MenuItem | null) => void;
  onClose: () => void;
};

export function GarnishDialog({ garnishes, onPick, onClose }: Props) {
  return (
    <Dialog title="Guarnición" onClose={onClose}>
      <div className="flex flex-col gap-2">
        {garnishes.map((garnish) => (
          <button
            key={garnish.id}
            type="button"
            onClick={() => onPick(garnish)}
            className={`${secondaryButton} flex justify-between gap-3`}
          >
            <span>{garnish.name}</span>
            <span className="font-semibold text-price">+ {formatCents(garnish.priceCents)}</span>
          </button>
        ))}
        <button type="button" onClick={() => onPick(null)} className={secondaryButton}>
          Sin guarnición
        </button>
        <button type="button" onClick={onClose} className={`${secondaryButton} mt-3`}>
          Cancelar
        </button>
      </div>
    </Dialog>
  );
}
