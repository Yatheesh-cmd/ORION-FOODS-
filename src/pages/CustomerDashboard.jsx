import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  MdRestaurant,
  MdHistory,
  MdArrowForward,
  MdLocationOn,
  MdOpenInNew,
  MdClose,
  MdFreeBreakfast,
  MdLunchDining,
  MdDinnerDining,
  MdCallSplit,
  MdCheckCircle,
  MdWrongLocation,
} from "react-icons/md";
import API from "../services/api";
import { formatINR } from "../assets/utils/pricing";
import { hasLocation, mapsLink } from "../assets/utils/delivery";
import { enableOneSignalForUser } from "../services/oneSignal";

const formatDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

/* ------------------------------------------------------------------ */
/*  Per-meal delivery locations                                        */
/* ------------------------------------------------------------------ */

const LOC_MEALS = [
  { key: "breakfast", count: "breakfastCount", label: "Breakfast", Icon: MdFreeBreakfast, tile: "bg-amber-50 text-amber-600" },
  { key: "lunch", count: "lunchCount", label: "Lunch", Icon: MdLunchDining, tile: "bg-emerald-50 text-emerald-600" },
  { key: "dinner", count: "dinnerCount", label: "Dinner", Icon: MdDinnerDining, tile: "bg-indigo-50 text-indigo-600" },
];

const coordKey = (l) => `${Number(l.lat).toFixed(5)},${Number(l.lng).toFixed(5)}`;

/* Groups the meals of one order by delivery spot (same coordinates = same group). */
function mealLocationGroups(order) {
  const groups = [];
  const byKey = new Map();
  LOC_MEALS.forEach((m) => {
    const qty = Number(order?.[m.count] || 0);
    if (qty <= 0) return;
    const loc = order?.locations?.[m.key];
    const located = hasLocation(loc);
    const key = located ? coordKey(loc) : "none";
    if (!byKey.has(key)) {
      const g = { key, loc: located ? loc : null, meals: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    byKey.get(key).meals.push({ ...m, qty });
  });
  return groups;
}

function OrderLocationsModal({ order, onClose }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!order) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, [order]);

  if (!order) return null;

  const groups = mealLocationGroups(order);
  const located = groups.filter((g) => g.loc).length;
  const different = located > 1;
  const totalMeals =
    Number(order.breakfastCount || 0) + Number(order.lunchCount || 0) + Number(order.dinnerCount || 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="loc-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl outline-none sm:max-w-lg sm:rounded-2xl"
      >
        {/* header */}
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id="loc-modal-title" className="text-lg font-semibold text-slate-900">
              Delivery locations
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Where each meal of this order is delivered</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex h-9 w-9 flex-none items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <MdClose className="text-xl" />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto px-5 py-5">
          {/* order summary */}
          <dl className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50">
            {[
              ["Service", order.serviceId || "—"],
              ["Date", formatDate(order.date)],
              ["Meals", totalMeals],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 px-3 py-2.5">
                <dt className="text-xs font-medium text-slate-500">{label}</dt>
                <dd className="mt-0.5 truncate text-sm font-semibold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>

          {/* status line */}
          <div
            className={`flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm font-medium ${
              located === 0
                ? "bg-slate-100 text-slate-600"
                : different
                ? "bg-amber-50 text-amber-900"
                : "bg-emerald-50 text-emerald-900"
            }`}
          >
            {located === 0 ? (
              <MdWrongLocation className="flex-none text-xl" />
            ) : different ? (
              <MdCallSplit className="flex-none text-xl" />
            ) : (
              <MdCheckCircle className="flex-none text-xl" />
            )}
            {located === 0
              ? "No delivery location is saved for this order."
              : different
              ? `Your meals are delivered to ${located} different locations.`
              : "All meals are delivered to the same location."}
          </div>

          {/* spots */}
          <ol className="space-y-4">
            {groups.map((g, i) => {
              const label = g.loc ? g.loc.address || g.loc.label || g.loc.landmark || "" : "";
              return (
                <li key={g.key} className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <MdLocationOn className={`text-lg ${g.loc ? "text-orange-500" : "text-slate-400"}`} />
                      {different ? `Delivery spot ${i + 1}` : "Delivery location"}
                    </p>
                    <span className="text-xs font-medium text-slate-500">
                      {g.meals.length} {g.meals.length === 1 ? "meal type" : "meal types"}
                    </span>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {g.meals.map((m) => (
                      <li key={m.key} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${m.tile}`}>
                            <m.Icon className="text-xl" />
                          </span>
                          <span className="text-sm font-medium text-slate-900">{m.label}</span>
                        </div>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-sm font-semibold tabular-nums text-slate-700">
                          × {m.qty}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="border-t border-slate-200 px-4 py-3">
                    {g.loc ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          {label && <p className="text-sm font-medium text-slate-800">{label}</p>}
                          <p className="text-xs tabular-nums text-slate-500">
                            {Number(g.loc.lat).toFixed(5)}, {Number(g.loc.lng).toFixed(5)}
                          </p>
                        </div>
                        <a
                          href={mapsLink(g.loc.lat, g.loc.lng)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                        >
                          View on map
                          <MdOpenInNew className="text-base" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">No location saved for these meals.</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <footer className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
          >
            Done
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}

function LocationCell({ order, onView }) {
  const groups = mealLocationGroups(order).filter((g) => g.loc);
  if (groups.length === 0) return <span className="text-xs font-medium text-slate-400">Not set</span>;
  const multi = groups.length > 1;
  return (
    <button
      type="button"
      onClick={() => onView(order)}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
        multi
          ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {multi ? <MdCallSplit className="text-base" /> : <MdLocationOn className="text-base text-orange-500" />}
      {multi ? `${groups.length} locations` : "View"}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Recent orders table                                                */
/* ------------------------------------------------------------------ */

const TH = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 sm:px-6";
const TD = "px-4 py-4 text-sm text-slate-700 sm:px-6";

function RecentOrders({ orders, loading, onViewLocations }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <MdHistory className="text-xl text-orange-500" />
          Recent orders
        </h2>
        <Link to="/services" className="text-sm font-semibold text-orange-600 hover:underline">
          View all
        </Link>
      </header>

      {loading ? (
        <div className="space-y-3 p-5 sm:p-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-3xl text-orange-500">
            <MdRestaurant />
          </span>
          <p className="mt-3 font-semibold text-slate-800">No orders yet</p>
          <p className="mt-1 text-sm text-slate-500">Place your first meal order to see it here.</p>
          <Link
            to="/services"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition hover:bg-orange-600"
          >
            Order now <MdArrowForward className="text-base" />
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-[640px] w-full divide-y divide-slate-100">
            <thead className="bg-white">
              <tr>
                <th className={TH}>Service</th>
                <th className={TH}>Date</th>
                <th className={TH}>Meals</th>
                <th className={TH}>Location</th>
                <th className={`${TH} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => (
                <tr key={o._id} className="transition hover:bg-orange-50/40">
                  <td className={`${TD} font-semibold text-slate-900`}>{o.serviceId}</td>
                  <td className={`${TD} whitespace-nowrap text-slate-500`}>{formatDate(o.date)}</td>
                  <td className={TD}>
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-amber-800">B {o.breakfastCount || 0}</span>
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-emerald-800">L {o.lunchCount || 0}</span>
                      <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-indigo-800">D {o.dinnerCount || 0}</span>
                    </div>
                  </td>
                  <td className={TD}>
                    <LocationCell order={o} onView={onViewLocations} />
                  </td>
                  <td className={`${TD} text-right text-base font-extrabold tabular-nums text-slate-900`}>
                    {formatINR(o.totalCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function CustomerDashboard() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locOrder, setLocOrder] = useState(null);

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
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10">
        <Link
          to="/services"
          className="group relative flex items-center gap-5 overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 to-orange-600 p-6 shadow-xl shadow-orange-500/25 transition hover:-translate-y-0.5 hover:shadow-2xl sm:p-8"
        >
          <span className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/15" />
          <span className="pointer-events-none absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/10" />
          <span className="relative flex h-16 w-16 flex-none items-center justify-center rounded-2xl bg-white text-4xl text-orange-600 shadow-lg">
            <MdRestaurant />
          </span>
          <div className="relative min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold text-white sm:text-3xl">Orders / Services</h1>
            <p className="mt-1 text-sm font-medium text-orange-50 sm:text-base">
              Place meal orders, edit them in time and set your 10-day auto order.
            </p>
          </div>
          <MdArrowForward className="relative flex-none text-2xl text-white transition group-hover:translate-x-1" />
        </Link>

        <RecentOrders orders={orders.slice(0, 5)} loading={loading} onViewLocations={setLocOrder} />
      </div>

      <OrderLocationsModal order={locOrder} onClose={() => setLocOrder(null)} />
    </div>
  );
}
