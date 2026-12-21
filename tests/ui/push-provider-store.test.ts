// Regression tests for PushProvider's external store (useSyncExternalStore) and hydration-safety invariants.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPushStore } from '@/components/push/PushProvider';

const VALID_KEY = 'BB7H24jIY0K-upXcvmr9JbpPbJlqAuUmzv0Us6VDKffjAozvvbmYRxjyi1GzYEeY2L99Xf6_RmDBHyKEfl2rW7o';

interface FakeDocument {
  visibilityState: 'visible' | 'hidden';
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  listeners: Map<string, Set<() => void>>;
}

function createFakeDocument(): FakeDocument {
  const listeners = new Map<string, Set<() => void>>();
  return {
    visibilityState: 'visible',
    listeners,
    addEventListener: vi.fn((type: string, cb: () => void) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: () => void) => {
      listeners.get(type)?.delete(cb);
    }),
  };
}

interface FakePermissionStatus {
  state: PermissionState;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  dispatchChange: (next: PermissionState) => void;
  listenerCount: () => number;
}

function createFakePermissionStatus(initial: PermissionState = 'prompt'): FakePermissionStatus {
  const listeners = new Set<() => void>();
  const status: FakePermissionStatus = {
    state: initial,
    addEventListener: vi.fn((type: string, cb: () => void) => {
      if (type === 'change') listeners.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: () => void) => {
      if (type === 'change') listeners.delete(cb);
    }),
    dispatchChange(next: PermissionState) {
      status.state = next;
      for (const cb of [...listeners]) cb();
    },
    listenerCount: () => listeners.size,
  };
  return status;
}

function stubUnsupportedBrowser(doc: FakeDocument = createFakeDocument()): FakeDocument {
  const nav = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0 };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('window', {
    navigator: nav,
    matchMedia: () => ({ matches: false }),
  });
  return doc;
}

function stubPushFetch(preview: 'full' | 'hidden' = 'full') {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/me/push') {
      return new Response(JSON.stringify({ data: { preview, devices: [] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === '/api/me/push/subscription') {
      return new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function flushMicrotasks(turns = 6): Promise<void> {
  for (let i = 0; i < turns; i++) {
    await Promise.resolve();
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createPushStore: null / invalid VAPID key', () => {
  it.each([null, '', 'not!valid@base64', 'a'])(
    'returns stable UNAVAILABLE snapshot for key %s and keeps subscribe/start safe no-ops',
    (badKey) => {
      const store = createPushStore(badKey);
      const snap = store.getSnapshot();
      const serverSnap = store.getServerSnapshot();

      expect(snap).toBe(serverSnap);
      expect(store.getSnapshot()).toBe(snap);
      expect(snap.view).toBe('unavailable');
      expect(snap.support).toBeNull();
      expect(snap.server).toBeNull();

      const listener = vi.fn();
      const unsub = store.subscribe(listener);
      const stop = store.start();
      stop();
      unsub();

      expect(listener).not.toHaveBeenCalled();
    },
  );
});

describe('createPushStore: snapshot stability (useSyncExternalStore contract)', () => {
  it('keeps initial checking snapshot reference stable and preserves server snapshot after client updates', async () => {
    vi.useFakeTimers();
    stubUnsupportedBrowser();

    const store = createPushStore(VALID_KEY);
    const initialServer = store.getServerSnapshot();
    const initialClient = store.getSnapshot();

    expect(initialClient.view).toBe('checking');
    expect(initialClient).toBe(initialServer);
    expect(store.getSnapshot()).toBe(initialClient);

    const listener = vi.fn();
    store.subscribe(listener);

    const stop = store.start();
    await vi.advanceTimersByTimeAsync(0);
    await flushMicrotasks();

    const updated = store.getSnapshot();
    expect(updated).not.toBe(initialClient);
    expect(updated.view).toBe('unsupported');
    expect(updated.support).toBe('unsupported');
    expect(store.getSnapshot()).toBe(updated);
    expect(store.getServerSnapshot()).toBe(initialServer);
    expect(store.getServerSnapshot().view).toBe('checking');
    expect(listener).toHaveBeenCalledTimes(1);

    stop();
  });

  it('does not notify or allocate a new snapshot on no-op patchServer calls', async () => {
    stubPushFetch('full');
    const store = createPushStore(VALID_KEY);
    const listener = vi.fn();
    store.subscribe(listener);

    // When server is null, patchServer is a strict no-op.
    const beforeNullPatch = store.getSnapshot();
    beforeNullPatch.patchServer((s) => ({ ...s, preview: 'hidden' }));
    expect(store.getSnapshot()).toBe(beforeNullPatch);
    expect(listener).not.toHaveBeenCalled();

    // Populate server via reload(), then return the same object reference.
    const loaded = await store.getSnapshot().reload();
    expect(loaded).toEqual({ preview: 'full', devices: [] });
    const afterLoad = store.getSnapshot();
    expect(listener).toHaveBeenCalledTimes(1);

    afterLoad.patchServer((s) => s);
    expect(store.getSnapshot()).toBe(afterLoad);
    expect(listener).toHaveBeenCalledTimes(1);

    // Returning a new server object notifies once and replaces the snapshot reference.
    afterLoad.patchServer((s) => ({ ...s, preview: 'hidden' }));
    const afterUpdate = store.getSnapshot();
    expect(afterUpdate).not.toBe(afterLoad);
    expect(afterUpdate.server?.preview).toBe('hidden');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('createPushStore: lifecycle and StrictMode double-mount safety', () => {
  it('cancels the initial probe when cleanup runs before the timeout fires', async () => {
    vi.useFakeTimers();
    const doc = stubUnsupportedBrowser();
    const store = createPushStore(VALID_KEY);
    const initial = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);

    const stop = store.start();
    // No synchronous state mutation on mount.
    expect(store.getSnapshot()).toBe(initial);
    expect(listener).not.toHaveBeenCalled();

    stop();
    await vi.advanceTimersByTimeAsync(0);
    await flushMicrotasks();

    expect(store.getSnapshot()).toBe(initial);
    expect(store.getSnapshot().view).toBe('checking');
    expect(listener).not.toHaveBeenCalled();
    expect(doc.listeners.get('visibilitychange')?.size ?? 0).toBe(0);
  });

  it('handles React StrictMode double-mount cleanly and removes visibilitychange listener on cleanup', async () => {
    vi.useFakeTimers();
    const doc = stubUnsupportedBrowser();
    const store = createPushStore(VALID_KEY);
    const listener = vi.fn();
    store.subscribe(listener);

    const stop1 = store.start();
    stop1();
    const stop2 = store.start();

    expect(doc.addEventListener).toHaveBeenCalledTimes(2);
    expect(doc.removeEventListener).toHaveBeenCalledTimes(1);
    expect(doc.listeners.get('visibilitychange')?.size).toBe(1);

    await vi.advanceTimersByTimeAsync(0);
    await flushMicrotasks();

    expect(store.getSnapshot().support).toBe('unsupported');
    expect(store.getSnapshot().view).toBe('unsupported');
    expect(listener).toHaveBeenCalledTimes(1);

    const addedHandler = doc.addEventListener.mock.calls[1]?.[1];
    stop2();

    expect(doc.removeEventListener).toHaveBeenCalledTimes(2);
    expect(doc.removeEventListener).toHaveBeenLastCalledWith('visibilitychange', addedHandler);
    expect(doc.listeners.get('visibilitychange')?.size ?? 0).toBe(0);
  });
});

describe('createPushStore: permission watcher and enable() race guards', () => {
  function setupNotificationEnv(requestPermission: ReturnType<typeof vi.fn>, permissionStatus: FakePermissionStatus) {
    const doc = createFakeDocument();
    const subscription = {
      options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer },
      unsubscribe: vi.fn(async () => true),
      toJSON: () => ({ endpoint: 'https://push.example/sub', keys: { p256dh: 'k', auth: 'a' } }),
    };
    const pushManager = {
      getSubscription: vi.fn(async () => null),
      subscribe: vi.fn(async () => subscription),
    };
    const registration = { pushManager };
    const query = vi.fn(async () => permissionStatus);
    const notification = {
      permission: 'default' as NotificationPermission,
      requestPermission,
    };
    const nav = {
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      maxTouchPoints: 5,
      permissions: { query },
      serviceWorker: {
        register: vi.fn(async () => registration),
        ready: Promise.resolve(registration),
      },
    };

    vi.stubGlobal('document', doc);
    vi.stubGlobal('navigator', nav);
    vi.stubGlobal('Notification', notification);
    vi.stubGlobal('window', {
      navigator: nav,
      PushManager: function PushManager() {},
      Notification: notification,
      matchMedia: () => ({ matches: false }),
    });

    return { doc, query, notification, pushManager, subscription };
  }

  it('attaches a permission change listener after default and transitions to blocked on denied', async () => {
    const status = createFakePermissionStatus('prompt');
    const requestPermission = vi.fn(async () => 'default' as NotificationPermission);
    const { query } = setupNotificationEnv(requestPermission, status);

    const store = createPushStore(VALID_KEY);
    await store.getSnapshot().enable();
    await flushMicrotasks();

    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith({ name: 'notifications' });
    expect(store.getSnapshot().view).toBe('off');
    expect(store.getSnapshot().error).toBeNull();
    expect(status.addEventListener).toHaveBeenCalledTimes(1);
    expect(status.listenerCount()).toBe(1);

    status.dispatchChange('denied');
    expect(store.getSnapshot().view).toBe('blocked');
    expect(status.removeEventListener).toHaveBeenCalledTimes(1);
    expect(status.listenerCount()).toBe(0);
  });

  it('transitions to on when a watched default permission changes to granted', async () => {
    stubPushFetch('full');
    const status = createFakePermissionStatus('prompt');
    const requestPermission = vi.fn(async () => 'default' as NotificationPermission);
    const { notification, pushManager } = setupNotificationEnv(requestPermission, status);

    const store = createPushStore(VALID_KEY);
    await store.getSnapshot().enable();
    await flushMicrotasks();
    expect(status.listenerCount()).toBe(1);

    notification.permission = 'granted';
    status.dispatchChange('granted');
    expect(store.getSnapshot().view).toBe('enabling');
    expect(status.listenerCount()).toBe(0);

    await flushMicrotasks(12);
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().view).toBe('on');
  });

  it('cleans up the permission listener on stop() and prevents late events from mutating state', async () => {
    vi.useFakeTimers();
    const status = createFakePermissionStatus('prompt');
    const requestPermission = vi.fn(async () => 'default' as NotificationPermission);
    setupNotificationEnv(requestPermission, status);

    const store = createPushStore(VALID_KEY);
    const stop = store.start();
    await store.getSnapshot().enable();
    await flushMicrotasks();

    expect(status.listenerCount()).toBe(1);
    const listener = vi.fn();
    store.subscribe(listener);

    stop();
    expect(status.removeEventListener).toHaveBeenCalledTimes(1);
    expect(status.listenerCount()).toBe(0);

    status.dispatchChange('denied');
    expect(store.getSnapshot().view).toBe('off');
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not attach a permission listener if stop() runs while permissions.query is pending', async () => {
    vi.useFakeTimers();
    const status = createFakePermissionStatus('prompt');
    let resolveQuery!: (s: FakePermissionStatus) => void;
    const queryPromise = new Promise<FakePermissionStatus>((resolve) => {
      resolveQuery = resolve;
    });
    const requestPermission = vi.fn(async () => 'default' as NotificationPermission);
    const env = setupNotificationEnv(requestPermission, status);
    env.query.mockImplementationOnce(() => queryPromise);

    const store = createPushStore(VALID_KEY);
    const stop = store.start();
    await store.getSnapshot().enable();
    expect(env.query).toHaveBeenCalledTimes(1);

    stop();
    resolveQuery(status);
    await flushMicrotasks();

    expect(status.addEventListener).not.toHaveBeenCalled();
    expect(status.listenerCount()).toBe(0);
  });

  it('cleans up the previous permission listener when enable() is triggered again', async () => {
    const status1 = createFakePermissionStatus('prompt');
    const status2 = createFakePermissionStatus('prompt');
    const requestPermission = vi.fn(async () => 'default' as NotificationPermission);
    const env = setupNotificationEnv(requestPermission, status1);
    env.query.mockResolvedValueOnce(status1).mockResolvedValueOnce(status2);

    const store = createPushStore(VALID_KEY);
    await store.getSnapshot().enable();
    await flushMicrotasks();
    expect(status1.listenerCount()).toBe(1);

    await store.getSnapshot().enable();
    await flushMicrotasks();

    expect(status1.removeEventListener).toHaveBeenCalledTimes(1);
    expect(status1.listenerCount()).toBe(0);
    expect(status2.listenerCount()).toBe(1);
  });
});

describe('PushProvider hydration-bailout structural regression guard', () => {
  it('uses useSyncExternalStore and keeps PushProvider free of useState above Suspense boundaries', () => {
    const source = readFileSync('src/components/push/PushProvider.tsx', 'utf8');

    expect(source).toContain('useSyncExternalStore(');
    expect(source).toContain('<PushContext.Provider value={store}>');

    const providerMatch = source.match(/export function PushProvider\([\s\S]*?\n\}/);
    expect(providerMatch).not.toBeNull();
    const providerBody = providerMatch?.[0] ?? '';

    expect(providerBody).not.toMatch(/\buseState\s*\(/);
  });
});
