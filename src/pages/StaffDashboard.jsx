import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { FaMapMarkerAlt, FaExternalLinkAlt } from "react-icons/fa";
import API from "../services/api";
import {
  buildReportHTML,
  downloadReportPDF,
  printReport,
  prettyDate,
  sumMeals,
  toDateInput,
  todayInput,
} from "../assets/utils/report";
import { hasLocation, mapsLink } from "../assets/utils/delivery";

/* ---------- report helpers ---------- */
const buildCols = (showDate) => [
  ...(showDate ? [{ label: "Date", get: (o) => prettyDate(o.date) }] : []),
  { label: "Customer Name", get: (o) => o.customer?.name || "—" },
  { label: "Phone", get: (o) => o.customer?.phone || "—" },
  { label: "Address", get: (o) => o.customer?.address || "—" },
  { label: "Breakfast", num: true, get: (o) => o.breakfastCount || 0 },
  { label: "Lunch", num: true, get: (o) => o.lunchCount || 0 },
  { label: "Dinner", num: true, get: (o) => o.dinnerCount || 0 },
];

const buildTotals = (showDate, s) => [
  "Total",
  ...Array(showDate ? 3 : 2).fill(""),
  s.breakfast,
  s.lunch,
  s.dinner,
];

const makeReport = ({ title, subtitle, rows, showDate }) =>
  buildReportHTML({
    title,
    subtitle,
    columns: buildCols(showDate),
    rows,
    totals: buildTotals(showDate, sumMeals(rows)),
  });

const longDate = (value) => {
  const v = toDateInput(value);
  if (!v) return "";
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const shiftDate = (value, days) => {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  d.setDate(d.getDate() + days);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};

const initialsOf = (name) =>
  String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

/* ---------- per-meal delivery locations ---------- */
const LOC_MEALS = [
  { key: "breakfast", count: "breakfastCount", label: "Breakfast", short: "B", emoji: "🌅" },
  { key: "lunch", count: "lunchCount", label: "Lunch", short: "L", emoji: "☀️" },
  { key: "dinner", count: "dinnerCount", label: "Dinner", short: "D", emoji: "🌙" },
];

/* One tone per delivery spot, so different spots are easy to tell apart. */
const SPOT_TONES = [
  "bg-sky-50 text-sky-800 ring-sky-200 hover:bg-sky-100",
  "bg-violet-50 text-violet-800 ring-violet-200 hover:bg-violet-100",
  "bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100",
];

const coordKey = (l) => `${Number(l.lat).toFixed(5)},${Number(l.lng).toFixed(5)}`;

/*
  Groups the meals of one order by delivery spot.
  Meals sent to the same coordinates share one group.
  Orders saved before per-meal locations existed fall back to the customer's default location.
*/
function mealLocationGroups(order) {
  const fallback = order?.customer?.location;
  const groups = [];
  const byKey = new Map();
  LOC_MEALS.forEach((m) => {
    const qty = Number(order?.[m.count] || 0);
    if (qty <= 0) return;
    let loc = order?.locations?.[m.key];
    let isDefault = false;
    if (!hasLocation(loc)) {
      loc = hasLocation(fallback) ? fallback : null;
      isDefault = Boolean(loc);
    }
    const key = loc ? coordKey(loc) : "none";
    if (!byKey.has(key)) {
      const g = { key, loc, isDefault, meals: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    byKey.get(key).meals.push({ ...m, qty });
  });
  return groups;
}

function OrderLocations({ order }) {
  const groups = mealLocationGroups(order);
  if (groups.length === 0) return <span className="text-sm text-slate-400">—</span>;

  return (
    <div className="flex flex-wrap gap-1.5">
      {groups.map((g, i) => {
        const names = g.meals.map((m) => m.label).join(" + ");
        if (!g.loc) {
          return (
            <span
              key={g.key}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-sm font-medium text-slate-500"
            >
              {names} · no location
            </span>
          );
        }
        return (
          <a
            key={g.key}
            href={mapsLink(g.loc.lat, g.loc.lng)}
            target="_blank"
            rel="noreferrer"
            title={`${names}${g.isDefault ? " (customer's default location)" : ""} – open in Maps`}
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold ring-1 ring-inset transition ${
              SPOT_TONES[i % SPOT_TONES.length]
            }`}
          >
            <FaMapMarkerAlt className="flex-none text-xs" />
            <span className="whitespace-nowrap">{names}</span>
            {g.isDefault && <span className="text-xs font-medium opacity-70">(default)</span>}
          </a>
        );
      })}
    </div>
  );
}

/* ---------- small UI ---------- */
const BTN = {
  primary: "bg-teal-700 text-white shadow-sm hover:bg-teal-800",
  dark: "bg-slate-800 text-white shadow-sm hover:bg-slate-900",
  light: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  glass: "bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25",
};

function Btn({ variant = "primary", className = "", ...rest }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-base font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${BTN[variant]} ${className}`}
      {...rest}
    />
  );
}

function Stat({ label, value, icon, tone = "bg-white border border-slate-200", text = "text-slate-900", sub = "text-slate-500" }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl p-4 shadow-sm ${tone}`}>
      <div className="flex items-center justify-between gap-2">
        <p className={`text-base font-medium ${sub}`}>{label}</p>
        {icon && (
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-white/70 text-lg shadow-sm ring-1 ring-black/5">
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 text-3xl font-bold tabular-nums ${text}`}>{value}</p>
    </div>
  );
}

function MealChip({ short, value, tone }) {
  return (
    <span
      className={`inline-flex min-w-[3.25rem] items-center justify-center gap-1 rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${
        value > 0 ? tone : "bg-slate-100 text-slate-400"
      }`}
    >
      <span className="opacity-70">{short}</span>
      {value}
    </span>
  );
}

function CustomerLocationButton({ location }) {
  if (!hasLocation(location)) return null;
  return (
    <a
      href={mapsLink(location.lat, location.lng)}
      target="_blank"
      rel="noreferrer"
      title="Open customer's default location on map"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-600 transition hover:bg-sky-100 hover:text-sky-800"
      onClick={(e) => e.stopPropagation()}
    >
      <FaMapMarkerAlt className="text-sm" />
    </a>
  );
}

function OrdersTable({ rows, showDate, emptyText }) {
  const s = sumMeals(rows);
  const th = "px-4 py-3 text-left text-sm font-semibold text-slate-500";
  const td = "px-4 py-3.5 text-base text-slate-700";

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-2xl">
          🍽️
        </span>
        <p className="text-base font-medium text-slate-600">{emptyText}</p>
      </div>
    );
  }

  return (
    <>
      {/* desktop / tablet: table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              {showDate && <th className={th}>Date</th>}
              <th className={th}>Customer</th>
              <th className={th}>Phone</th>
              <th className={th}>Address</th>
              <th className={th}>Delivery locations</th>
              <th className={`${th} text-right`}>Breakfast</th>
              <th className={`${th} text-right`}>Lunch</th>
              <th className={`${th} text-right`}>Dinner</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((o) => (
              <tr key={o._id} className="align-top transition hover:bg-teal-50/40">
                {showDate && <td className={`${td} whitespace-nowrap`}>{prettyDate(o.date)}</td>}
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800">
                      {initialsOf(o.customer?.name)}
                    </span>
                    <span className="font-medium text-slate-900">{o.customer?.name || "—"}</span>
                  </div>
                </td>
                <td className={`${td} whitespace-nowrap`}>{o.customer?.phone || "—"}</td>
                <td className={`${td} max-w-[14rem]`}>{o.customer?.address || "—"}</td>
                <td className={td}>
                  <OrderLocations order={o} />
                </td>
                <td className={`${td} text-right tabular-nums`}>{o.breakfastCount || 0}</td>
                <td className={`${td} text-right tabular-nums`}>{o.lunchCount || 0}</td>
                <td className={`${td} text-right tabular-nums`}>{o.dinnerCount || 0}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-teal-50">
            <tr>
              <td colSpan={showDate ? 5 : 4} className="px-4 py-3 text-base font-bold text-teal-900">
                Total
              </td>
              <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.breakfast}</td>
              <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.lunch}</td>
              <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.dinner}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* mobile: cards */}
      <ul className="space-y-3 md:hidden">
        {rows.map((o) => (
          <li key={o._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-teal-50 text-base font-semibold text-teal-800">
                {initialsOf(o.customer?.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold text-slate-900">{o.customer?.name || "—"}</p>
                {o.customer?.phone ? (
                  <a href={`tel:${o.customer.phone}`} className="text-sm font-medium text-teal-700">
                    {o.customer.phone}
                  </a>
                ) : (
                  <p className="text-sm text-slate-400">No phone</p>
                )}
              </div>
              {showDate && (
                <span className="flex-none rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {prettyDate(o.date)}
                </span>
              )}
            </div>

            {o.customer?.address && <p className="mt-3 text-sm text-slate-600">{o.customer.address}</p>}

            <div className="mt-3 flex flex-wrap gap-1.5">
              <MealChip short="B" value={o.breakfastCount || 0} tone="bg-amber-100 text-amber-900" />
              <MealChip short="L" value={o.lunchCount || 0} tone="bg-sky-100 text-sky-900" />
              <MealChip short="D" value={o.dinnerCount || 0} tone="bg-indigo-100 text-indigo-900" />
            </div>

            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-1.5 text-xs font-semibold text-slate-500">Delivery locations</p>
              <OrderLocations order={o} />
            </div>
          </li>
        ))}

        <li className="flex items-center justify-between rounded-2xl bg-teal-50 px-4 py-3 text-teal-900">
          <span className="text-base font-bold">Total</span>
          <span className="text-base font-bold tabular-nums">
            B {s.breakfast} · L {s.lunch} · D {s.dinner}
          </span>
        </li>
      </ul>
    </>
  );
}

/* ---------- Customers modal ---------- */
function CustomersModal({ open, onClose, customers, orders }) {
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState("desc");

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setSearch("");
      setSortDir("desc");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const orderCount = useMemo(() => {
    const m = {};
    orders.forEach((o) => {
      const id = o.customer?._id;
      if (id) m[id] = (m[id] || 0) + 1;
    });
    return m;
  }, [orders]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) => !q || [c.name, c.customerId, c.phone].some((f) => String(f ?? "").toLowerCase().includes(q))
    );
  }, [customers, search]);

  const customerOrders = useMemo(() => {
    if (!selected) return [];
    const rows = orders.filter((o) => o.customer?._id === selected._id);
    rows.sort((a, b) => {
      const diff = toDateInput(a.date).localeCompare(toDateInput(b.date));
      return sortDir === "asc" ? diff : -diff;
    });
    return rows;
  }, [orders, selected, sortDir]);

  if (!open) return null;

  const reportTitle = selected ? `Orders – ${selected.name}` : "";
  const reportSub = selected ? `${selected.customerId} · ${customerOrders.length} orders` : "";
  const html = () => makeReport({ title: reportTitle, subtitle: reportSub, rows: customerOrders, showDate: true });

  const onPrint = () => printReport(html(), reportTitle);

  const onPDF = async () => {
    if (!selected) return;
    try {
      await downloadReportPDF(html(), `${selected.name.replace(/\s+/g, "_")}_orders.pdf`);
    } catch (err) {
      console.error("PDF error:", err);
      toast.error(err?.message || "Couldn't create the PDF");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-5xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between gap-4 bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 px-6 py-5 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-white/15 text-base font-semibold ring-1 ring-white/25">
              {selected ? initialsOf(selected.name) : "👥"}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold">{selected ? selected.name : "All customers"}</h2>
              <p className="text-base text-teal-100">
                {selected
                  ? `${selected.customerId} · ${customerOrders.length} orders`
                  : `${customers.length} customers`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl px-3 py-1.5 text-2xl leading-none text-teal-100 hover:bg-white/15 hover:text-white"
          >
            ×
          </button>
        </header>

        <div className="overflow-y-auto bg-slate-50/60 p-5 sm:p-6">
          {!selected ? (
            <>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, ID or phone"
                className="mb-4 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15 sm:w-80"
              />
              {list.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-base text-slate-500">
                  No customers found.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  {list.map((c) => (
                    <li key={c._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-teal-50/40">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-teal-50 text-base font-semibold text-teal-800">
                          {initialsOf(c.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-base font-medium text-slate-900">{c.name || "Unknown"}</p>
                          <p className="text-sm text-slate-500">
                            {c.customerId} · {c.phone || "no phone"} · {orderCount[c._id] || 0} orders
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <CustomerLocationButton location={c.location} />
                        <Btn variant="primary" className="!py-1.5 text-sm" onClick={() => setSelected(c)}>
                          View orders
                        </Btn>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Btn variant="light" className="!py-2" onClick={() => setSelected(null)}>
                    ← All customers
                  </Btn>
                  <CustomerLocationButton location={selected.location} />
                  {hasLocation(selected.location) && (
                    <a
                      href={mapsLink(selected.location.lat, selected.location.lng)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-700 hover:underline"
                    >
                      Default location in Maps <FaExternalLinkAlt className="text-xs" />
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sortDir}
                    onChange={(e) => setSortDir(e.target.value)}
                    aria-label="Sort by date"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
                  >
                    <option value="desc">Date: newest first</option>
                    <option value="asc">Date: oldest first</option>
                  </select>
                  <Btn variant="dark" onClick={onPrint} disabled={customerOrders.length === 0}>
                    Print
                  </Btn>
                  <Btn onClick={onPDF} disabled={customerOrders.length === 0}>
                    Download PDF
                  </Btn>
                </div>
              </div>
              <OrdersTable rows={customerOrders} showDate emptyText="This customer has no orders yet." />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */
export default function StaffDashboard() {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayInput());
  const [showCustomers, setShowCustomers] = useState(false);

  useEffect(() => {
    (async () => {
      const [o, c] = await Promise.allSettled([API.get("/orders"), API.get("/customers")]);
      const orderList = o.status === "fulfilled" && Array.isArray(o.value.data) ? o.value.data : [];
      const customerList = c.status === "fulfilled" && Array.isArray(c.value.data) ? c.value.data : [];
      if (o.status === "rejected") toast.error("Couldn't load orders");

      const map = new Map();
      orderList.forEach((x) => x.customer?._id && map.set(x.customer._id, x.customer));
      customerList.forEach((x) => map.set(x._id, { ...map.get(x._id), ...x }));

      setCustomers([...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name))));
      setOrders(orderList.map((x) => ({ ...x, customer: map.get(x.customer?._id) || x.customer })));
      setLoading(false);
    })();
  }, []);

  const dayOrders = useMemo(
    () =>
      orders
        .filter((o) => toDateInput(o.date) === date)
        .sort((a, b) => String(a.customer?.name).localeCompare(String(b.customer?.name))),
    [orders, date]
  );
  const totals = useMemo(() => sumMeals(dayOrders), [dayOrders]);
  const totalMeals = totals.breakfast + totals.lunch + totals.dinner;
  const isToday = date === todayInput();

  const dayHtml = () =>
    makeReport({
      title: `Orders – ${longDate(date)}`,
      subtitle: `${dayOrders.length} orders`,
      rows: dayOrders,
      showDate: false,
    });

  const onPrint = () => printReport(dayHtml(), `Orders ${date}`);

  const onPDF = async () => {
    try {
      await downloadReportPDF(dayHtml(), `orders_${date}.pdf`);
    } catch (err) {
      console.error("PDF error:", err);
      toast.error(err?.message || "Couldn't create the PDF");
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
      <div className="mx-auto max-w-6xl space-y-5 p-4 sm:space-y-6 sm:p-6">
        {/* hero */}
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 p-5 text-white shadow-lg shadow-teal-900/10 sm:p-7">
          <span className="pointer-events-none absolute -right-10 -top-14 h-48 w-48 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute -bottom-16 right-28 h-36 w-36 rounded-full bg-white/5" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl font-semibold tracking-tight">Staff dashboard</h1>
              <p className="mt-1 max-w-lg text-base text-teal-100">
                Pick a date to see that day's orders and where each meal goes, or browse every customer.
              </p>
            </div>
            <Btn variant="glass" onClick={() => setShowCustomers(true)}>
              <span aria-hidden="true">👥</span>
              Customers
              <span className="rounded-full bg-white/25 px-2 text-sm tabular-nums">{customers.length}</span>
            </Btn>
          </div>
        </header>

        {/* date + actions */}
        <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div>
            <label htmlFor="staff-date" className="mb-1.5 block text-base font-medium text-slate-700">
              Select date
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDate((d) => shiftDate(d, -1))}
                aria-label="Previous day"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-slate-300 bg-white text-xl text-slate-600 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                ‹
              </button>
              <input
                id="staff-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
              />
              <button
                type="button"
                onClick={() => setDate((d) => shiftDate(d, 1))}
                aria-label="Next day"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-slate-300 bg-white text-xl text-slate-600 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                ›
              </button>
              {!isToday && (
                <button
                  type="button"
                  onClick={() => setDate(todayInput())}
                  className="rounded-xl bg-teal-50 px-3.5 py-2.5 text-base font-medium text-teal-800 ring-1 ring-teal-100 transition hover:bg-teal-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  Today
                </button>
              )}
            </div>
            {date && <p className="mt-1.5 text-sm text-slate-500">{longDate(date)}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn variant="dark" onClick={onPrint} disabled={dayOrders.length === 0}>
              Print
            </Btn>
            <Btn onClick={onPDF} disabled={dayOrders.length === 0}>
              Download PDF
            </Btn>
          </div>
        </section>

        {/* stats */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Orders"
            value={dayOrders.length}
            icon="🧾"
            tone="bg-gradient-to-br from-teal-700 to-teal-900"
            text="text-white"
            sub="text-teal-100"
          />
          <Stat label="Breakfast" value={totals.breakfast} icon="🌅" tone="bg-amber-50 border border-amber-100" />
          <Stat label="Lunch" value={totals.lunch} icon="☀️" tone="bg-sky-50 border border-sky-100" />
          <Stat label="Dinner" value={totals.dinner} icon="🌙" tone="bg-indigo-50 border border-indigo-100" />
        </section>

        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Orders for the day</h2>
          <p className="text-sm text-slate-500">
            {totalMeals} {totalMeals === 1 ? "meal" : "meals"} to deliver
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        ) : (
          <OrdersTable rows={dayOrders} showDate={false} emptyText="No orders on this date." />
        )}
      </div>

      <CustomersModal
        open={showCustomers}
        onClose={() => setShowCustomers(false)}
        customers={customers}
        orders={orders}
      />
    </div>
  );
}
