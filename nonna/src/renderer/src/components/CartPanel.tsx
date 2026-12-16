import { type CartLine, cartTotalCents, lineTotalCents } from "../../../shared/cart.ts";
import { PAYMENT_METHODS, type PaymentMethod } from "../../../shared/ipc.ts";
import { formatCents } from "../../../shared/money.ts";
import { primaryButton, secondaryButton } from "./styles.ts";

const LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
};

type Props = {
  cart: CartLine[];
  payment: PaymentMethod | null;
  canCharge: boolean;
  onQuantity: (index: number, delta: number) => void;
  onRemove: (index: number) => void;
  onPayment: (method: PaymentMethod) => void;
  onCharge: () => void;
};

export function CartPanel(props: Props) {
  const { cart, payment, canCharge, onQuantity, onRemove, onPayment, onCharge } = props;
  return (
    <section
      aria-label="Comanda"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <h3 className="text-title font-semibold">Comanda</h3>
      {cart.length === 0 ? <p className="text-body text-fg-muted">La comanda está vacía</p> : null}
      <ul className="flex flex-col gap-3">
        {cart.map((line, index) => {
          const name = line.garnishName
            ? `${line.itemName} con ${line.garnishName}`
            : line.itemName;
          return (
            <li key={`${line.itemId}-${line.garnishId}`} className="border-b border-border pb-3">
              <div className="flex justify-between gap-3 text-body">
                <span>{name}</span>
                <span className="whitespace-nowrap font-semibold text-price">
                  {formatCents(
                    lineTotalCents(line.itemUnitCents, line.garnishUnitCents, line.quantity),
                  )}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Restar uno a ${name}`}
                  onClick={() => onQuantity(index, -1)}
                  className={`${secondaryButton} min-w-14`}
                >
                  −
                </button>
                <span className="min-w-8 text-center text-body font-semibold">{line.quantity}</span>
                <button
                  type="button"
                  aria-label={`Sumar uno a ${name}`}
                  onClick={() => onQuantity(index, 1)}
                  className={`${secondaryButton} min-w-14`}
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  className={`${secondaryButton} ml-auto`}
                >
                  Quitar
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 flex flex-col gap-3 bg-surface py-2">
        <p className="flex justify-between text-title font-semibold">
          Total{" "}
          <span data-testid="cart-total" className="text-price">
            {formatCents(cartTotalCents(cart))}
          </span>
        </p>
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-1 text-small text-fg-muted">Medio de pago</legend>
          {PAYMENT_METHODS.map((method) => (
            <button
              key={method}
              type="button"
              aria-pressed={payment === method}
              onClick={() => onPayment(method)}
              className={`min-h-14 rounded-control border-2 px-1 text-small font-semibold transition-colors ${
                payment === method
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-fg"
              }`}
            >
              {LABELS[method]}
            </button>
          ))}
        </fieldset>
        <button
          type="button"
          disabled={!canCharge}
          onClick={onCharge}
          className={`${primaryButton} disabled:opacity-50`}
        >
          Cobrar
        </button>
      </div>
    </section>
  );
}
