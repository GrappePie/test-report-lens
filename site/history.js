"use strict";
window.archive = (() => {
  async function transact(mode, op) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("grappepie-lens-v2", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("runs", { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("runs", mode);
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
        const result = op(tx.objectStore("runs"));
        tx.oncomplete = () => resolve(result?.result);
      });
    } finally {
      db.close();
    }
  }
  function validate(r) {
    const str = (s) => typeof s === "string";
    if (
      !str(r.project) ||
      !r.project.trim() ||
      r.project.length > 80 ||
      !str(r.id) ||
      !Number.isSafeInteger(r.date) ||
      isNaN(new Date(r.date)) ||
      !str(r.run.name) ||
      !str(r.run.format) ||
      typeof r.run.incomplete !== "boolean" ||
      !Array.isArray(r.run.cases) ||
      r.run.cases.length > 50000 ||
      (!r.run.cases.length && !r.run.incomplete)
    )
      throw Error();
    for (const c of r.run.cases) {
      if (
        ![c.test, c.suite, c.format, c.message, c.trace, c.output].every(str) ||
        !LensAnalysis.statusNames.includes(c.status) ||
        !(c.ms === null || (Number.isFinite(c.ms) && c.ms >= 0)) ||
        !Number.isSafeInteger(c.retries) ||
        c.retries < 0 ||
        !Array.isArray(c.attempts) ||
        c.attempts.some((a) => !LensAnalysis.statusNames.includes(a.status))
      )
        throw Error();
    }
  }
  async function add(records) {
    if (!Array.isArray(records) || !records.length) throw Error();
    records.forEach(validate);
    await transact("readwrite", (s) => {
      for (const r of records) s.add(r);
    });
  }
  return {
    list: async () =>
      (await transact("readonly", (s) => s.getAll())).sort(
        (a, b) => a.date - b.date,
      ),
    save: (project, run) =>
      add([{ id: crypto.randomUUID(), project, date: Date.now(), run }]),
    remove: (id) => transact("readwrite", (s) => s.delete(id)),
    add,
  };
})();
