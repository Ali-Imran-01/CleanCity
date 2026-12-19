import test from 'node:test';
import assert from 'node:assert/strict';
import { locateUser, isInsideBounds, formatDistance, LocationError } from './geolocation.js';

const position = { coords: { latitude: 31.5204, longitude: 74.3587, accuracy: 18 } };
/** A fake navigator.geolocation that answers each call with the next scripted result. */
const fakeGeo = (...script) => {
  const calls = [];
  return {
    calls,
    getCurrentPosition(success, failure, options) {
      calls.push(options);
      const step = script.shift();
      if (step.ok) success(position); else failure({ code: step.code });
    }
  };
};

test('no geolocation support -> readable error', async () => {
  await assert.rejects(locateUser({ geolocation: undefined, isSecureContext: true }), (e) => e instanceof LocationError && e.code === 'unsupported');
});

test('insecure page (http on a LAN address) -> readable error, browser never asked', async () => {
  const geo = fakeGeo({ ok: true });
  await assert.rejects(locateUser({ geolocation: geo, isSecureContext: false }), (e) => e.code === 'insecure' && /https/.test(e.message));
  assert.equal(geo.calls.length, 0);
});

test('success returns lat, lng and accuracy', async () => {
  const geo = fakeGeo({ ok: true });
  assert.deepEqual(await locateUser({ geolocation: geo, isSecureContext: true }), { lat: 31.5204, lng: 74.3587, accuracy: 18 });
  assert.equal(geo.calls[0].enableHighAccuracy, true);
});

test('blocked permission is reported and NOT retried', async () => {
  const geo = fakeGeo({ ok: false, code: 1 });
  await assert.rejects(locateUser({ geolocation: geo, isSecureContext: true }), (e) => e.code === 'denied' && /blocked/.test(e.message));
  assert.equal(geo.calls.length, 1);
});

test('slow GPS falls back to the faster network position', async () => {
  const geo = fakeGeo({ ok: false, code: 3 }, { ok: true });
  const point = await locateUser({ geolocation: geo, isSecureContext: true });
  assert.equal(point.lat, 31.5204);
  assert.equal(geo.calls.length, 2);
  assert.equal(geo.calls[1].enableHighAccuracy, false);
});

test('both attempts failing gives unavailable / timeout messages', async () => {
  await assert.rejects(locateUser({ geolocation: fakeGeo({ ok: false, code: 2 }, { ok: false, code: 2 }), isSecureContext: true }), (e) => e.code === 'unavailable');
  await assert.rejects(locateUser({ geolocation: fakeGeo({ ok: false, code: 2 }, { ok: false, code: 3 }), isSecureContext: true }), (e) => e.code === 'timeout');
});

test('bounds check and distance text', () => {
  const pakistan = { minLat: 23, maxLat: 38, minLng: 60, maxLng: 78 };
  assert.equal(isInsideBounds(pakistan, { lat: 31.5204, lng: 74.3587 }), true);
  assert.equal(isInsideBounds(pakistan, { lat: 51.5, lng: -0.12 }), false);
  assert.equal(formatDistance(18.4), '18 m');
  assert.equal(formatDistance(2300), '2.3 km');
});
