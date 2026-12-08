import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  FaLocationArrow,
  FaMapMarkerAlt,
  FaMapMarkedAlt,
  FaPen,
  FaExternalLinkAlt,
  FaExclamationTriangle,
  FaCheck,
  FaArrowLeft,
  FaPlus,
  FaMinus,
  FaStore,
} from "react-icons/fa";
import API from "../services/api";
import { useBackClose } from "../assets/utils/backClose";
import {
  LOW_ACCURACY_METERS,
  KITCHEN_LOCATION,
  MAX_DELIVERY_KM,
  isDeliverable,
  pincodeMessage,
  hasLocation,
  mapsLink,
  distanceFromKitchen,
  distanceMessage,
} from "../assets/utils/delivery";

/* Map opens centred on the kitchen when nothing is saved and GPS is not used. */
const DEFAULT_CENTER = [KITCHEN_LOCATION.lat, KITCHEN_LOCATION.lng];

/* Clean, modern road map (OpenStreetMap data styled by CARTO).
   To go back to the plain OSM look, use https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png */
const TILE_URL = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_OPTIONS = {
  subdomains: "abcd",
  maxZoom: 20,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
};

const addTiles = (map) => L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);

/* ---------- styles + animations for the pins and the picker ---------- */
function DlStyles() {
  return (
    <style>{`
      @keyframes dl-up { from { transform: translateY(40px); opacity: 0 } to { transform: none; opacity: 1 } }
      @keyframes dl-pop { from { opacity: 0; transform: translateY(14px) scale(.96) } to { opacity: 1; transform: none } }
      @keyframes dl-fade { from { opacity: 0 } to { opacity: 1 } }
      @keyframes dl-drop { 0% { transform: translateY(-46px); opacity: 0 } 55% { transform: translateY(0); opacity: 1 } 75% { transform: translateY(-9px) } 100% { transform: translateY(0) } }
      @keyframes dl-pulse { 0% { transform: scale(.4); opacity: .7 } 100% { transform: scale(2.4); opacity: 0 } }
      @keyframes dl-rise { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
      @keyframes dl-spin { to { transform: rotate(360deg) } }

      .dl-overlay { animation: dl-fade .25s ease-out both }
      .dl-dialog { animation: dl-pop .32s cubic-bezier(.22,1,.36,1) both }
      .dl-sheet { animation: dl-up .45s cubic-bezier(.22,1,.36,1) both }
      .dl-rise { animation: dl-rise .35s cubic-bezier(.22,1,.36,1) both }
      .dl-spin { animation: dl-spin .7s linear infinite }

      .dl-pin { position: relative; width: 40px; height: 52px; transform-origin: 50% 100%; transition: transform .2s ease }
      .dl-pin svg { display: block; position: relative; z-index: 2; filter: drop-shadow(0 4px 5px rgba(190,18,60,.35)) }
      .dl-pin-ground { position: absolute; left: 50%; bottom: -3px; width: 22px; height: 8px; margin-left: -11px; border-radius: 50%; background: rgba(15,23,42,.28); filter: blur(2px); transition: transform .2s ease, opacity .2s ease }
      .dl-pin-pulse { position: absolute; left: 50%; bottom: -2px; width: 18px; height: 7px; margin-left: -9px; border-radius: 50%; background: rgba(244,63,94,.55); animation: dl-pulse 1.8s ease-out infinite }
      .dl-pin.dl-drop { animation: dl-drop .5s cubic-bezier(.34,1.3,.64,1) both }
      .dl-pin.dl-lift { transform: translateY(-14px) scale(1.08) }
      .dl-pin.dl-lift .dl-pin-ground { transform: scale(1.5); opacity: .5 }

      .dl-kitchen { display: flex; flex-direction: column; align-items: center; width: 96px }
      .dl-kitchen-dot { display: flex; align-items: center; justify-content: center; width: 38px; height: 38px; border-radius: 50%; font-size: 19px; background: linear-gradient(135deg,#fb923c,#ea580c); border: 3px solid #fff; box-shadow: 0 4px 12px rgba(234,88,12,.45) }
      .dl-kitchen-tag { margin-top: 3px; padding: 1px 7px; border-radius: 999px; font: 700 10px/1.5 system-ui, sans-serif; color: #9a3412; background: rgba(255,255,255,.95); box-shadow: 0 1px 4px rgba(0,0,0,.18); white-space: nowrap }

      .leaflet-container { font-family: inherit; background: #eef2f6 }
      .dl-map .leaflet-control-attribution { font-size: 9px; background: rgba(255,255,255,.7); border-radius: 8px 8px 0 0; padding: 0 6px }

      @media (prefers-reduced-motion: reduce) {
        .dl-overlay, .dl-dialog, .dl-sheet, .dl-rise, .dl-pin.dl-drop { animation: none !important }
        .dl-pin-pulse { animation: none !important; opacity: 0 }
      }
    `}</style>
  );
}

/* ---------- map icons ---------- */
const pinIcon = () =>
  L.divIcon({
    className: "",
    html: `<div class="dl-pin"><span class="dl-pin-ground"></span><span class="dl-pin-pulse"></span><svg width="40" height="52" viewBox="0 0 40 52" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="dlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fb7185"/><stop offset="1" stop-color="#e11d48"/></linearGradient></defs><path d="M20 1.5C9.7 1.5 1.5 9.5 1.5 19.5c0 13 18.5 30.5 18.5 30.5s18.5-17.5 18.5-30.5C38.5 9.5 30.3 1.5 20 1.5z" fill="url(#dlg)" stroke="#ffffff" stroke-width="2.5"/><circle cx="20" cy="19.5" r="7.5" fill="#ffffff"/><circle cx="20" cy="19.5" r="3.2" fill="#e11d48"/></svg></div>`,
    iconSize: [40, 52],
    iconAnchor: [20, 52],
  });

const KITCHEN_ICON = L.divIcon({
  className: "",
  html: `<div class="dl-kitchen"><span class="dl-kitchen-dot">🍳</span><span class="dl-kitchen-tag">Our kitchen</span></div>`,
  iconSize: [96, 60],
  iconAnchor: [48, 19],
});

/* small animation on the pin element (the outer Leaflet element is moved by Leaflet itself) */
const pinEl = (marker) => {
  const el = marker && marker.getElement && marker.getElement();
  return el ? el.querySelector(".dl-pin") : null;
};

const dropPin = (marker) => {
  const pin = pinEl(marker);
  if (!pin) return;
  pin.classList.remove("dl-drop");
  void pin.offsetWidth; // restart the animation
  pin.classList.add("dl-drop");
};

/* ---------- address (place name) from lat/lng, with caching so it shows instantly ---------- */
const ADDRESS_TIMEOUT_MS = 6000;
const STORE_PREFIX = "addr:";

const resolvedAddresses = new Map();
const inflightAddresses = new Map();

const cacheKey = (lat, lng) => `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;

const readStored = (key) => {
  try {
    return sessionStorage.getItem(STORE_PREFIX + key) || "";
  } catch {
    return "";
  }
};

const writeStored = (key, value) => {
  try {
    sessionStorage.setItem(STORE_PREFIX + key, value);
  } catch {
    /* storage can be full or blocked: ignore */
  }
};

const getCachedAddress = (lat, lng) => {
  if (typeof lat !== "number" || typeof lng !== "number") return "";
  const key = cacheKey(lat, lng);
  if (resolvedAddresses.has(key)) return resolvedAddresses.get(key);
  const stored = readStored(key);
  if (stored) {
    resolvedAddresses.set(key, stored);
    return stored;
  }
  return "";
};

const fetchAddress = (lat, lng) => {
  const key = cacheKey(lat, lng);

  const cached = getCachedAddress(lat, lng);
  if (cached) return Promise.resolve(cached);
  if (inflightAddresses.has(key)) return inflightAddresses.get(key);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ADDRESS_TIMEOUT_MS);

  const promise = fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`,
    { signal: controller.signal }
  )
    .then((res) => {
      if (!res.ok) throw new Error("Address lookup failed");
      return res.json();
    })
    .then((data) => {
      const a = (data && data.address) || {};
      const parts = [
        a.amenity || a.building || a.shop,
        a.road,
        a.neighbourhood || a.suburb,
        a.village || a.town || a.city,
        a.state_district || a.county,
        a.postcode,
      ].filter(Boolean);
      const unique = parts.filter((p, i) => parts.indexOf(p) === i);
      const text = unique.length
        ? unique.join(", ")
        : String((data && data.display_name) || "").replace(/,\s*India$/i, "");
      if (!text) throw new Error("No address found");

      resolvedAddresses.set(key, text);
      writeStored(key, text);
      return text;
    })
    .finally(() => {
      clearTimeout(timer);
      inflightAddresses.delete(key);
    });

  inflightAddresses.set(key, promise);
  return promise;
};

export function useLocationAddress(location) {
  const lat = location && typeof location.lat === "number" ? location.lat : null;
  const lng = location && typeof location.lng === "number" ? location.lng : null;
  const saved = (location && location.address) || "";

  const [state, setState] = useState(() => ({
    address: saved || (lat != null && lng != null ? getCachedAddress(lat, lng) : ""),
    loading: false,
  }));

  useEffect(() => {
    if (lat == null || lng == null) {
      setState({ address: "", loading: false });
      return undefined;
    }
    if (saved) {
      setState({ address: saved, loading: false });
      return undefined;
    }
    const cached = getCachedAddress(lat, lng);
    if (cached) {
      setState({ address: cached, loading: false });
      return undefined;
    }

    let active = true;
    setState({ address: "", loading: true });
    fetchAddress(lat, lng)
      .then((address) => active && setState({ address, loading: false }))
      .catch(() => active && setState({ address: "", loading: false }));

    return () => {
      active = false;
    };
  }, [lat, lng, saved]);

  return state;
}

export function LocationSummary({ location }) {
  const has = hasLocation(location);
  const { address, loading } = useLocationAddress(has ? location : null);

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-slate-50 p-3 shadow-sm">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-rose-400 to-rose-600 text-sm text-white shadow-md shadow-rose-500/25">
        <FaMapMarkerAlt />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Delivery location</p>
        {has ? (
          <>
            {loading ? (
              <div className="mt-1 h-3.5 w-3/4 animate-pulse rounded bg-slate-200" />
            ) : (
              address && <p className="break-words text-sm font-bold leading-snug text-slate-800">{address}</p>
            )}
            {location.note && (
              <p className="mt-0.5 break-words text-xs text-slate-600">📝 {location.note}</p>
            )}
            <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
              {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
            </p>
            <a
              href={mapsLink(location.lat, location.lng)}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
            >
              Open in Maps <FaExternalLinkAlt className="text-[10px]" />
            </a>
          </>
        ) : (
          <p className="text-sm font-bold text-slate-500">No location set yet</p>
        )}
      </div>
    </div>
  );
}

let deliveryCache = null;

const currentUserId = () => {
  try {
    const stored = JSON.parse(localStorage.getItem("user") || "null");
    return (stored && stored._id) || null;
  } catch {
    return null;
  }
};

const cachedCustomer = () => {
  const id = currentUserId();
  return id && deliveryCache && deliveryCache.userId === id ? deliveryCache.customer : null;
};

const rememberCustomer = (customer) => {
  const id = currentUserId();
  if (id && customer) deliveryCache = { userId: id, customer };
};

export function useCustomerDelivery(active = true) {
  const [customer, setCustomerState] = useState(() => cachedCustomer());
  const [loading, setLoading] = useState(() => !cachedCustomer());

  const load = useCallback(async () => {
    if (!cachedCustomer()) setLoading(true);
    try {
      const { data } = await API.get("/customers/me");
      rememberCustomer(data);
      setCustomerState(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't load your delivery details");
    } finally {
      setLoading(false);
    }
  }, []);

  const setCustomer = useCallback((next) => {
    rememberCustomer(next);
    setCustomerState(next);
  }, []);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const pincode = customer?.pincode || "";

  return {
    customer,
    setCustomer,
    loading,
    pincode,
    deliverable: isDeliverable(pincode),
    location: hasLocation(customer?.location) ? customer.location : null,
    reload: load,
  };
}

/* round floating button on the map */
const mapBtn =
  "flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg shadow-slate-900/15 ring-1 ring-slate-200 transition hover:bg-slate-50 active:scale-90 disabled:opacity-60";

/* Full-screen (mobile) / centred (desktop) map to pick one location.
   The phone/browser BACK button and the back arrow both close only this map. */
export function MapPicker({ initial, initialNote, autoLocate, allowDetect, onClose, onConfirm }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const areaRef = useRef(null);

  const [point, setPoint] = useState(initial ? { lat: initial.lat, lng: initial.lng } : null);
  const [accuracy, setAccuracy] = useState(null);
  const [note, setNote] = useState(initialNote || "");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickAddress, setPickAddress] = useState("");

  /* back button closes only the map */
  useBackClose(true, onClose);

  /* keep the page behind the map from scrolling */
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const place = useCallback((lat, lng, fromGps, acc) => {
    const map = mapRef.current;
    if (!map) return;

    if (!markerRef.current) {
      const marker = L.marker([lat, lng], { draggable: true, icon: pinIcon(), zIndexOffset: 1000 }).addTo(map);
      marker.on("dragstart", () => {
        const pin = pinEl(marker);
        if (pin) pin.classList.add("dl-lift");
      });
      marker.on("dragend", () => {
        const pin = pinEl(marker);
        if (pin) pin.classList.remove("dl-lift");
        const p = marker.getLatLng();
        setPoint({ lat: p.lat, lng: p.lng });
        setAccuracy(null);
        if (circleRef.current) {
          circleRef.current.remove();
          circleRef.current = null;
        }
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
    dropPin(markerRef.current);

    setPoint({ lat, lng });

    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
    if (fromGps && acc > 0) {
      circleRef.current = L.circle([lat, lng], {
        radius: acc,
        color: "#0ea5e9",
        weight: 1,
        fillColor: "#0ea5e9",
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(map);
      setAccuracy(acc);
    } else {
      setAccuracy(null);
    }
  }, []);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Your browser doesn't support location. Tap the map to choose your spot.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy: acc } = pos.coords;
        place(latitude, longitude, true, Math.round(acc || 0));
        if (mapRef.current) mapRef.current.flyTo([latitude, longitude], 16, { duration: 0.8 });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        toast.error(
          err.code === 1
            ? "Location permission denied. You can still tap the map to choose your spot."
            : "Couldn't get your location. Tap the map to choose your spot."
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }, [place]);

  const showKitchenArea = useCallback(() => {
    const map = mapRef.current;
    const area = areaRef.current;
    if (map && area) map.flyToBounds(area.getBounds(), { padding: [28, 28], duration: 0.7 });
  }, []);

  useEffect(() => {
    if (!elRef.current) return undefined;

    const map = L.map(elRef.current, { zoomControl: false, attributionControl: false });
    L.control.attribution({ position: "bottomleft", prefix: false }).addTo(map);
    addTiles(map);
    mapRef.current = map;

    /* delivery area */
    const area = L.circle(DEFAULT_CENTER, {
      radius: MAX_DELIVERY_KM * 1000,
      color: "#f97316",
      weight: 2,
      dashArray: "8 8",
      fillColor: "#fb923c",
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(map);
    areaRef.current = area;

    L.marker(DEFAULT_CENTER, { icon: KITCHEN_ICON, interactive: false, keyboard: false, zIndexOffset: -100 }).addTo(map);

    if (initial) map.setView([initial.lat, initial.lng], 16);
    else map.fitBounds(area.getBounds(), { padding: [28, 28] });

    map.on("click", (e) => {
      place(e.latlng.lat, e.latlng.lng, false, 0);
      map.panTo(e.latlng, { animate: true, duration: 0.4 });
    });

    if (initial) place(initial.lat, initial.lng, false, 0);

    const t = setTimeout(() => map.invalidateSize(), 150);

    /* re-measure the map whenever its box changes (rotate, keyboard, resize) */
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(elRef.current);
    }

    return () => {
      clearTimeout(t);
      if (ro) ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      areaRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (autoLocate) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!point) {
      setPickAddress("");
      return undefined;
    }
    const cached = getCachedAddress(point.lat, point.lng);
    if (cached) {
      setPickAddress(cached);
      return undefined;
    }

    setPickAddress("");
    let active = true;
    const timer = setTimeout(() => {
      fetchAddress(point.lat, point.lng)
        .then((address) => active && setPickAddress(address))
        .catch(() => {});
    }, 700);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [point]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (!saving) onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, saving]);

  const km = point ? distanceFromKitchen(point.lat, point.lng) : null;
  const tooFar = km != null && km > MAX_DELIVERY_KM;

  const confirm = async () => {
    if (!point) {
      toast.error("Tap the map or use your current location to place the pin");
      return;
    }
    if (tooFar) {
      toast.error(distanceMessage(km));
      return;
    }
    setSaving(true);
    const payload = { lat: point.lat, lng: point.lng, note: note.trim() };
    if (accuracy != null) payload.accuracy = accuracy;
    if (pickAddress) payload.address = pickAddress;
    const ok = await onConfirm(payload);
    setSaving(false);
    if (ok) onClose();
  };

  const lowAccuracy = accuracy != null && accuracy > LOW_ACCURACY_METERS;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <DlStyles />
      <div aria-hidden="true" onClick={() => !saving && onClose()} className="dl-overlay absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose delivery location"
        className="dl-dialog relative flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(92dvh,800px)] sm:rounded-3xl"
      >
        {/* ================= MAP ================= */}
        <div className="dl-map relative isolate min-h-[220px] flex-1">
          <div ref={elRef} className="absolute inset-0" style={{ zIndex: 0 }} />

          {/* floating header */}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center gap-2.5" style={{ zIndex: 600 }}>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Back"
              className={`${mapBtn} pointer-events-auto flex-none`}
            >
              <FaArrowLeft />
            </button>
            <div className="pointer-events-auto min-w-0 flex-1 rounded-2xl bg-white/90 px-3.5 py-2 shadow-lg shadow-slate-900/10 ring-1 ring-slate-200/80 backdrop-blur">
              <h3 className="truncate text-sm font-extrabold leading-tight text-slate-900">Choose delivery location</h3>
              <p className="truncate text-[11px] text-slate-500">
                Tap the map or drag the pin · within {MAX_DELIVERY_KM} km
              </p>
            </div>
          </div>

          {/* hint until a pin is placed */}
          {!point && (
            <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center" style={{ zIndex: 600 }}>
              <span className="dl-rise inline-flex items-center gap-2 rounded-full bg-slate-900/85 px-4 py-2 text-xs font-bold text-white shadow-xl backdrop-blur">
                <FaMapMarkerAlt className="text-rose-400" />
                Tap anywhere to drop your pin
              </span>
            </div>
          )}

          {/* floating controls */}
          <div className="absolute bottom-8 right-3 flex flex-col gap-2" style={{ zIndex: 600 }}>
            <button
              type="button"
              onClick={() => mapRef.current && mapRef.current.zoomIn()}
              aria-label="Zoom in"
              className={`${mapBtn} hidden sm:flex`}
            >
              <FaPlus />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current && mapRef.current.zoomOut()}
              aria-label="Zoom out"
              className={`${mapBtn} hidden sm:flex`}
            >
              <FaMinus />
            </button>
            <button type="button" onClick={showKitchenArea} aria-label="Show delivery area" title="Show delivery area" className={mapBtn}>
              <FaStore className="text-orange-600" />
            </button>
            {allowDetect && (
              <button
                type="button"
                onClick={locate}
                disabled={locating}
                aria-label="Use my location"
                title="Use my location"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-lg shadow-sky-600/40 transition active:scale-90 disabled:opacity-70"
              >
                {locating ? (
                  <span className="dl-spin inline-block h-5 w-5 rounded-full border-2 border-white/40 border-t-white" />
                ) : (
                  <FaLocationArrow />
                )}
              </button>
            )}
          </div>
        </div>

        {/* ================= BOTTOM SHEET ================= */}
        <div
          className="dl-sheet relative -mt-5 max-h-[58dvh] flex-none space-y-3 overflow-y-auto rounded-t-3xl bg-white px-4 pt-3 shadow-[0_-14px_32px_rgba(15,23,42,0.14)]"
          style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))", zIndex: 700 }}
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />

          {/* address */}
          <div className="flex items-start gap-3">
            <span
              className={`flex h-11 w-11 flex-none items-center justify-center rounded-2xl text-white shadow-md transition-colors duration-300 ${
                point ? "bg-gradient-to-br from-rose-400 to-rose-600 shadow-rose-500/30" : "bg-slate-300 shadow-slate-400/20"
              }`}
            >
              <FaMapMarkerAlt />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Delivery address</p>
              {point ? (
                pickAddress ? (
                  <p className="dl-rise break-words text-sm font-extrabold leading-snug text-slate-900">{pickAddress}</p>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    <div className="h-3.5 w-11/12 animate-pulse rounded bg-slate-200" />
                    <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-200" />
                  </div>
                )
              ) : (
                <p className="text-sm font-bold text-slate-500">No pin placed yet</p>
              )}
              <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-slate-400">
                {point ? `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}` : "Tap the map or use My location"}
                {accuracy != null && (
                  <span className={`ml-2 ${lowAccuracy ? "text-amber-600" : "text-emerald-600"}`}>
                    GPS ±{accuracy} m{lowAccuracy ? " · drag the pin if it's off" : ""}
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* delivery status */}
          {km != null &&
            (tooFar ? (
              <p className="dl-rise flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-600">
                <FaExclamationTriangle className="mt-0.5 flex-none" />
                {distanceMessage(km)}
              </p>
            ) : (
              <p className="dl-rise inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[8px] text-white">
                  <FaCheck />
                </span>
                {km.toFixed(2)} km from our kitchen · within delivery area
              </p>
            ))}

          {/* note */}
          <div>
            <label htmlFor="dl-note" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Landmark / note (optional)
            </label>
            <input
              id="dl-note"
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Near the temple, 2nd floor"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100"
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[.97] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={saving || !point || tooFar}
              className="inline-flex flex-[1.6] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-500/30 transition hover:from-emerald-600 hover:to-emerald-700 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              {saving ? (
                <span className="dl-spin inline-block h-4 w-4 rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <FaCheck />
              )}
              {saving ? "Saving…" : "Confirm location"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* non-interactive map preview of a saved location */
function MiniMap({ lat, lng }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return undefined;
    const map = L.map(ref.current, {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
      tap: false,
    }).setView([lat, lng], 16);
    addTiles(map);
    L.marker([lat, lng], { icon: pinIcon(), interactive: false, keyboard: false }).addTo(map);
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => {
      clearTimeout(t);
      map.remove();
    };
  }, [lat, lng]);

  return <div ref={ref} className="absolute inset-0" style={{ zIndex: 0 }} />;
}

export function LocationPanel({ location, onSave, allowDetect = true }) {
  const [picker, setPicker] = useState(null);
  const has = hasLocation(location);
  const lowAccuracy = has && typeof location.accuracy === "number" && location.accuracy > LOW_ACCURACY_METERS;
  const { address, loading: addressLoading } = useLocationAddress(has ? location : null);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <DlStyles />

      {has ? (
        <div className="dl-map relative isolate h-36 bg-slate-100 sm:h-40">
          <MiniMap lat={location.lat} lng={location.lng} />
          <button
            type="button"
            onClick={() => setPicker({ auto: false })}
            aria-label="Edit location on map"
            className="group absolute inset-0 cursor-pointer"
            style={{ zIndex: 500 }}
          >
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow backdrop-blur">
              <FaMapMarkerAlt className="text-rose-500" /> Delivery location
            </span>
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full bg-slate-900/85 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur transition group-hover:bg-slate-900 group-active:scale-95">
              <FaPen className="text-[10px]" /> Tap to edit
            </span>
            <span className="absolute bottom-1 left-2 text-[9px] font-medium text-slate-500/80">© OpenStreetMap · CARTO</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center bg-gradient-to-b from-sky-50 to-white px-4 pb-1 pt-5 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-sky-600 text-2xl text-white shadow-lg shadow-sky-500/30">
            <FaMapMarkedAlt />
          </span>
          <p className="mt-3 text-sm font-extrabold text-slate-900">Set your delivery spot</p>
          <p className="mt-0.5 max-w-[16rem] text-xs text-slate-500">
            Pin the exact place on the map so our delivery partner can find you easily.
          </p>
        </div>
      )}

      <div className="space-y-2.5 p-3">
        {has && (
          <div className="min-w-0">
            {addressLoading ? (
              <div className="space-y-1.5">
                <div className="h-3.5 w-11/12 animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-200" />
              </div>
            ) : address ? (
              <p className="break-words text-sm font-extrabold leading-snug text-slate-900">{address}</p>
            ) : (
              <p className="text-sm font-extrabold text-slate-900">Pinned location</p>
            )}
            {location.note && (
              <p className="mt-1 break-words rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                📝 {location.note}
              </p>
            )}
            <p className="mt-1 text-[11px] font-semibold tabular-nums text-slate-400">
              {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
              {typeof location.accuracy === "number" && (
                <span className={`ml-2 ${lowAccuracy ? "text-amber-600" : "text-emerald-600"}`}>
                  GPS ±{location.accuracy} m{lowAccuracy ? " · low accuracy" : ""}
                </span>
              )}
            </p>
            {location.updatedAt && (
              <p className="text-[11px] text-slate-400">
                Updated {new Date(location.updatedAt).toLocaleString("en-IN")}
              </p>
            )}
            <a
              href={mapsLink(location.lat, location.lng)}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
            >
              Open in Maps <FaExternalLinkAlt className="text-[10px]" />
            </a>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {allowDetect && (
            <button
              type="button"
              onClick={() => setPicker({ auto: true })}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-slate-900/20 transition hover:from-slate-700 hover:to-slate-800 active:scale-95"
            >
              <FaLocationArrow />
              Use my current location
            </button>
          )}
          <button
            type="button"
            onClick={() => setPicker({ auto: false })}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 active:scale-95"
          >
            <FaPen />
            {has ? "Edit on map" : "Choose on map"}
          </button>
        </div>
      </div>

      {picker && (
        <MapPicker
          initial={has ? { lat: location.lat, lng: location.lng } : null}
          initialNote={has ? location.note || "" : ""}
          autoLocate={picker.auto}
          allowDetect={allowDetect}
          onClose={() => setPicker(null)}
          onConfirm={onSave}
        />
      )}
    </div>
  );
}

export function DeliveryLocationCard({ delivery, showAlert = true }) {
  const { loading, pincode, deliverable, location, setCustomer } = delivery;

  const save = async (payload) => {
    try {
      const { data } = await API.put("/customers/me/location", payload);
      setCustomer(data);
      toast.success("Delivery location saved");
      window.dispatchEvent(new Event("profile:updated"));
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't save the location");
      return false;
    }
  };

  if (loading) return <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />;

  return (
    <div className="space-y-2">
      {showAlert && !deliverable && (
        <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-600">
          <FaExclamationTriangle className="mt-0.5 flex-none" />
          {pincodeMessage(pincode)}
        </p>
      )}
      <LocationPanel location={location} onSave={save} />
    </div>
  );
}
