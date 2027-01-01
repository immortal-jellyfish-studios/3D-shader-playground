/* on() returns a function that stops listening. */
export class Emitter {
  constructor() {
    this.listeners = {};
  }
  on(name, fn) {
    (this.listeners[name] ||= new Set()).add(fn);
    return () => this.listeners[name].delete(fn);
  }
  emit(name, detail) {
    (this.listeners[name] || []).forEach((fn) => fn(detail));
  }
}
