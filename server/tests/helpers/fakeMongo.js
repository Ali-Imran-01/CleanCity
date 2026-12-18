'use strict';
/**
 * Tiny in-memory MongoDB wire-protocol server used ONLY by the automated tests, so `npm test`
 * runs the real Express app + real Mongoose models without installing MongoDB.
 * It implements just the commands and query operators that CleanCity uses.
 */
const net = require('net');
const { mongo } = require('mongoose');
const { serialize, deserialize, ObjectId } = mongo.BSON; // the driver's own BSON, so ObjectId instances match

const dbs = new Map();
const getColl = (db, name, create = true) => {
  if (!dbs.has(db)) dbs.set(db, new Map());
  const d = dbs.get(db);
  if (!d.has(name) && create) d.set(name, { docs: [], indexes: [{ key: { _id: 1 }, name: '_id_' }] });
  return d.get(name);
};

const clone = (d) => deserialize(serialize(d)); // bson-aware deep copy (keeps ObjectId/Date types)
const isOid = (v) => v instanceof ObjectId;
const isPlain = (v) => v && typeof v === 'object' && !isOid(v) && !(v instanceof Date) && !(v instanceof RegExp) && !Array.isArray(v) && !Buffer.isBuffer(v);
const norm = (v) => (isOid(v) ? `oid:${v.toHexString()}` : v instanceof Date ? `date:${v.getTime()}` : v === undefined ? null : v);
const getPath = (doc, path) => path.split('.').reduce((cur, k) => (cur === undefined || cur === null ? undefined : cur[k]), doc);
function setPath(doc, path, val) {
  const parts = path.split('.'); let cur = doc;
  parts.slice(0, -1).forEach((k) => { if (!isPlain(cur[k])) cur[k] = {}; cur = cur[k]; });
  cur[parts[parts.length - 1]] = val;
}
function unsetPath(doc, path) {
  const parts = path.split('.'); let cur = doc;
  for (const k of parts.slice(0, -1)) { cur = cur && cur[k]; if (!cur) return; }
  delete cur[parts[parts.length - 1]];
}
const eq = (field, val) => {
  if (Array.isArray(field) && !Array.isArray(val)) return field.some((x) => eq(x, val));
  if (val instanceof RegExp) return typeof field === 'string' && val.test(field);
  if ((field === undefined || field === null) && (val === undefined || val === null)) return true;
  return JSON.stringify(norm(field)) === JSON.stringify(norm(val));
};
const cmp = (a, b) => {
  const x = norm(a), y = norm(b);
  const xv = a instanceof Date ? a.getTime() : x, yv = b instanceof Date ? b.getTime() : y;
  if (xv === yv) return 0;
  if (xv === null || xv === undefined) return -1;
  if (yv === null || yv === undefined) return 1;
  return xv < yv ? -1 : 1;
};
function matches(doc, filter) {
  return Object.entries(filter || {}).every(([k, v]) => {
    if (k === '$and') return v.every((f) => matches(doc, f));
    if (k === '$or') return v.some((f) => matches(doc, f));
    if (k === '$nor') return !v.some((f) => matches(doc, f));
    const field = getPath(doc, k);
    if (isPlain(v) && Object.keys(v).length && Object.keys(v)[0].startsWith('$')) {
      return Object.entries(v).every(([op, arg]) => {
        switch (op) {
          case '$eq': return eq(field, arg);
          case '$ne': return !eq(field, arg);
          case '$gt': return field !== undefined && field !== null && cmp(field, arg) > 0;
          case '$gte': return field !== undefined && field !== null && cmp(field, arg) >= 0;
          case '$lt': return field !== undefined && field !== null && cmp(field, arg) < 0;
          case '$lte': return field !== undefined && field !== null && cmp(field, arg) <= 0;
          case '$in': return arg.some((a) => eq(field, a));
          case '$nin': return !arg.some((a) => eq(field, a));
          case '$exists': return (field !== undefined) === Boolean(arg);
          case '$regex': return typeof field === 'string' && new RegExp(arg instanceof RegExp ? arg.source : arg, v.$options || (arg instanceof RegExp ? arg.flags : '')).test(field);
          case '$options': return true;
          default: throw new Error(`fake-mongo: unsupported operator ${op}`);
        }
      });
    }
    return eq(field, v);
  });
}
function project(doc, proj) {
  if (!proj || !Object.keys(proj).length) return doc;
  const keys = Object.keys(proj).filter((k) => k !== '_id');
  const inclusion = keys.some((k) => proj[k] === 1 || proj[k] === true);
  if (inclusion) {
    const out = {}; if (proj._id !== 0) out._id = doc._id;
    keys.forEach((k) => { const v = getPath(doc, k); if (v !== undefined) setPath(out, k, v); });
    return out;
  }
  const out = { ...doc }; keys.forEach((k) => unsetPath(out, k)); if (proj._id === 0) delete out._id; return out;
}
const sortDocs = (docs, sort) => {
  const keys = Object.entries(sort || {});
  if (!keys.length) return docs;
  return [...docs].sort((a, b) => { for (const [k, dir] of keys) { const c = cmp(getPath(a, k), getPath(b, k)); if (c) return c * (dir < 0 ? -1 : 1); } return 0; });
};
function applyUpdate(doc, update, inserting) {
  for (const [op, spec] of Object.entries(update)) {
    if (op === '$set') Object.entries(spec).forEach(([k, v]) => setPath(doc, k, v));
    else if (op === '$setOnInsert') { if (inserting) Object.entries(spec).forEach(([k, v]) => setPath(doc, k, v)); }
    else if (op === '$unset') Object.keys(spec).forEach((k) => unsetPath(doc, k));
    else if (op === '$inc') Object.entries(spec).forEach(([k, v]) => setPath(doc, k, (getPath(doc, k) || 0) + v));
    else if (op === '$push') Object.entries(spec).forEach(([k, v]) => { const arr = getPath(doc, k) || []; const items = isPlain(v) && v.$each ? v.$each : [v]; setPath(doc, k, [...arr, ...items]); });
    else if (op === '$pull') Object.entries(spec).forEach(([k, v]) => setPath(doc, k, (getPath(doc, k) || []).filter((x) => !eq(x, v))));
    else throw new Error(`fake-mongo: unsupported update operator ${op}`);
  }
  return doc;
}
function dupKey(coll, doc, ignoreId) {
  for (const idx of coll.indexes) {
    if (!idx.unique) continue;
    const keys = Object.keys(idx.key);
    const tuple = JSON.stringify(keys.map((k) => norm(getPath(doc, k))));
    const clash = coll.docs.find((d) => !(ignoreId && isOid(d._id) && d._id.equals(ignoreId)) && JSON.stringify(keys.map((k) => norm(getPath(d, k)))) === tuple);
    if (clash) return { idx, keys };
  }
  return null;
}
const dupError = (db, name, hit, doc) => ({ index: 0, code: 11000, errmsg: `E11000 duplicate key error collection: ${db}.${name} index: ${hit.idx.name} dup key`, keyPattern: Object.fromEntries(hit.keys.map((k) => [k, 1])), keyValue: Object.fromEntries(hit.keys.map((k) => [k, getPath(doc, k)])) });

function runAggregate(docs, pipeline) {
  let out = docs;
  for (const stage of pipeline) {
    const [op, spec] = Object.entries(stage)[0];
    if (op === '$match') out = out.filter((d) => matches(d, spec));
    else if (op === '$sort') out = sortDocs(out, spec);
    else if (op === '$skip') out = out.slice(spec);
    else if (op === '$limit') out = out.slice(0, spec);
    else if (op === '$group') {
      const groups = new Map();
      for (const d of out) {
        const id = typeof spec._id === 'string' && spec._id.startsWith('$') ? getPath(d, spec._id.slice(1)) : spec._id;
        const key = JSON.stringify(norm(id));
        if (!groups.has(key)) groups.set(key, { _id: id, _docs: [] });
        groups.get(key)._docs.push(d);
      }
      out = [...groups.values()].map((g) => {
        const row = { _id: g._id };
        Object.entries(spec).filter(([k]) => k !== '_id').forEach(([k, acc]) => {
          const [aop, aarg] = Object.entries(acc)[0];
          if (aop !== '$sum') throw new Error(`fake-mongo: unsupported accumulator ${aop}`);
          row[k] = g._docs.reduce((s, d) => s + (typeof aarg === 'number' ? aarg : Number(getPath(d, String(aarg).slice(1))) || 0), 0);
        });
        return row;
      });
    } else throw new Error(`fake-mongo: unsupported stage ${op}`);
  }
  return out;
}

function handle(db, cmd) {
  const name = Object.keys(cmd)[0];
  const lower = name.toLowerCase();
  const coll = typeof cmd[name] === 'string' ? cmd[name] : null;
  const cursor = (ns, docs) => ({ cursor: { id: 0n, ns, firstBatch: docs }, ok: 1 });
  switch (lower) {
    case 'ismaster': case 'hello':
      return { ismaster: true, isWritablePrimary: true, helloOk: true, maxBsonObjectSize: 16777216, maxMessageSizeBytes: 48000000, maxWriteBatchSize: 100000, localTime: new Date(), logicalSessionTimeoutMinutes: 30, connectionId: 1, minWireVersion: 0, maxWireVersion: 21, readOnly: false, ok: 1 };
    case 'ping': case 'endsessions': case 'killcursors': case 'drop': case 'dropdatabase': case 'collmod':
      if (lower === 'dropdatabase') dbs.delete(db);
      return { ok: 1 };
    case 'buildinfo': return { version: '7.0.0', versionArray: [7, 0, 0, 0], ok: 1 };
    case 'create': getColl(db, coll); return { ok: 1 };
    case 'listcollections': return cursor(`${db}.$cmd.listCollections`, [...(dbs.get(db) || new Map()).keys()].map((n) => ({ name: n, type: 'collection', options: {}, info: { readOnly: false }, idIndex: { v: 2, key: { _id: 1 }, name: '_id_' } })));
    case 'listindexes': { const c = getColl(db, coll, false); return c ? cursor(`${db}.${coll}`, c.indexes.map((i) => ({ v: 2, ...i }))) : { ok: 0, code: 26, codeName: 'NamespaceNotFound', errmsg: 'ns does not exist' }; }
    case 'createindexes': { const c = getColl(db, coll); cmd.indexes.forEach((i) => { if (!c.indexes.some((x) => x.name === i.name)) c.indexes.push(i); }); return { ok: 1, numIndexesAfter: c.indexes.length }; }
    case 'insert': {
      const c = getColl(db, coll); let n = 0; const writeErrors = [];
      cmd.documents.forEach((doc, index) => {
        if (!doc._id) doc._id = new ObjectId();
        const hit = dupKey(c, doc);
        if (hit) writeErrors.push({ ...dupError(db, coll, hit, doc), index }); else { c.docs.push(doc); n += 1; }
      });
      return writeErrors.length ? { ok: 1, n, writeErrors } : { ok: 1, n };
    }
    case 'find': {
      const c = getColl(db, coll, false); let docs = c ? c.docs.filter((d) => matches(d, cmd.filter)) : [];
      docs = sortDocs(docs, cmd.sort); if (cmd.skip) docs = docs.slice(cmd.skip); if (cmd.limit) docs = docs.slice(0, Math.abs(cmd.limit));
      return cursor(`${db}.${coll}`, docs.map((d) => project(clone(d), cmd.projection)));
    }
    case 'aggregate': { const c = getColl(db, coll, false); return cursor(`${db}.${coll}`, runAggregate(c ? c.docs : [], cmd.pipeline)); }
    case 'count': { const c = getColl(db, coll, false); return { n: c ? c.docs.filter((d) => matches(d, cmd.query)).length : 0, ok: 1 }; }
    case 'update': {
      const c = getColl(db, coll); let n = 0, nModified = 0; const upserted = []; const writeErrors = [];
      cmd.updates.forEach((u, index) => {
        let targets = c.docs.filter((d) => matches(d, u.q)); if (!u.multi) targets = targets.slice(0, 1);
        if (!targets.length && u.upsert) {
          const base = { _id: new ObjectId() };
          Object.entries(u.q).forEach(([k, v]) => { if (!k.startsWith('$') && !(isPlain(v) && Object.keys(v)[0]?.startsWith('$'))) setPath(base, k, v); });
          const doc = applyUpdate(base, u.u, true); const hit = dupKey(c, doc);
          if (hit) writeErrors.push({ ...dupError(db, coll, hit, doc), index }); else { c.docs.push(doc); upserted.push({ index, _id: doc._id }); n += 1; }
          return;
        }
        targets.forEach((d) => { const next = applyUpdate(clone(d), u.u, false); const hit = dupKey(c, next, d._id); if (hit) { writeErrors.push({ ...dupError(db, coll, hit, next), index }); return; } Object.keys(d).forEach((k) => delete d[k]); Object.assign(d, next); n += 1; nModified += 1; });
      });
      const reply = { ok: 1, n, nModified }; if (upserted.length) reply.upserted = upserted; if (writeErrors.length) reply.writeErrors = writeErrors; return reply;
    }
    case 'findandmodify': {
      const c = getColl(db, coll); let docs = sortDocs(c.docs.filter((d) => matches(d, cmd.query)), cmd.sort); const found = docs[0];
      if (cmd.remove) { if (found) c.docs.splice(c.docs.indexOf(found), 1); return { lastErrorObject: { n: found ? 1 : 0 }, value: found ? project(clone(found), cmd.fields) : null, ok: 1 }; }
      if (!found) {
        if (!cmd.upsert) return { lastErrorObject: { n: 0, updatedExisting: false }, value: null, ok: 1 };
        const base = { _id: new ObjectId() };
        Object.entries(cmd.query || {}).forEach(([k, v]) => { if (!k.startsWith('$') && !(isPlain(v) && Object.keys(v)[0]?.startsWith('$'))) setPath(base, k, v); });
        const doc = applyUpdate(base, cmd.update, true); const hit = dupKey(c, doc);
        if (hit) return { ok: 0, code: 11000, codeName: 'DuplicateKey', errmsg: `E11000 duplicate key ${hit.idx.name}`, keyPattern: Object.fromEntries(hit.keys.map((k) => [k, 1])) };
        c.docs.push(doc);
        return { lastErrorObject: { n: 1, updatedExisting: false, upserted: doc._id }, value: cmd.new ? project(clone(doc), cmd.fields) : null, ok: 1 };
      }
      const before = clone(found); const next = applyUpdate(clone(found), cmd.update, false);
      Object.keys(found).forEach((k) => delete found[k]); Object.assign(found, next);
      return { lastErrorObject: { n: 1, updatedExisting: true }, value: project(clone(cmd.new ? found : before), cmd.fields), ok: 1 };
    }
    case 'delete': {
      const c = getColl(db, coll); let n = 0;
      cmd.deletes.forEach((d) => { const hits = c.docs.filter((x) => matches(x, d.q)); (d.limit === 1 ? hits.slice(0, 1) : hits).forEach((x) => { c.docs.splice(c.docs.indexOf(x), 1); n += 1; }); });
      return { ok: 1, n };
    }
    default: return { ok: 0, code: 59, codeName: 'CommandNotFound', errmsg: `fake-mongo: no such command: ${name}` };
  }
}

function header(len, responseTo, opCode) { const h = Buffer.alloc(16); h.writeInt32LE(len, 0); h.writeInt32LE(1, 4); h.writeInt32LE(responseTo, 8); h.writeInt32LE(opCode, 12); return h; }
function onMessage(socket, msg) {
  const requestId = msg.readInt32LE(4); const opCode = msg.readInt32LE(12);
  let db = 'admin'; let cmd;
  if (opCode === 2004) { // legacy OP_QUERY (used for the first handshake)
    let o = 20; const end = msg.indexOf(0, o); const ns = msg.toString('utf8', o, end); o = end + 1 + 8;
    db = ns.split('.')[0]; cmd = deserialize(msg.subarray(o));
    const body = serialize(handle(db, cmd));
    const meta = Buffer.alloc(20); meta.writeInt32LE(8, 0); meta.writeInt32LE(1, 16);
    socket.write(Buffer.concat([header(16 + 20 + body.length, requestId, 1), meta, body])); return;
  }
  if (opCode !== 2013) { socket.destroy(); return; }
  const flags = msg.readUInt32LE(16); let o = 20; cmd = {};
  while (o < msg.length - (flags & 1 ? 4 : 0)) {
    const kind = msg[o]; o += 1;
    if (kind === 0) { const size = msg.readInt32LE(o); Object.assign(cmd, deserialize(msg.subarray(o, o + size))); o += size; }
    else { const size = msg.readInt32LE(o); const end = o + size; o += 4; const idEnd = msg.indexOf(0, o); const id = msg.toString('utf8', o, idEnd); o = idEnd + 1; const arr = []; while (o < end) { const s = msg.readInt32LE(o); arr.push(deserialize(msg.subarray(o, o + s))); o += s; } cmd[id] = arr; }
  }
  db = cmd.$db || 'admin';
  let reply;
  try { reply = handle(db, cmd); } catch (e) { reply = { ok: 0, code: 8, errmsg: e.message }; }
  if (flags & 2) return;
  const body = serialize(reply);
  const pre = Buffer.alloc(5); pre.writeUInt32LE(0, 0); pre[4] = 0;
  socket.write(Buffer.concat([header(16 + 5 + body.length, requestId, 2013), pre, body]));
}

function startFakeMongo() {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      let buf = Buffer.alloc(0);
      socket.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        while (buf.length >= 4 && buf.length >= buf.readInt32LE(0)) { const len = buf.readInt32LE(0); onMessage(socket, buf.subarray(0, len)); buf = buf.subarray(len); }
      });
      socket.on('error', () => {});
    });
    server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close(), dbs }));
  });
}
module.exports = { startFakeMongo };
