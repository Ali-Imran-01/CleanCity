import { useCallback, useRef, useState } from 'react';
import { L, meIcon } from '../utils/map';
import { locateUser } from '../utils/geolocation';

/**
 * "Where am I" for a Leaflet map: asks the browser for the position, draws the blue dot with its accuracy
 * circle and flies the map there. Pass the ref that holds the Leaflet map.
 *
 *   const { locate, locating, notice, setNotice } = useMyLocation(mapRef);
 *   const point = await locate({ validate: (p) => (isBad(p) ? 'message' : null) });   // null when it failed
 */
export default function useMyLocation(mapRef) {
  const layerRef = useRef(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState(null); // { type: 'error' | 'info' | 'success', text }

  const locate = useCallback(async ({ validate } = {}) => {
    const map = mapRef.current;
    if (!map) return null;
    setLocating(true);
    setNotice(null);
    try {
      const point = await locateUser();
      if (mapRef.current !== map) return null; // the map was closed while waiting for the browser

      const problem = validate ? validate(point) : null;
      if (problem) {
        setNotice({ type: 'error', text: problem });
        return null;
      }

      if (!layerRef.current || layerRef.current.map !== map) layerRef.current = { map, group: L.layerGroup().addTo(map) };
      const { group } = layerRef.current;
      group.clearLayers();
      const center = [point.lat, point.lng];
      const circle = L.circle(center, { radius: Math.max(point.accuracy || 0, 5), color: '#1a73e8', weight: 1, fillColor: '#1a73e8', fillOpacity: 0.12, interactive: false }).addTo(group);
      L.marker(center, { icon: meIcon(), interactive: false, keyboard: false, zIndexOffset: -500 }).addTo(group);
      map.flyToBounds(circle.getBounds(), { maxZoom: 17, padding: [30, 30], duration: 1 });
      return point;
    } catch (error) {
      setNotice({ type: 'error', text: error.message });
      return null;
    } finally {
      setLocating(false);
    }
  }, [mapRef]);

  return { locate, locating, notice, setNotice };
}
