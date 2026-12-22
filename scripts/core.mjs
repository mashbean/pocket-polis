#!/usr/bin/env node
// Builds and checks the verified core in core/<lane>/{kernel,LAWS,PROOF}.bend.
//
//   node scripts/core.mjs build       prove every lane, then emit src/core/<lane>.generated.mjs
//   node scripts/core.mjs check       prove again and compare with the committed files
//   node scripts/core.mjs roundtrip   write one Rattle crate per lane to OUT and prove it equal
//
// roundtrip needs a bend2rattle checkout in BEND2RATTLE_ROOT.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const lockPath = join(root, "core/core.lock.json");
const SOURCES = ["kernel.bend", "LAWS.bend", "PROOF.bend"];

export const lanes = () =>
  readdirSync(join(root, "core"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

const outputPath = (lane) => `src/core/${lane}.generated.mjs`;
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

/** Hashes of everything a lane is made of. The contract test compares this with the lock. */
export function laneFiles(lane) {
  const files = [...SOURCES.map((name) => `core/${lane}/${name}`), outputPath(lane)];
  return Object.fromEntries(files.map((file) => [file, sha256(join(root, file))]));
}

const run = (command, args, options = {}) =>
  execFileSync(command, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...options });

/** Bend can exit 0 with open or false laws, so the verdict line decides. */
function prove(lane) {
  const verdict = run("bend", ["PROOF.bend", "--verdict"], { cwd: join(root, "core", lane) }).trim();
  if (verdict !== "ALL PROOFS CHECK") throw new Error(`core/${lane}: ${verdict}`);
}

function emit(lane, out) {
  run("bend", ["kernel.bend", "-o", out], { cwd: join(root, "core", lane) });
}

const bendVersion = () => run("bend", ["version"]).trim();

function build() {
  for (const lane of lanes()) {
    prove(lane);
    emit(lane, join(root, outputPath(lane)));
    console.log(`PROVED ${lane}`);
  }
  const files = Object.assign({}, ...lanes().map(laneFiles));
  writeFileSync(lockPath, `${JSON.stringify({ bend: bendVersion(), files }, null, 2)}\n`);
}

function check() {
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  if (bendVersion() !== lock.bend) throw new Error(`core.lock.json needs ${lock.bend}, found ${bendVersion()}`);
  const scratch = mkdtempSync(join(tmpdir(), "polis-core-"));
  try {
    for (const lane of lanes()) {
      prove(lane);
      const fresh = join(scratch, `${lane}.mjs`);
      emit(lane, fresh);
      if (sha256(fresh) !== lock.files[outputPath(lane)]) throw new Error(`${outputPath(lane)} is stale: run build`);
      for (const [file, hash] of Object.entries(laneFiles(lane))) {
        if (lock.files[file] !== hash) throw new Error(`${file} differs from core.lock.json: run build`);
      }
      console.log(`PROVED ${lane}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Bend reads every crate back and proves that it means the same as the kernel. */
function roundtrip(out) {
  if (!out) throw new Error("usage: node scripts/core.mjs roundtrip OUT");
  const checkout = process.env.BEND2RATTLE_ROOT;
  if (!checkout) throw new Error("set BEND2RATTLE_ROOT to a bend2rattle checkout");
  for (const lane of lanes()) {
    const at = (name) => join(root, "core", lane, name);
    const args = ["--compiler-lock", "bend-compiler.lock.json", "--structural", "--read-back", "--laws-module"];
    args.push("--kernel", at("kernel.bend"), "--laws", at("LAWS.bend"), "--proof", at("PROOF.bend"));
    args.push("--crate-name", `polis_${lane}`, "--out", resolve(out, lane));
    console.log(run("bun", ["src/cli.ts", ...args], { cwd: checkout }).trim());
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const commands = { build, check, roundtrip };
  const [name, ...args] = process.argv.slice(2);
  const command = Object.hasOwn(commands, name ?? "") ? commands[name] : null;
  if (!command) {
    console.error("usage: node scripts/core.mjs build | check | roundtrip OUT");
    process.exit(2);
  }
  command(...args);
}
