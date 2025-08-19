// ────────────────────────────────────────────────────────────────
// src/pages/manager/ParkingManager.tsx
// ────────────────────────────────────────────────────────────────
import 'leaflet/dist/leaflet.css';
import React, { useState, useEffect, useRef } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { toast } from 'react-hot-toast';
import { 
  Car, 
  MapPin, 
  Plus, 
  Search, 
  Navigation, 
  Shield, 
  Building2,
  X,
  Eye,
  Trash2
} from 'lucide-react';
import type { Database } from '../../lib/database.types';

type Spot = Database['public']['Tables']['parking_spots']['Row'];

interface LatLng {
  lat: number;
  lng: number;
}

/* ─ Utility: Haversine distance in metres ─ */
function getDistanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const hav =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav));
}

/* ─ Enhanced Stats Card Component ─ */
function StatsCard({
  title,
  value,
  icon,
  onClick,
  className = '',
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div
      onClick={onClick}
      className={`
        bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 
        rounded-2xl p-6 backdrop-blur-sm cursor-pointer
        hover:shadow-2xl transition-all duration-300
        transform hover:-translate-y-1 ${className}
      `}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-400 text-sm mb-2">{title}</p>
          <h3 className="text-3xl font-bold text-white mb-1">{value}</h3>
        </div>
        <div className="p-3 rounded-xl bg-primary/20">
          {icon}
        </div>
      </div>
    </div>
  );
}

/* ─ Enhanced Form Input Component ─ */
function FormInput({ label, type = "text", value, onChange, placeholder, required = false }: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-white">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary focus:border-transparent transition"
      />
    </div>
  );
}

/* ─ Enhanced Parking Spot Card ─ */
function ParkingSpotCard({ spot, distance, onView, onDelete }: {
  spot: Spot;
  distance?: number;
  onView: () => void;
  onDelete: () => void;
}) {
  const distanceKm = distance ? (distance / 1000).toFixed(2) : null;
  
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'public':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'permit':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'private':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      default:
        return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
    }
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm hover:shadow-xl transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-primary/20 flex-shrink-0">
            <Car className="h-6 w-6 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-white truncate mb-1">
              {spot.name}
            </h3>
            {spot.address && (
              <div className="flex items-center space-x-2 text-slate-400 text-sm mb-2">
                <MapPin className="h-4 w-4 flex-shrink-0" />
                <span className="break-words">{spot.address}</span>
              </div>
            )}
            {distanceKm && (
              <p className="text-xs text-slate-400">
                {distanceKm} km away
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Type</span>
          <span className={`
            px-3 py-1 rounded-full text-xs font-medium border
            ${getTypeColor(spot.type)}
          `}>
            {spot.type.charAt(0).toUpperCase() + spot.type.slice(1)}
          </span>
        </div>

        {spot.notes && (
          <div className="space-y-1">
            <span className="text-slate-400 text-sm">Notes</span>
            <p className="text-white text-sm bg-slate-800/50 rounded-lg p-2">
              {spot.notes}
            </p>
          </div>
        )}
      </div>

      <div className="flex space-x-2 pt-4 border-t border-slate-700">
        <Button
          variant="ghost"
          size="sm"
          onClick={onView}
          className="flex-1 text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<Eye size={16} />}
        >
          View
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="flex-1 text-red-400 hover:text-red-300 hover:bg-red-500/10"
          leftIcon={<Trash2 size={16} />}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

/* ─ Leaflet helpers ─ */
const LocationSelector = ({ onClick }: { onClick: (ll: LatLng) => void }) => {
  useMapEvents({
    click(e) {
      onClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
};

const RecenterMap = ({ position }: { position: LatLng | null }) => {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.lng], 14, { animate: true });
      map.invalidateSize();
    }
  }, [position, map]);
  return null;
};

export function ParkingManager() {
  /* ─ State ─ */
  const [spots, setSpots] = useState<Spot[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newSpot, setNewSpot] = useState<Omit<Spot, 'id' | 'created_at'>>({
    name: '',
    address: '',
    latitude: 0,
    longitude: 0,
    type: 'public',
    notes: '',
    added_by: null,
  });
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchLocation, setSearchLocation] = useState<LatLng | null>(null);
  const [nearestSpots, setNearestSpots] = useState<Spot[]>([]);

  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  // ─── Ref map for markers, keyed by spot ID ───
  const markerRefs = useRef<{ [key: string]: L.Marker }>({});

  /* ─ Fetch spots on mount ─ */
  useEffect(() => {
    supabase
      .from('parking_spots')
      .select('*')
      .then(({ data, error }) => {
        if (error) toast.error('Failed to load parking spots');
        else setSpots(data || []);
      })
      .catch(() => toast.error('Failed to load parking spots'));
  }, []);

  /* ─ Re-compute nearest 5 ─ */
  useEffect(() => {
    if (!searchLocation) return setNearestSpots([]);
    const sorted = spots
      .map((s) => ({
        spot: s,
        distance: getDistanceMeters(searchLocation, {
          lat: s.latitude,
          lng: s.longitude,
        }),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map(({ spot }) => spot);
    setNearestSpots(sorted);
  }, [searchLocation, spots]);

  /* ─ Fix blank-map bug on mobile and enable scroll/zoom ─ */
  useEffect(() => {
    const invalidate = () => {
      if (mapRef.current && mapContainerRef.current) {
        const container = mapContainerRef.current;
        if (container.offsetWidth > 0 && container.offsetHeight > 0) {
          mapRef.current.invalidateSize();
          mapRef.current.eachLayer((layer: L.Layer) => {
            if (layer instanceof L.TileLayer) {
              layer.redraw();
            }
          });
        }
      }
    };

    const raf = requestAnimationFrame(() => {
      invalidate();
    });

    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        invalidate();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('orientationchange', invalidate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  /* ─ Re-invalidate when form is toggled ─ */
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [showAdd]);

  /* ─ Geocode ─ */
  async function handleSearch() {
    if (!searchText.trim()) return toast.error('Please enter an address or postcode');
    setSearching(true);
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchText.trim(),
        )}&limit=1`,
      );
      const [hit] = (await r.json()) as Array<{ lat: string; lon: string }>;
      if (!hit) return toast.error('Location not found');
      setSearchLocation({ lat: +hit.lat, lng: +hit.lon });
    } catch {
      toast.error('Geocoding failed');
    } finally {
      setSearching(false);
    }
  }

  /* ─ Add new spot ─ */
  async function handleSave() {
    if (!newSpot.name || !newSpot.latitude || !newSpot.longitude)
      return toast.error('Name and location are required');
    const { data, error } = await supabase
      .from('parking_spots')
      .insert(newSpot)
      .select('*')
      .single();
    if (error) return toast.error(error.message);
    setSpots((p) => [...p, data]);
    toast.success('Parking spot added');
    setNewSpot({
      name: '',
      address: '',
      latitude: 0,
      longitude: 0,
      type: 'public',
      notes: '',
      added_by: null,
    });
    setShowAdd(false);
  }

  /* ─ Delete spot ─ */
  async function handleDelete(id: string) {
    const { error } = await supabase.from('parking_spots').delete().eq('id', id);
    if (error) return toast.error('Failed to delete parking spot');
    setSpots((p) => p.filter((s) => s.id !== id));
    toast.success('Parking spot deleted');
  }

  // Calculate stats
  const totalSpots = spots.length;
  const publicSpots = spots.filter(s => s.type === 'public').length;
  const permitSpots = spots.filter(s => s.type === 'permit').length;
  const privateSpots = spots.filter(s => s.type === 'private').length;

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-3 px-6 py-3 bg-slate-800/50 rounded-full border border-slate-700 backdrop-blur-sm">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-slate-300 font-medium">Parking Management</span>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatsCard
            title="Total Spots"
            value={totalSpots.toString()}
            icon={<Car className="h-6 w-6 text-primary" />}
          />
          <StatsCard
            title="Public"
            value={publicSpots.toString()}
            icon={<Building2 className="h-6 w-6 text-emerald-400" />}
          />
          <StatsCard
            title="Permit Required"
            value={permitSpots.toString()}
            icon={<Navigation className="h-6 w-6 text-amber-400" />}
          />
          <StatsCard
            title="Private"
            value={privateSpots.toString()}
            icon={<MapPin className="h-6 w-6 text-red-400" />}
          />
        </div>

        {/* Search & Controls Section */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-primary/20">
                <Search className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-white">Location Search</h2>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 w-full lg:w-auto">
              <div className="relative w-full sm:w-auto">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  type="text"
                  placeholder="Enter address or postcode..."
                  className="pl-10 pr-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary transition w-full sm:w-80"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
              </div>
              <Button
                variant="primary"
                onClick={handleSearch}
                disabled={searching}
                className="bg-primary hover:bg-primary/90 w-full sm:w-auto"
              >
                {searching ? 'Searching...' : 'Find Location'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowAdd(!showAdd)}
                leftIcon={<Plus size={18} />}
                className="w-full sm:w-auto"
              >
                {showAdd ? 'Cancel' : 'Add New Parking Spot'}
              </Button>
            </div>
          </div>
        </div>

        {/* Nearest Spots Section */}
        {searchLocation && (
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center space-x-3 mb-6">
              <div className="p-2 rounded-lg bg-primary/20">
                <MapPin className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-white">Nearest Parking Spots</h2>
            </div>
            
            {nearestSpots.length === 0 ? (
              <div className="text-center py-12">
                <Car className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-white mb-2">No parking spots nearby</h3>
                <p className="text-slate-400">Try searching in a different area or add new parking spots.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {nearestSpots.map((spot) => {
                  const distance = getDistanceMeters(searchLocation, {
                    lat: spot.latitude,
                    lng: spot.longitude,
                  });
                  return (
                    <ParkingSpotCard
                      key={spot.id}
                      spot={spot}
                      distance={distance}
                      onView={() => {
                        mapRef.current?.setView([spot.latitude, spot.longitude], 16, { animate: true });
                        const marker = markerRefs.current[spot.id];
                        if (marker) marker.openPopup();
                      }}
                      onDelete={() => handleDelete(spot.id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Add New Parking Spot Form - Inline Section */}
        {showAdd && (
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-lg bg-primary/20">
                  <Plus className="h-6 w-6 text-primary" />
                </div>
                <h2 className="text-2xl font-bold text-white">Add New Parking Spot</h2>
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  setShowAdd(false);
                  setNewSpot({
                    name: '',
                    address: '',
                    latitude: 0,
                    longitude: 0,
                    type: 'public',
                    notes: '',
                    added_by: null,
                  });
                }}
                leftIcon={<X size={18} />}
                className="text-slate-400 hover:text-white"
              >
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <FormInput
                  label="Spot Name"
                  value={newSpot.name}
                  onChange={(value) => setNewSpot((p) => ({ ...p, name: value }))}
                  placeholder="e.g. Main Office Parking"
                  required
                />

                <FormInput
                  label="Address"
                  value={newSpot.address}
                  onChange={(value) => setNewSpot((p) => ({ ...p, address: value }))}
                  placeholder="e.g. 123 Example Street, City"
                />

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-white">
                    Parking Type <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={newSpot.type}
                    onChange={(e) => setNewSpot((p) => ({ ...p, type: e.target.value as Spot['type'] }))}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-primary focus:border-transparent transition"
                  >
                    <option value="public">Public</option>
                    <option value="permit">Permit Required</option>
                    <option value="private">Private</option>
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-white">Notes</label>
                  <textarea
                    value={newSpot.notes || ''}
                    onChange={(e) => setNewSpot((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Any special instructions or details..."
                    rows={4}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary focus:border-transparent transition resize-none"
                  />
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-600">
                  <p className="text-sm text-slate-300 mb-2">
                    <strong>Location:</strong> Click anywhere on the map to set the parking spot location
                  </p>
                  <p className="text-xs text-slate-400 font-mono">
                    Coordinates: {newSpot.latitude.toFixed(6)}, {newSpot.longitude.toFixed(6)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  onClick={handleSave}
                  disabled={!newSpot.name || !newSpot.latitude}
                  className="w-full"
                  leftIcon={<Plus size={18} />}
                >
                  Add Parking Spot
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Map Section */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
          <div className="flex items-center space-x-3 mb-6">
            <div className="p-2 rounded-lg bg-primary/20">
              <Navigation className="h-6 w-6 text-primary" />
            </div>
            <h2 className="text-2xl font-bold text-white">Interactive Map</h2>
            {showAdd && (
              <div className="ml-auto">
                <div className="bg-amber-500/20 border border-amber-500/30 rounded-lg px-3 py-2">
                  <p className="text-amber-400 text-sm font-medium">
                    Click anywhere on the map to set parking spot location
                  </p>
                </div>
              </div>
            )}
          </div>

          <div
            ref={mapContainerRef}
            className="relative z-0 h-[70vh] rounded-xl overflow-hidden border border-slate-700"
          >
            <MapContainer
              center={[51.509865, -0.118092]}
              zoom={11}
              style={{ height: '100%', width: '100%' }}
              whenCreated={(map) => {
                mapRef.current = map;
                map.scrollWheelZoom.enable();
                map.touchZoom.enable();
                setTimeout(() => map.invalidateSize(), 0);
              }}
              scrollWheelZoom={true}
              touchZoom={true}
              zoomControl={true}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />

              {/* Markers */}
              {spots.map((s) => (
                <Marker
                  key={s.id}
                  position={[s.latitude, s.longitude]}
                  icon={L.icon({
                    iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
                    shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
                    iconSize: [25, 41],
                    iconAnchor: [12, 41],
                  })}
                  ref={(ref: L.Marker | null) => {
                    if (ref) {
                      markerRefs.current[s.id] = ref;
                    }
                  }}
                >
                  <Popup>
                    <div className="p-3 min-w-[200px]">
                      <h3 className="font-semibold text-slate-900 mb-2">{s.name}</h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">Type:</span>
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            s.type === 'public' ? 'bg-emerald-100 text-emerald-800' :
                            s.type === 'permit' ? 'bg-amber-100 text-amber-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {s.type.charAt(0).toUpperCase() + s.type.slice(1)}
                          </span>
                        </div>
                        {s.address && (
                          <div>
                            <span className="text-slate-600">Address:</span>
                            <p className="text-slate-900 mt-1">{s.address}</p>
                          </div>
                        )}
                        {s.notes && (
                          <div>
                            <span className="text-slate-600">Notes:</span>
                            <p className="text-slate-900 mt-1 italic">{s.notes}</p>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-200">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleDelete(s.id)}
                          leftIcon={<Trash2 size={14} />}
                          className="w-full bg-red-600 hover:bg-red-700"
                        >
                          Delete Spot
                        </Button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {searchLocation && <RecenterMap position={searchLocation} />}
              {showAdd && (
                <LocationSelector
                  onClick={(ll) =>
                    setNewSpot((p) => ({ ...p, latitude: ll.lat, longitude: ll.lng }))
                  }
                />
              )}
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ParkingManager;