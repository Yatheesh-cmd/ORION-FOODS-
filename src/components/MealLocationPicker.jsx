import { useState } from "react";
import {
  FaMapMarkerAlt,
  FaCheck,
  FaCopy,
  FaCoffee,
  FaSun,
  FaMoon,
  FaLocationArrow,
  FaPen,
  FaExclamationCircle,
} from "react-icons/fa";
import { MapPicker, useLocationAddress } from "./DeliveryLocation";
import { hasLocation, mapsLink } from "../assets/utils/delivery";

const ALL_MEALS = ["breakfast", "lunch", "dinner"];

const MEAL_META = {
  breakfast: { label: "Breakfast", Icon: FaCoffee, tone: "border-amber-200 bg-amber-50", chip: "bg-amber-100 text-amber-700" },
  lunch: { label: "Lunch", Icon: FaSun, tone: "border-emerald-200 bg-emerald-50", chip: "bg-emerald-100 text-emerald-700" },
  dinner: { label: "Dinner", Icon: FaMoon, tone: "border-indigo-200 bg-indigo-50", chip: "bg-indigo-100 text-indigo-700" },
};

const sameSpot = (a, b) => hasLocation(a) && hasLocation(b) && a.lat === b.lat && a.lng === b.lng;

function AddressText({ location }) {
  const { address, loading } = useLocationAddress(location);
  if (loading) return <span className="text-slate-400">Finding address…</span>;
  if (address) return <>{address}</>;
  return (
    <>
      {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
    </>
  );
}

function LocationLine({ location }) {
  return (
    <div className="min-w-0">
      <p className="line-clamp-2 break-words text-xs font-semibold text-slate-800">
        <AddressText location={location} />
      </p>
      {location.note && <p className="truncate text-[11px] text-slate-500">{location.note}</p>}
    </div>
  );
}

const SMALL_BTN =
  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95";

/**
 * Per-meal location selector (compact, opens the map directly).
 * mode: "same" | "different"
 * locations: { breakfast, lunch, dinner } each { lat, lng, note?, address? } | null
 * activeMeals: ["breakfast","lunch"] ...
 */
export default function MealLocationPicker({
  mode,
  onModeChange,
  locations,
  onChange,
  activeMeals,
  defaultLocation,
}) {
  const [picker, setPicker] = useState(null); // { target: "all" | meal, auto: boolean }

  /* the location shared by the ordered meals (first one that has a pin) */
  const pool = activeMeals.length ? activeMeals : ALL_MEALS;
  const sameLoc = pool.map((m) => locations[m]).find(hasLocation) || null;

  const pickerSource = !picker ? null : picker.target === "all" ? sameLoc : locations[picker.target];
  const pickerInitial = hasLocation(pickerSource)
    ? pickerSource
    : hasLocation(defaultLocation)
    ? defaultLocation
    : null;

  const applyPicked = async (payload) => {
    if (!picker) return true;
    if (picker.target === "all") {
      onChange({ breakfast: payload, lunch: payload, dinner: payload });
    } else {
      onChange({ ...locations, [picker.target]: payload });
    }
    return true; // the map closes itself after this
  };

  const copyFrom = (fromMeal, toMeal) => {
    if (!hasLocation(locations[fromMeal])) return;
    onChange({ ...locations, [toMeal]: { ...locations[fromMeal] } });
  };

  const useProfileForAll = () => {
    if (!hasLocation(defaultLocation)) return;
    onChange({
      breakfast: { ...defaultLocation },
      lunch: { ...defaultLocation },
      dinner: { ...defaultLocation },
    });
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Delivery location</p>
        <p className="mt-0.5 text-sm font-semibold text-slate-800">Where should we deliver each meal?</p>
      </div>

      {/* mode toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
        {[
          ["same", "Same for all"],
          ["different", "Different per meal"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onModeChange(id)}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
              mode === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "same" ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex items-start gap-2.5">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-white text-sm text-sky-600 shadow-sm">
              <FaMapMarkerAlt />
            </span>
            <div className="min-w-0 flex-1">
              {sameLoc ? (
                <>
                  <LocationLine location={sameLoc} />
                  <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                    <FaCheck className="text-[9px]" /> Used for every meal
                  </p>
                </>
              ) : (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <FaExclamationCircle /> Location not set
                </p>
              )}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setPicker({ target: "all", auto: true })}
              className={`${SMALL_BTN} bg-slate-900 text-white hover:bg-slate-700`}
            >
              <FaLocationArrow /> My current location
            </button>
            <button
              type="button"
              onClick={() => setPicker({ target: "all", auto: false })}
              className={`${SMALL_BTN} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
            >
              <FaPen /> {sameLoc ? "Change on map" : "Choose on map"}
            </button>
            {hasLocation(defaultLocation) && !sameSpot(sameLoc, defaultLocation) && (
              <button
                type="button"
                onClick={useProfileForAll}
                className={`${SMALL_BTN} text-sky-700 hover:underline`}
              >
                Use saved profile location
              </button>
            )}
          </div>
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
              const MealIcon = meta.Icon;
              const loc = locations[meal];
              const has = hasLocation(loc);
              const copyOptions = activeMeals.filter(
                (m) => m !== meal && hasLocation(locations[m]) && !sameSpot(locations[m], loc)
              );

              return (
                <div key={meal} className={`rounded-xl border p-2.5 ${meta.tone}`}>
                  <div className="flex items-start gap-2.5">
                    <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg ${meta.chip}`}>
                      <MealIcon />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-tight text-slate-900">{meta.label}</p>
                      {has ? (
                        <LocationLine location={loc} />
                      ) : (
                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <FaExclamationCircle /> Location not set
                        </p>
                      )}
                    </div>
                    <div className="flex flex-none items-center gap-1.5">
                      {has && (
                        <a
                          href={mapsLink(loc.lat, loc.lng)}
                          target="_blank"
                          rel="noreferrer"
                          title="Open in Maps"
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sky-600 shadow-sm ring-1 ring-black/5"
                        >
                          <FaMapMarkerAlt className="text-xs" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setPicker({ target: meal, auto: false })}
                        className={`${SMALL_BTN} bg-white text-slate-700 shadow-sm ring-1 ring-black/5 hover:bg-slate-50`}
                      >
                        {has ? "Change" : "Set location"}
                      </button>
                    </div>
                  </div>

                  {copyOptions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {copyOptions.map((m) => (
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
                </div>
              );
            })
          )}
        </div>
      )}

      {picker && (
        <MapPicker
          key={picker.target}
          initial={pickerInitial ? { lat: pickerInitial.lat, lng: pickerInitial.lng } : null}
          initialNote={pickerInitial?.note || ""}
          autoLocate={picker.auto}
          allowDetect
          onClose={() => setPicker(null)}
          onConfirm={applyPicked}
        />
      )}
    </div>
  );
}
