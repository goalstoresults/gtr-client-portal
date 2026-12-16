// js/nyfo/client-summary.js
// NYFO > Summary — clients per team member by role, plus new clients in a date range.

import { escapeHtml } from "../utilities.js";
import { splitVals } from "../shared/onboarding-fields.js";
import { COLUMNS, parseDate } from "./client-admin.js";

const CONTACTS_API = "https://contacts-module.dennis-e64.workers.dev";
const ROLE_COLS = COLUMNS.filter(c => c.key.endsWith("_lead"));

const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function countBy(clients, col) {
  const counts = new Map();
  let unassigned = 0;
  for (const c of clients) {
    const names = [...new Set(splitVals(c[col.key]).map(s => s.trim()).filter(Boolean))];
    if (!names.length) { unassigned++; continue; }
    names.forEach(n => counts.set(n, (counts.get(n) || 0) + 1));
  }
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { rows, unassigned };
}

function roleTable(label, { rows, unassigned }) {
  const body = rows.map(([n, c]) =>
    `<tr><td>${escapeHtml(n)}</td><td style="text-align:right;">${c}</td></tr>`).join("");
  return `
    <div style="flex:1 1 260px; min-width:240px;">
      <h4>${escapeHtml(label)}</h4>
      <table class="notes-table">
        <thead><tr><th>Team Member</th><th style="text-align:right;">Clients</th></tr></thead>
        <tbody>
          ${body || `<tr><td colspan="2">(none)</td></tr>`}
          <tr style="color:#666;"><td>(unassigned)</td><td style="text-align:right;">${unassigned}</td></tr>
        </tbody>
      </table>
    </div>`;
}

export async function renderClientSummary(container, portalState) {
  const project = portalState.project;
  const today = new Date();

  try {
    container.innerHTML = `
      <section class="card">
        <h2>Summary for ${escapeHtml(portalState.display_name || project)}</h2>

        <div style="display:flex; gap:16px; flex-wrap:wrap; align-items:flex-end; margin-bottom:12px;">
          <label style="display:flex; flex-direction:column;">
            <span>New clients from</span>
            <input type="date" id="sumFrom" value="${today.getFullYear()}-01-01">
          </label>
          <label style="display:flex; flex-direction:column;">
            <span>to</span>
            <input type="date" id="sumTo" value="${ymd(today)}">
          </label>
        </div>

        <div id="sumNew"></div>
        <div id="sumRoles">(loading…)</div>
      </section>`;

    const newDiv   = container.querySelector("#sumNew");
    const rolesDiv = container.querySelector("#sumRoles");
    const fromIn   = container.querySelector("#sumFrom");
    const toIn     = container.querySelector("#sumTo");
    const alive = () => container.contains(rolesDiv) && portalState.project === project;

    const res = await fetch(`${CONTACTS_API}/nyfo/clients?${new URLSearchParams({ project })}`, { cache: "no-cache" });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    if (!alive()) return;
    const clients = Array.isArray(data) ? data : [];

    // Role totals (all clients) — computed once
    rolesDiv.innerHTML = `
      <h3 style="margin-top:24px;">Clients per Team Member
        <span style="font-weight:normal; font-size:0.8em; color:#666;">
          (${clients.length} clients; a client with several people counts for each)
        </span>
      </h3>
      <div style="display:flex; gap:24px; flex-wrap:wrap;">
        ${ROLE_COLS.map(col => roleTable(col.label, countBy(clients, col))).join("")}
      </div>`;

    function renderNew() {
      const from = fromIn.value ? parseDate(fromIn.value) : null;
      const to   = toIn.value ? parseDate(toIn.value) : null;

      const dated = clients.map(c => parseDate(c.onboarding_start_date)).filter(Boolean);
      const inRange = dated.filter(d => (!from || d >= from) && (!to || d <= to));
      const noDate = clients.length - dated.length;

      const buckets = new Map();
      inRange.forEach(d => {
        const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
        buckets.set(k, (buckets.get(k) || 0) + 1);
      });
      const rows = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, n]) => `<tr><td>${k}</td><td style="text-align:right;">${n}</td></tr>`).join("");

      newDiv.innerHTML = `
        <h3>New Clients</h3>
        <p><strong>${inRange.length}</strong> new client${inRange.length === 1 ? "" : "s"} between
           ${from ? ymd(from) : "the beginning"} and ${to ? ymd(to) : "today"}
           <span style="color:#666;">(${noDate} client${noDate === 1 ? " has" : "s have"} no start date and can't be counted)</span></p>
        <table class="notes-table" style="max-width:320px;">
          <thead><tr><th>Month</th><th style="text-align:right;">New Clients</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="2">(none in this range)</td></tr>`}</tbody>
        </table>`;
    }

    fromIn.addEventListener("change", renderNew);
    toIn.addEventListener("change", renderNew);
    renderNew();

  } catch (err) {
    container.innerHTML = `<h4>Summary</h4><p>Error loading summary: ${escapeHtml(err.message || "Unknown error")}</p>`;
    console.error("[Summary] Error:", err);
  }
}
