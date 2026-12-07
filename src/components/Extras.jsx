import { useEffect, useState } from "react";
import API from "../services/api";
import { formatINR } from "../assets/utils/pricing";
import { MEAL_LABEL } from "../assets/utils/cutoff";

export const MEAL_ORDER = ["breakfast", "lunch", "dinner"];

const MEAL_TONE = {
  breakfast: { tag: "bg-amber-100 text-amber-800", pill: "bg-amber-50 text-amber-900 ring-amber-200", short: "B" },
  lunch: { tag: "bg-sky-100 text-sky-800", pill: "bg-sky-50 text-sky-900 ring-sky-200", short: "L" },
  dinner: { tag: "bg-indigo-100 text-indigo-800", pill: "bg-indigo-50 text-indigo-900 ring-indigo-200", short: "D" },
};

/* ---------- pure helpers ---------- */
export const extraKey = (meal, id) => `${meal}:${id}`;

/* order.extras -> { "lunch:<id>": { name, price } } */
export const snapshotsOf = (order) => {
  const m = {};
  (order?.extras || []).forEach((e) => {
    m[extraKey(e.meal, e.itemId)] = { name: e.name, price: Number(e.price) };
  });
  return m;
};

/* order.extras -> { "lunch:<id>": qty } */
export const qtyOf = (order) => {
  const m = {};
  (order?.extras || []).forEach((e) => {
    m[extraKey(e.meal, e.itemId)] = Number(e.qty) || 0;
  });
  return m;
};

/* Lines to send to the server + their total cost.
   Only meals in activeMeals count. */
export const buildExtras = ({ items, snaps = {}, qty, activeMeals }) => {
  const lines = [];
  let cost = 0;
  Object.entries(qty).forEach(([key, q]) => {
    if (!q) return;
    const [meal, id] = key.split(":");
    if (!activeMeals.includes(meal)) return;
    const info = snaps[key] || items.find((i) => i._id === id);
    if (!info) return;
    lines.push({ itemId: id, meal, qty: q });
    cost += Number(info.price) * q;
  });
  return { lines, cost };
};

export const extrasTotal = (order) =>
  (order?.extras || []).reduce((t, e) => t + Number(e.price || 0) * Number(e.qty || 0), 0);

/* "Lunch: Fish curry ×1, Boiled egg ×2; Dinner: Boiled egg ×1" (for PDF / print reports) */
export const extrasText = (order) =>
  MEAL_ORDER.map((meal) => {
    const rows = (order?.extras || []).filter((e) => e.meal === meal);
    if (!rows.length) return "";
    return `${MEAL_LABEL[meal]}: ${rows.map((e) => `${e.name} ×${e.qty}`).join(", ")}`;
  })
    .filter(Boolean)
    .join("; ");

/* total per item and meal over many orders (for the kitchen) */
export const sumExtras = (orders) => {
  const map = new Map();
  (orders || []).forEach((o) =>
    (o.extras || []).forEach((e) => {
      const key = `${e.meal}:${e.name}`;
      const cur = map.get(key) || { meal: e.meal, name: e.name, qty: 0 };
      cur.qty += Number(e.qty) || 0;
      map.set(key, cur);
    })
  );
  return [...map.values()].sort(
    (a, b) => MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal) || a.name.localeCompare(b.name)
  );
};

/* ---------- data ---------- */
export function useExtraItems(enabled = true) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setLoading(true);
    API.get("/extras")
      .then(({ data }) => alive && setItems(Array.isArray(data) ? data : []))
      .catch(() => {
        /* extras are optional: never block ordering */
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [enabled]);

  return { items, loading };
}

/* ---------- display: extras of one order ---------- */
export function OrderExtras({ order, empty = "—" }) {
  const groups = MEAL_ORDER.map((meal) => ({
    meal,
    rows: (order?.extras || []).filter((e) => e.meal === meal),
  })).filter((g) => g.rows.length);

  if (!groups.length) {
    return empty === null ? null : <span className="text-sm text-slate-400">{empty}</span>;
  }

  return (
    <ul className="space-y-1">
      {groups.map((g) => (
        <li key={g.meal} className="flex flex-wrap items-center gap-1">
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${MEAL_TONE[g.meal].tag}`} title={MEAL_LABEL[g.meal]}>
            {MEAL_TONE[g.meal].short}
          </span>
          {g.rows.map((e) => (
            <span
              key={`${e.meal}${e.itemId}`}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${MEAL_TONE[g.meal].pill}`}
            >
              {e.name}
              <span className="opacity-70">×{e.qty}</span>
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}

/* ---------- display: what the kitchen must prepare ---------- */
export function ExtrasSummary({ orders, title = "Extra items to prepare" }) {
  const rows = sumExtras(orders);
  if (!rows.length) return null;
  return (
    <section className="rounded-xl border border-orange-200 bg-orange-50/60 p-3 sm:p-4">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-orange-700">{title}</p>
      <div className="flex flex-wrap gap-2">
        {rows.map((r) => (
          <span
            key={`${r.meal}${r.name}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-semibold text-slate-800 ring-1 ring-orange-200"
          >
            {r.name}
            <span className="text-xs font-medium text-slate-500">· {MEAL_LABEL[r.meal]}</span>
            <span className="rounded-full bg-orange-500 px-2 text-xs font-bold text-white">× {r.qty}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

/* ---------- input: pick extras while ordering ----------
   qty: { "lunch:<id>": 2 }   onChange(key, delta)   isOpen(meal) -> can this meal still change */
export function ExtraPicker({ items, loading, snaps = {}, qty, activeMeals, isOpen = () => true, onChange }) {
  if (loading && activeMeals.length) {
    return <div className="h-12 animate-pulse rounded-xl bg-slate-100" />;
  }

  const sections = activeMeals
    .map((meal) => {
      const list = items
        .filter((i) => i.active !== false && (i.meals || []).includes(meal))
        .map((i) => {
          const snap = snaps[extraKey(meal, i._id)];
          return { id: i._id, name: i.name, price: snap ? snap.price : i.price };
        });
      /* items already on this order that are no longer offered stay editable */
      Object.entries(snaps).forEach(([key, s]) => {
        const [m, id] = key.split(":");
        if (m === meal && !list.some((x) => x.id === id)) list.push({ id, name: s.name, price: s.price });
      });
      return { meal, list };
    })
    .filter((s) => s.list.length);

  if (!sections.length) return null;

  return (
    <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50/40 p-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-orange-700">Special extras (optional)</p>
      {sections.map(({ meal, list }) => {
        const open = isOpen(meal);
        return (
          <div key={meal}>
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
              <span className={`rounded px-1.5 py-0.5 text-[10px] ${MEAL_TONE[meal].tag}`}>{MEAL_TONE[meal].short}</span>
              With {MEAL_LABEL[meal]}
              {!open && <span className="font-semibold text-red-600">· Closed</span>}
            </p>
            <div className="space-y-1">
              {list.map((x) => {
                const key = extraKey(meal, x.id);
                const q = qty[key] || 0;
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ring-1 ${
                      q > 0 ? "ring-orange-300" : "ring-slate-200"
                    } ${open ? "" : "opacity-60"}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold leading-tight text-slate-800">{x.name}</p>
                      <p className="text-[11px] font-semibold leading-tight text-orange-600">{formatINR(x.price)} each</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChange(key, -1)}
                        disabled={q === 0}
                        aria-label={`Remove ${x.name} from ${MEAL_LABEL[meal]}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 text-base font-bold text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-base font-bold tabular-nums text-gray-800">{q}</span>
                      <button
                        type="button"
                        onClick={() => onChange(key, 1)}
                        aria-label={`Add ${x.name} to ${MEAL_LABEL[meal]}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-500 text-base font-bold text-white transition hover:bg-orange-600 active:scale-95"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
