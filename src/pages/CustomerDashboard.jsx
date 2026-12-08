import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  FaUtensils,
  FaHistory,
  FaArrowRight,
  FaEye,
  FaTimes,
  FaRegCalendarAlt,
  FaCoffee,
  FaSun,
  FaMoon,
  FaMapMarkerAlt,
  FaFileInvoice,
  FaTag,
  FaDrumstickBite,
  FaChevronRight,
  FaShoppingBag,
} from "react-icons/fa";
import API from "../services/api";
import { PRICE, formatINR, normalCost } from "../assets/utils/pricing";
import { enableOneSignalForUser } from "../services/oneSignal";
import { useCustomerDelivery } from "../components/DeliveryLocation";
import { OrderLocations } from "../components/OrderLocations";
import { OrderExtras, MEAL_ORDER } from "../components/Extras";

const formatDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const longDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

const dayParts = (value) => {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return { day: "—", month: "", year: "" };
  return {
    day: d.toLocaleDateString("en-IN", { day: "2-digit" }),
    month: d.toLocaleDateString("en-IN", { month: "short" }),
    year: d.getFullYear(),
  };
};

const mealsIn = (o) =>
  Number(o.breakfastCount || 0) + Number(o.lunchCount || 0) + Number(o.dinnerCount || 0);

const MEAL_ROWS = [
  { key: "breakfast", count: "breakfastCount", label: "Breakfast", Icon: FaCoffee, tone: "bg-amber-100 text-amber-700" },
  { key: "lunch", count: "lunchCount", label: "Lunch", Icon: FaSun, tone: "bg-emerald-100 text-emerald-700" },
  { key: "dinner", count: "dinnerCount", label: "Dinner", Icon: FaMoon, tone: "bg-indigo-100 text-indigo-700" },
];

const MEAL_NAME = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

/* ---------- order details modal ---------- */
function OrderDetailsModal({ order, fallback, onClose }) {
  useEffect(() => {
    if (!order) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [order, onClose]);

  if (!order) return null;

  const b = Number(order.breakfastCount || 0);
  const l = Number(order.lunchCount || 0);
  const d = Number(order.dinnerCount || 0);
  const rows = MEAL_ROWS.filter((m) => Number(order[m.count] || 0) > 0);
  const totalMeals = b + l + d;
  const total = Number(order.totalCost || 0);

  const extras = MEAL_ORDER.flatMap((meal) => (order.extras || []).filter((e) => e.meal === meal));
  const extrasCost = extras.reduce((t, e) => t + Number(e.price || 0) * Number(e.qty || 0), 0);
  const mealsCost = total - extrasCost;
  const saving = Math.max(0, normalCost(b, l, d) - mealsCost);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.serviceId}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
      >
        {/* header */}
        <header className="relative flex-none overflow-hidden bg-gradient-to-br from-orange-500 to-orange-600 px-5 py-5 text-white">
          <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/15" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-white/20 text-lg ring-1 ring-white/30">
                <FaFileInvoice />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-orange-100">Order details</p>
                <h2 className="truncate text-xl font-bold leading-tight">{order.serviceId}</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/20 transition hover:bg-white/30"
            >
              <FaTimes />
            </button>
          </div>
          <p className="relative mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium ring-1 ring-white/20">
            <FaRegCalendarAlt />
            {longDate(order.date) || formatDate(order.date)}
          </p>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* meals */}
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Meals</h3>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200">
              {rows.map(({ key, count, label, Icon, tone }) => {
                const qty = Number(order[count]);
                return (
                  <li key={key} className="flex items-center gap-2.5 px-3 py-3 sm:gap-3 sm:px-4">
                    <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${tone}`}>
                      <Icon />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{label}</p>
                      <p className="text-xs text-slate-500">{formatINR(PRICE[key])} each</p>
                    </div>
                    <span className="flex-none rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-bold tabular-nums text-slate-700">
                      × {qty}
                    </span>
                    <span className="w-16 flex-none text-right text-sm font-semibold tabular-nums text-slate-800">
                      {formatINR(PRICE[key] * qty)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* special extras */}
          {extras.length > 0 && (
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <FaDrumstickBite className="text-orange-500" /> Special extras
              </h3>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-orange-200 bg-orange-50/40">
                {extras.map((e) => (
                  <li key={`${e.meal}${e.itemId}`} className="flex items-center gap-2.5 px-3 py-3 sm:gap-3 sm:px-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{e.name}</p>
                      <p className="text-xs text-slate-500">
                        with {MEAL_NAME[e.meal]} · {formatINR(e.price)} each
                      </p>
                    </div>
                    <span className="flex-none rounded-lg bg-white px-2.5 py-1 text-sm font-bold tabular-nums text-slate-700 ring-1 ring-orange-200">
                      × {e.qty}
                    </span>
                    <span className="w-16 flex-none text-right text-sm font-semibold tabular-nums text-slate-800">
                      {formatINR(Number(e.price) * Number(e.qty))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* bill */}
          <section className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>Total meals</span>
              <span className="font-semibold tabular-nums text-slate-800">{totalMeals}</span>
            </div>
            {saving > 0 && (
              <div className="mt-2 flex items-center justify-between text-sm font-semibold text-emerald-700">
                <span className="inline-flex items-center gap-2">
                  <FaTag className="text-xs" /> Combo price applied
                </span>
                <span className="tabular-nums">− {formatINR(saving)}</span>
              </div>
            )}
            {extrasCost > 0 && (
              <div className="mt-2 flex items-center justify-between text-sm text-slate-600">
                <span>Special extras</span>
                <span className="font-semibold tabular-nums text-slate-800">+ {formatINR(extrasCost)}</span>
              </div>
            )}
            <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="text-sm font-bold text-slate-900">Amount charged</span>
              <span className="text-2xl font-extrabold tabular-nums text-orange-600">{formatINR(total)}</span>
            </div>
          </section>

          {/* delivery */}
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <FaMapMarkerAlt className="text-sky-500" /> Delivery location
            </h3>
            <OrderLocations order={order} fallback={fallback} variant="card" />
          </section>
        </div>

        <footer className="flex-none border-t border-slate-100 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}

/* meal chips with icons + special extras */
function MealChips({ order }) {
  const items = MEAL_ROWS.filter((m) => Number(order[m.count] || 0) > 0);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {items.length === 0 ? (
          <span className="text-xs text-slate-400">No meals</span>
        ) : (
          items.map(({ key, count, label, Icon, tone }) => (
            <span
              key={key}
              title={label}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}
            >
              <Icon className="text-[11px]" />
              {label} <span className="tabular-nums">× {order[count]}</span>
            </span>
          ))
        )}
      </div>
      <OrderExtras order={order} empty={null} />
    </div>
  );
}

function ViewButton({ onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group/btn inline-flex items-center justify-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-md shadow-slate-900/15 transition hover:bg-orange-600 hover:shadow-orange-500/30 active:scale-95 ${className}`}
    >
      <FaEye /> View details
      <FaChevronRight className="text-[9px] transition group-hover/btn:translate-x-0.5" />
    </button>
  );
}

function DateBadge({ value, highlight }) {
  const { day, month, year } = dayParts(value);
  return (
    <div
      className={`flex h-16 w-14 flex-none flex-col items-center justify-center rounded-2xl text-center sm:h-[72px] sm:w-16 ${
        highlight
          ? "bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-lg shadow-orange-500/30"
          : "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
      }`}
    >
      <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">{month}</span>
      <span className="text-2xl font-extrabold leading-none tabular-nums">{day}</span>
      <span className="mt-0.5 text-[10px] font-semibold opacity-70">{year}</span>
    </div>
  );
}

function StatTile({ label, value, tone }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-0.5 truncate text-lg font-extrabold tabular-nums sm:text-xl ${tone}`}>{value}</p>
    </div>
  );
}

/* ---------- recent orders: modern card list ---------- */
function RecentOrders({ orders, loading, onView, stats }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-orange-50 text-orange-500 ring-1 ring-orange-100">
            <FaHistory />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold leading-tight text-slate-900">Recent orders</h2>
            <p className="text-xs text-slate-500">Your latest meal orders</p>
          </div>
        </div>
        <Link
          to="/services"
          className="inline-flex flex-none items-center gap-1.5 rounded-full bg-orange-50 px-3.5 py-1.5 text-xs font-bold text-orange-700 transition hover:bg-orange-100"
        >
          View all <FaArrowRight className="text-[10px]" />
        </Link>
      </header>

      {!loading && stats.orders > 0 && (
        <div className="grid grid-cols-3 gap-2.5 px-4 pb-4 sm:gap-3 sm:px-6">
          <StatTile label="Orders" value={stats.orders} tone="text-slate-900" />
          <StatTile label="Meals" value={stats.meals} tone="text-emerald-600" />
          <StatTile label="Spent" value={formatINR(stats.spent)} tone="text-orange-600" />
        </div>
      )}

      <div className="border-t border-slate-100 bg-slate-50/70 p-3 sm:p-5">
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-orange-100 to-orange-50 text-2xl text-orange-500 ring-1 ring-orange-100">
              <FaShoppingBag />
            </span>
            <p className="mt-4 text-base font-bold text-slate-800">No orders yet</p>
            <p className="mt-1 text-sm text-slate-500">Place your first meal order to see it here.</p>
            <Link
              to="/services"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-orange-500 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/30 transition hover:bg-orange-600"
            >
              Order now <FaArrowRight className="text-xs" />
            </Link>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {orders.map((o, i) => (
              <li
                key={o._id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-xl hover:shadow-orange-500/10"
              >
                {i === 0 && (
                  <span className="absolute right-0 top-0 rounded-bl-xl bg-emerald-500 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    Latest
                  </span>
                )}

                <div className="flex gap-3 sm:gap-4">
                  <DateBadge value={o.date} highlight={i === 0} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate pr-12 text-sm font-extrabold text-slate-900">{o.serviceId}</p>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <FaRegCalendarAlt className="text-orange-400" />
                      {mealsIn(o)} {mealsIn(o) === 1 ? "meal" : "meals"} · {formatDate(o.date)}
                    </p>
                    <p className="mt-1 text-xl font-extrabold tabular-nums text-orange-600">
                      {formatINR(o.totalCost)}
                    </p>
                  </div>
                </div>

                <div className="mt-3">
                  <MealChips order={o} />
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-3">
                  <span className="text-[11px] font-medium text-slate-400">Bill &amp; delivery inside</span>
                  <ViewButton onClick={() => onView(o)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default function CustomerDashboard() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const delivery = useCustomerDelivery(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await API.get("/orders/my");
        setOrders(Array.isArray(data) ? data : []);
      } catch (err) {
        toast.error(err?.response?.data?.message || "Couldn't load your orders");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Link this device to the logged-in customer for push notifications
  useEffect(() => {
    (async () => {
      try {
        const { data } = await API.get("/push/me");
        if (data?.externalId) await enableOneSignalForUser(data.externalId);
      } catch {
        // push is optional: never block the dashboard
      }
    })();
  }, []);

  const recent = useMemo(() => orders.slice(0, 5), [orders]);

  const stats = useMemo(
    () => ({
      orders: recent.length,
      meals: recent.reduce((t, o) => t + mealsIn(o), 0),
      spent: recent.reduce((t, o) => t + Number(o.totalCost || 0), 0),
    }),
    [recent]
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
      <div className="mx-auto max-w-5xl space-y-5 px-3 py-5 sm:space-y-8 sm:px-6 sm:py-10">
        <Link
          to="/services"
          className="group relative flex items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 to-orange-600 p-5 shadow-xl shadow-orange-500/25 transition hover:-translate-y-0.5 hover:shadow-2xl sm:gap-5 sm:p-8"
        >
          <span className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/15" />
          <span className="pointer-events-none absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/10" />
          <span className="relative flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-white text-2xl text-orange-600 shadow-lg sm:h-16 sm:w-16 sm:text-3xl">
            <FaUtensils />
          </span>
          <div className="relative min-w-0 flex-1">
            <h1 className="text-xl font-extrabold text-white sm:text-3xl">Orders / Services</h1>
            <p className="mt-1 text-sm font-medium text-orange-50 sm:text-base">
              Place meal orders, edit them in time and set your 10-day auto order.
            </p>
          </div>
          <FaArrowRight className="relative flex-none text-xl text-white transition group-hover:translate-x-1" />
        </Link>

        <RecentOrders orders={recent} loading={loading} onView={setSelected} stats={stats} />
      </div>

      <OrderDetailsModal
        order={selected}
        fallback={delivery.location}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
