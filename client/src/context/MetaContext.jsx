import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getMeta } from '../services/metaService';
import Loader from '../components/Loader';

const MetaContext = createContext(null);

/** Loads categories, statuses, colours and locations from the server once, before the app renders. */
export function MetaProvider({ children }) {
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setMeta(await getMeta());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) {
    return (
      <div className="fullscreen-state">
        <div className="fullscreen-state__card">
          <h1>CleanCity cannot start</h1>
          <p>{error}</p>
          <button type="button" className="button button--primary" onClick={load}>Try again</button>
        </div>
      </div>
    );
  }
  if (!meta) {
    return <div className="fullscreen-state"><Loader label="Starting CleanCity…" /></div>;
  }
  return <MetaContext.Provider value={meta}>{children}</MetaContext.Provider>;
}

export function useMeta() {
  const value = useContext(MetaContext);
  if (!value) throw new Error('useMeta must be used inside <MetaProvider>.');
  return value;
}
