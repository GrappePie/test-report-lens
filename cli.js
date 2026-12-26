#!/usr/bin/env node
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { parseArgs } = require("node:util");
const { DOMParser } = require("@xmldom/xmldom");
const { merge, MAX_BYTES } = require("./site/parser");
const { analyze, gates, evidence, serialize } = require("./site/analysis");
function load(p) {
  const inputs = [];
  let bytes = 0;
  function add(file, depth) {
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink() || depth > 20) throw Error("Invalid report path");
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(file, { withFileTypes: true })) {
        if (child.isDirectory() || /\.(xml|trx|json)$/i.test(child.name))
          add(path.join(file, child.name), depth + 1);
      }
    } else {
      if (
        !stat.isFile() ||
        stat.size > MAX_BYTES ||
        inputs.length >= 64 ||
        (bytes += stat.size) > 8 * MAX_BYTES
      )
        throw Error("Invalid file or report limit exceeded");
      inputs.push({
        name: path.relative(p, file) || path.basename(file),
        raw: fs.readFileSync(file),
      });
    }
  }
  add(p, 0);
  return merge(
    inputs,
    new DOMParser({
      onError() {
        throw Error("Malformed XML");
      },
    }),
  );
}
function main() {
  const {
    values: v,
    positionals: [cmd, ...paths],
  } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(
      [
        "format",
        "output",
        "config",
        "service",
        "commit",
        "artifact",
        "name",
        "lane",
        "summary",
      ].map((k) => [k, { type: "string" }]),
    ),
  });
  if (
    cmd === "compare"
      ? paths.length < 2
      : cmd !== "analyze" || paths.length !== 1
  )
    throw Error(
      "Usage: test-report-lens analyze PATH | compare BASE [RUN ...] CURRENT [--config FILE] [--format markdown|html|csv|json]",
    );
  let quality;
  if (v.config) {
    const config = require("yaml").parse(fs.readFileSync(v.config, "utf8"), {
      maxAliasCount: 0,
    });
    if (!config?.quality || Object.keys(config).length !== 1)
      throw Error("Expected quality mapping");
    quality = config.quality;
  }
  const runs = paths.map(load),
    a = analyze(runs.pop(), runs),
    g = gates(a, quality);
  const report = serialize(a, g, v.format || "markdown");
  if (v.lane)
    fs.writeFileSync(v.lane, JSON.stringify(evidence(a, g, v), null, 2));
  if (v.output) fs.writeFileSync(v.output, report);
  else process.stdout.write(report);
  if (v.summary) fs.writeFileSync(v.summary, serialize(a, g, "summary"));
  process.exitCode = g.passed ? 0 : 1;
}
try {
  main();
} catch (e) {
  console.error("Test Report Lens:", e.message);
  process.exitCode = 2;
}
