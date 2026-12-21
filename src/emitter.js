// Tiny event emitter with a listener count, so tests can prove nothing leaks.
export class Emitter {
  constructor() {
    this.map = new Map();
  }
  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, new Set());
    this.map.get(type).add(fn);
    return () => this.off(type, fn);
  }
  off(type, fn) {
    const set = this.map.get(type);
    if (!set) return;
    set.delete(fn);
    if (!set.size) this.map.delete(type);
  }
  emit(type, payload) {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }
  clear() {
    this.map.clear();
  }
  count() {
    let n = 0;
    for (const set of this.map.values()) n += set.size;
    return n;
  }
}
