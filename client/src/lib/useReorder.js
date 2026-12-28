import { useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { apiFetch } from "./api";

/** Same order the API returns: order asc, then newest first. */
export function compareByOrder(a, b) {
  const diff = (a.order ?? 0) - (b.order ?? 0);
  if (diff !== 0) return diff;
  return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
}

/**
 * Drag-and-drop reordering for an admin list whose items carry `order`.
 *
 * Only the visible (filtered) rows are dragged, so the moved rows trade the
 * order slots they already hold and hidden rows keep theirs. If orders are
 * not unique yet (e.g. everything is still 0), the whole list is renumbered
 * 0..n-1 first so the slots are distinct.
 *
 * The list updates at once and rolls back if saving fails.
 */
export function useReorder({ items, setItems, visibleItems, endpoint, toast }) {
  const [saving, setSaving] = useState(false);

  const reorder = async (activeId, overId) => {
    if (saving) return;

    const from = visibleItems.findIndex((it) => it._id === activeId);
    const to = visibleItems.findIndex((it) => it._id === overId);
    if (from < 0 || to < 0 || from === to) return;

    // 1. Distinct orders across the whole list.
    const orderOf = new Map(items.map((it) => [it._id, it.order ?? 0]));
    const unique = new Set(orderOf.values()).size === items.length;
    if (!unique) {
      [...items].sort(compareByOrder).forEach((it, i) => orderOf.set(it._id, i));
    }

    // 2. Visible rows hand their slots, in order, to the new sequence.
    const slots = visibleItems.map((it) => orderOf.get(it._id)).sort((a, b) => a - b);
    arrayMove(visibleItems, from, to).forEach((it, i) => orderOf.set(it._id, slots[i]));

    const changes = items
      .filter((it) => orderOf.get(it._id) !== (it.order ?? 0))
      .map((it) => ({ _id: it._id, order: orderOf.get(it._id) }));
    if (changes.length === 0) return;

    // Touch only `order`, both ways: a status toggle that lands while this
    // request is in flight must survive a rollback.
    const previousOrder = new Map(items.map((it) => [it._id, it.order]));
    const applyOrders = (source) => (prev) =>
      prev.map((it) => (source.has(it._id) ? { ...it, order: source.get(it._id) } : it));
    setItems(applyOrders(orderOf));
    setSaving(true);
    try {
      const res = await apiFetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: changes }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menyimpan urutan");
      toast({ message: "Urutan disimpan", type: "success" });
    } catch (err) {
      setItems(applyOrders(previousOrder));
      toast({ message: err.message || "Gagal menyimpan urutan", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return { reorder, saving };
}
