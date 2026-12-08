import { useEffect, useState } from "react";
import API from "../services/api";
import { formatINR } from "../assets/utils/pricing";
import { MEAL_LABEL } from "../assets/utils/cutoff";

export const MEAL_ORDER = ["breakfast", "lunch", "dinner"];

const MEAL_ICON = { breakfast: "🍳", lunch: "🍛", dinner: "🍽️" };

const MEAL_TONE = {
  breakfast: { tag: "bg-amber-100 text-amber-800", pill: "bg-amber-50 text-amber-900 ring-amber-200", short: "B" },
  lunch: { tag: "bg-sky-100 text-sky-800", pill: "bg-sky-50 text-sky-900 ring-sky-200", short: "L" },
  dinner: { tag: "bg-indigo-100 text-indigo-800", pill: "bg-indigo-50 text-indigo-900 ring-indigo-200", short: "D" },
};

/* ---------- emoji for an extra item (picked from its name) ---------- */
const EMOJI_RULES = [
  [/egg|mutta|മുട്ട/i, "🥚"],
  [/prawn|shrimp|chemmeen|konju|ചെമ്മീൻ/i, "🦐"],
  [/fish|meen|മീൻ/i, "🐟"],
  [/chicken|kozhi|കോഴി/i, "🍗"],
  [/beef|mutton|lamb|meat|ഇറച്ചി/i, "🥩"],
  [/paneer|cheese/i, "🧀"],
  [/milk|curd|yogurt|yoghurt|buttermilk|moru|തൈര്|മോര്/i, "🥛"],
  [/payasam|sweet|dessert|halwa|pudding|പായസം/i, "🍮"],
  [/tea|chai|coffee|ചായ/i, "☕"],
  [/juice|lime|lemon|shake/i, "🥤"],
  [/salad/i, "🥗"],
  [/pickle|achar|അച്ചാർ/i, "🥒"],
  [/chapati|roti|parotta|paratha|poori|puri|dosa|appam/i, "🫓"],
  [/rice|choru|biryani|ചോറ്/i, "🍚"],
  [/veg|thoran|poriyal|sambar/i, "🥦"],
  [/curry|gravy|കറി/i, "🍛"],
];

export const emojiFor = (item) => {
  if (item && item.emoji) return item.emoji;
  const name = String((item && item.name) || "");
  const hit = EMOJI_RULES.find(([re]) => re.test(name));
  return hit ? hit[1] : "🍽️";
};

/* ---------- shared animations (used here and in the order form) ---------- */
export function MotionStyles() {
  return (
    <style>{`
      @keyframes of-sheet-up { from { transform: translateY(100%) } to { transform: none } }
      @keyframes of-pop-in { from { opacity: 0; transform: translateY(16px) scale(.95) } to { opacity: 1; transform: none } }
      @keyframes of-out-down { to { transform: translateY(100%) } }
      @keyframes of-out-pop { to { opacity: 0; transform: translateY(12px) scale(.97) } }
      @keyframes of-fade { from { opacity: 0 } to { opacity: 1 } }
      @keyframes of-fade-out { to { opacity: 0 } }
      @keyframes of-next { from { opacity: 0; transform: translateX(36px) } to { opacity: 1; transform: none } }
      @keyframes of-prev { from { opacity: 0; transform: translateX(-36px) } to { opacity: 1; transform: none } }
      @keyframes of-bump { 0% { transform: scale(1) } 40% { transform: scale(1.35) } 100% { transform: scale(1) } }
      @keyframes of-rise { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
      @keyframes of-check { from { transform: scale(.4); opacity: 0 } to { transform: scale(1); opacity: 1 } }
      @keyframes of-spin { to { transform: rotate(360deg) } }
      .of-overlay { animation: of-fade .25s ease-out both }
      .of-overlay.of-out { animation: of-fade-out .2s ease-in both }
      .of-modal { animation: of-sheet-up .38s cubic-bezier(.22,1,.36,1) both }
      .of-modal.of-out { animation: of-out-down .22s ease-in both }
      @media (min-width: 640px) {
        .of-modal { animation-name: of-pop-in; animation-duration: .3s }
        .of-modal.of-out { animation: of-out-pop .2s ease-in both }
      }
      .of-next { animation: of-next .34s cubic-bezier(.22,1,.36,1) both }
      .of-prev { animation: of-prev .34s cubic-bezier(.22,1,.36,1) both }
      .of-bump { animation: of-bump .28s ease-out }
      .of-rise { animation: of-rise .42s cubic-bezier(.22,1,.36,1) both; animation-delay: var(--d, 0ms) }
      .of-check { animation: of-check .3s cubic-bezier(.34,1.56,.64,1) both }
      .of-spin { animation: of-spin .7s linear infinite }
      @media (prefers-reduced-motion: reduce) {
        .of-modal, .of-overlay, .of-next, .of-prev, .of-bump, .of-rise, .of-check { animation: none !important }
      }
    `}</style>
  );
}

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
              <span aria-hidden="true">{emojiFor(e)}</span>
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
            <span aria-hidden="true">{emojiFor(r)}</span>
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
    return (
      <div className="space-y-2">
        <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  const sections = activeMeals
    .map((meal) => {
      const list = items
        .filter((i) => i.active !== false && (i.meals || []).includes(meal))
        .map((i) => {
          const snap = snaps[extraKey(meal, i._id)];
          return { id: i._id, name: i.name, emoji: emojiFor(i), price: snap ? snap.price : i.price };
        });
      /* items already on this order that are no longer offered stay editable */
      Object.entries(snaps).forEach(([key, s]) => {
        const [m, id] = key.split(":");
        if (m === meal && !list.some((x) => x.id === id)) {
          list.push({ id, name: s.name, emoji: emojiFor({ name: s.name }), price: s.price });
        }
      });
      return { meal, list };
    })
    .filter((s) => s.list.length);

  if (!sections.length) return null;

  return (
    <div className="space-y-5">
      <MotionStyles />
      {sections.map(({ meal, list }, si) => {
        const open = isOpen(meal);
        return (
          <section key={meal} className="of-rise" style={{ "--d": `${si * 70}ms` }}>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              <span className={`flex h-6 w-6 items-center justify-center rounded-lg text-sm ${MEAL_TONE[meal].tag}`} aria-hidden="true">
                {MEAL_ICON[meal]}
              </span>
              With {MEAL_LABEL[meal]}
              {!open && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">Closed</span>}
            </p>

            <div className="space-y-2">
              {list.map((x, i) => {
                const key = extraKey(meal, x.id);
                const q = qty[key] || 0;
                const on = q > 0;
                return (
                  <div
                    key={key}
                    style={{ "--d": `${si * 70 + (i + 1) * 50}ms` }}
                    className={`of-rise flex items-center gap-3 rounded-2xl border p-2.5 transition-all duration-300 ${
                      on
                        ? "border-orange-300 bg-gradient-to-r from-orange-50 to-amber-50 shadow-md shadow-orange-500/10"
                        : "border-slate-200 bg-white shadow-sm hover:border-slate-300"
                    } ${open ? "" : "opacity-60"}`}
                  >
                    <span
                      className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl text-2xl transition-all duration-300 ${
                        on ? "scale-105 bg-white shadow-sm" : "bg-slate-50"
                      }`}
                      aria-hidden="true"
                    >
                      {x.emoji}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold leading-tight text-slate-800">{x.name}</p>
                      <p className="mt-0.5 text-xs font-semibold text-orange-600">
                        {formatINR(x.price)} <span className="font-medium text-slate-400">each</span>
                        {on && <span className="ml-1.5 font-bold text-slate-500">· {formatINR(x.price * q)}</span>}
                      </p>
                    </div>

                    {on ? (
                      <div className="flex flex-none items-center gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-orange-200">
                        <button
                          type="button"
                          onClick={() => onChange(key, -1)}
                          aria-label={`Remove ${x.name} from ${MEAL_LABEL[meal]}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-lg font-bold text-slate-600 transition hover:bg-slate-200 active:scale-90"
                        >
                          −
                        </button>
                        <span key={q} className="of-bump w-6 text-center text-base font-extrabold tabular-nums text-slate-800">
                          {q}
                        </span>
                        <button
                          type="button"
                          onClick={() => onChange(key, 1)}
                          aria-label={`Add ${x.name} to ${MEAL_LABEL[meal]}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-orange-600 text-lg font-bold text-white shadow transition active:scale-90"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onChange(key, 1)}
                        aria-label={`Add ${x.name} to ${MEAL_LABEL[meal]}`}
                        className="flex-none rounded-full border border-orange-300 bg-orange-50 px-4 py-1.5 text-sm font-bold text-orange-700 transition hover:bg-orange-100 active:scale-95"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
