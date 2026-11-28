import flagsmith from '@flagsmith/flagsmith';

export { flagsmith };

const VISITOR_KEY = 'slotwise-visitor-id';

/**
 * Every shopper needs a stable identity: Flagsmith buckets identities into
 * variants deterministically, and joins exposures to events per identity.
 * Browser shoppers get a `web_` id (simulated ones are `sim_`).
 * Add `?newVisitor` to the URL to become a brand-new shopper (handy for demos).
 */
export function getVisitorId() {
  const params = new URLSearchParams(window.location.search);
  try {
    if (params.has('newVisitor')) {
      localStorage.removeItem(VISITOR_KEY);
      params.delete('newVisitor');
      const qs = params.toString();
      history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = `web_${crypto.randomUUID()}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    // Storage blocked (private mode etc.): one identity per page load.
    return `web_${crypto.randomUUID()}`;
  }
}

export const flagsmithOptions = {
  environmentID: import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_KEY,
  // Self-hosted: flags from our own API, events to our own ingestion endpoint
  // (without eventsApiUrl the SDK would send events to Flagsmith Cloud).
  api: import.meta.env.VITE_FLAGSMITH_API_URL,
  identity: getVisitorId(),
  cacheFlags: false,
  enableEvents: true,
  eventProcessorConfig: {
    eventsApiUrl: import.meta.env.VITE_FLAGSMITH_EVENTS_URL,
    flushInterval: 3000, // default is 10s; shorter so demo orders land quickly
  },
};

// Send buffered events when the tab is hidden or closed so orders aren't lost.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flagsmith.flushEvents();
});
