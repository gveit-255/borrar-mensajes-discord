export function createEmitter() {
  const listeners = new Map();
  return {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
    },
    emit(event, ...args) {
      const fns = listeners.get(event);
      if (fns) for (const fn of fns) fn(...args);
    },
  };
}
