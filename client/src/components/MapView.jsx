import { useEffect, useRef } from 'react';
import Alert from './Alert';
import useMyLocation from '../hooks/useMyLocation';
import { L, createBaseMap, pinIcon } from '../utils/map';
import { statusSlug } from '../utils/format';

/** Popup built from DOM nodes + textContent, so user-written text (area, city) can never run as HTML. */
function buildPopup(item) {
  const box = document.createElement('div');
  box.className = 'map-popup';

  const id = document.createElement('strong');
  id.textContent = item.trackingId;

  const status = document.createElement('span');
  status.className = `badge badge--${statusSlug(item.status)}`;
  status.textContent = item.status;

  const meta = document.createElement('p');
  meta.className = 'map-popup__meta';
  meta.textContent = `${item.category} · ${item.area}, ${item.city}`;

  const link = document.createElement('a');
  link.href = `/track/${encodeURIComponent(item.trackingId)}`;
  link.textContent = 'Track this complaint →';

  box.append(id, status, meta, link);
  return box;
}

/** Read-only map of complaints. Marker colour follows status (Resolved = green). */
export default function MapView({ complaints, colors }) {
  const elementRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const { locate, locating, notice } = useMyLocation(mapRef);

  useEffect(() => {
    const map = createBaseMap(elementRef.current);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    complaints.forEach((item) => {
      L.marker([item.lat, item.lng], { icon: pinIcon(colors[item.status] || '#687c71'), title: item.trackingId })
        .bindPopup(buildPopup(item))
        .addTo(layer);
    });
    if (complaints.length) {
      map.fitBounds(L.latLngBounds(complaints.map((item) => [item.lat, item.lng])), { padding: [40, 40], maxZoom: 14 });
    }
  }, [complaints, colors]);

  return (
    <div className="map-view">
      <div className="location-picker__toolbar">
        <button type="button" className="button button--outline button--small" onClick={() => locate()} disabled={locating}>
          {locating ? 'Finding your location…' : 'Show my location'}
        </button>
        <span className="location-picker__coords"><span className="legend-me" aria-hidden="true" /> Blue dot = you · coloured pins = complaints</span>
      </div>
      <Alert type={notice ? notice.type : 'error'}>{notice && notice.text}</Alert>
      <div ref={elementRef} className="map-box map-box--large" aria-label="Map of reported complaints" />
    </div>
  );
}
