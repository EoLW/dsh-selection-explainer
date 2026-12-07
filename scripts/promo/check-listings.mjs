#!/usr/bin/env node
/**
 * Listing radar — one-shot, dependency-free check of every DSH plugin directory
 * this plugin has been submitted to. Prints an aligned table.
 *
 *   node scripts/promo/check-listings.mjs
 *
 * Directory pages are public HTML; GitHub pull/issue states come from `gh api`
 * (authenticated) with an anonymous REST fallback. No secrets are read here.
 */
const UA = { "User-Agent": "dsh-selection-explainer-listing-radar" };

import { execFileSync } from "node:child_process";

/** Prefer the authenticated gh CLI (60/h anonymous REST is easy to exhaust). */
function ghJson(path) {
  try {
    return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", timeout: 30000 }));
  } catch {
    return null;
  }
}

const REPO = "EoLW/dsh-selection-explainer";
const SLUG = "dsh-selection-explainer";

const sites = [
  { name: "dsh.so", url: `https://www.dsh.so/zh/artifact/${SLUG}-eolw/`, probe: soLevel },
  { name: "dsh-plugin.org", url: `https://dsh-plugin.org/plugins/EoLW/${SLUG}` },
  { name: "awesome", url: `https://awesome-dsh-plugin.com/p/EoLW/${SLUG}/` },
  { name: "dsh.plus", url: `https://dsh.plus/zh/plugins/${SLUG}` },
  { name: "dshfind", url: `https://dshfind.com/en/plugins/EoLW/${SLUG}` },
  { name: "dshplugin.store", url: `https://www.dshplugin.store/plugin/EoLW/${SLUG}` },
  { name: "1024store", url: `https://deepseek1024.com/plugins/EoLW/${SLUG}` },
  { name: "marketplace", url: `https://dshmarketplace.dev/plugins/eolw-${SLUG}` },
  { name: "findharness", url: `https://findharness.com/zh/plugins/eolw-${SLUG}` },
];

const pulls = [
  ["1024store PR", "imsai-sh/awesome-deepseek-harness-plugins", 1195],
  ["marketplace curated PR", "DshMarketPlace/awesome-dsh-plugin", 38],
  ["mayfly PR", "Ephemeral-AI-Lab/dsh-plugins", 22],
];

const issues = [
  ["dshplugin.me", "dshplugin-me/dsh-plugin-radar", 9],
  ["dsh.store", "AI-Scarlett/DSH-Store", 2332],
];

function strip(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

function soLevel(html) {
  const m = strip(html).match(/验证\s*L(\d)\s*·/);
  return m ? "L" + m[1] : null;
}

async function get(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000), redirect: "follow" });
  const text = res.status === 200 ? await res.text() : "";
  return { status: res.status, text };
}

function pad(s, n) {
  s = String(s);
  const w = [...s].reduce((acc, c) => acc + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
  return s + " ".repeat(Math.max(0, n - w));
}

async function main() {
  const rows = [];
  try {
    const res = await fetch("https://dsh.store/plugin-market.json", { headers: UA, signal: AbortSignal.timeout(40000) });
    const body = res.status === 200 ? await res.text() : "";
    rows.push(["dsh.store", res.status !== 200 ? `HTTP ${res.status}` : body.includes(SLUG) ? "listed" : "not listed"]);
  } catch (e) {
    rows.push(["dsh.store", "ERR " + (e?.message || e)]);
  }

  try {
    const res = await fetch("https://dshku.com/sitemap.xml", { headers: UA, signal: AbortSignal.timeout(60000) });
    const body = res.status === 200 ? await res.text() : "";
    rows.push(["dshku.com", res.status !== 200 ? `HTTP ${res.status}` : body.includes(SLUG) ? "listed" : "not listed"]);
  } catch (e) {
    rows.push(["dshku.com", "ERR " + (e?.message || e)]);
  }

  try {
    const res = await fetch("https://raw.githubusercontent.com/bruc3van/awesome-dsh-plugin-pro/main/catalog/ui-experience.md", { headers: UA, signal: AbortSignal.timeout(40000) });
    const body = res.status === 200 ? await res.text() : "";
    rows.push(["dsh-market-pro 目录", res.status !== 200 ? `HTTP ${res.status}` : body.includes(SLUG) ? "listed" : "not listed"]);
  } catch (e) {
    rows.push(["dsh-market-pro 目录", "ERR " + (e?.message || e)]);
  }

  for (const s of sites) {
    try {
      const { status, text } = await get(s.url);
      let note = status === 200 ? "listed" : `HTTP ${status}`;
      if (status === 200 && s.probe) note += " · " + (s.probe(text) || "?");
      rows.push([s.name, note]);
    } catch (e) {
      rows.push([s.name, "ERR " + (e?.message || e)]);
    }
  }

  for (const [label, repo, n] of pulls) {
    const fromGh = ghJson(`repos/${repo}/pulls/${n}`);
    if (fromGh) {
      rows.push([label, `${fromGh.state}${fromGh.merged ? " merged" : ""} · ${fromGh.mergeable_state || "?"}`]);
      continue;
    }
    try {
      const { status, text } = await get(`https://api.github.com/repos/${repo}/pulls/${n}`);
      if (status !== 200) { rows.push([label, `HTTP ${status}`]); continue; }
      const p = JSON.parse(text);
      rows.push([label, `${p.state}${p.merged ? " merged" : ""} · ${p.mergeable_state || "?"}`]);
    } catch (e) {
      rows.push([label, "ERR " + (e?.message || e)]);
    }
  }

  for (const [label, repo, n] of issues) {
    const fromGh = ghJson(`repos/${repo}/issues/${n}`);
    if (fromGh) {
      rows.push([label, fromGh.state]);
      continue;
    }
    try {
      const { status, text } = await get(`https://api.github.com/repos/${repo}/issues/${n}`);
      rows.push([label, status === 200 ? JSON.parse(text).state : `HTTP ${status}`]);
    } catch (e) {
      rows.push([label, "ERR " + (e?.message || e)]);
    }
  }

  const w = Math.max(...rows.map(([k]) => k.length)) + 2;
  const stamp = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date()).replace(" ", "T");
  console.log(`# listing radar ${stamp} (+08:00)`);
  for (const [k, v] of rows) console.log(pad(k, w) + v);
}

main().catch((e) => {
  console.error("radar failed:", e?.message || e);
  process.exitCode = 1;
});
