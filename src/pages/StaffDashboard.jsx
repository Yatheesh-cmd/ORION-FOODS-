import { useCallback, useEffect, useMemo, useState } from "react";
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
  FaPhoneAlt,
  FaTruck,
  FaSyncAlt,
  FaChevronLeft,
  FaChevronRight,
  FaArrowLeft,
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
import { OrderExtras, ExtrasSummary, extrasText } from "../components/Extras";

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
  { label: "Extras", get: (o) => extrasText(o) || "—" },
];

const buildTotals = (showDate, s) => [
  "Total",
  ...Array(showDate ? 4 : 3).fill(""),
  s.breakfast,
  s.lunch,
  s.dinner,
  "",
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

const MEALS = [
  { key: "breakfast", count: "breakfastCount", label: "Breakfast", Icon: FaCoffee, on: "bg-amber-50 text-amber-800 ring-amber-200" },
  { key: "lunch", count: "lunchCount", label: "Lunch", Icon: FaSun, on: "bg-sky-50 text-sky-800 ring-sky-200" },
  { key: "dinner", count: "dinnerCount", label: "Dinner", Icon: FaMoon, on: "bg-indigo-50 text-indigo-800 ring-indigo-200" },
];

const TABS = [
  {
    id: "orders",
    label: "Orders",
    Icon: FaClipboardList,
    text: "Pick a date to see that day's orders and where each meal goes.",
  },
  {
    id: "customers",
    label: "Customers",
    Icon: FaUsers,
    text: "Find a customer and see all their orders.",
  },
];

const SIDEBAR_KEY = "staffSidebarCollapsed";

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
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 sm:text-base ${BTN[variant]} ${className}`}
      {...rest}
    />
  );
}

/* compact tile on mobile, wide card from sm up */
function Stat({ label, value, Icon, tone, iconTone }) {
  return (
    <div
      className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl p-2.5 text-center ring-1 ring-slate-200/70 sm:flex-row sm:gap-4 sm:p-4 sm:text-left ${tone}`}
    >
      <span
        className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg text-sm sm:h-12 sm:w-12 sm:rounded-xl sm:text-xl ${iconTone}`}
      >
        <Icon />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium opacity-80 sm:text-sm">{label}</p>
        <p className="text-2xl font-bold leading-tight tabular-nums sm:text-3xl">{value}</p>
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
      className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-full bg-sky-50 text-sky-600 transition hover:bg-sky-100 hover:text-sky-800"
      onClick={(e) => e.stopPropagation()}
    >
      <FaMapMarkerAlt className="text-sm" />
    </a>
  );
}

/* ---------- orders: table (sm and up) ---------- */
function OrdersTable({ rows, showDate }) {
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
            <th className={th}>Special extras</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((o) => (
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
              <td className={`${td} min-w-[10rem]`}>
                <OrderExtras order={o} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-teal-50">
          <tr>
            <td colSpan={showDate ? 4 : 3} className="px-4 py-3 text-base font-bold text-teal-900">
              Total
            </td>
            <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.breakfast}</td>
            <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.lunch}</td>
            <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-teal-900">{s.dinner}</td>
            <td className="px-4 py-3" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ---------- orders: one card per order (mobile) ---------- */
function OrderCard({ o, showDate }) {
  const phone = o.customer?.phone;
  const address = o.customer?.address;
  const hasExtras = (o.extras || []).length > 0;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center gap-3 px-3.5 pt-3.5">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800">
          {initials(o.customer?.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold leading-tight text-slate-900">
            {o.customer?.name || "—"}
          </p>
          {showDate && <p className="text-xs font-medium text-teal-700">{prettyDate(o.date)}</p>}
          <p className="truncate text-sm text-slate-500">{phone || "—"}</p>
        </div>
        {phone && (
          <a
            href={`tel:${phone}`}
            aria-label={`Call ${o.customer?.name || "customer"}`}
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 transition active:scale-95"
          >
            <FaPhoneAlt className="text-sm" />
          </a>
        )}
      </header>

      {address && <p className="px-3.5 pt-2 text-sm leading-snug text-slate-600">{address}</p>}

      <div className="grid grid-cols-3 gap-2 px-3.5 pt-3">
        {MEALS.map((m) => {
          const n = Number(o[m.count] || 0);
          return (
            <div
              key={m.key}
              className={`flex flex-col items-center rounded-xl px-1 py-2 ring-1 ring-inset ${
                n > 0 ? m.on : "bg-slate-50 text-slate-300 ring-slate-100"
              }`}
            >
              <m.Icon className="text-sm" />
              <span className="mt-1 text-xl font-bold leading-none tabular-nums">{n}</span>
              <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide">{m.label}</span>
            </div>
          );
        })}
      </div>

      {hasExtras && (
        <div className="mx-3.5 mt-3 rounded-xl border border-orange-200 bg-orange-50/60 px-3 py-2">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-orange-700">Special extras</p>
          <OrderExtras order={o} empty={null} />
        </div>
      )}

      <div className="mt-3 border-t border-slate-100 bg-slate-50/70 px-3.5 py-3">
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
          Delivery location
        </p>
        <div className="[&_ul]:min-w-0">
          <OrderLocations order={o} fallback={o.customer?.location} variant="compact" />
        </div>
      </div>
    </article>
  );
}

/* cards on mobile, table from sm up, with one shared empty state */
function OrdersView({ rows, showDate, emptyText }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-base text-slate-500">
        {emptyText}
      </div>
    );
  }

  const s = sumMeals(rows);

  return (
    <>
      <div className="space-y-3 sm:hidden">
        {rows.map((o) => (
          <OrderCard key={o._id} o={o} showDate={showDate} />
        ))}
        <div className="flex items-center justify-between rounded-2xl bg-teal-50 px-4 py-3 text-sm font-bold text-teal-900 ring-1 ring-teal-100">
          <span>Total</span>
          <span className="tabular-nums">
            B {s.breakfast} · L {s.lunch} · D {s.dinner}
          </span>
        </div>
      </div>

      <div className="hidden sm:block">
        <OrdersTable rows={rows} showDate={showDate} />
      </div>
    </>
  );
}

/* ---------- Customers (a page of its own, no longer a popup) ---------- */
function CustomersView({ customers, orders }) {
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState("desc");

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

  if (!selected) {
    return (
      <div className="space-y-3 sm:space-y-4">
        <div className="relative sm:w-80">
          <FaSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID or phone"
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-base focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
          />
        </div>

        {list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-base text-slate-500">
            No customers found.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {list.map((c) => (
              <li key={c._id} className="flex items-center justify-between gap-3 px-3 py-3 sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-teal-50 text-base font-semibold text-teal-800">
                    {(c.name || "?").charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-medium text-slate-900">{c.name || "Unknown"}</p>
                    <p className="truncate text-xs text-slate-500 sm:text-sm">
                      {c.customerId} · {c.phone || "no phone"} · {orderCount[c._id] || 0} orders
                    </p>
                  </div>
                </div>
                <div className="flex flex-none items-center gap-2">
                  <LocationButton location={c.location} />
                  <Btn variant="primary" className="!px-3 !py-1.5 text-sm" onClick={() => setSelected(c)}>
                    View<span className="hidden sm:inline"> orders</span>
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Back to all customers"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 active:scale-95"
          >
            <FaArrowLeft />
          </button>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-slate-900">{selected.name}</p>
            <p className="truncate text-sm text-slate-500">
              {selected.customerId} · {customerOrders.length} orders
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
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
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
        <select
          value={sortDir}
          onChange={(e) => setSortDir(e.target.value)}
          aria-label="Sort by date"
          className="col-span-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15 sm:col-span-1 sm:w-auto"
        >
          <option value="desc">Date: newest first</option>
          <option value="asc">Date: oldest first</option>
        </select>
        <Btn variant="dark" onClick={onPrint} disabled={customerOrders.length === 0}>
          <FaPrint className="text-sm" /> Print
        </Btn>
        <Btn onClick={onPDF} disabled={customerOrders.length === 0}>
          <FaFilePdf className="text-sm" /> PDF
        </Btn>
      </div>

      <OrdersView rows={customerOrders} showDate emptyText="This customer has no orders yet." />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Desktop sidebar (collapsible) and mobile bottom navigation          */
/* ------------------------------------------------------------------ */

function SideNavItem({ tab, active, count, collapsed, onClick }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-label={collapsed ? `${tab.label} (${count})` : undefined}
      onClick={onClick}
      className={`group relative flex items-center rounded-xl text-base font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
        collapsed ? "h-11 w-11 justify-center self-center" : "w-full gap-3 px-3 py-2.5"
      } ${
        active
          ? "bg-gradient-to-r from-teal-50 to-white text-teal-800 shadow-sm ring-1 ring-teal-100"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {active && (
        <span aria-hidden="true" className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-teal-600" />
      )}

      <span
        className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg transition-colors ${
          active ? "bg-teal-700 text-white shadow-sm" : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700"
        }`}
      >
        <tab.Icon className="text-[15px]" />
      </span>

      {!collapsed && (
        <>
          <span className="flex-1 truncate text-left">{tab.label}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-sm tabular-nums ${
              active ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-500"
            }`}
          >
            {count}
          </span>
        </>
      )}

      {collapsed && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-sm font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {tab.label} · {count}
        </span>
      )}
    </button>
  );
}

function Sidebar({ tab, counts, dayInfo, collapsed, refreshing, onToggle, onSelect, onRefresh }) {
  return (
    <aside
      className={`hidden flex-none border-r border-slate-200 bg-gradient-to-b from-white to-slate-50/60 transition-[width] duration-300 md:block ${
        collapsed ? "w-[4.75rem]" : "w-64"
      }`}
    >
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col gap-4 p-3">
        {/* brand */}
        <div className={`flex items-center gap-3 ${collapsed ? "justify-center" : "px-1 pt-1"}`}>
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-md shadow-teal-900/20 ring-4 ring-teal-50">
            <FaTruck className="text-lg" />
          </span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Staff</p>
              <h2 className="truncate text-lg font-semibold text-slate-900">Dashboard</h2>
            </div>
          )}
        </div>

        {/* nav */}
        <div className="flex flex-col gap-1.5">
          {collapsed ? (
            <div className="mx-auto h-px w-8 bg-slate-200" aria-hidden="true" />
          ) : (
            <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Menu</p>
          )}
          <nav role="tablist" aria-label="Staff sections" aria-orientation="vertical" className="flex flex-col gap-1.5">
            {TABS.map((t) => (
              <SideNavItem
                key={t.id}
                tab={t}
                active={tab === t.id}
                count={counts[t.id]}
                collapsed={collapsed}
                onClick={() => onSelect(t.id)}
              />
            ))}
          </nav>
        </div>

        {/* day summary */}
        {!collapsed && (
          <div className="mt-2 rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 p-3.5 ring-1 ring-teal-100">
            <p className="text-sm font-medium text-teal-800">{dayInfo.label}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900">
              {dayInfo.orders}
              <span className="ml-1 text-sm font-medium text-slate-500">{dayInfo.orders === 1 ? "order" : "orders"}</span>
            </p>
            <p className="mt-0.5 text-sm tabular-nums text-slate-500">
              B {dayInfo.breakfast} · L {dayInfo.lunch} · D {dayInfo.dinner}
            </p>
          </div>
        )}

        {/* footer */}
        <div className={`mt-auto flex gap-2 border-t border-slate-100 pt-3 ${collapsed ? "flex-col items-center" : "items-center"}`}>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh data"
            title="Refresh data"
            className={`flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-600 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60 ${
              collapsed ? "h-11 w-11" : "flex-1 px-3.5 py-2.5"
            }`}
          >
            <FaSyncAlt className={`text-sm ${refreshing ? "animate-spin" : ""}`} />
            {!collapsed && (refreshing ? "Refreshing…" : "Refresh data")}
          </button>
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            {collapsed ? <FaChevronRight className="text-sm" /> : <FaChevronLeft className="text-sm" />}
          </button>
        </div>
      </div>
    </aside>
  );
}

function BottomNav({ tab, counts, onSelect }) {
  return (
    <nav
      role="tablist"
      aria-label="Staff sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-sm grid-cols-2 gap-1 px-2 py-1.5">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={t.label}
              onClick={() => onSelect(t.id)}
              className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 active:scale-95"
            >
              <span
                className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200 ${
                  active ? "bg-teal-100 text-teal-800" : "text-slate-500"
                }`}
              >
                <t.Icon className="text-lg" />
                <span
                  className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ring-2 ring-white ${
                    active ? "bg-teal-700 text-white" : "bg-slate-300 text-slate-700"
                  }`}
                >
                  {counts[t.id]}
                </span>
              </span>
              <span className={active ? "font-semibold text-teal-800" : "text-slate-500"}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ---------- Page ---------- */
export default function StaffDashboard() {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayInput());
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("orders");

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleSidebar = () =>
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      return next;
    });

  const load = useCallback(async () => {
    setLoading(true);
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
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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

  const counts = { orders: dayOrders.length, customers: customers.length };
  const dayInfo = {
    label: date === todayInput() ? "Today" : longDate(date) || "Selected day",
    orders: dayOrders.length,
    breakfast: totals.breakfast,
    lunch: totals.lunch,
    dinner: totals.dinner,
  };
  const activeTab = TABS.find((t) => t.id === tab);

  const switchTab = (id) => {
    setTab(id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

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
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[90rem] flex-col md:flex-row">
      {/* ================= SIDEBAR (desktop) ================= */}
      <Sidebar
        tab={tab}
        counts={counts}
        dayInfo={dayInfo}
        collapsed={collapsed}
        refreshing={loading}
        onToggle={toggleSidebar}
        onSelect={switchTab}
        onRefresh={load}
      />

      {/* ================= MAIN ================= */}
      <main className="min-w-0 flex-1 space-y-4 overflow-x-clip p-3 pb-28 sm:space-y-6 sm:p-6 sm:pb-28 md:pb-6">
        {/* hero header */}
        <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 p-4 text-white shadow-lg sm:rounded-3xl sm:p-7">
          <span className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute -bottom-16 right-28 h-40 w-40 rounded-full bg-white/5" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-200 sm:text-xs">Staff</p>
              <h1 className="mt-0.5 text-2xl font-semibold sm:text-3xl">{activeTab.label}</h1>
              <p className="mt-1 text-sm leading-snug text-teal-100 sm:text-base">{activeTab.text}</p>
            </div>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              aria-label="Refresh data"
              className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 transition hover:bg-white/25 disabled:opacity-60 md:hidden"
            >
              <FaSyncAlt className={`text-sm ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </header>

        {tab === "orders" && (
          <>
            {/* controls */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex sm:flex-wrap sm:items-end sm:justify-between sm:gap-4 sm:space-y-0 sm:p-5">
              <div className="space-y-3 sm:flex sm:flex-wrap sm:items-end sm:gap-4 sm:space-y-0">
                <div>
                  <label htmlFor="staff-date" className="mb-1.5 block text-sm font-medium text-slate-700 sm:text-base">
                    Select date
                  </label>
                  <div className="relative">
                    <FaRegCalendarAlt className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                    <input
                      id="staff-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-base font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15 sm:w-auto"
                    />
                  </div>
                  {date && <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">{longDate(date)}</p>}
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
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <Btn variant="dark" onClick={onPrint} disabled={dayOrders.length === 0}>
                  <FaPrint className="text-sm" /> Print
                </Btn>
                <Btn onClick={onPDF} disabled={dayOrders.length === 0}>
                  <FaFilePdf className="text-sm" /> <span className="sm:hidden">PDF</span>
                  <span className="hidden sm:inline">Download PDF</span>
                </Btn>
              </div>
            </section>

            {/* stats */}
            <section className="grid grid-cols-4 gap-2 sm:gap-3">
              <Stat label="Orders" value={dayOrders.length} Icon={FaClipboardList} tone="bg-teal-800 text-white" iconTone="bg-white/15 text-white" />
              <Stat label="Breakfast" value={totals.breakfast} Icon={FaCoffee} tone="bg-amber-50 text-slate-900" iconTone="bg-amber-100 text-amber-700" />
              <Stat label="Lunch" value={totals.lunch} Icon={FaSun} tone="bg-sky-50 text-slate-900" iconTone="bg-sky-100 text-sky-700" />
              <Stat label="Dinner" value={totals.dinner} Icon={FaMoon} tone="bg-indigo-50 text-slate-900" iconTone="bg-indigo-100 text-indigo-700" />
            </section>

            {/* extra items to prepare today */}
            <ExtrasSummary orders={dayOrders} />

            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center text-base text-slate-500">
                Loading…
              </div>
            ) : (
              <OrdersView rows={dayOrders} showDate={false} emptyText="No orders on this date." />
            )}
          </>
        )}

        {tab === "customers" &&
          (loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center text-base text-slate-500">
              Loading…
            </div>
          ) : (
            <CustomersView customers={customers} orders={orders} />
          ))}
      </main>

      {/* ================= MOBILE: bottom navigation ================= */}
      <BottomNav tab={tab} counts={counts} onSelect={switchTab} />
    </div>
  );
}
