import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  FaMapMarkerAlt,
  FaExternalLinkAlt,
  FaClipboardList,
  FaCoffee,
  FaSun,
  FaMoon,
  FaUsers,
  FaPrint,
  FaFilePdf,
  FaSearch,
  FaRegCalendarAlt,
} from "react-icons/fa";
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
import { OrderLocations, groupsText } from "../components/OrderLocations";

/* ---------- report helpers ---------- */
const buildCols = (showDate) => [
  ...(showDate ? [{ label: "Date", get: (o) => prettyDate(o.date) }] : []),
  { label: "Customer Name", get: (o) => o.customer?.name || "—" },
  { label: "Phone", get: (o) => o.customer?.phone || "—" },
  { label: "Address", get: (o) => o.customer?.address || "—" },
  { label: "Delivery Location", get: (o) => groupsText(o, o.customer?.location) || "—" },
  { label: "Breakfast", num: true, get: (o) => o.breakfastCount || 0 },
  { label: "Lunch", num: true, get: (o) => o.lunchCount || 0 },
  { label: "Dinner", num: true, get: (o) => o.dinnerCount || 0 },
];

const buildTotals = (showDate, s) => [
  "Total",
  ...Array(showDate ? 4 : 3).fill(""),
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

const initials = (name) =>
  String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

/* ---------- small UI ---------- */
const BTN = {
  primary: "bg-teal-700 text-white hover:bg-teal-800 shadow-sm",
  dark: "bg-slate-800 text-white hover:bg-slate-900 shadow-sm",
  light: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  glass: "bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25",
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

function Stat({ label, value, Icon, tone, iconTone }) {
  return (
    <div className={`flex items-center gap-4 rounded-2xl p-4 ring-1 ring-slate-200/70 ${tone}`}>
      <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl text-xl ${iconTone}`}>
        <Icon />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium opacity-80">{label}</p>
        <p className="text-3xl font-bold leading-tight tabular-nums">{value}</p>
      </div>
    </div>
  );
}

function LocationButton({ location }) {
  if (!hasLocation(location)) return null;
  return (
    <a
      href={mapsLink(location.lat, location.lng)}
      target="_blank"
      rel="noreferrer"
      title="Open delivery location on map"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-600 transition hover:bg-sky-100 hover:text-sky-800"
      onClick={(e) => e.stopPropagation()}
    >
      <FaMapMarkerAlt className="text-sm" />
    </a>
  );
}

function OrdersTable({ rows, showDate, emptyText }) {
  const s = sumMeals(rows);
  const th = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500";
  const td = "px-4 py-3.5 text-base text-slate-700 align-top";
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            {showDate && <th className={th}>Date</th>}
            <th className={th}>Customer</th>
            <th className={th}>Address</th>
            <th className={th}>Delivery location (per meal)</th>
            <th className={`${th} text-right`}>Breakfast</th>
            <th className={`${th} text-right`}>Lunch</th>
            <th className={`${th} text-right`}>Dinner</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={showDate ? 7 : 6} className="px-4 py-12 text-center text-base text-slate-500">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((o) => (
              <tr key={o._id} className="transition hover:bg-teal-50/40">
                {showDate && <td className={`${td} whitespace-nowrap`}>{prettyDate(o.date)}</td>}
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800">
                      {initials(o.customer?.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{o.customer?.name || "—"}</p>
                      <p className="whitespace-nowrap text-sm text-slate-500">{o.customer?.phone || "—"}</p>
                    </div>
                  </div>
                </td>
                <td className={`${td} min-w-[10rem] text-sm`}>{o.customer?.address || "—"}</td>
                <td className={td}>
                  <OrderLocations order={o} fallback={o.customer?.location} variant="compact" />
                </td>
                <td className={`${td} text-right tabular-nums`}>{o.breakfastCount || 0}</td>
                <td className={`${td} text-right tabular-nums`}>{o.lunchCount || 0}</td>
                <td className={`${td} text-right tabular-nums`}>{o.dinnerCount || 0}</td>
              </tr>
            ))
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot className="bg-teal-50">
            <tr>
              <td colSpan={showDate ? 4 : 3} className="px-4 py-3 text-base font-bold text-teal-900">
                Total
              </td>
              <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.breakfast}</td>
              <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.lunch}</td>
              <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.dinner}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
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
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <FaUsers />
            </span>
            <div>
              <h2 className="text-xl font-semibold">{selected ? selected.name : "All customers"}</h2>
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

        <div className="overflow-y-auto p-5 sm:p-6">
          {!selected ? (
            <>
              <div className="relative mb-4 sm:w-80">
                <FaSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, ID or phone"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-base focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
                />
              </div>
              {list.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-base text-slate-500">
                  No customers found.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                  {list.map((c) => (
                    <li key={c._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-teal-50 text-base font-semibold text-teal-800">
                          {(c.name || "?").charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-base font-medium text-slate-900">{c.name || "Unknown"}</p>
                          <p className="text-sm text-slate-500">
                            {c.customerId} · {c.phone || "no phone"} · {orderCount[c._id] || 0} orders
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <LocationButton location={c.location} />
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
                <div className="flex items-center gap-3">
                  <Btn variant="light" className="!py-2" onClick={() => setSelected(null)}>
                    ← All customers
                  </Btn>
                  <LocationButton location={selected.location} />
                  {hasLocation(selected.location) && (
                    <a
                      href={mapsLink(selected.location.lat, selected.location.lng)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-700 hover:underline"
                    >
                      Open in Maps <FaExternalLinkAlt className="text-xs" />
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
                    <FaPrint className="text-sm" /> Print
                  </Btn>
                  <Btn onClick={onPDF} disabled={customerOrders.length === 0}>
                    <FaFilePdf className="text-sm" /> Download PDF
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
  const [query, setQuery] = useState("");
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

  const dayOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => toDateInput(o.date) === date)
      .filter(
        (o) =>
          !q ||
          [o.customer?.name, o.customer?.phone, o.customer?.address].some((f) =>
            String(f ?? "").toLowerCase().includes(q)
          )
      )
      .sort((a, b) => String(a.customer?.name).localeCompare(String(b.customer?.name)));
  }, [orders, date, query]);
  const totals = useMemo(() => sumMeals(dayOrders), [dayOrders]);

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
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* hero header */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 p-5 text-white shadow-lg sm:p-7">
        <span className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <span className="pointer-events-none absolute -bottom-16 right-28 h-40 w-40 rounded-full bg-white/5" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-200">Staff</p>
            <h1 className="mt-0.5 text-3xl font-semibold">Staff dashboard</h1>
            <p className="mt-1 text-base text-teal-100">
              Pick a date to see that day's orders and where each meal goes.
            </p>
          </div>
          <Btn variant="glass" onClick={() => setShowCustomers(true)}>
            <FaUsers />
            Customers
            <span className="rounded-full bg-white/25 px-2 text-sm tabular-nums">{customers.length}</span>
          </Btn>
        </div>
      </header>

      {/* controls */}
      <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="staff-date" className="mb-1.5 block text-base font-medium text-slate-700">
              Select date
            </label>
            <div className="relative">
              <FaRegCalendarAlt className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
              <input
                id="staff-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-base font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
              />
            </div>
            {date && <p className="mt-1.5 text-sm text-slate-500">{longDate(date)}</p>}
          </div>
          <div className="relative w-full sm:w-64">
            <FaSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, address"
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-base focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="dark" onClick={onPrint} disabled={dayOrders.length === 0}>
            <FaPrint className="text-sm" /> Print
          </Btn>
          <Btn onClick={onPDF} disabled={dayOrders.length === 0}>
            <FaFilePdf className="text-sm" /> Download PDF
          </Btn>
        </div>
      </section>

      {/* stats */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders" value={dayOrders.length} Icon={FaClipboardList} tone="bg-teal-800 text-white" iconTone="bg-white/15 text-white" />
        <Stat label="Breakfast" value={totals.breakfast} Icon={FaCoffee} tone="bg-amber-50 text-slate-900" iconTone="bg-amber-100 text-amber-700" />
        <Stat label="Lunch" value={totals.lunch} Icon={FaSun} tone="bg-sky-50 text-slate-900" iconTone="bg-sky-100 text-sky-700" />
        <Stat label="Dinner" value={totals.dinner} Icon={FaMoon} tone="bg-indigo-50 text-slate-900" iconTone="bg-indigo-100 text-indigo-700" />
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center text-base text-slate-500">
          Loading…
        </div>
      ) : (
        <OrdersTable rows={dayOrders} showDate={false} emptyText="No orders on this date." />
      )}

      <CustomersModal
        open={showCustomers}
        onClose={() => setShowCustomers(false)}
        customers={customers}
        orders={orders}
      />
    </div>
  );
}
