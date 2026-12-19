import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export const PAKISTAN_CENTER = [30.3753, 69.3451];
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export function createBaseMap(element, { center = PAKISTAN_CENTER, zoom = 5 } = {}) {
  const map = L.map(element, { scrollWheelZoom: true }).setView(center, zoom);
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  return map;
}

/** A coloured pin built from DOM nodes (colour comes from a CSS variable, never from HTML strings). */
export function pinIcon(color) {
  const dot = document.createElement('span');
  dot.className = 'cc-pin__dot';
  dot.style.setProperty('--pin-color', color);
  return L.divIcon({ className: 'cc-pin', html: dot, iconSize: [28, 36], iconAnchor: [14, 34], popupAnchor: [0, -30] });
}

/** The blue "you are here" dot (built from DOM nodes, styled in map.css). */
export function meIcon() {
  const dot = document.createElement('span');
  dot.className = 'cc-me__dot';
  return L.divIcon({ className: 'cc-me', html: dot, iconSize: [24, 24], iconAnchor: [12, 12] });
}

export { L };
