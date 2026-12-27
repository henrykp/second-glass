/* The quiz logic without an interface. Questions with an error come back at the end until there is a correct answer.
   The memory of each question: a question with an error leaves the revision after two correct answers in sequence. */
(function (root) {
  'use strict';
  const NEED = 2;
  function shuffle(a, r) { r = r || Math.random; a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  class Quiz {
    constructor(list, memory, rnd) { this.r = rnd || Math.random; this.mem = memory; this.queue = shuffle(list, this.r); this.total = list.length; this.first = {}; this.done = 0; this.wrong = []; this.next(); }
    next() {
      this.q = this.queue.shift() || null; this.picked = null; if (!this.q) return null;
      const n = this.q.opts ? this.q.opts.length : 0; this.order = this.q.fixed ? [...Array(n).keys()] : shuffle([...Array(n).keys()], this.r); return this.q;
    }
    right(i) { return this.q.a.includes(this.order.length ? this.order[i] : i); }
    answer(i) {
      if (this.picked !== null || !this.q) return null; this.picked = i; const ok = this.right(i), id = this.q.id, m = this.mem[id] = this.mem[id] || { n: 0, bad: 0, streak: 0 };
      m.n++; if (ok) m.streak++; else { m.bad++; m.streak = 0; }
      if (!(id in this.first)) { this.first[id] = ok; if (!ok) this.wrong.push(this.q); }
      if (ok) this.done++; else this.queue.push(this.q);
      return ok;
    }
    get score() { return Object.values(this.first).filter(Boolean).length; }
  }
  const due = (all, mem) => all.filter(q => mem[q.id] && mem[q.id].bad > 0 && mem[q.id].streak < NEED);
  const api = { Quiz, due, shuffle, NEED }; root.QuizCore = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
