"use client";

import { useEffect, useState } from "react";
import { listFetch } from "@/app/lib/listClient";
import {
  compatibleUnits,
  isUnit,
  requiresWholeQuantity,
  type Unit,
} from "@/app/lib/units";
import Modal from "@/shared/components/ui/Modal";
import UnitSelect from "@/shared/components/ui/UnitSelect";
import { purchaseDate, type PurchaseHistoryRecord } from "@/app/lib/purchaseHistory";

type HistoricalItem = PurchaseHistoryRecord & {
  id: string;
  listId: string;
  listName: string;
  canEdit: boolean;
};

function totalFromUnitPrice(precio: string, cantidad: string) {
  const unitPrice = Number(precio);
  const quantity = Number(cantidad);
  if (
    precio === "" ||
    cantidad === "" ||
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(quantity) ||
    quantity <= 0
  )
    return "";
  return (Math.round((unitPrice * quantity + Number.EPSILON) * 100) / 100).toString();
}

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function EditHistoricalItemModal({
  item,
  onClose,
  onSaved,
}: {
  item: HistoricalItem;
  onClose: () => void;
  onSaved: (item: HistoricalItem) => void;
}) {
  const purchase = item.purchase;
  const [name, setName] = useState(String(purchase.name ?? ""));
  const [description, setDescription] = useState(
    String(purchase.description ?? ""),
  );
  const [cantidad, setCantidad] = useState(String(purchase.cantidad ?? "1"));
  const [medida, setMedida] = useState(String(purchase.medida ?? "1"));
  const [unit, setUnit] = useState<Unit>(
    isUnit(purchase.unit) ? purchase.unit : "un",
  );
  const [precio, setPrecio] = useState(
    purchase.precio == null ? "" : String(purchase.precio),
  );
  const [precioTotal, setPrecioTotal] = useState(() => {
    if (purchase.precio_total != null) return String(purchase.precio_total);
    if (purchase.precio == null) return "";
    return totalFromUnitPrice(
      String(purchase.precio),
      String(purchase.cantidad ?? "1"),
    );
  });
  const [discountType, setDiscountType] = useState<"percent" | "amount" | "">(purchase.discount_type === "percent" || purchase.discount_type === "amount" ? purchase.discount_type : "");
  const [discountValue, setDiscountValue] = useState(purchase.discount_value == null ? "" : String(purchase.discount_value));
  const [listDiscountType, setListDiscountType] = useState<"percent" | "amount" | "">(purchase.list_discount_type === "percent" || purchase.list_discount_type === "amount" ? purchase.list_discount_type : "");
  const [listDiscountValue, setListDiscountValue] = useState(purchase.list_discount_value == null ? "" : String(purchase.list_discount_value));
  const [purchaseName, setPurchaseName] = useState(String(purchase.purchase_name ?? purchaseDate(item)));
  const [listName, setListName] = useState(String(purchase.list_name ?? item.listName));
  const [purchasedAt, setPurchasedAt] = useState(toDateTimeLocal(item.purchasedAt));
  const [categoryId, setCategoryId] = useState(String(purchase.id_category ?? ""));
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void listFetch("/api/categories/get-categories")
      .then(async (response) => {
        if (!response.ok) return;
        const result = await response.json();
        if (Array.isArray(result)) setCategories(result);
      })
      .catch(() => undefined);
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || name.trim().length > 200) {
      setError("El nombre debe tener entre 1 y 200 caracteres.");
      return;
    }
    if (description.length > 500) {
      setError("La descripción no puede superar los 500 caracteres.");
      return;
    }
    if (!purchaseName.trim() || purchaseName.trim().length > 200 || !listName.trim() || listName.trim().length > 200) {
      setError("Los nombres de la compra y la lista deben tener entre 1 y 200 caracteres.");
      return;
    }
    const date = new Date(purchasedAt);
    if (!purchasedAt || !Number.isFinite(date.getTime())) {
      setError("La fecha de compra no es válida.");
      return;
    }
    const quantity = Number(cantidad);
    const measure = Number(medida);
    const price = precio === "" ? null : Number(precio);
    const totalPrice = precioTotal === "" ? null : Number(precioTotal);
    const productDiscount = discountValue === "" ? null : Number(discountValue);
    const listDiscount = listDiscountValue === "" ? null : Number(listDiscountValue);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError("La cantidad debe ser mayor que cero.");
      return;
    }
    if (!Number.isFinite(measure) || measure <= 0) {
      setError("La medida por unidad debe ser mayor que cero.");
      return;
    }
    if (requiresWholeQuantity(unit) && !Number.isInteger(quantity)) {
      setError("La cantidad debe ser entera para esta unidad.");
      return;
    }
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setError("El precio debe ser igual o mayor que cero.");
      return;
    }
    if (totalPrice !== null && (!Number.isFinite(totalPrice) || totalPrice < 0)) {
      setError("El precio total debe ser igual o mayor que cero.");
      return;
    }
    if ((discountType && (productDiscount === null || productDiscount < 0 || (discountType === "percent" && productDiscount > 100))) || (listDiscountType && (listDiscount === null || listDiscount < 0 || (listDiscountType === "percent" && listDiscount > 100)))) {
      setError("Los descuentos deben tener un valor válido; los porcentajes no pueden superar 100 %.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await listFetch("/api/historical/item", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "X-List-ID": item.listId,
        },
        body: JSON.stringify({ id: item.id, name, description, cantidad: quantity, medida: measure, unit, precio: price, precio_total: totalPrice, discount_type: discountType || null, discount_value: discountType ? productDiscount : null, list_discount_type: listDiscountType || null, list_discount_value: listDiscountType ? listDiscount : null, purchase_name: purchaseName.trim(), list_name: listName.trim(), purchased_at: date.toISOString(), id_category: categoryId || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudieron guardar los cambios.");
      const updated = result as HistoricalItem;
      onSaved(updated);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={() => !saving && onClose()} title="Editar compra del historial">
      <h2 className="mb-4 text-xl font-semibold">Editar compra del historial</h2>
      {error && <p role="alert" className="error-notice mb-4">{error}</p>}
      <form onSubmit={save} className="space-y-4">
        <fieldset className="space-y-4 rounded-lg border border-zinc-200 p-4">
          <legend className="px-1 text-sm font-semibold">Compra del historial</legend>
          <label className="block text-sm font-medium">
            Nombre de la compra
            <input className="field mt-2" value={purchaseName} maxLength={200} required onChange={(event) => setPurchaseName(event.target.value)} disabled={saving} />
          </label>
          <label className="block text-sm font-medium">
            Nombre de la lista
            <input className="field mt-2" value={listName} maxLength={200} required onChange={(event) => setListName(event.target.value)} disabled={saving} />
          </label>
          <label className="block text-sm font-medium">
            Fecha de compra
            <input className="field mt-2" type="datetime-local" value={purchasedAt} required onChange={(event) => setPurchasedAt(event.target.value)} disabled={saving} />
          </label>
          <p className="text-xs text-zinc-500">El nombre y la fecha se actualizan en todos los productos de esta compra.</p>
        </fieldset>
        <label className="block text-sm font-medium">
          Producto
          <input className="field mt-2" value={name} maxLength={200} required onChange={(e) => setName(e.target.value)} disabled={saving} />
        </label>
        <label className="block text-sm font-medium">
          Descripción (opcional)
          <textarea className="field mt-2 min-h-20 resize-y" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} disabled={saving} />
        </label>
        <label className="block text-sm font-medium">
          Categoría
          <select className="field mt-2" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={saving}>
            <option value="">Sin categoría</option>
            {categoryId && !categories.some((category) => category.id === categoryId) && (
              <option value={categoryId}>{String(purchase.category_name ?? purchase.category ?? "Categoría actual")}</option>
            )}
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="text-sm font-medium">
            Cantidad
            <input
              className="field mt-2"
              type="number"
              min={requiresWholeQuantity(unit) ? "1" : "0.000001"}
              step={requiresWholeQuantity(unit) ? "1" : "any"}
              value={cantidad}
              onChange={(event) => {
                const nextQuantity = event.target.value;
                const currentQuantity = Number(cantidad);
                const currentUnitPrice =
                  precio !== ""
                    ? Number(precio)
                    : precioTotal !== "" && currentQuantity > 0
                      ? Number(precioTotal) / currentQuantity
                      : null;
                setCantidad(nextQuantity);
                if (currentUnitPrice !== null && Number.isFinite(currentUnitPrice)) {
                  const nextPrice = String(currentUnitPrice);
                  setPrecio(nextPrice);
                  setPrecioTotal(totalFromUnitPrice(nextPrice, nextQuantity));
                }
              }}
              required
              disabled={saving}
            />
          </label>
          <div className="text-sm font-medium">
            Unidad
            <UnitSelect
              value={unit}
              options={compatibleUnits(
                isUnit(purchase.unit) ? purchase.unit : "un",
              )}
              onChange={setUnit}
              disabled={saving}
            />
          </div>
        </div>
        <label className="block text-sm font-medium">
          Medida por unidad de compra
          <input className="field mt-2" type="number" min="0.000001" step="any" value={medida} onChange={(event) => setMedida(event.target.value)} required disabled={saving} />
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Precio por unidad (opcional)
            <input
              className="field mt-2"
              type="number"
              min="0"
              step="any"
              value={precio}
              onChange={(event) => {
                const nextPrice = event.target.value;
                setPrecio(nextPrice);
                setPrecioTotal(totalFromUnitPrice(nextPrice, cantidad));
              }}
              disabled={saving}
            />
          </label>
          <label className="block text-sm font-medium">
            Precio total (opcional)
            <input
              className="field mt-2"
              type="number"
              min="0"
              step="any"
              value={precioTotal}
              onChange={(event) => {
                const nextTotal = event.target.value;
                setPrecioTotal(nextTotal);
                if (nextTotal === "") {
                  setPrecio("");
                  return;
                }
                const total = Number(nextTotal);
                const quantity = Number(cantidad);
                if (Number.isFinite(total) && Number.isFinite(quantity) && quantity > 0)
                  setPrecio(String(total / quantity));
              }}
              disabled={saving}
            />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Descuento del producto
            <select className="field mt-2" value={discountType} onChange={(event) => setDiscountType(event.target.value as "percent" | "amount" | "")} disabled={saving}>
              <option value="">Sin descuento</option><option value="percent">Porcentaje</option><option value="amount">Monto fijo (ARS)</option>
            </select>
            <input className="field mt-2" type="number" min="0" max={discountType === "percent" ? "100" : undefined} step="any" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} disabled={saving || !discountType} />
          </label>
          <label className="text-sm font-medium">Descuento de la compra completa
            <select className="field mt-2" value={listDiscountType} onChange={(event) => setListDiscountType(event.target.value as "percent" | "amount" | "")} disabled={saving}>
              <option value="">Sin descuento</option><option value="percent">Porcentaje</option><option value="amount">Monto fijo (ARS)</option>
            </select>
            <input className="field mt-2" type="number" min="0" max={listDiscountType === "percent" ? "100" : undefined} step="any" value={listDiscountValue} onChange={(event) => setListDiscountValue(event.target.value)} disabled={saving || !listDiscountType} />
          </label>
        </div>
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      </form>
    </Modal>
  );
}

EditHistoricalItemModal.displayName = "EditHistoricalItemModal";
