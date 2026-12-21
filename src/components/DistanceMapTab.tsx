import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapPin,
  Navigation,
  ArrowUpDown,
  LocateFixed,
  Loader2,
  Route,
  Clock,
  ArrowRight,
  X,
  RotateCcw,
  AlertCircle,
} from "lucide-react";

export interface MapPoint {
  lat: number;
  lon: number;
  label: string;
}

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  coordinates: [number, number][]; // [lat, lon] pairs for Leaflet
  isFallback?: boolean;
}

interface SearchSuggestion {
  lat: number;
  lon: number;
  label: string;
  sublabel?: string;
}

interface DistanceMapTabProps {
  pickup: MapPoint | null;
  dropoff: MapPoint | null;
  route: RouteResult | null;
  onPickupChange: (point: MapPoint | null) => void;
  onDropoffChange: (point: MapPoint | null) => void;
  onRouteChange: (route: RouteResult | null) => void;
  onApplyDistance: (km: number) => void;
  currentCalculatorKm: number;
}

const BRISBANE_CENTER: [number, number] = [-27.4698, 153.0251];
const AUSTRALIA_BBOX = "112.9,-43.7,153.7,-10.0"; // minLon,minLat,maxLon,maxLat

const roundOneDecimal = (n: number) => Math.round(n * 10) / 10;

function haversineKm(a: MapPoint, b: MapPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function formatDuration(minutes: number): string {
  const total = Math.max(1, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

function createPinIcon(letter: "A" | "B", bgColor: string) {
  return L.divIcon({
    className: "ktt-map-pin",
    html: `
      <div style="
        width: 32px;
        height: 32px;
        border-radius: 50% 50% 50% 0;
        background: ${bgColor};
        border: 2.5px solid #ECEFF4;
        box-shadow: 0 4px 10px rgba(46, 52, 64, 0.35);
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <span style="
          transform: rotate(45deg);
          color: #ECEFF4;
          font-weight: 800;
          font-size: 13px;
          font-family: 'Plus Jakarta Sans', sans-serif;
          line-height: 1;
        ">${letter}</span>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
}

async function searchPlaces(query: string, signal?: AbortSignal): Promise<SearchSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  // Primary: Photon by Komoot (free, no API key, fast autocomplete, biased to Brisbane / bounded to AU)
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&lat=${BRISBANE_CENTER[0]}&lon=${BRISBANE_CENTER[1]}&bbox=${AUSTRALIA_BBOX}&limit=6&lang=en`;
    const res = await fetch(photonUrl, { signal });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.features) && data.features.length > 0) {
        return data.features.map((f: any) => {
          const p = f.properties || {};
          const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ");
          const primary = p.name || streetLine || p.city || p.locality || "Selected location";
          const secondaryParts = [
            p.name && streetLine && p.name !== streetLine ? streetLine : null,
            p.district || p.locality,
            p.city,
            p.state,
            p.postcode,
          ].filter((part, idx, arr) => part && part !== primary && arr.indexOf(part) === idx);
          const sublabel = secondaryParts.join(", ");
          return {
            lat: f.geometry.coordinates[1],
            lon: f.geometry.coordinates[0],
            label: sublabel ? `${primary}, ${sublabel}` : primary,
            sublabel,
          };
        });
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
  }

  // Fallback: OpenStreetMap Nominatim (free, no API key, AU filtered)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=au&limit=5&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(nomUrl, { signal });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.map((item: any) => {
          const parts = String(item.display_name || "").split(",").map((s: string) => s.trim());
          return {
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            label: parts.slice(0, 3).join(", "),
            sublabel: parts.slice(3, 5).join(", "),
          };
        });
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
  }

  return [];
}

async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=17`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const street = [addr.house_number, addr.road].filter(Boolean).join(" ");
      const suburb = addr.suburb || addr.town || addr.city || addr.village || addr.municipality;
      const state = addr.state;
      const short = [street || data.name, suburb, state].filter(Boolean).join(", ");
      if (short) return short;
      if (data.display_name) {
        return String(data.display_name).split(",").slice(0, 3).join(",").trim();
      }
    }
  } catch {
    // Fall back to formatted coordinates below
  }
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

async function fetchDrivingRoute(pickup: MapPoint, dropoff: MapPoint, signal?: AbortSignal): Promise<RouteResult> {
  const url = `https://router.project-osrm.org/route/v1/driving/${pickup.lon},${pickup.lat};${dropoff.lon},${dropoff.lat}?overview=full&geometries=geojson`;
  try {
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = await res.json();
      if (data.code === "Ok" && Array.isArray(data.routes) && data.routes.length > 0) {
        const best = data.routes[0];
        const coords: [number, number][] = (best.geometry?.coordinates || []).map(
          ([lon, lat]: [number, number]) => [lat, lon]
        );
        return {
          distanceKm: roundOneDecimal(best.distance / 1000),
          durationMin: best.duration / 60,
          coordinates: coords,
          isFallback: false,
        };
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
  }

  // Graceful fallback if OSRM demo server is temporarily unreachable
  const straightKm = haversineKm(pickup, dropoff);
  const estRoadKm = roundOneDecimal(straightKm * 1.25);
  return {
    distanceKm: estRoadKm,
    durationMin: (estRoadKm / 55) * 60,
    coordinates: [
      [pickup.lat, pickup.lon],
      [dropoff.lat, dropoff.lon],
    ],
    isFallback: true,
  };
}

export const DistanceMapTab: React.FC<DistanceMapTabProps> = ({
  pickup,
  dropoff,
  route,
  onPickupChange,
  onDropoffChange,
  onRouteChange,
  onApplyDistance,
  currentCalculatorKm,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const dropoffMarkerRef = useRef<L.Marker | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const [pickupQuery, setPickupQuery] = useState(pickup?.label ?? "");
  const [dropoffQuery, setDropoffQuery] = useState(dropoff?.label ?? "");
  const [pickupSuggestions, setPickupSuggestions] = useState<SearchSuggestion[]>([]);
  const [dropoffSuggestions, setDropoffSuggestions] = useState<SearchSuggestion[]>([]);
  const [activeField, setActiveField] = useState<"pickup" | "dropoff" | null>(null);
  const [pinTarget, setPinTarget] = useState<"pickup" | "dropoff">("pickup");
  const [isSearchingPickup, setIsSearchingPickup] = useState(false);
  const [isSearchingDropoff, setIsSearchingDropoff] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Sync text inputs when pickup/dropoff change externally (e.g., swap or map click)
  useEffect(() => {
    setPickupQuery(pickup?.label ?? "");
  }, [pickup?.label]);

  useEffect(() => {
    setDropoffQuery(dropoff?.label ?? "");
  }, [dropoff?.label]);

  // Keep pinTarget intuitive: once pickup is set and dropoff isn't, default next map click to dropoff
  useEffect(() => {
    if (pickup && !dropoff) {
      setPinTarget("dropoff");
    } else if (!pickup) {
      setPinTarget("pickup");
    }
  }, [pickup, dropoff]);

  // Latest pinTarget ref for Leaflet click handler
  const pinTargetRef = useRef(pinTarget);
  pinTargetRef.current = pinTarget;
  const onPickupRef = useRef(onPickupChange);
  onPickupRef.current = onPickupChange;
  const onDropoffRef = useRef(onDropoffChange);
  onDropoffRef.current = onDropoffChange;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: BRISBANE_CENTER,
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);

    map.on("click", async (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const target = pinTargetRef.current;
      const tempPoint: MapPoint = {
        lat,
        lon: lng,
        label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      };
      if (target === "pickup") {
        onPickupRef.current(tempPoint);
        const resolved = await reverseGeocode(lat, lng);
        onPickupRef.current({ lat, lon: lng, label: resolved });
      } else {
        onDropoffRef.current(tempPoint);
        const resolved = await reverseGeocode(lat, lng);
        onDropoffRef.current({ lat, lon: lng, label: resolved });
      }
    });

    mapInstanceRef.current = map;

    // Ensure proper sizing after mount
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      pickupMarkerRef.current = null;
      dropoffMarkerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Debounced autocomplete for Pickup
  useEffect(() => {
    if (activeField !== "pickup") return;
    if (pickupQuery.trim().length < 3) {
      setPickupSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingPickup(true);
      try {
        const results = await searchPlaces(pickupQuery, controller.signal);
        setPickupSuggestions(results);
      } catch (err: any) {
        if (err?.name !== "AbortError") setPickupSuggestions([]);
      } finally {
        setIsSearchingPickup(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pickupQuery, activeField]);

  // Debounced autocomplete for Drop-off
  useEffect(() => {
    if (activeField !== "dropoff") return;
    if (dropoffQuery.trim().length < 3) {
      setDropoffSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingDropoff(true);
      try {
        const results = await searchPlaces(dropoffQuery, controller.signal);
        setDropoffSuggestions(results);
      } catch (err: any) {
        if (err?.name !== "AbortError") setDropoffSuggestions([]);
      } finally {
        setIsSearchingDropoff(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [dropoffQuery, activeField]);

  // Update markers & fetch route whenever pickup or dropoff changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Pickup marker
    if (pickup) {
      if (!pickupMarkerRef.current) {
        const marker = L.marker([pickup.lat, pickup.lon], {
          icon: createPinIcon("A", "#5E81AC"),
          draggable: true,
        }).addTo(map);
        marker.on("dragend", async () => {
          const pos = marker.getLatLng();
          const label = await reverseGeocode(pos.lat, pos.lng);
          onPickupRef.current({ lat: pos.lat, lon: pos.lng, label });
        });
        pickupMarkerRef.current = marker;
      } else {
        pickupMarkerRef.current.setLatLng([pickup.lat, pickup.lon]);
      }
      pickupMarkerRef.current.bindTooltip("Pickup (drag to adjust)", { direction: "top", offset: [0, -28] });
    } else if (pickupMarkerRef.current) {
      pickupMarkerRef.current.remove();
      pickupMarkerRef.current = null;
    }

    // Drop-off marker
    if (dropoff) {
      if (!dropoffMarkerRef.current) {
        const marker = L.marker([dropoff.lat, dropoff.lon], {
          icon: createPinIcon("B", "#435935"),
          draggable: true,
        }).addTo(map);
        marker.on("dragend", async () => {
          const pos = marker.getLatLng();
          const label = await reverseGeocode(pos.lat, pos.lng);
          onDropoffRef.current({ lat: pos.lat, lon: pos.lng, label });
        });
        dropoffMarkerRef.current = marker;
      } else {
        dropoffMarkerRef.current.setLatLng([dropoff.lat, dropoff.lon]);
      }
      dropoffMarkerRef.current.bindTooltip("Drop-off (drag to adjust)", { direction: "top", offset: [0, -28] });
    } else if (dropoffMarkerRef.current) {
      dropoffMarkerRef.current.remove();
      dropoffMarkerRef.current = null;
    }

    // Single marker focus
    if (pickup && !dropoff) {
      map.setView([pickup.lat, pickup.lon], Math.max(map.getZoom(), 13));
      onRouteChange(null);
      return;
    }
    if (!pickup && dropoff) {
      map.setView([dropoff.lat, dropoff.lon], Math.max(map.getZoom(), 13));
      onRouteChange(null);
      return;
    }
    if (!pickup && !dropoff) {
      onRouteChange(null);
      return;
    }

    // Both pickup and dropoff set: calculate driving route via OSRM
    const controller = new AbortController();
    setIsRouting(true);
    setStatusMessage(null);

    fetchDrivingRoute(pickup, dropoff, controller.signal)
      .then((res) => {
        onRouteChange(res);
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          setStatusMessage("Could not calculate route. Please try again.");
        }
      })
      .finally(() => {
        setIsRouting(false);
      });

    return () => {
      controller.abort();
    };
  }, [pickup?.lat, pickup?.lon, dropoff?.lat, dropoff?.lon]);

  // Draw route polyline whenever route changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = routeLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    if (!route || route.coordinates.length < 2) return;

    // Soft dark casing + bright Nord Frost route line
    L.polyline(route.coordinates, {
      color: "#2E3440",
      weight: 7,
      opacity: 0.35,
      dashArray: route.isFallback ? "8, 8" : undefined,
    }).addTo(layerGroup);

    const mainLine = L.polyline(route.coordinates, {
      color: "#5E81AC",
      weight: 4.5,
      opacity: 0.95,
      dashArray: route.isFallback ? "8, 8" : undefined,
    }).addTo(layerGroup);

    map.fitBounds(mainLine.getBounds(), { padding: [44, 44], maxZoom: 15 });
  }, [route]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusMessage("Location services are not available in this browser.");
      return;
    }
    setIsLocating(true);
    setStatusMessage(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const label = await reverseGeocode(latitude, longitude);
        onPickupChange({ lat: latitude, lon: longitude, label });
        setActiveField(null);
        setIsLocating(false);
      },
      () => {
        setStatusMessage("Could not access GPS location. Please type an address or tap the map.");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSwap = () => {
    const prevPickup = pickup;
    const prevDropoff = dropoff;
    onPickupChange(prevDropoff);
    onDropoffChange(prevPickup);
  };

  const handleClearAll = () => {
    onPickupChange(null);
    onDropoffChange(null);
    onRouteChange(null);
    setPickupQuery("");
    setDropoffQuery("");
    setPickupSuggestions([]);
    setDropoffSuggestions([]);
    setStatusMessage(null);
    setPinTarget("pickup");
    mapInstanceRef.current?.setView(BRISBANE_CENTER, 11);
  };

  const handleDirectSearch = async (field: "pickup" | "dropoff") => {
    const q = field === "pickup" ? pickupQuery : dropoffQuery;
    if (q.trim().length < 2) return;
    if (field === "pickup") setIsSearchingPickup(true);
    else setIsSearchingDropoff(true);
    try {
      const results = await searchPlaces(q);
      if (results.length > 0) {
        const first = results[0];
        if (field === "pickup") {
          onPickupChange({ lat: first.lat, lon: first.lon, label: first.label });
          setPickupSuggestions([]);
        } else {
          onDropoffChange({ lat: first.lat, lon: first.lon, label: first.label });
          setDropoffSuggestions([]);
        }
        setActiveField(null);
      } else {
        setStatusMessage(`No Australian address found for "${q}". Try adding a suburb or postcode.`);
      }
    } finally {
      if (field === "pickup") setIsSearchingPickup(false);
      else setIsSearchingDropoff(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-nord-6">
      {/* Controls & Address Search Bar */}
      <div className="p-4 sm:p-6 md:px-10 md:py-6 bg-nord-5/70 border-b border-nord-4 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3 items-start">
          {/* Pickup Input */}
          <div className="relative">
            <div className="bg-white rounded-xl border border-nord-4 p-3 sm:p-3.5 focus-within:border-nord-10 transition-colors shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-nord-10 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-nord-10 text-nord-6 text-[10px] font-extrabold inline-flex items-center justify-center">
                    A
                  </span>
                  Pickup Location
                </label>
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={isLocating}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-nord-10 hover:text-nord-0 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLocating ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <LocateFixed size={12} />
                  )}
                  Use GPS
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={pickupQuery}
                  onFocus={() => setActiveField("pickup")}
                  onChange={(e) => {
                    setPickupQuery(e.target.value);
                    setActiveField("pickup");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleDirectSearch("pickup");
                    }
                  }}
                  placeholder="Enter pickup address or suburb (e.g. Brisbane CBD)..."
                  className="w-full text-sm font-semibold text-nord-0 bg-transparent border-none focus:ring-0 p-0 outline-none placeholder:text-nord-3/50"
                />
                {isSearchingPickup && <Loader2 size={15} className="text-nord-10 animate-spin shrink-0" />}
                {pickupQuery && !isSearchingPickup && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickupQuery("");
                      onPickupChange(null);
                      setPickupSuggestions([]);
                    }}
                    className="text-nord-3/60 hover:text-nord-0 cursor-pointer shrink-0"
                    aria-label="Clear pickup"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Pickup Autocomplete Dropdown */}
            {activeField === "pickup" && pickupSuggestions.length > 0 && (
              <ul className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-nord-4 rounded-xl shadow-lg z-[1000] overflow-hidden divide-y divide-nord-5">
                {pickupSuggestions.map((s, idx) => (
                  <li key={`${s.lat}-${s.lon}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onPickupChange({ lat: s.lat, lon: s.lon, label: s.label });
                        setPickupQuery(s.label);
                        setPickupSuggestions([]);
                        setActiveField(null);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-nord-6 transition-colors flex items-start gap-2.5 cursor-pointer"
                    >
                      <MapPin size={15} className="text-nord-10 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-nord-0 truncate">{s.label}</p>
                        {s.sublabel && (
                          <p className="text-[11px] text-nord-3 truncate">{s.sublabel}</p>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Swap Button */}
          <div className="flex justify-center lg:pt-5">
            <button
              type="button"
              onClick={handleSwap}
              disabled={!pickup && !dropoff}
              title="Swap Pickup and Drop-off"
              className="w-9 h-9 rounded-xl bg-white border border-nord-4 hover:border-nord-10 text-nord-3 hover:text-nord-10 flex items-center justify-center transition-colors shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ArrowUpDown size={15} />
            </button>
          </div>

          {/* Drop-off Input */}
          <div className="relative">
            <div className="bg-white rounded-xl border border-nord-4 p-3 sm:p-3.5 focus-within:border-nord-green-dark transition-colors shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-nord-green-dark flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-nord-green-dark text-nord-6 text-[10px] font-extrabold inline-flex items-center justify-center">
                    B
                  </span>
                  Drop-off Location
                </label>
                <span className="text-[11px] text-nord-3/80 font-medium">
                  Free OSM + OSRM routing
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={dropoffQuery}
                  onFocus={() => setActiveField("dropoff")}
                  onChange={(e) => {
                    setDropoffQuery(e.target.value);
                    setActiveField("dropoff");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleDirectSearch("dropoff");
                    }
                  }}
                  placeholder="Enter drop-off address or suburb (e.g. Gold Coast)..."
                  className="w-full text-sm font-semibold text-nord-0 bg-transparent border-none focus:ring-0 p-0 outline-none placeholder:text-nord-3/50"
                />
                {isSearchingDropoff && <Loader2 size={15} className="text-nord-green-dark animate-spin shrink-0" />}
                {dropoffQuery && !isSearchingDropoff && (
                  <button
                    type="button"
                    onClick={() => {
                      setDropoffQuery("");
                      onDropoffChange(null);
                      setDropoffSuggestions([]);
                    }}
                    className="text-nord-3/60 hover:text-nord-0 cursor-pointer shrink-0"
                    aria-label="Clear drop-off"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Drop-off Autocomplete Dropdown */}
            {activeField === "dropoff" && dropoffSuggestions.length > 0 && (
              <ul className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-nord-4 rounded-xl shadow-lg z-[1000] overflow-hidden divide-y divide-nord-5">
                {dropoffSuggestions.map((s, idx) => (
                  <li key={`${s.lat}-${s.lon}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onDropoffChange({ lat: s.lat, lon: s.lon, label: s.label });
                        setDropoffQuery(s.label);
                        setDropoffSuggestions([]);
                        setActiveField(null);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-nord-6 transition-colors flex items-start gap-2.5 cursor-pointer"
                    >
                      <Navigation size={15} className="text-nord-green-dark shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-nord-0 truncate">{s.label}</p>
                        {s.sublabel && (
                          <p className="text-[11px] text-nord-3 truncate">{s.sublabel}</p>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Map Tap Mode Toggle + Clear */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-nord-3 font-medium">Tap map to drop pin:</span>
            <div className="inline-flex rounded-lg bg-white border border-nord-4 p-0.5">
              <button
                type="button"
                onClick={() => setPinTarget("pickup")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  pinTarget === "pickup"
                    ? "bg-nord-10 text-nord-6"
                    : "text-nord-3 hover:text-nord-0"
                }`}
              >
                A · Pickup
              </button>
              <button
                type="button"
                onClick={() => setPinTarget("dropoff")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  pinTarget === "dropoff"
                    ? "bg-nord-green-dark text-nord-6"
                    : "text-nord-3 hover:text-nord-0"
                }`}
              >
                B · Drop-off
              </button>
            </div>
            <span className="text-[11px] text-nord-3/80 hidden sm:inline">
              (Pins can also be dragged to fine-tune)
            </span>
          </div>

          {(pickup || dropoff) && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-nord-3 hover:text-nord-0 px-2.5 py-1 rounded-lg hover:bg-nord-4/60 transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              Clear Route
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2 text-xs font-medium text-nord-0 bg-nord-4/70 border border-nord-4 rounded-lg px-3 py-2">
            <AlertCircle size={14} className="text-nord-10 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Interactive Map Canvas */}
      <div className="relative flex-1 min-h-[340px] sm:min-h-[420px] bg-nord-5">
        <div
          ref={mapContainerRef}
          onClick={() => setActiveField(null)}
          className="w-full h-full min-h-[340px] sm:min-h-[420px] z-0"
        />

        {isRouting && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[500] bg-nord-0/95 text-nord-6 px-4 py-2 rounded-full shadow-lg flex items-center gap-2 text-xs font-bold">
            <Loader2 size={14} className="animate-spin text-nord-8" />
            Calculating driving distance...
          </div>
        )}
      </div>

      {/* Route Result & Apply to Calculator Footer */}
      <div className="p-4 sm:p-6 md:px-10 md:py-6 bg-nord-0 text-nord-6 border-t border-nord-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        {route ? (
          <>
            <div className="flex flex-wrap items-center gap-5 sm:gap-8">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-nord-8 flex items-center gap-1.5 mb-0.5">
                  <Route size={13} />
                  {route.isFallback ? "Est. Road Distance" : "Driving Distance"}
                </p>
                <p className="text-3xl sm:text-4xl font-black font-mono text-nord-6 tracking-tight">
                  {route.distanceKm.toFixed(1)}
                  <span className="text-sm sm:text-base font-bold text-nord-4/70 ml-1.5">KM</span>
                </p>
              </div>
              <div className="h-10 w-px bg-nord-2 hidden sm:block" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-nord-4/70 flex items-center gap-1.5 mb-0.5">
                  <Clock size={13} />
                  Est. Drive Time
                </p>
                <p className="text-xl sm:text-2xl font-extrabold font-mono text-nord-6">
                  {formatDuration(route.durationMin)}
                </p>
              </div>
              {route.isFallback && (
                <p className="text-[11px] text-nord-4/70 max-w-xs">
                  Public routing server was busy; showing estimated road distance (straight-line × 1.25).
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onApplyDistance(route.distanceKm)}
              className="inline-flex items-center justify-center gap-2.5 bg-nord-8 hover:bg-[#9BD0DF] active:scale-[0.99] text-nord-0 font-extrabold text-sm sm:text-base px-6 py-3.5 rounded-xl shadow-md transition-all cursor-pointer shrink-0"
            >
              <span>Apply {route.distanceKm.toFixed(1)} km to Calculator</span>
              <ArrowRight size={18} />
            </button>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-2">
            <div>
              <p className="text-sm font-bold text-nord-6">
                Select a Pickup (A) and Drop-off (B) to calculate road distance
              </p>
              <p className="text-xs text-nord-4/75 mt-0.5">
                Powered by OpenStreetMap, Photon &amp; OSRM — 100% free with no API key required.
              </p>
            </div>
            {currentCalculatorKm > 0 && (
              <div className="text-xs font-mono text-nord-8 font-semibold shrink-0">
                Current calculator distance: {currentCalculatorKm} km
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
