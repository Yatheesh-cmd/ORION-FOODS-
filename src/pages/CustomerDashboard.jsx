import { useEffect, useState } from "react";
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

/* B / L / D count chips + special extras, shared by the table and the mobile cards */
function MealChips({ order }) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className="rounded-md bg-amber-100 px-2 py-1 text-amber-800">B {order.breakfastCount || 0}</span>
        <span className="rounded-md bg-emerald-100 px-2 py-1 text-emerald-800">L {order.lunchCount || 0}</span>
        <span className="rounded-md bg-indigo-100 px-2 py-1 text-indigo-800">D {order.dinnerCount || 0}</span>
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700 transition hover:bg-orange-100 active:scale-95 ${className}`}
    >
      <FaEye /> View
    </button>
  );
}

/* ---------- recent orders: cards on mobile, table from sm up ---------- */
function RecentOrders({ orders, loading, onView }) {
  const th = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500";
  const td = "px-4 py-3.5 text-sm text-slate-700";

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-4 sm:px-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <FaHistory className="text-orange-500" />
          Recent orders
        </h2>
        <Link to="/services" className="flex-none text-sm font-semibold text-orange-600 hover:underline">
          View all
        </Link>
      </header>

      {loading ? (
        <div className="space-y-3 p-4 sm:p-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-2xl text-orange-500">
            <FaUtensils />
          </span>
          <p className="mt-3 font-semibold text-slate-800">No orders yet</p>
          <p className="mt-1 text-sm text-slate-500">Place your first meal order to see it here.</p>
          <Link
            to="/services"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition hover:bg-orange-600"
          >
            Order now <FaArrowRight className="text-xs" />
          </Link>
        </div>
      ) : (
        <>
          {/* MOBILE: one card per order */}
          <ul className="divide-y divide-slate-100 sm:hidden">
            {orders.map((o) => (
              <li key={o._id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{o.serviceId}</p>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <FaRegCalendarAlt className="text-orange-400" />
                      {formatDate(o.date)}
                    </p>
                  </div>
                  <p className="flex-none text-lg font-extrabold tabular-nums text-slate-900">
                    {formatINR(o.totalCost)}
                  </p>
                </div>

                <MealChips order={o} />

                <ViewButton onClick={() => onView(o)} className="w-full py-2" />
              </li>
            ))}
          </ul>

          {/* TABLET / DESKTOP: table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-white">
                <tr>
                  <th className={th}>Service</th>
                  <th className={th}>Date</th>
                  <th className={th}>Meals &amp; extras</th>
                  <th className={`${th} text-right`}>Total</th>
                  <th className={`${th} text-center`}>Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o._id} className="transition hover:bg-orange-50/40">
                    <td className={`${td} whitespace-nowrap align-top font-semibold text-slate-900`}>{o.serviceId}</td>
                    <td className={`${td} whitespace-nowrap align-top`}>{formatDate(o.date)}</td>
                    <td className={`${td} align-top`}>
                      <MealChips order={o} />
                    </td>
                    <td className={`${td} whitespace-nowrap text-right align-top font-extrabold tabular-nums text-slate-900`}>
                      {formatINR(o.totalCost)}
                    </td>
                    <td className={`${td} text-center align-top`}>
                      <ViewButton onClick={() => onView(o)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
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

        <RecentOrders orders={orders.slice(0, 5)} loading={loading} onView={setSelected} />
      </div>

      <OrderDetailsModal
        order={selected}
        fallback={delivery.location}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
