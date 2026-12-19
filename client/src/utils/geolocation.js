/**
 * Browser location helpers with no map library inside, so they are easy to test.
 */

export class LocationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LocationError';
    this.code = code;
  }
}

const MESSAGES = {
  unsupported: 'Your browser cannot detect your location. Click the map to place the pin instead.',
  insecure: 'Browsers only share the location with secure pages. Open the site on https:// or http://localhost, or click the map to place the pin.',
  denied: 'Location access is blocked. Click the lock icon next to the web address, allow Location for this site and try again, or click the map to place the pin.',
  unavailable: 'Your device could not work out its position. Check that Location / GPS is switched on, or click the map to place the pin.',
  timeout: 'Finding your location took too long. Please try again, or click the map to place the pin.'
};

const fail = (code) => new LocationError(code, MESSAGES[code]);

const browserEnv = () => ({
  geolocation: typeof navigator !== 'undefined' ? navigator.geolocation : undefined,
  isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : true
});

/**
 * Resolves { lat, lng, accuracy } (accuracy in metres) or rejects with a LocationError that has a readable message.
 * Tries GPS-quality accuracy first and, when that is unavailable or slow (typical for laptops), the faster
 * network-based position. A blocked permission is never retried.
 */
export function locateUser(env = browserEnv()) {
  return new Promise((resolve, reject) => {
    if (!env.geolocation) return reject(fail('unsupported'));
    if (env.isSecureContext === false) return reject(fail('insecure'));

    const done = (position) => resolve({
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      accuracy: position.coords.accuracy
    });
    const toError = (error) => fail(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable');

    env.geolocation.getCurrentPosition(
      done,
      (first) => {
        if (first.code === 1) return reject(toError(first));
        return env.geolocation.getCurrentPosition(done, (second) => reject(toError(second)), { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
    return undefined;
  });
}

export function isInsideBounds(bounds, { lat, lng }) {
  return lat >= bounds.minLat && lat <= bounds.maxLat && lng >= bounds.minLng && lng <= bounds.maxLng;
}

export function formatDistance(meters) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}
