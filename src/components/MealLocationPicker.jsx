import { useState } from "react";
import { FaMapMarkerAlt, FaCheck, FaCopy } from "react-icons/fa";
import { LocationPanel } from "./DeliveryLocation";
import { hasLocation, mapsLink } from "../assets/utils/delivery";

const MEAL_META = {
  breakfast: { label: "Breakfast", icon: "🍳", tone: "bg-amber-50 border-amber-200 text-amber-900" },
  lunch: { label: "Lunch", icon: "🍛", tone: "bg-emerald-50 border-emerald-200 text-emerald-900" },
  dinner: { label: "Dinner", icon: "🍽️", tone: "bg-indigo-50 border-indigo-200 text-indigo-900" },
};

function ShortLocation({ location }) {
  if (!hasLocation(location)) {
    return <p className="text-xs font-medium text-slate-400">No location set</p>;
  }
  return (
    <div className="min-w-0">
      {location.address ? (
        <p className="truncate text-xs font-semibold text-slate-800">{location.address}</p>
      ) : (
        <p className="text-xs font-semibold tabular-nums text-slate-700">
          {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
        </p>
      )}
      {location.note && <p className="truncate text-[11px] text-slate-500">{location.note}</p>}
    </div>
  );
}

/**
 * Modern per-meal location selector.
 * mode: "same" | "different"
 * locations: { breakfast, lunch, dinner } each { lat, lng, note?, address? } | null
 * activeMeals: string[] e.g. ["breakfast","lunch"]
 */
export default function MealLocationPicker({
  mode,
  onModeChange,
  locations,
  onChange,
  activeMeals,
  defaultLocation,
}) {
  const [editing, setEditing] = useState(null); // meal key being edited

  const setMealLocation = async (meal, payload) => {
    onChange({ ...locations, [meal]: payload });
    setEditing(null);
    return true;
  };

  const copyFrom = (fromMeal, toMeal) => {
    if (!hasLocation(locations[fromMeal])) return;
    onChange({ ...locations, [toMeal]: { ...locations[fromMeal] } });
  };

  const applyDefaultToAll = () => {
    if (!hasLocation(defaultLocation)) return;
    const next = { ...locations };
    activeMeals.forEach((m) => {
      next[m] = { ...defaultLocation };
    });
    onChange(next);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Delivery location</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800">Where should we deliver each meal?</p>
        </div>
      </div>

      {/* Mode toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => onModeChange("same")}
          className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
            mode === "same" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          Same for all
        </button>
        <button
          type="button"
          onClick={() => onModeChange("different")}
          className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
            mode === "different" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          Different per meal
        </button>
      </div>

      {mode === "same" ? (
        <div className="space-y-2">
          <LocationPanel
            location={hasLocation(locations.breakfast) ? locations.breakfast : defaultLocation}
            allowDetect
            onSave={async (payload) => {
              const next = { breakfast: payload, lunch: payload, dinner: payload };
              onChange(next);
              return true;
            }}
          />
          {hasLocation(defaultLocation) && (
            <button
              type="button"
              onClick={applyDefaultToAll}
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              Use my saved profile location
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {activeMeals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
              Add at least one meal to set its delivery location.
            </p>
          ) : (
            activeMeals.map((meal) => {
              const meta = MEAL_META[meal];
              const loc = locations[meal];
              const isEditing = editing === meal;
              return (
                <div key={meal} className={`rounded-xl border p-3 ${meta.tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{meta.icon}</span>
                      <div>
                        <p className="text-sm font-bold">{meta.label}</p>
                        <ShortLocation location={loc} />
                      </div>
                    </div>
                    <div className="flex flex-none items-center gap-1.5">
                      {hasLocation(loc) && (
                        <a
                          href={mapsLink(loc.lat, loc.lng)}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg bg-white/80 p-2 text-sky-600 shadow-sm"
                          title="Open in Maps"
                        >
                          <FaMapMarkerAlt className="text-xs" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing(isEditing ? null : meal)}
                        className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm ring-1 ring-black/5 transition hover:bg-slate-50"
                      >
                        {isEditing ? "Close" : hasLocation(loc) ? "Change" : "Set location"}
                      </button>
                    </div>
                  </div>

                  {/* quick copy from other meals */}
                  {!isEditing && activeMeals.filter((m) => m !== meal && hasLocation(locations[m])).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {activeMeals
                        .filter((m) => m !== meal && hasLocation(locations[m]))
                        .map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => copyFrom(m, meal)}
                            className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-1 text-[10px] font-semibold text-slate-600 ring-1 ring-black/5 hover:bg-white"
                          >
                            <FaCopy className="text-[9px]" />
                            Same as {MEAL_META[m].label}
                          </button>
                        ))}
                    </div>
                  )}

                  {isEditing && (
                    <div className="mt-3 rounded-xl bg-white p-2 ring-1 ring-black/5">
                      <LocationPanel
                        location={hasLocation(loc) ? loc : defaultLocation}
                        allowDetect
                        onSave={(payload) => setMealLocation(meal, payload)}
                      />
                    </div>
                  )}

                  {hasLocation(loc) && !isEditing && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                      <FaCheck className="text-[9px]" /> Location ready
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
