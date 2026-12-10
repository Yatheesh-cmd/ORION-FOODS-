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
  FaRoute,
  FaCheck,
  FaStickyNote,
  FaLocationArrow,
  FaBoxes,
  FaClock,
  FaCircle,
  FaUtensils,
  FaChartLine,
  FaCalendarDay,
  FaAngleLeft,
  FaAngleRight,
  FaTimes,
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

/* ------------------------------------------------------------------ */
/*  Constants & helpers                                                */
/* ------------------------------------------------------------------ */

const STATUS = [
  { id: "pending", label: "Pending", cls: "bg-slate-100 text-slate-700 ring-slate-300", dot: "bg-slate-400", icon: FaClock, color: "text-slate-500" },
  { id: "preparing", label: "Preparing", cls: "bg-amber-50 text-amber-800 ring-amber-300", dot: "bg-amber-500", icon: FaCircle, color: "text-amber-500" },
  { id: "out", label: "Out for delivery", cls: "bg-sky-50 text-sky-800 ring-sky-300", dot: "bg-sky-500", icon: FaTruck, color: "text-sky-500" },
  { id: "delivered", label: "Delivered", cls: "bg-emerald-50 text-emerald-800 ring-emerald-300", dot: "bg-emerald-500", icon: FaCheck, color: "text-emerald-500" },
];
const statusMeta = (id) => STATUS.find((s) => s.id === id) || STATUS[0];

const MEALS = [
  { key: "breakfast", count: "breakfastCount", label: "Breakfast", short: "B", Icon: FaCoffee, on: "bg-amber-50 text-amber-800 ring-amber-200", solid: "bg-amber-100 text-amber-700", accent: "text-amber-600", gradient: "from-amber-400 to-orange-500" },
  { key: "lunch", count: "lunchCount", label: "Lunch", short: "L", Icon: FaSun, on: "bg-sky-50 text-sky-800 ring-sky-200", solid: "bg-sky-100 text-sky-700", accent: "text-sky-600", gradient: "from-sky-400 to-blue-500" },
  { key: "dinner", count: "dinnerCount", label: "Dinner", short: "D", Icon: FaMoon, on: "bg-indigo-50 text-indigo-800 ring-indigo-200", solid: "bg-indigo-100 text-indigo-700", accent: "text-indigo-600", gradient: "from-indigo-400 to-purple-500" },
];

const TABS = [
  { id: "orders", label: "Orders", Icon: FaClipboardList, text: "Day's orders, meals and delivery status." },
  { id: "route", label: "Route", Icon: FaRoute, text: "Delivery locations grouped by area." },
  { id: "customers", label: "Customers", Icon: FaUsers, text: "Find a customer and see all their orders." },
];

const SIDEBAR_KEY = "staffSidebarCollapsed";

const pad = (n) => String(n).padStart(2, "0");
const addDays = (value, n) => {
  const d = new Date(`${value}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const longDate = (value) => {
  const v = toDateInput(value);
  if (!v) return "";
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

const shortDate = (value) => {
  const v = toDateInput(value);
  if (!v) return "";
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const initials = (name) =>
  String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

const noteOf = (o) => o.note || o.notes || o.instructions || o.customer?.note || "";

const areaOf = (o) => {
  const l = o.customer?.location;
  const raw = l?.address || l?.name || l?.label || o.customer?.address || "";
  const key = String(raw).split(",").slice(0, 2).join(",").trim();
  return key || "Location not set";
};

/* ---------- report helpers ---------- */
const buildCols = (showDate, statusOf) => [
  ...(showDate ? [{ label: "Date", get: (o) => prettyDate(o.date) }] : []),
  { label: "Customer Name", get: (o) => o.customer?.name || "—" },
  { label: "Phone", get: (o) => o.customer?.phone || "—" },
  { label: "Address", get: (o) => o.customer?.address || "—" },
  { label: "Delivery Location", get: (o) => groupsText(o, o.customer?.location) || "—" },
  { label: "Breakfast", num: true, get: (o) => o.breakfastCount || 0 },
  { label: "Lunch", num: true, get: (o) => o.lunchCount || 0 },
  { label: "Dinner", num: true, get: (o) => o.dinnerCount || 0 },
  { label: "Extras / Notes", get: (o) => [extrasText(o), noteOf(o)].filter(Boolean).join(" | ") || "—" },
  ...(statusOf ? [{ label: "Status", get: (o) => statusMeta(statusOf(o)).label }] : []),
];

const buildTotals = (showDate, s, withStatus) => [
  "Total",
  ...Array(showDate ? 4 : 3).fill(""),
  s.breakfast,
  s.lunch,
  s.dinner,
  "",
  ...(withStatus ? [""] : []),
];

const makeReport = ({ title, subtitle, rows, showDate, statusOf }) => {
  const s = sumMeals(rows);
  return buildReportHTML({
    title,
    subtitle: `${subtitle} · Breakfast ${s.breakfast} · Lunch ${s.lunch} · Dinner ${s.dinner}`,
    columns: buildCols(showDate, statusOf),
    rows,
    totals: buildTotals(showDate, s, !!statusOf),
  });
};

/* per-day staff state (status + prep checklist), kept in this browser */
function useDayState(date) {
  const key = `staffDay:${date}`;
  const empty = { status: {}, prep: {} };
  const [state, setState] = useState(empty);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key));
      setState({ ...empty, ...(raw || {}) });
    } catch {
      setState(empty);
    }
  }, [key]);

  const update = useCallback(
    (fn) =>
      setState((prev) => {
        const next = fn(prev);
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* storage unavailable */
        }
        return next;
      }),
    [key]
  );
  return [state, update];
}

/* ------------------------------------------------------------------ */
/*  Small UI                                                            */
/* ------------------------------------------------------------------ */

const BTN = {
  primary: "bg-gradient-to-r from-teal-600 to-teal-700 text-white hover:from-teal-700 hover:to-teal-800 shadow-lg shadow-teal-500/25",
  dark: "bg-slate-800 text-white hover:bg-slate-900 shadow-lg shadow-slate-500/25",
  light: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400 shadow-sm",
};

function Btn({ variant = "primary", className = "", ...rest }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 active:scale-95 ${BTN[variant]} ${className}`}
      {...rest}
    />
  );
}

function Chip({ active, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 active:scale-95 ${
        active
          ? "bg-gradient-to-r from-teal-600 to-teal-700 text-white shadow-md shadow-teal-500/25"
          : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function StatusSelect({ value, onChange }) {
  const m = statusMeta(value);
  const Icon = m.icon;
  return (
    <div className="relative">
      <select
        value={m.id}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Delivery status"
        className={`cursor-pointer appearance-none rounded-full py-1.5 pl-7 pr-3 text-xs font-semibold ring-1 ring-inset focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 transition-all ${m.cls}`}
      >
        {STATUS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      <Icon className={`pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] ${m.color}`} />
    </div>
  );
}

function LocationButton({ location, label = false }) {
  if (!hasLocation(location)) return null;
  return (
    <a
      href={mapsLink(location.lat, location.lng)}
      target="_blank"
      rel="noreferrer"
      title="Open delivery location on map"
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-sky-50 to-blue-50 font-medium text-sky-700 ring-1 ring-sky-200 transition-all duration-200 hover:from-sky-100 hover:to-blue-100 hover:shadow-sm active:scale-95 ${
        label ? "px-3.5 py-2 text-sm" : "h-9 w-9 flex-none"
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <FaMapMarkerAlt className="text-sm" />
      {label && "Map"}
    </a>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-gradient-to-r from-slate-200/70 to-slate-300/70" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Overview: daily tiles + meal prep cards                             */
/* ------------------------------------------------------------------ */

function StatCard({ label, value, sub, Icon, tone, accent, children }) {
  return (
    <div className={`group relative flex h-full min-h-[110px] flex-col justify-between overflow-hidden rounded-2xl p-4 ring-1 ring-slate-200/70 transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 sm:p-5 ${tone}`}>
      <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className={`truncate text-[11px] font-bold uppercase tracking-wider sm:text-xs ${accent || "opacity-75"}`}>{label}</p>
          <p className="mt-1.5 text-2xl font-bold leading-none tabular-nums sm:text-3xl">{value}</p>
        </div>
        <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 sm:h-11 sm:w-11 ${accent ? 'bg-white/25' : 'bg-white/20'} ring-1 ring-white/20`}>
          <Icon className="text-lg sm:text-xl" />
        </span>
      </div>
      {sub && <p className="relative mt-2 truncate text-[11px] opacity-75 sm:text-xs">{sub}</p>}
      {children}
    </div>
  );
}

function Overview({ orders, totals, groupCount, pending, delivered }) {
  const mealsTotal = totals.breakfast + totals.lunch + totals.dinner;
  const pct = orders ? Math.round((delivered / orders) * 100) : 0;
  return (
    <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        label="Total orders"
        value={orders}
        Icon={FaClipboardList}
        tone="bg-gradient-to-br from-teal-600 via-teal-700 to-teal-900 text-white"
        accent="text-teal-200"
        sub={`${delivered} delivered · ${pending} pending`}
      />
      <StatCard
        label="Total meals"
        value={mealsTotal}
        Icon={FaBoxes}
        tone="bg-gradient-to-br from-white to-slate-50 text-slate-900"
        accent="text-slate-500"
        sub={`B ${totals.breakfast} · L ${totals.lunch} · D ${totals.dinner}`}
      />
      <StatCard
        label="Delivery areas"
        value={groupCount}
        Icon={FaMapMarkerAlt}
        tone="bg-gradient-to-br from-sky-50 to-blue-50 text-slate-900"
        accent="text-sky-700"
        sub="grouped locations"
      />
      <StatCard
        label="Pending deliveries"
        value={pending}
        Icon={FaTruck}
        tone="bg-gradient-to-br from-amber-50 to-orange-50 text-slate-900"
        accent="text-amber-700"
      >
        <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-amber-200/70" aria-label={`${pct}% delivered`}>
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-700 ease-out" style={{ width: `${pct}%` }} />
        </div>
        <p className="relative mt-1.5 text-[10px] font-semibold text-amber-800">{pct}% delivered</p>
      </StatCard>
    </section>
  );
}

function Delta({ now, prev }) {
  const d = now - prev;
  if (d === 0) return <span className="text-slate-400">same as yesterday</span>;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${d > 0 ? "text-emerald-700" : "text-rose-600"}`}>
      <span className="text-[10px]">{d > 0 ? "▲" : "▼"}</span>
      {Math.abs(d)} vs yesterday
    </span>
  );
}

function MealPrep({ totals, prev, prep, onToggle }) {
  return (
    <section className="grid grid-cols-3 gap-3 sm:gap-4">
      {MEALS.map((m) => {
        const done = !!prep[m.key];
        const n = totals[m.key];
        return (
          <div key={m.key} className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 sm:p-5">
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${m.gradient}`} />
            <div className="flex items-center justify-between gap-2">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-sm shadow-sm sm:h-12 sm:w-12 sm:text-base ${m.solid}`}>
                <m.Icon />
              </span>
              <span className="text-3xl font-bold leading-none tabular-nums text-slate-900 sm:text-4xl">{n}</span>
            </div>
            <p className="mt-3 text-sm font-bold text-slate-800">{m.label}</p>
            <p className="mt-1 text-[11px] sm:text-xs">
              <Delta now={n} prev={prev[m.key]} />
            </p>
            <button
              type="button"
              onClick={() => onToggle(m.key)}
              aria-pressed={done}
              className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold ring-1 ring-inset transition-all duration-200 sm:text-sm active:scale-95 ${
                done
                  ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white ring-emerald-600 hover:from-emerald-600 hover:to-emerald-700 shadow-md shadow-emerald-500/25"
                  : "bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100 hover:ring-slate-300"
              }`}
            >
              {done ? <FaCheck className="text-[11px]" /> : <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />}
              {done ? "Prepared ✓" : "Mark prepared"}
            </button>
          </div>
        );
      })}
    </section>
  );
}

/* extras totals by category */
function ExtrasByCategory({ orders }) {
  const cats = useMemo(() => {
    const map = {};
    orders.forEach((o) =>
      (o.extras || []).forEach((e) => {
        const isObj = e && typeof e === "object";
        const cat = (isObj && (e.category || e.type)) || "Other";
        const name = isObj ? e.name || e.item || e.title || "Item" : String(e);
        const qty = Number(isObj ? e.qty ?? e.quantity ?? 1 : 1) || 1;
        map[cat] = map[cat] || { total: 0, items: {} };
        map[cat].total += qty;
        map[cat].items[name] = (map[cat].items[name] || 0) + qty;
      })
    );
    return Object.entries(map);
  }, [orders]);

  if (cats.length === 0) return null;
  return (
    <section className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50/80 to-amber-50/80 p-4 shadow-sm sm:p-5">
      <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-700">
        <FaUtensils className="text-sm" /> Extras by category
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {cats.map(([cat, v]) => (
          <div key={cat} className="rounded-xl bg-white p-3.5 shadow-sm ring-1 ring-orange-100 transition-all hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold capitalize text-slate-800">{cat}</p>
              <span className="rounded-full bg-gradient-to-r from-orange-100 to-amber-100 px-2.5 py-1 text-xs font-bold tabular-nums text-orange-800">{v.total}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              {Object.entries(v.items)
                .map(([n, q]) => `${n} × ${q}`)
                .join(" · ")}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Orders: table (lg and up) and cards (below lg)                      */
/* ------------------------------------------------------------------ */

function MealPill({ n, m }) {
  return (
    <span
      className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-sm font-bold tabular-nums ring-1 ring-inset transition-all ${
        n > 0 ? m.on : "bg-slate-50 text-slate-300 ring-slate-100"
      }`}
    >
      {n}
    </span>
  );
}

function OrdersTable({ rows, showDate, statusOf, onStatus }) {
  const s = sumMeals(rows);
  const th = "px-4 py-4 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500";
  const td = "px-4 py-4 text-sm text-slate-700 align-top";
  const cols = (showDate ? 1 : 0) + 3;
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-gradient-to-r from-slate-50 to-slate-100/80">
          <tr>
            {showDate && <th className={th}>Date</th>}
            <th className={th}>Customer</th>
            <th className={th}>Address</th>
            <th className={th}>Delivery location</th>
            {MEALS.map((m) => (
              <th key={m.key} className={`${th} w-16 text-center`} title={m.label}>
                {m.short}
              </th>
            ))}
            <th className={th}>Extras &amp; notes</th>
            {statusOf && <th className={th}>Status</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((o) => {
            const note = noteOf(o);
            return (
              <tr key={o._id} className="transition-all duration-200 hover:bg-teal-50/50">
                {showDate && <td className={`${td} whitespace-nowrap text-slate-500`}>{prettyDate(o.date)}</td>}
                <td className={td}>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-50 to-teal-100 text-sm font-semibold text-teal-800 ring-1 ring-teal-200">
                      {initials(o.customer?.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{o.customer?.name || "—"}</p>
                      <a href={o.customer?.phone ? `tel:${o.customer.phone}` : undefined} className="whitespace-nowrap text-xs text-slate-500 hover:text-teal-700 transition-colors">
                        {o.customer?.phone || "—"}
                      </a>
                    </div>
                  </div>
                </td>
                <td className={`${td} max-w-[12rem] text-slate-600`}>{o.customer?.address || "—"}</td>
                <td className={`${td} max-w-[16rem]`}>
                  <OrderLocations order={o} fallback={o.customer?.location} variant="compact" />
                </td>
                {MEALS.map((m) => (
                  <td key={m.key} className={`${td} text-center`}>
                    <MealPill n={Number(o[m.count] || 0)} m={m} />
                  </td>
                ))}
                <td className={`${td} max-w-[14rem]`}>
                  <OrderExtras order={o} />
                  {note && (
                    <p className="mt-1.5 flex gap-1.5 rounded-lg bg-gradient-to-r from-amber-50 to-yellow-50 px-2.5 py-1.5 text-xs text-amber-900 ring-1 ring-amber-100">
                      <FaStickyNote className="mt-0.5 flex-none text-amber-600" /> {note}
                    </p>
                  )}
                </td>
                {statusOf && (
                  <td className={td}>
                    <StatusSelect value={statusOf(o)} onChange={(v) => onStatus(o._id, v)} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-gradient-to-r from-teal-50 to-emerald-50">
          <tr>
            <td colSpan={cols} className="px-4 py-4 text-sm font-bold text-teal-900">
              Total · {rows.length} orders
            </td>
            <td className="px-4 py-4 text-center text-sm font-bold tabular-nums text-teal-900">{s.breakfast}</td>
            <td className="px-4 py-4 text-center text-sm font-bold tabular-nums text-teal-900">{s.lunch}</td>
            <td className="px-4 py-4 text-center text-sm font-bold tabular-nums text-teal-900">{s.dinner}</td>
            <td colSpan={statusOf ? 2 : 1} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function OrderCard({ o, showDate, statusOf, onStatus }) {
  const phone = o.customer?.phone;
  const address = o.customer?.address;
  const hasExtras = (o.extras || []).length > 0;
  const note = noteOf(o);
  const loc = o.customer?.location;
  const status = statusOf ? statusMeta(statusOf(o)) : null;
  const StatusIcon = status?.icon;

  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5">
      {/* identity */}
      <header className="flex items-start gap-3 px-4 pt-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-50 to-teal-100 text-sm font-semibold text-teal-800 ring-1 ring-teal-200 transition-transform duration-300 group-hover:scale-105">
          {initials(o.customer?.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold leading-tight text-slate-900">{o.customer?.name || "—"}</p>
              {showDate && <p className="text-xs font-medium text-teal-700">{prettyDate(o.date)}</p>}
            </div>
            {status && (
              <span className={`inline-flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${status.cls}`}>
                <StatusIcon className="text-[9px]" />
                {status.label}
              </span>
            )}
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
            <FaPhoneAlt className="text-[10px] text-slate-400" /> {phone || "—"}
          </p>
          {address && <p className="mt-0.5 text-sm leading-snug text-slate-600">{address}</p>}
        </div>
      </header>

      {/* meals */}
      <div className="grid grid-cols-3 gap-2 px-4 pt-3">
        {MEALS.map((m) => {
          const n = Number(o[m.count] || 0);
          return (
            <div
              key={m.key}
              className={`flex items-center justify-between rounded-xl px-2.5 py-2 ring-1 ring-inset transition-all ${
                n > 0 ? m.on : "bg-slate-50 text-slate-300 ring-slate-100"
              }`}
            >
              <span className="flex flex-col">
                <m.Icon className={`text-xs ${n > 0 ? m.accent : ''}`} />
                <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide">{m.label}</span>
              </span>
              <span className="text-2xl font-bold leading-none tabular-nums">{n}</span>
            </div>
          );
        })}
      </div>

      {(hasExtras || note) && (
        <div className="mx-4 mt-3 space-y-2 rounded-xl border border-orange-200 bg-gradient-to-br from-orange-50/80 to-amber-50/80 px-3 py-2.5">
          {hasExtras && (
            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-orange-700">Special extras</p>
              <OrderExtras order={o} empty={null} />
            </div>
          )}
          {note && (
            <p className="flex gap-2 text-sm text-amber-900">
              <FaStickyNote className="mt-1 flex-none text-amber-600" /> {note}
            </p>
          )}
        </div>
      )}

      {/* location */}
      <div className="mt-3 border-t border-slate-100 bg-gradient-to-r from-slate-50/70 to-slate-100/50 px-4 py-3">
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">Delivery location</p>
        <div className="[&_ul]:min-w-0">
          <OrderLocations order={o} fallback={loc} variant="compact" />
        </div>
      </div>

      {/* actions */}
      <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
        {phone && (
          <a
            href={`tel:${phone}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-md shadow-emerald-500/25 transition-all duration-200 hover:from-emerald-600 hover:to-emerald-700 active:scale-95"
          >
            <FaPhoneAlt className="text-xs" /> Call
          </a>
        )}
        <LocationButton location={loc} label />
        {statusOf && (
          <div className="ml-auto">
            <StatusSelect value={statusOf(o)} onChange={(v) => onStatus(o._id, v)} />
          </div>
        )}
      </footer>
    </article>
  );
}

function OrdersView({ rows, showDate, emptyText, statusOf, onStatus }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-gradient-to-br from-white to-slate-50 px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200">
          <FaClipboardList className="text-2xl text-slate-400" />
        </div>
        <p className="text-base font-semibold text-slate-600">{emptyText}</p>
        <p className="mt-1.5 text-sm text-slate-400">Try changing filters or selecting another date.</p>
      </div>
    );
  }
  const s = sumMeals(rows);
  return (
    <>
      <div className="space-y-3 lg:hidden">
        {rows.map((o) => (
          <OrderCard key={o._id} o={o} showDate={showDate} statusOf={statusOf} onStatus={onStatus} />
        ))}
        <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3.5 text-sm font-bold text-teal-900 ring-1 ring-teal-200">
          <span>Total · {rows.length}</span>
          <span className="tabular-nums">
            B {s.breakfast} · L {s.lunch} · D {s.dinner}
          </span>
        </div>
      </div>
      <div className="hidden lg:block">
        <OrdersTable rows={rows} showDate={showDate} statusOf={statusOf} onStatus={onStatus} />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Route overview: orders grouped by delivery area                     */
/* ------------------------------------------------------------------ */

function RouteView({ orders, statusOf }) {
  const groups = useMemo(() => {
    const map = new Map();
    orders.forEach((o) => {
      const key = areaOf(o);
      if (!map.has(key)) map.set(key, { key, orders: [], coords: null });
      const g = map.get(key);
      g.orders.push(o);
      if (!g.coords && hasLocation(o.customer?.location)) g.coords = o.customer.location;
    });
    return [...map.values()].sort((a, b) => b.orders.length - a.orders.length);
  }, [orders]);

  const stops = groups.filter((g) => g.coords).slice(0, 10);
  const routeUrl = stops.length
    ? `https://www.google.com/maps/dir/${stops.map((g) => `${g.coords.lat},${g.coords.lng}`).join("/")}`
    : null;

  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-gradient-to-br from-white to-slate-50 px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200">
          <FaRoute className="text-2xl text-slate-400" />
        </div>
        <p className="text-base font-semibold text-slate-600">No deliveries on this date.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-4 shadow-sm sm:p-5">
        <div>
          <p className="text-lg font-bold text-slate-900">
            {groups.length} delivery {groups.length === 1 ? "area" : "areas"} · {orders.length} orders
          </p>
          <p className="mt-0.5 text-sm text-slate-500">Opens Google Maps with up to 10 stops in order.</p>
        </div>
        {routeUrl ? (
          <a
            href={routeUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-teal-500/25 transition-all duration-200 hover:from-teal-700 hover:to-teal-800 active:scale-95"
          >
            <FaRoute /> Start route in Google Maps
          </a>
        ) : (
          <span className="text-sm text-slate-500">No saved map locations for this day.</span>
        )}
      </div>

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g, i) => {
          const s = sumMeals(g.orders);
          const done = g.orders.filter((o) => statusOf(o) === "delivered").length;
          const pct = Math.round((done / g.orders.length) * 100);
          return (
            <article key={g.key} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-teal-700 text-sm font-bold text-white shadow-md shadow-teal-500/25">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug text-slate-900">{g.key}</p>
                  <p className="text-sm text-slate-500">
                    {g.orders.length} {g.orders.length === 1 ? "order" : "orders"} · B {s.breakfast} · L {s.lunch} · D {s.dinner}
                  </p>
                </div>
              </div>

              <ul className="mt-3 space-y-2 text-sm">
                {g.orders.map((o) => (
                  <li key={o._id} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 flex-none rounded-full ${statusMeta(statusOf(o)).dot}`} />
                      <span className="truncate text-slate-700">{o.customer?.name || "—"}</span>
                    </span>
                    {o.customer?.phone && (
                      <a href={`tel:${o.customer.phone}`} aria-label={`Call ${o.customer?.name || "customer"}`} className="flex-none rounded-full p-1.5 text-emerald-700 transition-colors hover:bg-emerald-50">
                        <FaPhoneAlt className="text-xs" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>

              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-700 ease-out" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{done}/{g.orders.length} delivered</span>
                {g.coords ? (
                  <a
                    href={mapsLink(g.coords.lat, g.coords.lng)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-50 to-blue-50 px-3 py-1.5 text-sm font-medium text-sky-700 ring-1 ring-sky-200 transition-all hover:from-sky-100 hover:to-blue-100 active:scale-95"
                  >
                    <FaLocationArrow className="text-xs" /> Navigate
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">No map pin</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Customers                                                           */
/* ------------------------------------------------------------------ */

function CustomersView({ customers, orders }) {
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState("desc");

  const stats = useMemo(() => {
    const m = {};
    orders.forEach((o) => {
      const id = o.customer?._id;
      if (!id) return;
      const d = toDateInput(o.date);
      m[id] = m[id] || { count: 0, last: null };
      m[id].count += 1;
      if (!m[id].last || d > toDateInput(m[id].last.date)) m[id].last = o;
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
      <div className="space-y-4 sm:space-y-5">
        <div className="relative sm:w-96">
          <FaSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID or phone"
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-base shadow-sm transition-all focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
          />
        </div>

        {list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-gradient-to-br from-white to-slate-50 py-20 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200">
              <FaUsers className="text-2xl text-slate-400" />
            </div>
            <p className="text-base font-semibold text-slate-600">No customers found.</p>
            <p className="mt-1.5 text-sm text-slate-400">Try a different search term.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {list.map((c) => {
              const st = stats[c._id];
              const last = st?.last;
              return (
                <li key={c._id} className="flex items-center justify-between gap-3 px-3 py-3.5 transition-all duration-200 hover:bg-gradient-to-r hover:from-teal-50/50 hover:to-transparent sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-50 to-teal-100 text-base font-semibold text-teal-800 ring-1 ring-teal-200">
                      {(c.name || "?").charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-slate-900">{c.name || "Unknown"}</p>
                      <p className="truncate text-xs text-slate-500 sm:text-sm">
                        {c.customerId} · {c.phone || "no phone"} · <span className="font-semibold text-teal-700">{st?.count || 0} orders</span>
                      </p>
                      {last && (
                        <p className="truncate text-xs text-slate-500">
                          Last: {prettyDate(last.date)} · B {last.breakfastCount || 0} L {last.lunchCount || 0} D {last.dinnerCount || 0}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-none items-center gap-2">
                    <LocationButton location={c.location} />
                    <Btn variant="primary" className="!px-3.5 !py-2" onClick={() => setSelected(c)}>
                      View<span className="hidden sm:inline"> orders</span>
                    </Btn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-3.5 shadow-sm sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Back to all customers"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200 text-slate-700 transition-all duration-200 hover:from-slate-200 hover:to-slate-300 active:scale-95"
          >
            <FaArrowLeft />
          </button>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900">{selected.name}</p>
            <p className="truncate text-sm text-slate-500">
              {selected.customerId} · {customerOrders.length} orders
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {selected.phone && (
            <a href={`tel:${selected.phone}`} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-md shadow-emerald-500/25 transition-all hover:from-emerald-600 hover:to-emerald-700 active:scale-95">
              <FaPhoneAlt className="text-xs" /> Call
            </a>
          )}
          {hasLocation(selected.location) && (
            <a
              href={mapsLink(selected.location.lat, selected.location.lng)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-50 to-blue-50 px-3.5 py-2 text-sm font-medium text-sky-700 ring-1 ring-sky-200 transition-all hover:from-sky-100 hover:to-blue-100 active:scale-95"
            >
              <FaMapMarkerAlt className="text-xs" /> Map
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
        <select
          value={sortDir}
          onChange={(e) => setSortDir(e.target.value)}
          aria-label="Sort by date"
          className="col-span-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base shadow-sm focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15 sm:col-span-1 sm:w-auto"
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
/*  Navigation                                                          */
/* ------------------------------------------------------------------ */

function SideNavItem({ tab, active, count, collapsed, onClick }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-label={collapsed ? `${tab.label} (${count})` : undefined}
      onClick={onClick}
      className={`group relative flex items-center rounded-xl text-base font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
        collapsed ? "h-11 w-11 justify-center self-center" : "w-full gap-3 px-3 py-2.5"
      } ${
        active
          ? "bg-gradient-to-r from-teal-50 to-white text-teal-800 shadow-sm ring-1 ring-teal-100"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {active && <span aria-hidden="true" className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-teal-500 to-teal-600" />}
      <span
        className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg transition-all duration-200 ${
          active ? "bg-gradient-to-br from-teal-600 to-teal-700 text-white shadow-md shadow-teal-500/25" : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700"
        }`}
      >
        <tab.Icon className="text-[15px]" />
      </span>
      {!collapsed && (
        <>
          <span className="flex-1 truncate text-left">{tab.label}</span>
          <span className={`rounded-full px-2 py-0.5 text-sm tabular-nums ${active ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-500"}`}>
            {count}
          </span>
        </>
      )}
      {collapsed && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-sm font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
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
        <div className={`flex items-center gap-3 ${collapsed ? "justify-center" : "px-1 pt-1"}`}>
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-lg shadow-teal-900/20 ring-4 ring-teal-50">
            <FaTruck className="text-lg" />
          </span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Staff</p>
              <h2 className="truncate text-lg font-semibold text-slate-900">Dashboard</h2>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          {collapsed ? (
            <div className="mx-auto h-px w-8 bg-slate-200" aria-hidden="true" />
          ) : (
            <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Menu</p>
          )}
          <nav role="tablist" aria-label="Staff sections" aria-orientation="vertical" className="flex flex-col gap-1.5">
            {TABS.map((t) => (
              <SideNavItem key={t.id} tab={t} active={tab === t.id} count={counts[t.id]} collapsed={collapsed} onClick={() => onSelect(t.id)} />
            ))}
          </nav>
        </div>

        {!collapsed && (
          <div className="mt-2 rounded-2xl bg-gradient-to-br from-teal-50 via-emerald-50 to-teal-50 p-4 ring-1 ring-teal-100 shadow-sm">
            <p className="text-sm font-semibold text-teal-800">{dayInfo.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {dayInfo.orders}
              <span className="ml-1 text-sm font-medium text-slate-500">{dayInfo.orders === 1 ? "order" : "orders"}</span>
            </p>
            <p className="mt-1 text-sm tabular-nums text-slate-500">
              B {dayInfo.breakfast} · L {dayInfo.lunch} · D {dayInfo.dinner}
            </p>
            <p className="mt-2 text-xs font-semibold text-emerald-700">{dayInfo.delivered} delivered · {dayInfo.pending} pending</p>
          </div>
        )}

        <div className={`mt-auto flex gap-2 border-t border-slate-100 pt-3 ${collapsed ? "flex-col items-center" : "items-center"}`}>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh data"
            title="Refresh data"
            className={`flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-600 shadow-sm transition-all duration-200 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60 active:scale-95 ${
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
            className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-all duration-200 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 active:scale-95"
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1 px-2 py-1.5">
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
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 active:scale-95"
            >
              <span className={`relative flex h-9 w-16 items-center justify-center rounded-full transition-all duration-200 ${active ? "bg-gradient-to-r from-teal-100 to-teal-50 text-teal-800 shadow-sm" : "text-slate-500"}`}>
                <t.Icon className="text-lg" />
                <span
                  className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ring-2 ring-white ${
                    active ? "bg-gradient-to-r from-teal-600 to-teal-700 text-white shadow-sm" : "bg-slate-300 text-slate-700"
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

/* ------------------------------------------------------------------ */
/*  Page                                                                */
/* ------------------------------------------------------------------ */

export default function StaffDashboard() {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayInput());
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("orders");
  const [mealFilter, setMealFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [day, updateDay] = useDayState(date);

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

  const statusOf = useCallback((o) => day.status[o._id] || o.status_delivery || "pending", [day.status]);
  const setStatus = (id, value) => updateDay((p) => ({ ...p, status: { ...p.status, [id]: value } }));
  const togglePrep = (key) => updateDay((p) => ({ ...p, prep: { ...p.prep, [key]: !p.prep[key] } }));

  /* orders of the selected day (date + search, search also matches customer ID) */
  const dayOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => toDateInput(o.date) === date)
      .filter(
        (o) =>
          !q ||
          [o.customer?.name, o.customer?.phone, o.customer?.address, o.customer?.customerId].some((f) =>
            String(f ?? "").toLowerCase().includes(q)
          )
      )
      .sort((a, b) => String(a.customer?.name).localeCompare(String(b.customer?.name)));
  }, [orders, date, query]);

  /* list shown: day orders + meal and status filters */
  const shownOrders = useMemo(
    () =>
      dayOrders.filter((o) => {
        const m = MEALS.find((x) => x.key === mealFilter);
        if (m && !(Number(o[m.count]) > 0)) return false;
        if (statusFilter !== "all" && statusOf(o) !== statusFilter) return false;
        return true;
      }),
    [dayOrders, mealFilter, statusFilter, statusOf]
  );

  const totals = useMemo(() => sumMeals(dayOrders), [dayOrders]);
  const prevTotals = useMemo(
    () => sumMeals(orders.filter((o) => toDateInput(o.date) === addDays(date, -1))),
    [orders, date]
  );

  const groupCount = useMemo(() => new Set(dayOrders.map(areaOf)).size, [dayOrders]);
  const delivered = dayOrders.filter((o) => statusOf(o) === "delivered").length;
  const pending = dayOrders.length - delivered;

  const today = todayInput();
  const counts = { orders: dayOrders.length, route: groupCount, customers: customers.length };
  const dayInfo = {
    label: date === today ? "Today" : longDate(date) || "Selected day",
    orders: dayOrders.length,
    breakfast: totals.breakfast,
    lunch: totals.lunch,
    dinner: totals.dinner,
    delivered,
    pending,
  };
  const activeTab = TABS.find((t) => t.id === tab);

  const switchTab = (id) => {
    setTab(id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const dayHtml = () =>
    makeReport({
      title: `Orders – ${longDate(date)}`,
      subtitle: `${shownOrders.length} orders`,
      rows: shownOrders,
      showDate: false,
      statusOf,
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

  const showDateBar = tab !== "customers";

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[90rem] flex-col bg-gradient-to-br from-slate-50 via-white to-slate-50 md:flex-row">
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

      <main className="min-w-0 flex-1 space-y-4 overflow-x-clip p-4 pb-28 sm:space-y-6 sm:p-6 sm:pb-28 md:pb-6">
        {/* compact header */}
        <header className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-teal-700 via-teal-800 to-teal-900 px-5 py-4 text-white shadow-xl sm:px-7 sm:py-5">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTM2IDE0Yy02LjYyNyAwLTEyIDUuMzczLTEyIDEyczUuMzczIDEyIDEyIDEyIDEyLTUuMzczIDEyLTEyLTUuMzczLTEyLTEyLTEyeiIvPjwvZz48L2c+PC9zdmc+')] opacity-30" />
          <div className="relative min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-teal-200">Staff Dashboard</p>
            <h1 className="truncate text-xl font-bold sm:text-2xl">{activeTab.label}</h1>
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-teal-100 sm:text-sm">
              <FaRegCalendarAlt className="flex-none" />
              {showDateBar ? longDate(date) : activeTab.text}
              {showDateBar && date === today && (
                <span className="ml-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm">Today</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Refresh data"
            className="relative flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm transition-all duration-200 hover:bg-white/25 disabled:opacity-60 active:scale-95 md:hidden"
          >
            <FaSyncAlt className={`text-sm ${loading ? "animate-spin" : ""}`} />
          </button>
        </header>

        {/* date controls (orders + route) */}
        {showDateBar && (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-2 overflow-x-auto">
                <Chip active={date === addDays(today, -1)} onClick={() => setDate(addDays(today, -1))}>
                  <FaAngleLeft className="mr-1 text-xs" /> Yesterday
                </Chip>
                <Chip active={date === today} onClick={() => setDate(today)}>
                  Today
                </Chip>
                <Chip active={date === addDays(today, 1)} onClick={() => setDate(addDays(today, 1))}>
                  Tomorrow <FaAngleRight className="ml-1 text-xs" />
                </Chip>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous day"
                  onClick={() => setDate(addDays(date, -1))}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition-all hover:bg-slate-50 hover:border-slate-400 active:scale-95"
                >
                  <FaChevronLeft className="text-xs" />
                </button>
                <input
                  id="staff-date"
                  type="date"
                  aria-label="Select date"
                  value={date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-900 shadow-sm transition-all focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
                />
                <button
                  type="button"
                  aria-label="Next day"
                  onClick={() => setDate(addDays(date, 1))}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition-all hover:bg-slate-50 hover:border-slate-400 active:scale-95"
                >
                  <FaChevronRight className="text-xs" />
                </button>
              </div>
            </div>

            {tab === "orders" && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[12rem] flex-1 sm:max-w-md">
                  <FaSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name, ID, phone, address"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-11 pr-4 text-base shadow-sm transition-all focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15"
                  />
                </div>
                <div className="ml-auto grid grid-cols-2 gap-2 sm:flex">
                  <Btn variant="dark" onClick={onPrint} disabled={shownOrders.length === 0}>
                    <FaPrint className="text-sm" /> Print
                  </Btn>
                  <Btn onClick={onPDF} disabled={shownOrders.length === 0}>
                    <FaFilePdf className="text-sm" /> PDF
                  </Btn>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ---------------- ORDERS ---------------- */}
        {tab === "orders" && (
          <>
            <Overview orders={dayOrders.length} totals={totals} groupCount={groupCount} pending={pending} delivered={delivered} />
            <MealPrep totals={totals} prev={prevTotals} prep={day.prep} onToggle={togglePrep} />
            <ExtrasSummary orders={dayOrders} />
            <ExtrasByCategory orders={dayOrders} />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2 overflow-x-auto pb-1">
                <Chip active={mealFilter === "all"} onClick={() => setMealFilter("all")}>
                  All meals
                </Chip>
                {MEALS.map((m) => (
                  <Chip key={m.key} active={mealFilter === m.key} onClick={() => setMealFilter(m.key)}>
                    {m.label}
                  </Chip>
                ))}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <Chip active={statusFilter === "all"} onClick={() => setStatusFilter("all")}>
                  Any status
                </Chip>
                {STATUS.map((s) => (
                  <Chip key={s.id} active={statusFilter === s.id} onClick={() => setStatusFilter(s.id)}>
                    {s.label}
                  </Chip>
                ))}
              </div>
            </div>

            {loading ? (
              <Skeleton />
            ) : (
              <OrdersView rows={shownOrders} showDate={false} emptyText="No orders match this date and filters." statusOf={statusOf} onStatus={setStatus} />
            )}
          </>
        )}

        {/* ---------------- ROUTE ---------------- */}
        {tab === "route" && (loading ? <Skeleton /> : <RouteView orders={dayOrders} statusOf={statusOf} />)}

        {/* ---------------- CUSTOMERS ---------------- */}
        {tab === "customers" && (loading ? <Skeleton /> : <CustomersView customers={customers} orders={orders} />)}
      </main>

      <BottomNav tab={tab} counts={counts} onSelect={switchTab} />
    </div>
  );
}
