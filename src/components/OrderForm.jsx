import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import API from "../services/api";
import { PRICE, formatINR, normalCost } from "../assets/utils/pricing";
import { pincodeMessage, hasLocation } from "../assets/utils/delivery";
import { useBackClose } from "../assets/utils/backClose";
import { useCustomerDelivery } from "../components/DeliveryLocation";
import MealLocationPicker from "../components/MealLocationPicker";
import { ExtraPicker, useExtraItems, buildExtras, snapshotsOf, qtyOf } from "../components/Extras";
import {
  MEAL_KEYS,
  MEAL_LABEL,
  addDays,
  todayIST,
  isMealOpen,
  closedMessage,
  dateKey,
  openUntil,
  useNow,
} from "../assets/utils/cutoff";

/* Day prices (keep in sync with the backend). */
const FULL_DAY_COMBO = 200;
const TWO_MEAL_COMBO = 145;

const dayBreakdown = (b, l, d) => {
  const sets = Math.min(b, l, d);
  const rest = { breakfast: b - sets, lunch: l - sets, dinner: d - sets };
  let total = sets * FULL_DAY_COMBO;
  let pairs = 0;

  const kinds = Object.keys(rest).filter((k) => rest[k] > 0);
  if (kinds.length === 2) {
    const [m1, m2] = kinds;
    pairs = Math.min(rest[m1], rest[m2]);
    total += pairs * Math.min(TWO_MEAL_COMBO, PRICE[m1] + PRICE[m2]);
    rest[m1] -= pairs;
    rest[m2] -= pairs;
  }

  total += normalCost(rest.breakfast, rest.lunch, rest.dinner);
  return { total, sets, pairs };
};

const MEALS = [
  { key: "breakfast", icon: "🍳", tile: "from-amber-100 to-orange-100", ring: "ring-orange-300" },
  { key: "lunch", icon: "🍛", tile: "from-green-100 to-emerald-100", ring: "ring-emerald-300" },
  { key: "dinner", icon: "🍽️", tile: "from-indigo-100 to-purple-100", ring: "ring-purple-300" },
];

const COMBOS = [
  { label: "Breakfast + Lunch", meals: ["breakfast", "lunch"] },
  { label: "Breakfast + Dinner", meals: ["breakfast", "dinner"] },
  { label: "Breakfast + Lunch + Dinner", meals: ["breakfast", "lunch", "dinner"] },
];

const STEP_LABEL = { meals: "Meals", extras: "Extras", delivery: "Delivery" };

const emptyLocs = () => ({ breakfast: null, lunch: null, dinner: null });

const defaultDate = () => {
  const tomorrow = addDays(todayIST(), 1);
  return isMealOpen(tomorrow, "dinner") ? tomorrow : addDays(tomorrow, 1);
};

export default function OrderForm({ customer, order, onClose, onSuccess }) {
  const editing = Boolean(order);
  const now = useNow();
  const delivery = useCustomerDelivery(true);
  const blocked = !editing && !delivery.loading && !delivery.deliverable;
  const original = editing
    ? { breakfast: order.breakfastCount, lunch: order.lunchCount, dinner: order.dinnerCount }
    : { breakfast: 0, lunch: 0, dinner: 0 };

  /* phone / browser BACK closes this form instead of leaving the page
     (when the map is open on top, back closes only the map) */
  useBackClose(true, onClose);

  /* keep the page behind the form from scrolling */
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const [date, setDate] = useState(editing ? dateKey(order.date) : defaultDate());
  const [counts, setCounts] = useState(original);
  const [loading, setLoading] = useState(false);
  const [booked, setBooked] = useState(() => new Set());
  const [step, setStep] = useState("meals");
  const scrollRef = useRef(null);

  /* special extras (boiled egg, fish curry ...) */
  const { items: extraItems, loading: extrasLoading } = useExtraItems(true);
  const [extraQty, setExtraQty] = useState(() => qtyOf(order));
  const extraSnaps = useMemo(() => snapshotsOf(order), [order]);

  /* location mode + per-meal locations */
  const [locMode, setLocMode] = useState(() => {
    if (!editing || !order?.locations) return "same";
    const locs = order.locations;
    const vals = ["breakfast", "lunch", "dinner"]
      .map((k) => locs[k])
      .filter(hasLocation)
      .map((l) => `${l.lat},${l.lng}`);
    const unique = new Set(vals);
    return unique.size > 1 ? "different" : "same";
  });

  const [locations, setLocations] = useState(() => {
    if (editing && order?.locations) {
      return {
        breakfast: order.locations.breakfast || null,
        lunch: order.locations.lunch || null,
        dinner: order.locations.dinner || null,
      };
    }
    return emptyLocs();
  });

  /* seed from the profile location when nothing is chosen yet */
  useEffect(() => {
    if (editing) return;
    if (!hasLocation(delivery.location)) return;
    setLocations((prev) => {
      const hasAny = hasLocation(prev.breakfast) || hasLocation(prev.lunch) || hasLocation(prev.dinner);
      if (hasAny) return prev;
      const seed = { ...delivery.location };
      return { breakfast: seed, lunch: seed, dinner: seed };
    });
  }, [delivery.location, editing]);

  useEffect(() => {
    if (editing) return undefined;
    let alive = true;
    (async () => {
      try {
        const { data } = await API.get("/orders/my");
        if (!alive) return;
        const set = new Set((Array.isArray(data) ? data : []).map((o) => dateKey(o.date)));
        setBooked(set);
        setDate((current) => {
          let d = current;
          for (let i = 0; i < 60 && set.has(d); i += 1) d = addDays(d, 1);
          if (d !== current) {
            setCounts({ breakfast: 0, lunch: 0, dinner: 0 });
            setExtraQty({});
          }
          return d;
        });
      } catch {
        /* server still blocks duplicates */
      }
    })();
    return () => {
      alive = false;
    };
  }, [editing]);

  const dateTaken = !editing && booked.has(date);

  const open = (meal, d = date) => isMealOpen(d, meal, now);

  const activeMeals = useMemo(
    () => MEAL_KEYS.filter((k) => Number(counts[k] || 0) > 0),
    [counts]
  );

  /* the Extras step only appears when some extra can be chosen for the ordered meals */
  const hasExtras = useMemo(
    () =>
      activeMeals.some((meal) => extraItems.some((i) => i.active !== false && (i.meals || []).includes(meal))) ||
      Object.keys(extraSnaps).some((k) => activeMeals.includes(k.split(":")[0])),
    [activeMeals, extraItems, extraSnaps]
  );

  const steps = useMemo(() => ["meals", ...(hasExtras ? ["extras"] : []), "delivery"], [hasExtras]);
  const stepIndex = Math.max(0, steps.indexOf(step));
  const isLast = stepIndex === steps.length - 1;

  /* every step starts at the top */
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [step]);

  const change = (meal, delta) => {
    if (!open(meal)) return toast.error(closedMessage(date, meal));
    setCounts((c) => ({ ...c, [meal]: Math.max(0, Math.min(20, c[meal] + delta)) }));
  };

  const changeExtra = (key, delta) => {
    const meal = key.split(":")[0];
    if (!open(meal)) return toast.error(closedMessage(date, meal));
    setExtraQty((q) => ({ ...q, [key]: Math.max(0, Math.min(20, (q[key] || 0) + delta)) }));
  };

  const pickCombo = (meals) => {
    const blockedMeal = meals.find((m) => !open(m));
    if (blockedMeal) return toast.error(closedMessage(date, blockedMeal));
    setCounts((c) => {
      const next = { ...c };
      MEAL_KEYS.forEach((k) => {
        if (open(k)) next[k] = meals.includes(k) ? 1 : 0;
      });
      return next;
    });
  };

  const changeDate = (value) => {
    setDate(value);
    setCounts((c) => {
      const next = { ...c };
      MEAL_KEYS.forEach((k) => {
        if (!isMealOpen(value, k, now)) next[k] = 0;
      });
      return next;
    });
  };

  /* The final location of each ordered meal:
     "same"      -> the one shared pin goes to every ordered meal
     "different" -> every ordered meal uses its own pin */
  const resolveLocations = () => {
    const out = emptyLocs();
    if (locMode === "same") {
      const base = activeMeals.map((m) => locations[m]).find(hasLocation) || null;
      activeMeals.forEach((m) => {
        out[m] = base;
      });
    } else {
      activeMeals.forEach((m) => {
        out[m] = hasLocation(locations[m]) ? locations[m] : null;
      });
    }
    return out;
  };

  const totalMeals = counts.breakfast + counts.lunch + counts.dinner;
  const { total: dayAmount, sets, pairs } = dayBreakdown(counts.breakfast, counts.lunch, counts.dinner);
  const { lines: extraLines, cost: extrasCost } = buildExtras({
    items: extraItems,
    snaps: extraSnaps,
    qty: extraQty,
    activeMeals,
  });
  const totalAmount = dayAmount + extrasCost;
  const fullDay = sets >= 1;
  const twoMeal = pairs >= 1;
  const extra = totalAmount - (editing ? Number(order.totalCost || 0) : 0);

  /* checks for the first step, run before moving on */
  const validateMeals = () => {
    if (blocked) return toast.error(pincodeMessage(delivery.pincode)), false;
    if (!date) return toast.error("Please select a date"), false;
    if (dateTaken) {
      return toast.error("You already have an order on this date. Please edit that order instead."), false;
    }
    if (totalMeals === 0) return toast.error("Add at least one meal"), false;
    const touched = MEAL_KEYS.find((m) => counts[m] !== original[m] && !open(m));
    if (touched) return toast.error(closedMessage(date, touched)), false;
    return true;
  };

  const goNext = () => {
    if (step === "meals" && !validateMeals()) return;
    setStep(steps[Math.min(stepIndex + 1, steps.length - 1)]);
  };

  const goBack = () => setStep(steps[Math.max(stepIndex - 1, 0)]);

  const handleSubmit = async () => {
    if (!validateMeals()) {
      setStep("meals");
      return;
    }

    if (extra > 0 && Number(customer.currentBalance) - extra <= 0) {
      return toast.error("Not enough balance. Your balance must stay above ₹0. Please add a payment first.");
    }

    /* every ordered meal needs a delivery location */
    const finalLocations = resolveLocations();
    for (const meal of activeMeals) {
      if (!hasLocation(finalLocations[meal])) {
        return toast.error(`Please set a delivery location for ${MEAL_LABEL[meal]}`);
      }
    }

    const body = {
      date,
      breakfastCount: counts.breakfast,
      lunchCount: counts.lunch,
      dinnerCount: counts.dinner,
      locations: finalLocations,
      extras: extraLines,
    };

    try {
      setLoading(true);
      if (editing) await API.put(`/orders/${order._id}/mine`, body);
      else await API.post("/orders", body);
      toast.success(editing ? "Order updated" : "Order placed");
      if (onSuccess) await onSuccess();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save the order");
    } finally {
      setLoading(false);
    }
  };

  const nextDisabled = step === "meals" && (totalMeals === 0 || blocked || dateTaken);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        {/* header + progress */}
        <div className="flex-none bg-gradient-to-r from-orange-500 to-orange-600 px-4 pb-2.5 pt-2.5 text-white">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-tight">{editing ? "Edit Order" : "Add New Order"}</h2>
              <p className="truncate text-[11px] text-orange-100">
                Step {stepIndex + 1} of {steps.length} · {STEP_LABEL[step]}
                {editing ? ` · Service ${order.serviceId}` : ""}
              </p>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/20 text-xl leading-none transition hover:bg-white/30"
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">
            {steps.map((s, i) => (
              <span
                key={s}
                className={`h-1 flex-1 rounded-full transition-colors ${i <= stepIndex ? "bg-white" : "bg-white/30"}`}
              />
            ))}
          </div>
        </div>

        {/* step content */}
        <div ref={scrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 pb-2 pt-2.5">
          {step === "meals" && (
            <>
              {/* date */}
              <div>
                <label htmlFor="order-date" className="mb-0.5 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Order Date
                </label>
                <input
                  id="order-date"
                  type="date"
                  value={date}
                  min={addDays(todayIST(), 1)}
                  disabled={editing}
                  onChange={(e) => changeDate(e.target.value)}
                  className={`w-full rounded-lg border px-3 py-1.5 text-sm font-semibold text-gray-800 outline-none transition focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                    dateTaken
                      ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                      : "border-gray-300 focus:border-orange-500 focus:ring-orange-200"
                  }`}
                />
                {dateTaken && (
                  <p className="mt-1 text-[11px] font-semibold leading-tight text-red-600">
                    You already have an order on this date. Edit that order instead, or choose another date.
                  </p>
                )}
              </div>

              {/* pincode block only */}
              {blocked && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                  {pincodeMessage(delivery.pincode)}
                </p>
              )}

              {/* combos */}
              <div className="grid grid-cols-3 gap-1.5">
                {COMBOS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => pickCombo(c.meals)}
                    className="rounded-lg border border-orange-300 bg-orange-50 px-1 py-1.5 text-[10px] font-bold leading-tight text-orange-700 transition hover:bg-orange-100 active:scale-95"
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {/* meals */}
              <div className="space-y-1.5">
                {MEALS.map((m) => {
                  const isOpen = open(m.key);
                  const active = counts[m.key] > 0;
                  return (
                    <div
                      key={m.key}
                      className={`flex items-center justify-between rounded-xl border bg-white px-2.5 py-1.5 shadow-sm transition ${
                        active ? `ring-2 ${m.ring} border-transparent shadow-md` : "border-gray-200"
                      } ${isOpen ? "" : "opacity-60"}`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-gradient-to-br text-xl ${m.tile}`}
                        >
                          {m.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-tight text-gray-800">{MEAL_LABEL[m.key]}</p>
                          <p className="truncate text-[11px] leading-tight text-gray-500">
                            <span className="font-semibold text-orange-600">{formatINR(PRICE[m.key])} each</span> ·{" "}
                            {isOpen ? (
                              <>closes {openUntil(date, m.key)}</>
                            ) : (
                              <span className="font-semibold text-red-600">Closed</span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => change(m.key, -1)}
                          disabled={counts[m.key] === 0}
                          aria-label={`Remove ${MEAL_LABEL[m.key]}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 text-base font-bold text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          −
                        </button>
                        <span className="w-5 text-center text-base font-bold tabular-nums text-gray-800">
                          {counts[m.key]}
                        </span>
                        <button
                          type="button"
                          onClick={() => change(m.key, 1)}
                          aria-label={`Add ${MEAL_LABEL[m.key]}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-500 text-base font-bold text-white transition hover:bg-orange-600 active:scale-95"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {step === "extras" && (
            <ExtraPicker
              items={extraItems}
              loading={extrasLoading}
              snaps={extraSnaps}
              qty={extraQty}
              activeMeals={activeMeals}
              isOpen={open}
              onChange={changeExtra}
            />
          )}

          {step === "delivery" && (
            <MealLocationPicker
              mode={locMode}
              onModeChange={setLocMode}
              locations={locations}
              onChange={setLocations}
              activeMeals={activeMeals}
              defaultLocation={delivery.location}
            />
          )}
        </div>

        {/* total: always visible on every step */}
        <div className="flex flex-none items-center justify-between border-t border-orange-100 bg-orange-50 px-3 py-1.5">
          <div className="leading-tight">
            <p className="text-[11px] text-gray-500">
              {totalMeals} {totalMeals === 1 ? "meal" : "meals"}
              {fullDay && (
                <span className="ml-1 font-semibold text-emerald-600">· Full day {formatINR(FULL_DAY_COMBO)}</span>
              )}
              {twoMeal && (
                <span className="ml-1 font-semibold text-emerald-600">· Two meal {formatINR(TWO_MEAL_COMBO)}</span>
              )}
              {extrasCost > 0 && (
                <span className="ml-1 font-semibold text-orange-600">· Extras {formatINR(extrasCost)}</span>
              )}
            </p>
            <p className="text-sm font-semibold text-gray-700">Total Amount</p>
          </div>
          <span className="text-xl font-bold text-orange-600">{formatINR(totalAmount)}</span>
        </div>

        {/* footer */}
        <div className="flex flex-none gap-2 border-t border-slate-100 bg-white px-3 py-2.5">
          {stepIndex === 0 ? (
            <button
              onClick={onClose}
              className="flex-1 rounded-lg border border-gray-300 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
            >
              Cancel
            </button>
          ) : (
            <button
              onClick={goBack}
              disabled={loading}
              className="flex-1 rounded-lg border border-gray-300 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
            >
              ← Back
            </button>
          )}

          {isLast ? (
            <button
              onClick={handleSubmit}
              disabled={loading || totalMeals === 0 || blocked || dateTaken}
              className="flex-1 rounded-lg bg-orange-500 py-2 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Saving..." : editing ? "Save Changes" : "Place Order"}
            </button>
          ) : (
            <button
              onClick={goNext}
              disabled={nextDisabled}
              className="flex-1 rounded-lg bg-orange-500 py-2 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
