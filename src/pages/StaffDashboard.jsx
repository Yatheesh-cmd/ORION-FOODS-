import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  FaMapMarkerAlt,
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
  FaRoute,
  FaCheck,
  FaStickyNote,
  FaLocationArrow,
  FaBoxes,
  FaClock,
  FaCircle,
  FaUtensils,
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
  {
    id: "pending",
    label: "Pending",
    cls: "bg-slate-100 text-slate-700 ring-slate-200/70",
    dot: "bg-slate-400",
    icon: FaClock,
    color: "text-slate-500",
  },
  {
    id: "preparing",
    label: "Preparing",
    cls: "bg-amber-50 text-amber-800 ring-amber-200/70",
    dot: "bg-amber-500",
    icon: FaCircle,
    color: "text-amber-500",
  },
  {
    id: "out",
    label: "Out for delivery",
    cls: "bg-sky-50 text-sky-800 ring-sky-200/70",
    dot: "bg-sky-500",
    icon: FaTruck,
    color: "text-sky-500",
  },
  {
    id: "delivered",
    label: "Delivered",
    cls: "bg-emerald-50 text-emerald-800 ring-emerald-200/70",
    dot: "bg-emerald-500",
    icon: FaCheck,
    color: "text-emerald-500",
  },
];

const statusMeta = (id) => STATUS.find((s) => s.id === id) || STATUS[0];

const MEALS = [
  {
    key: "breakfast",
    count: "breakfastCount",
    label: "Breakfast",
    short: "B",
    Icon: FaCoffee,
    on: "bg-amber-50 text-amber-800 ring-amber-200/60",
    solid: "bg-amber-100 text-amber-700",
    accent: "text-amber-600",
    rail: "bg-amber-400",
  },
  {
    key: "lunch",
    count: "lunchCount",
    label: "Lunch",
    short: "L",
    Icon: FaSun,
    on: "bg-sky-50 text-sky-800 ring-sky-200/60",
    solid: "bg-sky-100 text-sky-700",
    accent: "text-sky-600",
    rail: "bg-sky-400",
  },
  {
    key: "dinner",
    count: "dinnerCount",
    label: "Dinner",
    short: "D",
    Icon: FaMoon,
    on: "bg-indigo-50 text-indigo-800 ring-indigo-200/60",
    solid: "bg-indigo-100 text-indigo-700",
    accent: "text-indigo-600",
    rail: "bg-indigo-400",
  },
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

/* per-day staff state (status + prep checklist) */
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
/*  Small UI                                                           */
/* ------------------------------------------------------------------ */

const BTN = {
  primary:
    "bg-teal-600 text-white hover:bg-teal-700 shadow-sm shadow-teal-600/20 ring-1 ring-teal-600/10",
  dark: "bg-slate-900 text-white hover:bg-slate-800 shadow-sm shadow-slate-900/10",
  light:
    "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-sm",
};

function Btn({ variant = "primary", className = "", ...rest }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold tracking-tight transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98] ${BTN[variant]} ${className}`}
      {...rest}
    />
  );
}

function Chip({ active, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-[0.98] ${
        active
          ? "bg-slate-900 text-white shadow-sm shadow-slate-900/15"
          : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200/80 hover:bg-slate-50 hover:text-slate-900 hover:ring-slate-300"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function IconBtn({ className = "", ...rest }) {
  return (
    <button
      type="button"
      className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-all duration-150 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-95 ${className}`}
      {...rest}
    />
  );
}

function StatusSelect({ value, onChange }) {
  const m = statusMeta(value);
  const Icon = m.icon;
  return (
    <div className="relative inline-block">
      <select
        value={m.id}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Delivery status"
        className={`cursor-pointer appearance-none rounded-full py-1.5 pl-7 pr-3 text-xs font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${m.cls}`}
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-sky-50 font-medium text-sky-700 ring-1 ring-sky-200/70 transition hover:bg-sky-100 hover:ring-sky-300 active:scale-95 ${
        label ? "px-3.5 py-2 text-sm" : "h-9 w-9 flex-none"
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <FaMapMarkerAlt className="text-sm" />
      {label && "Map"}
    </a>
  );
}

function Avatar({ name, size = "h-10 w-10", text = "text-sm" }) {
  return (
    <span
      className={`flex flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-50 to-teal-100 font-semibold text-teal-800 ring-1 ring-teal-200/60 ${size} ${text}`}
    >
      {initials(name)}
    </span>
  );
}

function Empty({ Icon, title, text }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-16 text-center shadow-sm">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50 ring-1 ring-slate-100">
        <Icon className="text-xl text-slate-400" />
      </div>
      <p className="text-base font-semibold text-slate-800">{title}</p>
      {text && <p className="mt-1.5 text-sm text-slate-500">{text}</p>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/60" />
      ))}
    </div>
  );
}

function SectionTitle({ Icon, children, aside }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-800">
        {Icon && <Icon className="text-slate-400" />}
        {children}
      </h3>
      {aside}
    </div>
  );
}

/* Modal shell */
function Modal({ title, subtitle, onClose, actions, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/55 backdrop-blur-[3px]"
      />
      <div className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-slate-50 shadow-2xl shadow-slate-900/20 ring-1 ring-slate-200/80 sm:max-h-[88vh] sm:max-w-5xl sm:rounded-3xl">
        <div className="flex flex-none items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar name={title} size="h-11 w-11" text="text-base" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold tracking-tight text-slate-900">{title}</h2>
              <p className="truncate text-sm text-slate-500">{subtitle}</p>
            </div>
          </div>
          <IconBtn
            onClick={onClose}
            aria-label="Close"
            className="!border-transparent !shadow-none hover:!bg-slate-100"
          >
            <FaTimes />
          </IconBtn>
        </div>

        {actions && (
          <div className="flex flex-none flex-wrap items-center gap-2 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6">
            {actions}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Overview + Meal Prep                                               */
/* ------------------------------------------------------------------ */

function Overview({ orders, totals, groupCount, pending, delivered }) {
  const mealsTotal = totals.breakfast + totals.lunch + totals.dinner;
  const pct = orders ? Math.round((delivered / orders) * 100) : 0;
  const items = [
    {
      label: "Orders",
      value: orders,
      sub: `${delivered} delivered · ${pending} pending`,
      Icon: FaClipboardList,
    },
    {
      label: "Meals",
      value: mealsTotal,
      sub: `B ${totals.breakfast} · L ${totals.lunch} · D ${totals.dinner}`,
      Icon: FaBoxes,
    },
    {
      label: "Delivery areas",
      value: groupCount,
      sub: "grouped locations",
      Icon: FaMapMarkerAlt,
    },
    {
      label: "Pending",
      value: pending,
      sub: `${pct}% delivered`,
      Icon: FaTruck,
    },
  ];

  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-teal-900 text-white shadow-xl shadow-teal-900/15">
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {items.map((it, i) => (
          <div
            key={it.label}
            className={`flex items-center gap-3.5 p-4 sm:p-5 ${
              i % 2 === 1 ? "border-l border-white/10" : ""
            } ${i > 1 ? "border-t border-white/10 lg:border-t-0" : ""} ${
              i > 0 ? "lg:border-l lg:border-white/10" : ""
            }`}
          >
            <span className="hidden h-11 w-11 flex-none items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10 sm:flex">
              <it.Icon className="text-lg text-teal-100" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-teal-100/75">{it.label}</p>
              <p className="text-2xl font-bold leading-tight tabular-nums tracking-tight sm:text-3xl">
                {it.value}
              </p>
              <p className="truncate text-xs text-teal-100/65">{it.sub}</p>
            </div>
          </div>
        ))}
      </div>
      <div
        className="h-1.5 w-full bg-white/10"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Delivered"
      >
        <div
          className="h-full bg-emerald-400 transition-all duration-700 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </section>
  );
}

function Delta({ now, prev }) {
  const d = now - prev;
  if (d === 0) return <span className="text-slate-400">Same as yesterday</span>;
  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold ${
        d > 0 ? "text-emerald-700" : "text-rose-600"
      }`}
    >
      <span className="text-[10px]">{d > 0 ? "▲" : "▼"}</span>
      {Math.abs(d)} vs yesterday
    </span>
  );
}

function MealPrep({ totals, prev, prep, onToggle }) {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      {MEALS.map((m) => {
        const done = !!prep[m.key];
        const n = totals[m.key];
        return (
          <div
            key={m.key}
            className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-col sm:items-stretch sm:gap-0 sm:p-5"
          >
            <span
              className={`absolute inset-y-0 left-0 w-1 sm:inset-x-0 sm:inset-y-auto sm:top-0 sm:h-1 sm:w-auto ${m.rail}`}
            />
            <div className="flex flex-1 items-center gap-3 sm:flex-none sm:justify-between">
              <span
                className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${m.solid}`}
              >
                <m.Icon />
              </span>
              <div className="min-w-0 sm:hidden">
                <p className="text-sm font-semibold text-slate-800">{m.label}</p>
                <p className="text-xs">
                  <Delta now={n} prev={prev[m.key]} />
                </p>
              </div>
              <span className="ml-auto text-3xl font-bold leading-none tabular-nums tracking-tight text-slate-900 sm:ml-0 sm:text-4xl">
                {n}
              </span>
            </div>
            <div className="hidden sm:mt-3 sm:block">
              <p className="text-sm font-semibold text-slate-800">{m.label}</p>
              <p className="mt-0.5 text-xs">
                <Delta now={n} prev={prev[m.key]} />
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggle(m.key)}
              aria-pressed={done}
              className={`inline-flex flex-none items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-95 sm:mt-4 sm:py-2.5 sm:text-sm ${
                done
                  ? "bg-emerald-600 text-white ring-emerald-600 hover:bg-emerald-700"
                  : "bg-slate-50 text-slate-700 ring-slate-200/80 hover:bg-slate-100"
              }`}
            >
              {done ? (
                <FaCheck className="text-[11px]" />
              ) : (
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              )}
              {done ? "Prepared" : "Mark prepared"}
            </button>
          </div>
        );
      })}
    </section>
  );
}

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
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <SectionTitle Icon={FaUtensils}>Extras by category</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cats.map(([cat, v]) => (
          <div
            key={cat}
            className="rounded-xl bg-orange-50/80 p-3.5 ring-1 ring-orange-100/80"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold capitalize text-slate-800">{cat}</p>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold tabular-nums text-orange-800 ring-1 ring-orange-200/70">
                {v.total}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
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
/*  Orders table + cards                                               */
/* ------------------------------------------------------------------ */

function MealPill({ n, m }) {
  return (
    <span
      className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-sm font-bold tabular-nums ring-1 ring-inset ${
        n > 0 ? m.on : "bg-slate-50 text-slate-300 ring-slate-100"
      }`}
    >
      {n}
    </span>
  );
}

function OrdersTable({ rows, showDate, statusOf, onStatus }) {
  const s = sumMeals(rows);
  const th = "px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
  const td = "px-4 py-4 text-sm text-slate-700 align-top";
  const cols = (showDate ? 1 : 0) + 3;

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200/80">
        <thead className="bg-slate-50/80">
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
              <tr key={o._id} className="transition hover:bg-slate-50/70">
                {showDate && (
                  <td className={`${td} whitespace-nowrap text-slate-500`}>
                    {prettyDate(o.date)}
                  </td>
                )}
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <Avatar name={o.customer?.name} size="h-9 w-9" />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {o.customer?.name || "—"}
                      </p>
                      <a
                        href={o.customer?.phone ? `tel:${o.customer.phone}` : undefined}
                        className="whitespace-nowrap text-xs text-slate-500 transition hover:text-teal-700"
                      >
                        {o.customer?.phone || "—"}
                      </a>
                    </div>
                  </div>
                </td>
                <td className={`${td} max-w-[12rem] text-slate-600`}>
                  {o.customer?.address || "—"}
                </td>
                <td className={`${td} max-w-[16rem]`}>
                  <OrderLocations
                    order={o}
                    fallback={o.customer?.location}
                    variant="compact"
                  />
                </td>
                {MEALS.map((m) => (
                  <td key={m.key} className={`${td} text-center`}>
                    <MealPill n={Number(o[m.count] || 0)} m={m} />
                  </td>
                ))}
                <td className={`${td} max-w-[14rem]`}>
                  <OrderExtras order={o} />
                  {note && (
                    <p className="mt-1.5 flex gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 ring-1 ring-amber-100/80">
                      <FaStickyNote className="mt-0.5 flex-none text-amber-600" /> {note}
                    </p>
                  )}
                </td>
                {statusOf && (
                  <td className={td}>
                    <StatusSelect
                      value={statusOf(o)}
                      onChange={(v) => onStatus(o._id, v)}
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-50/80">
          <tr>
            <td colSpan={cols} className="px-4 py-3.5 text-sm font-semibold text-slate-900">
              Total · {rows.length} orders
            </td>
            <td className="px-4 py-3.5 text-center text-sm font-bold tabular-nums text-slate-900">
              {s.breakfast}
            </td>
            <td className="px-4 py-3.5 text-center text-sm font-bold tabular-nums text-slate-900">
              {s.lunch}
            </td>
            <td className="px-4 py-3.5 text-center text-sm font-bold tabular-nums text-slate-900">
              {s.dinner}
            </td>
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
    <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:shadow-md">
      <header className="flex items-start gap-3.5 p-4">
        <Avatar name={o.customer?.name} size="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-base font-semibold leading-tight text-slate-900">
                {o.customer?.name || "—"}
              </p>
              {showDate && (
                <p className="text-xs font-medium text-teal-700">{prettyDate(o.date)}</p>
              )}
            </div>
            {status && (
              <span
                className={`inline-flex flex-none items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${status.cls}`}
              >
                <StatusIcon className="text-[9px]" />
                {status.label}
              </span>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
            <FaPhoneAlt className="text-[10px] text-slate-400" /> {phone || "—"}
          </p>
          {address && (
            <p className="mt-0.5 text-sm leading-snug text-slate-600">{address}</p>
          )}
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 px-4">
        {MEALS.map((m) => {
          const n = Number(o[m.count] || 0);
          return (
            <div
              key={m.key}
              className={`flex items-center justify-between rounded-xl px-3 py-2 ring-1 ring-inset ${
                n > 0 ? m.on : "bg-slate-50 text-slate-300 ring-slate-100"
              }`}
            >
              <span className="flex flex-col gap-0.5">
                <m.Icon className={`text-xs ${n > 0 ? m.accent : ""}`} />
                <span className="text-[11px] font-medium">{m.label}</span>
              </span>
              <span className="text-2xl font-bold leading-none tabular-nums">{n}</span>
            </div>
          );
        })}
      </div>

      {(hasExtras || note) && (
        <div className="mx-4 mt-3 space-y-2 rounded-xl bg-orange-50/80 px-3 py-2.5 ring-1 ring-orange-100/80">
          {hasExtras && (
            <div>
              <p className="mb-1 text-xs font-semibold text-orange-800">Special extras</p>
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

      <div className="mx-4 mt-3 rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-slate-100">
        <p className="mb-1 text-xs font-semibold text-slate-500">Delivery location</p>
        <div className="[&_ul]:min-w-0">
          <OrderLocations order={o} fallback={loc} variant="compact" />
        </div>
      </div>

      <footer className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
        {phone && (
          <a
            href={`tel:${phone}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-95"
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
      <Empty
        Icon={FaClipboardList}
        title={emptyText}
        text="Try changing filters or selecting another date."
      />
    );
  }
  const s = sumMeals(rows);
  return (
    <>
      <div className="space-y-3 lg:hidden">
        {rows.map((o) => (
          <OrderCard
            key={o._id}
            o={o}
            showDate={showDate}
            statusOf={statusOf}
            onStatus={onStatus}
          />
        ))}
        <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-semibold text-white shadow-sm">
          <span>Total · {rows.length}</span>
          <span className="tabular-nums">
            B {s.breakfast} · L {s.lunch} · D {s.dinner}
          </span>
        </div>
      </div>
      <div className="hidden lg:block">
        <OrdersTable
          rows={rows}
          showDate={showDate}
          statusOf={statusOf}
          onStatus={onStatus}
        />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Route                                                              */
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
    ? `https://www.google.com/maps/dir/${stops
        .map((g) => `${g.coords.lat},${g.coords.lng}`)
        .join("/")}`
    : null;

  if (orders.length === 0) {
    return <Empty Icon={FaRoute} title="No deliveries on this date." />;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100/80">
            <FaRoute />
          </span>
          <div>
            <p className="text-base font-bold tracking-tight text-slate-900">
              {groups.length} delivery {groups.length === 1 ? "area" : "areas"} ·{" "}
              {orders.length} orders
            </p>
            <p className="text-sm text-slate-500">
              Opens Google Maps with up to 10 stops in order.
            </p>
          </div>
        </div>
        {routeUrl ? (
          <a
            href={routeUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-teal-600/20 transition hover:bg-teal-700 active:scale-[0.98]"
          >
            <FaRoute /> Start route in Google Maps
          </a>
        ) : (
          <span className="text-sm text-slate-500">No saved map locations for this day.</span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g, i) => {
          const s = sumMeals(g.orders);
          const done = g.orders.filter((o) => statusOf(o) === "delivered").length;
          const pct = Math.round((done / g.orders.length) * 100);
          return (
            <article
              key={g.key}
              className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-teal-600 text-sm font-bold text-white shadow-sm shadow-teal-600/20">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug text-slate-900">{g.key}</p>
                  <p className="text-sm text-slate-500">
                    {g.orders.length} {g.orders.length === 1 ? "order" : "orders"} · B{" "}
                    {s.breakfast} · L {s.lunch} · D {s.dinner}
                  </p>
                </div>
              </div>

              <ul className="mt-4 flex-1 divide-y divide-slate-100 text-sm">
                {g.orders.map((o) => (
                  <li key={o._id} className="flex items-center justify-between gap-2 py-2">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2 w-2 flex-none rounded-full ${
                          statusMeta(statusOf(o)).dot
                        }`}
                      />
                      <span className="truncate text-slate-700">
                        {o.customer?.name || "—"}
                      </span>
                    </span>
                    {o.customer?.phone && (
                      <a
                        href={`tel:${o.customer.phone}`}
                        aria-label={`Call ${o.customer?.name || "customer"}`}
                        className="flex-none rounded-full p-2 text-emerald-700 transition hover:bg-emerald-50"
                      >
                        <FaPhoneAlt className="text-xs" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>

              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-700 ease-out"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  {done}/{g.orders.length} delivered
                </span>
                {g.coords ? (
                  <a
                    href={mapsLink(g.coords.lat, g.coords.lng)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3.5 py-1.5 text-sm font-medium text-sky-700 ring-1 ring-sky-200/70 transition hover:bg-sky-100 active:scale-95"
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
/*  Customers                                                          */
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
      (c) =>
        !q ||
        [c.name, c.customerId, c.phone].some((f) =>
          String(f ?? "").toLowerCase().includes(q)
        )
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
  const reportSub = selected
    ? `${selected.customerId} · ${customerOrders.length} orders`
    : "";
  const html = () =>
    makeReport({
      title: reportTitle,
      subtitle: reportSub,
      rows: customerOrders,
      showDate: true,
    });
  const onPrint = () => printReport(html(), reportTitle);
  const onPDF = async () => {
    if (!selected) return;
    try {
      await downloadReportPDF(
        html(),
        `${selected.name.replace(/\s+/g, "_")}_orders.pdf`
      );
    } catch (err) {
      console.error("PDF error:", err);
      toast.error(err?.message || "Couldn't create the PDF");
    }
  };
  const closeModal = useCallback(() => setSelected(null), []);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="relative sm:w-96">
        <FaSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, ID or phone"
          className="w-full rounded-xl border border-slate-200/80 bg-white py-3 pl-11 pr-4 text-base shadow-sm transition focus:border-teal-500 focus:outline-none focus:ring-4 focus:ring-teal-500/15"
        />
      </div>

      {list.length === 0 ? (
        <Empty
          Icon={FaUsers}
          title="No customers found."
          text="Try a different search term."
        />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          {list.map((c) => {
            const st = stats[c._id];
            const last = st?.last;
            return (
              <li
                key={c._id}
                className="flex items-center justify-between gap-3 px-3 py-3.5 transition hover:bg-slate-50/80 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <Avatar name={c.name} size="h-11 w-11" text="text-base" />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-slate-900">
                      {c.name || "Unknown"}
                    </p>
                    <p className="truncate text-xs text-slate-500 sm:text-sm">
                      {c.customerId} · {c.phone || "no phone"} ·{" "}
                      <span className="font-semibold text-teal-700">
                        {st?.count || 0} orders
                      </span>
                    </p>
                    {last && (
                      <p className="truncate text-xs text-slate-500">
                        Last: {prettyDate(last.date)} · B {last.breakfastCount || 0} L{" "}
                        {last.lunchCount || 0} D {last.dinnerCount || 0}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-none items-center gap-2">
                  <LocationButton location={c.location} />
                  <Btn
                    variant="primary"
                    className="!px-3.5 !py-2"
                    onClick={() => setSelected(c)}
                  >
                    View<span className="hidden sm:inline"> orders</span>
                  </Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <Modal
          title={selected.name || "Customer"}
          subtitle={`${selected.customerId} · ${customerOrders.length} orders`}
          onClose={closeModal}
          actions={
            <>
              {selected.phone && (
                <a
                  href={`tel:${selected.phone}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-95"
                >
                  <FaPhoneAlt className="text-xs" /> Call
                </a>
              )}
              {hasLocation(selected.location) && (
                <a
                  href={mapsLink(selected.location.lat, selected.location.lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3.5 py-2 text-sm font-medium text-sky-700 ring-1 ring-sky-200/70 transition hover:bg-sky-100 active:scale-95"
                >
                  <FaMapMarkerAlt className="text-xs" /> Map
                </a>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <select
                  value={sortDir}
                  onChange={(e) => setSortDir(e.target.value)}
                  aria-label="Sort by date"
                  className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-4 focus:ring-teal-500/15"
                >
                  <option value="desc">Date: newest first</option>
                  <option value="asc">Date: oldest first</option>
                </select>
                <Btn
                  variant="dark"
                  className="!py-2"
                  onClick={onPrint}
                  disabled={customerOrders.length === 0}
                >
                  <FaPrint className="text-sm" /> Print
                </Btn>
                <Btn
                  className="!py-2"
                  onClick={onPDF}
                  disabled={customerOrders.length === 0}
                >
                  <FaFilePdf className="text-sm" /> PDF
                </Btn>
              </div>
            </>
          }
        >
          <OrdersView
            rows={customerOrders}
            showDate
            emptyText="This customer has no orders yet."
          />
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Navigation + Print & Download sidebar panel                        */
/* ------------------------------------------------------------------ */

function SideNavItem({ tab, active, count, collapsed, onClick }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-label={collapsed ? `${tab.label} (${count})` : undefined}
      onClick={onClick}
      className={`group relative flex items-center rounded-xl text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
        collapsed ? "h-11 w-11 justify-center self-center" : "w-full gap-3 px-3 py-2.5"
      } ${
        active
          ? "bg-teal-50 text-teal-900 ring-1 ring-teal-100/80"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-teal-600"
        />
      )}
      <span
        className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg transition ${
          active
            ? "bg-teal-600 text-white shadow-sm shadow-teal-600/20"
            : "bg-slate-100 text-slate-500 group-hover:bg-white"
        }`}
      >
        <tab.Icon className="text-[15px]" />
      </span>
      {!collapsed && (
        <>
          <span className="flex-1 truncate text-left">{tab.label}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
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
          className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-sm font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {tab.label} · {count}
        </span>
      )}
    </button>
  );
}

function Sidebar({
  tab,
  counts,
  dayInfo,
  collapsed,
  refreshing,
  onToggle,
  onSelect,
  onRefresh,
  onPrint,
  onPDF,
  canExport,
}) {
  return (
    <aside
      className={`hidden flex-none border-r border-slate-200/80 bg-white transition-[width] duration-300 md:block ${
        collapsed ? "w-[4.75rem]" : "w-64"
      }`}
    >
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col gap-5 p-3">
        {/* brand */}
        <div
          className={`flex items-center gap-3 ${
            collapsed ? "justify-center" : "px-1 pt-1"
          }`}
        >
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-md shadow-teal-900/20">
            <FaTruck className="text-lg" />
          </span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-medium text-slate-400">Staff</p>
              <h2 className="truncate text-lg font-bold tracking-tight text-slate-900">
                Dashboard
              </h2>
            </div>
          )}
        </div>

        {/* nav */}
        <nav
          role="tablist"
          aria-label="Staff sections"
          aria-orientation="vertical"
          className="flex flex-col gap-1.5"
        >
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

        {/* day summary */}
        {!collapsed && (
          <div className="rounded-2xl bg-slate-50/80 p-4 ring-1 ring-slate-200/70">
            <p className="text-sm font-semibold text-slate-700">{dayInfo.label}</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums tracking-tight text-slate-900">
              {dayInfo.orders}
              <span className="ml-1 text-sm font-medium text-slate-500">
                {dayInfo.orders === 1 ? "order" : "orders"}
              </span>
            </p>
            <p className="mt-1 text-sm tabular-nums text-slate-500">
              B {dayInfo.breakfast} · L {dayInfo.lunch} · D {dayInfo.dinner}
            </p>
            <p className="mt-2 text-xs font-semibold text-emerald-700">
              {dayInfo.delivered} delivered · {dayInfo.pending} pending
            </p>
          </div>
        )}

        {/* Print & Download panel (sidebar column) */}
        {!collapsed && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm font-semibold tracking-tight text-slate-800">
              Print &amp; Download
            </p>
            <div className="flex flex-col gap-2">
              <Btn
                variant="dark"
                className="w-full !py-2.5"
                onClick={onPrint}
                disabled={!canExport}
              >
                <FaPrint className="text-sm" />
                Print
              </Btn>
              <Btn
                className="w-full !py-2.5"
                onClick={onPDF}
                disabled={!canExport}
              >
                <FaFilePdf className="text-sm" />
                Download PDF
              </Btn>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
              Exports the current day’s filtered orders.
            </p>
          </div>
        )}

        {/* footer actions */}
        <div
          className={`mt-auto flex gap-2 border-t border-slate-100 pt-3 ${
            collapsed ? "flex-col items-center" : "items-center"
          }`}
        >
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh data"
            title="Refresh data"
            className={`flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-60 active:scale-95 ${
              collapsed ? "h-11 w-11" : "flex-1 px-3.5 py-2.5"
            }`}
          >
            <FaSyncAlt className={`text-sm ${refreshing ? "animate-spin" : ""}`} />
            {!collapsed && (refreshing ? "Refreshing…" : "Refresh data")}
          </button>
          <IconBtn
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="!h-11 !w-11 !text-slate-500"
          >
            {collapsed ? (
              <FaChevronRight className="text-sm" />
            ) : (
              <FaChevronLeft className="text-sm" />
            )}
          </IconBtn>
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 shadow-[0_-4px_24px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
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
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-95"
            >
              <span
                className={`relative flex h-9 w-16 items-center justify-center rounded-full transition ${
                  active ? "bg-teal-100 text-teal-800" : "text-slate-500"
                }`}
              >
                <t.Icon className="text-lg" />
                <span
                  className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ring-2 ring-white ${
                    active ? "bg-teal-600 text-white" : "bg-slate-300 text-slate-700"
                  }`}
                >
                  {counts[t.id]}
                </span>
              </span>
              <span className={active ? "font-semibold text-teal-800" : "text-slate-500"}>
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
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
    const orderList =
      o.status === "fulfilled" && Array.isArray(o.value.data) ? o.value.data : [];
    const customerList =
      c.status === "fulfilled" && Array.isArray(c.value.data) ? c.value.data : [];
    if (o.status === "rejected") toast.error("Couldn't load orders");

    const map = new Map();
    orderList.forEach((x) => x.customer?._id && map.set(x.customer._id, x.customer));
    customerList.forEach((x) => map.set(x._id, { ...map.get(x._id), ...x }));

    setCustomers(
      [...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)))
    );
    setOrders(
      orderList.map((x) => ({
        ...x,
        customer: map.get(x.customer?._id) || x.customer,
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const statusOf = useCallback(
    (o) => day.status[o._id] || o.status_delivery || "pending",
    [day.status]
  );
  const setStatus = (id, value) =>
    updateDay((p) => ({ ...p, status: { ...p.status, [id]: value } }));
  const togglePrep = (key) =>
    updateDay((p) => ({ ...p, prep: { ...p.prep, [key]: !p.prep[key] } }));

  const dayOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => toDateInput(o.date) === date)
      .filter(
        (o) =>
          !q ||
          [o.customer?.name, o.customer?.phone, o.customer?.address, o.customer?.customerId].some(
            (f) => String(f ?? "").toLowerCase().includes(q)
          )
      )
      .sort((a, b) => String(a.customer?.name).localeCompare(String(b.customer?.name)));
  }, [orders, date, query]);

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
  const counts = {
    orders: dayOrders.length,
    route: groupCount,
    customers: customers.length,
  };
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
  const canExport = shownOrders.length > 0;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[90rem] flex-col bg-slate-50 md:flex-row">
      <Sidebar
        tab={tab}
        counts={counts}
        dayInfo={dayInfo}
        collapsed={collapsed}
        refreshing={loading}
        onToggle={toggleSidebar}
        onSelect={switchTab}
        onRefresh={load}
        onPrint={onPrint}
        onPDF={onPDF}
        canExport={canExport}
      />

      <main className="min-w-0 flex-1 space-y-4 overflow-x-clip p-4 pb-28 sm:space-y-5 sm:p-6 sm:pb-28 md:pb-6">
        {/* page header */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activeTab.label}
            </h1>
            <p className="mt-1 flex items-center gap-2 truncate text-sm text-slate-500">
              <FaRegCalendarAlt className="flex-none text-slate-400" />
              <span className="truncate">
                {showDateBar ? longDate(date) : activeTab.text}
              </span>
              {showDateBar && date === today && (
                <span className="flex-none rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                  Today
                </span>
              )}
            </p>
          </div>
          <IconBtn
            onClick={load}
            disabled={loading}
            aria-label="Refresh data"
            className="md:!hidden"
          >
            <FaSyncAlt className={`text-sm ${loading ? "animate-spin" : ""}`} />
          </IconBtn>
        </header>

        {/* toolbar: date + search only (Print/PDF moved to sidebar) */}
        {showDateBar && (
          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-2 overflow-x-auto">
                <Chip
                  active={date === addDays(today, -1)}
                  onClick={() => setDate(addDays(today, -1))}
                >
                  Yesterday
                </Chip>
                <Chip active={date === today} onClick={() => setDate(today)}>
                  Today
                </Chip>
                <Chip
                  active={date === addDays(today, 1)}
                  onClick={() => setDate(addDays(today, 1))}
                >
                  Tomorrow
                </Chip>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <IconBtn
                  aria-label="Previous day"
                  onClick={() => setDate(addDays(date, -1))}
                >
                  <FaChevronLeft className="text-xs" />
                </IconBtn>
                <input
                  id="staff-date"
                  type="date"
                  aria-label="Select date"
                  value={date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200/80 bg-white px-3 text-base font-medium text-slate-900 shadow-sm transition focus:border-teal-500 focus:outline-none focus:ring-4 focus:ring-teal-500/15"
                />
                <IconBtn
                  aria-label="Next day"
                  onClick={() => setDate(addDays(date, 1))}
                >
                  <FaChevronRight className="text-xs" />
                </IconBtn>
              </div>
            </div>

            {tab === "orders" && (
              <div className="border-t border-slate-100 pt-3">
                <div className="relative w-full sm:max-w-md">
                  <FaSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name, ID, phone, address"
                    className="h-10 w-full rounded-xl border border-slate-200/80 bg-slate-50 pl-11 pr-4 text-base transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-500/15"
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {/* ---------------- ORDERS ---------------- */}
        {tab === "orders" && (
          <>
            <Overview
              orders={dayOrders.length}
              totals={totals}
              groupCount={groupCount}
              pending={pending}
              delivered={delivered}
            />
            <MealPrep
              totals={totals}
              prev={prevTotals}
              prep={day.prep}
              onToggle={togglePrep}
            />
            <ExtrasSummary orders={dayOrders} />
            <ExtrasByCategory orders={dayOrders} />

            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                <Chip
                  active={mealFilter === "all"}
                  onClick={() => setMealFilter("all")}
                >
                  All meals
                </Chip>
                {MEALS.map((m) => (
                  <Chip
                    key={m.key}
                    active={mealFilter === m.key}
                    onClick={() => setMealFilter(m.key)}
                  >
                    {m.label}
                  </Chip>
                ))}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                <Chip
                  active={statusFilter === "all"}
                  onClick={() => setStatusFilter("all")}
                >
                  Any status
                </Chip>
                {STATUS.map((s) => (
                  <Chip
                    key={s.id}
                    active={statusFilter === s.id}
                    onClick={() => setStatusFilter(s.id)}
                  >
                    {s.label}
                  </Chip>
                ))}
              </div>
            </div>

            {loading ? (
              <Skeleton />
            ) : (
              <OrdersView
                rows={shownOrders}
                showDate={false}
                emptyText="No orders match this date and filters."
                statusOf={statusOf}
                onStatus={setStatus}
              />
            )}
          </>
        )}

        {/* ---------------- ROUTE ---------------- */}
        {tab === "route" &&
          (loading ? <Skeleton /> : <RouteView orders={dayOrders} statusOf={statusOf} />)}

        {/* ---------------- CUSTOMERS ---------------- */}
        {tab === "customers" &&
          (loading ? (
            <Skeleton />
          ) : (
            <CustomersView customers={customers} orders={orders} />
          ))}
      </main>

      <BottomNav tab={tab} counts={counts} onSelect={switchTab} />
    </div>
  );
}
