import { FaMapMarkerAlt, FaExternalLinkAlt } from "react-icons/fa";
import { hasLocation, mapsLink } from "../assets/utils/delivery";

export const MEAL_ORDER = [
  { key: "breakfast", count: "breakfastCount", label: "Breakfast", short: "B", pill: "bg-amber-100 text-amber-800 ring-amber-200" },
  { key: "lunch", count: "lunchCount", label: "Lunch", short: "L", pill: "bg-emerald-100 text-emerald-800 ring-emerald-200" },
  { key: "dinner", count: "dinnerCount", label: "Dinner", short: "D", pill: "bg-indigo-100 text-indigo-800 ring-indigo-200" },
];

/* Groups the meals of an order by delivery spot:
   breakfast + lunch at A, dinner at B  ->  [{meals:[B,L], loc:A}, {meals:[D], loc:B}] */
export function locationGroups(order, fallback = null) {
  const locs = order?.locations || {};
  const groups = [];
  MEAL_ORDER.forEach((m) => {
    if (!(Number(order?.[m.count]) > 0)) return;
    const own = hasLocation(locs[m.key]) ? locs[m.key] : null;
    const loc = own || (hasLocation(fallback) ? fallback : null);
    const id = loc ? `${Number(loc.lat).toFixed(6)},${Number(loc.lng).toFixed(6)}` : "none";
    const found = groups.find((g) => g.id === id);
    if (found) found.meals.push(m);
    else groups.push({ id, loc, meals: [m] });
  });
  return groups;
}

export const locationText = (loc) =>
  !loc ? "Not set" : loc.address || `${Number(loc.lat).toFixed(5)}, ${Number(loc.lng).toFixed(5)}`;

/* Plain text version, used in printed / PDF reports */
export const groupsText = (order, fallback) =>
  locationGroups(order, fallback)
    .map((g) => `${g.meals.map((m) => m.label).join(" + ")}: ${locationText(g.loc)}`)
    .join("  |  ");

function MealPills({ meals }) {
  return (
    <span className="flex flex-none flex-wrap gap-1">
      {meals.map((m) => (
        <span
          key={m.key}
          title={m.label}
          className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md px-1.5 text-xs font-bold ring-1 ring-inset ${m.pill}`}
        >
          {m.short}
        </span>
      ))}
    </span>
  );
}

function MapLink({ loc, className = "" }) {
  if (!hasLocation(loc)) return null;
  return (
    <a
      href={mapsLink(loc.lat, loc.lng)}
      target="_blank"
      rel="noreferrer"
      title="Open in Maps"
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex flex-none items-center justify-center rounded-lg bg-sky-50 text-sky-700 ring-1 ring-sky-100 transition hover:bg-sky-100 ${className}`}
    >
      <FaExternalLinkAlt className="text-[10px]" />
    </a>
  );
}

/**
 * variant "compact" -> for table cells
 * variant "card"    -> for modals (full labels, note, map button)
 */
export function OrderLocations({ order, fallback = null, variant = "compact" }) {
  const groups = locationGroups(order, fallback);
  if (groups.length === 0) return <span className="text-sm text-slate-400">—</span>;

  if (variant === "compact") {
    return (
      <ul className="min-w-[14rem] space-y-1.5">
        {groups.map((g) => (
          <li key={g.id} className="flex items-start gap-2">
            <MealPills meals={g.meals} />
            <span className={`min-w-0 flex-1 break-words text-sm ${g.loc ? "text-slate-700" : "text-red-500"}`}>
              {locationText(g.loc)}
            </span>
            <MapLink loc={g.loc} className="h-7 w-7" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-2.5">
      {groups.length > 1 && (
        <p className="text-xs font-semibold text-amber-700">
          Delivered to {groups.length} different locations
        </p>
      )}
      {groups.map((g) => (
        <div key={g.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <FaMapMarkerAlt />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">
              {g.meals.map((m) => m.label).join(" + ")}
            </p>
            <p className={`mt-0.5 break-words text-sm ${g.loc ? "text-slate-600" : "text-red-500"}`}>
              {locationText(g.loc)}
            </p>
            {g.loc?.note && <p className="mt-0.5 text-xs text-slate-500">Note: {g.loc.note}</p>}
          </div>
          {g.loc && (
            <a
              href={mapsLink(g.loc.lat, g.loc.lng)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex flex-none items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
            >
              Map <FaExternalLinkAlt className="text-[9px]" />
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
