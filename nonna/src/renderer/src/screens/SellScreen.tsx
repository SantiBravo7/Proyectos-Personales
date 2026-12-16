import { useCallback, useEffect, useState } from "react";
import { addToCart, type CartLine, changeQuantity, removeLine } from "../../../shared/cart.ts";
import type { MenuItem, PaymentMethod } from "../../../shared/ipc.ts";
import { type SortOrder, sortItems } from "../../../shared/sort.ts";
import { CartPanel } from "../components/CartPanel.tsx";
import { GarnishDialog } from "../components/GarnishDialog.tsx";
import { ProductGrid } from "../components/ProductGrid.tsx";
import { SortFilter } from "../components/SortFilter.tsx";
import { primaryButton, secondaryButton } from "../components/styles.ts";

type State = { items: MenuItem[]; isOpen: boolean };

export function SellScreen({ onGoToCash }: { onGoToCash: () => void }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payment, setPayment] = useState<PaymentMethod | null>(null);
  const [dish, setDish] = useState<MenuItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [order, setOrder] = useState<SortOrder>(null);

  const load = useCallback(async () => {
    const [menu, session] = await Promise.all([
      window.nonna.invoke("menu:list", { includeInactive: false }),
      window.nonna.invoke("session:current", null),
    ]);
    if (!menu.ok) {
      setError(menu.error.message);
      return;
    }
    if (!session.ok) {
      setError(session.error.message);
      return;
    }
    setError(null);
    setState({ items: menu.data, isOpen: session.data !== null });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function add(item: MenuItem, garnish: MenuItem | null) {
    setCart((current) => addToCart(current, item, garnish));
    setNotice("");
    setDish(null);
  }

  async function charge() {
    if (!payment || saving) return;
    setSaving(true);
    const lines = cart.map(({ itemId, garnishId, quantity }) => ({ itemId, garnishId, quantity }));
    const result = await window.nonna.invoke("comanda:create", { paymentMethod: payment, lines });
    setSaving(false);
    if (!result.ok) {
      // La comanda se conserva en pantalla para corregirla y volver a cobrar.
      await load();
      setError(result.error.message);
      return;
    }
    setError(null);
    setCart([]);
    setPayment(null);
    setNotice(`Comanda #${result.data.number} guardada`);
  }

  const items = state?.items ?? [];
  const ofKind = (kind: MenuItem["kind"]) => items.filter((item) => item.kind === kind);
  const dishes = sortItems(ofKind("dish"), order);
  const drinks = sortItems(ofKind("drink"), order);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">Vender</h2>
      <p aria-live="polite" className="text-body font-semibold text-success">
        {notice}
      </p>
      {error ? (
        <div role="alert" className="flex items-center gap-3 text-body text-destructive">
          {error}
          <button type="button" onClick={() => void load()} className={secondaryButton}>
            Reintentar
          </button>
        </div>
      ) : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        <div className="flex flex-col gap-4 md:col-span-2">
          {state === null && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}
          {state && !state.isOpen ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-body">Abrí la caja para vender</p>
              <button type="button" onClick={onGoToCash} className={primaryButton}>
                Ir a Caja
              </button>
            </div>
          ) : null}
          {state?.isOpen ? (
            <>
              {dishes.length + drinks.length === 0 ? (
                <p className="text-body text-fg-muted">
                  Todavía no cargaste productos. Andá a Menú.
                </p>
              ) : null}
              <SortFilter order={order} onChange={setOrder} />
              <ProductGrid title="Platos" items={dishes} onPick={setDish} />
              <ProductGrid title="Bebidas" items={drinks} onPick={(drink) => add(drink, null)} />
            </>
          ) : null}
        </div>
        <CartPanel
          cart={cart}
          payment={payment}
          canCharge={Boolean(state?.isOpen) && cart.length > 0 && payment !== null && !saving}
          onQuantity={(index, delta) => setCart((current) => changeQuantity(current, index, delta))}
          onRemove={(index) => setCart((current) => removeLine(current, index))}
          onPayment={setPayment}
          onCharge={() => void charge()}
        />
      </div>
      {dish ? (
        <GarnishDialog
          garnishes={ofKind("garnish")}
          onPick={(garnish) => add(dish, garnish)}
          onClose={() => setDish(null)}
        />
      ) : null}
    </div>
  );
}
