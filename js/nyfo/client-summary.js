// js/nyfo/client-summary.js
// NYFO > Summary — clients per team member by role, plus new clients in a date range.
// Counts are clickable: expand to list clients, each linking to Contacts > Details.

import { escapeHtml } from "../utilities.js";
import { splitVals } from "../shared/onboarding-fields.js";
import { COLUMNS, parseDate, clientName } from "./client-admin.js";

const CONTACTS_API = "https://contacts-module.dennis-e64.workers.dev";
const ROLE_COLS = COLUMNS.filter(c => c.key.endsWith("_lead"));

const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Jump to Contacts top tab > Details subtab for this contact.
function openContact(contact, portalState) {
  const tabBtn = document.querySelector('#tabs button[data-tab="1"]'); // Contacts
  if (!tabBtn) {
    console.warn("[Summary] Contacts tab button not found.");
    return;
  }

  tabBtn.click();

  let tries = 0;
  const timer = setInterval(() => {
    const detailsBtn = document.querySelector('#contacts-subtabs button[data-subtab="details"]');

    if (detailsBtn || ++tries > 100) {
      clearInterval(timer);
      if (!detailsBtn) {
        console.warn("[Summary] Contacts > Details subtab not found.");
        return;
      }

      // Set after the Contacts tab loads, because loadTab() clears selectedContactName.
      portalState.selectedContactId = contact.contact_id;
      portalState.selectedContactName = clientName(contact);
      portalState.selectedContactEmail = contact.email || "";

      detailsBtn.click();
    }
  }, 50);
}

export async function renderClientSummary(container, portalState) {
  const project = portalState.project;
  const today = new Date();
  const lists = new Map(); // key -> array of client objects

  const countBtn = (key, n) =>
    `<button type="button" class="sum-count" data-key="${escapeHtml(key)}" title="Show clients"
       style="background:none; border:none; padding:0; color:#0d6efd; text-decoration:underline; cursor:pointer; font:inherit;">${n}</button>`;

  function countBy(clients, col) {
    const map = new Map();
    const unassigned = [];
    for (const c of clients) {
      const names = [...new Set(splitVals(c[col.key]).map(s => s.trim()).filter(Boolean))];
      if (!names.length) { unassigned.push(c); continue; }
      names.forEach(n => {
        if (!map.has(n)) map.set(n, []);
        map.get(n).push(c);
      });
    }
    const rows = [...map.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    return { rows, unassigned };
  }

  function roleTable(col, { rows, unassigned }) {
    const body = rows.map(([name, list]) => {
      const key = `role:${col.key}:${name}`;
      lists.set(key, list);
      return `<tr><td>${escapeHtml(name)}</td><td style="text-align:right;">${countBtn(key, list.length)}</td></tr>`;
    }).join("");

    const uKey = `role:${col.key}:__unassigned`;
    lists.set(uKey, unassigned);
    const uCell = unassigned.length ? countBtn(uKey, unassigned.length) : "0";

    return `
      <div style="flex:1 1 260px; min-width:240px;">
        <h4>${escapeHtml(col.label)}</h4>
        <table class="notes-table">
          <thead><tr><th>Team Member</th><th style="text-align:right;">Clients</th></tr></thead>
          <tbody>
            ${body || `<tr><td colspan="2">(none)</td></tr>`}
            <tr style="color:#666;"><td>(unassigned)</td><td style="text-align:right;">${uCell}</td></tr>
          </tbody>
        </table>
      </div>`;
  }

  function detailRowHtml(list) {
    const items = [...list]
      .sort((a, b) => clientName(a).localeCompare(clientName(b), undefined, { numeric: true }))
      .map(c => `<li style="margin:2px 0;"><a href="#" class="sum-client-link" data-contact="${escapeHtml(c.contact_id)}">${escapeHtml(clientName(c))}</a></li>`)
      .join("");
    return `<tr class="sum-detail-row"><td colspan="2" style="background:#fafafa; padding:6px 12px;">
      <ul style="margin:0; padding-left:18px;">${items}</ul></td></tr>`;
  }

  try {
    container.innerHTML = `
      <section class="card" id="sumRoot">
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

    const root     = container.querySelector("#sumRoot");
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

    rolesDiv.innerHTML = `
      <h3 style="margin-top:24px;">Clients per Team Member
        <span style="font-weight:normal; font-size:0.8em; color:#666;">
          (${clients.length} clients; a client with several people counts for each)
        </span>
      </h3>
      <div style="display:flex; gap:24px; flex-wrap:wrap;">
        ${ROLE_COLS.map(col => roleTable(col, countBy(clients, col))).join("")}
      </div>`;

    function renderNew() {
      const from = fromIn.value ? parseDate(fromIn.value) : null;
      const to   = toIn.value ? parseDate(toIn.value) : null;

      const dated = clients.map(c => ({ c, d: parseDate(c.onboarding_start_date) })).filter(x => x.d);
      const inRange = dated.filter(x => (!from || x.d >= from) && (!to || x.d <= to));
      const noDate = clients.length - dated.length;

      for (const k of [...lists.keys()]) if (k.startsWith("month:")) lists.delete(k);

      const buckets = new Map();
      inRange.forEach(({ c, d }) => {
        const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(c);
      });
      const rows = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, list]) => {
          const key = `month:${k}`;
          lists.set(key, list);
          return `<tr><td>${k}</td><td style="text-align:right;">${countBtn(key, list.length)}</td></tr>`;
        }).join("");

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

    // One delegated click handler on this render's own section (not the reused container)
    root.addEventListener("click", e => {
      const link = e.target.closest(".sum-client-link");
      if (link) {
        e.preventDefault();
        const contact = clients.find(c => String(c.contact_id) === link.dataset.contact);
        if (contact) openContact(contact, portalState);
        return;
      }

      const btn = e.target.closest(".sum-count");
      if (!btn) return;
      const tr = btn.closest("tr");
      const next = tr.nextElementSibling;
      if (next && next.classList.contains("sum-detail-row")) {
        next.remove();
        return;
      }
      const list = lists.get(btn.dataset.key) || [];
      tr.insertAdjacentHTML("afterend", detailRowHtml(list));
    });

    fromIn.addEventListener("change", renderNew);
    toIn.addEventListener("change", renderNew);
    renderNew();

  } catch (err) {
    container.innerHTML = `<h4>Summary</h4><p>Error loading summary: ${escapeHtml(err.message || "Unknown error")}</p>`;
    console.error("[Summary] Error:", err);
  }
}
