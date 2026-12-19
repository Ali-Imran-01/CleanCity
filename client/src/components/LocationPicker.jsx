import { useEffect, useRef } from 'react';
import Alert from './Alert';
import useMyLocation from '../hooks/useMyLocation';
import { L, createBaseMap, pinIcon } from '../utils/map';
import { formatDistance, isInsideBounds } from '../utils/geolocation';

const OUTSIDE_SPOT = 'That spot is outside Pakistan. Please choose a place inside Pakistan.';
const OUTSIDE_ME = 'Your current location is outside Pakistan, so it cannot be pinned. Click the map inside Pakistan to place the pin.';

/**
 * Choose where the problem is:
 *   - click the map, or drag the green pin, to place it
 *   - "Use my current location" shows a blue dot where you are AND drops the pin there
 * `value` is { lat, lng } or null; `onChange` receives the same shape. `bounds` (from /api/meta) keeps pins inside the allowed area.
 */
export default function LocationPicker({ value, onChange, bounds }) {
  const elementRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const { locate, locating, notice, setNotice } = useMyLocation(mapRef);

  // The map's event handlers are created once, so they read the latest props through refs.
  const latest = useRef({});
  latest.current = { value, onChange, bounds, setNotice };

  useEffect(() => {
    const map = createBaseMap(elementRef.current);
    mapRef.current = map;
    map.on('click', (event) => {
      const { bounds: area, onChange: change, setNotice: say } = latest.current;
      const point = { lat: event.latlng.lat, lng: event.latlng.lng };
      if (area && !isInsideBounds(area, point)) { say({ type: 'error', text: OUTSIDE_SPOT }); return; }
      say(null);
      change(point);
    });
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      if (markerRef.current) markerRef.current.remove();
      markerRef.current = null;
      return;
    }
    const position = [value.lat, value.lng];
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
      return;
    }
    markerRef.current = L.marker(position, { icon: pinIcon('#176b4a'), draggable: true, title: 'Drag to adjust the location' })
      .addTo(map)
      .on('dragend', (event) => {
        const { value: current, bounds: area, onChange: change, setNotice: say } = latest.current;
        const point = event.target.getLatLng();
        const next = { lat: point.lat, lng: point.lng };
        if (area && !isInsideBounds(area, next)) {
          say({ type: 'error', text: OUTSIDE_SPOT });
          if (current) event.target.setLatLng([current.lat, current.lng]); // put it back
          return;
        }
        say(null);
        change(next);
      });
  }, [value]);

  const handleCurrentLocation = async () => {
    const point = await locate({ validate: (found) => (bounds && !isInsideBounds(bounds, found) ? OUTSIDE_ME : null) });
    if (!point) return;
    onChange({ lat: point.lat, lng: point.lng });
    const rough = point.accuracy > 500;
    setNotice({
      type: rough ? 'info' : 'success',
      text: rough
        ? `Your device gave only an approximate location (within ${formatDistance(point.accuracy)}). Drag the pin to the exact spot of the problem.`
        : `Pin placed at your current location (accurate to about ${formatDistance(point.accuracy || 0)}). Drag the pin if the problem is somewhere else.`
    });
  };

  const clearPin = () => {
    onChange(null);
    setNotice(null);
  };

  return (
    <div className="location-picker">
      <div className="location-picker__toolbar">
        <button type="button" className="button button--outline button--small" onClick={handleCurrentLocation} disabled={locating}>
          {locating ? 'Finding your location…' : 'Use my current location'}
        </button>
        {value && <button type="button" className="button button--outline button--small" onClick={clearPin}>Clear pin</button>}
        <span className="location-picker__coords">
          {value ? `Pinned: ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : 'Click the map to drop a pin (optional)'}
        </span>
      </div>
      <Alert type={notice ? notice.type : 'error'}>{notice && notice.text}</Alert>
      <div ref={elementRef} className="map-box map-box--picker" aria-label="Map for choosing the complaint location" />
      <p className="location-picker__hint"><span className="legend-me" aria-hidden="true" /> Blue dot: where you are · Green pin: where the problem is (drag it to adjust)</p>
    </div>
  );
}
