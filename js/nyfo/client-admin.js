// js/nyfo/client-admin.js
// NYFO > Clients — contacts where contact_type = Client, with search, sort, and inline Edit.
// The expanded row uses the same onboarding form as Contacts > Onboarding.

import { escapeHtml } from "../utilities.js";
import { splitVals, sectionsHtml, collectValues, wireLeadControls } from "../shared/onboarding-fields.js";

const CONTACTS_API = "https://contacts-module.dennis-e64.workers.dev";
const ONBOARDING_API = "https://client-portal-api.dennis-e64.workers.dev";

export const COLUMNS = [
  { key: "client_name",           label: "Client" },
  { key: "nyfo_client_lead",      label: "Client Manager" },
  { key: "nyfo_support_lead",     label: "Support" },
  { key: "nyfo_quicken_lead",     label: "Quicken" },
  { key: "nyfo_home_visit_lead",  label: "Home Visit" },
  { key: "nyfo_fiduciary_lead",   label: "Fiduciary" },
  { key: "onboarding_start_date", label: "Start Date", type: "date" }
];

export const clientName = c => {
  const person = [c.last_name, c.first_name].filter(Boolean).join(", ");
  return person || c.business_name || c.search_name || "(no name)";
};

const fmtLeads = v => splitVals(v).join(" / ");

// Logged-in staff member's id, sent with saves so the timeline can record who edited.
const currentStaffId = state =>
  state.staff_id ?? state.staffId ?? state.staff?.staff_id ?? "";

export function parseDate(v) {
  const s = String(v || "").trim();
  if (!s || s.toLowerCase() === "none") return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return new Date(y, Number(m[1]) - 1, Number(m[2]));
  }
  return null;
}

function fmtDate(v) {
  const d = parseDate(v);
  return d ? `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}` : "";
}

function cellText(c, col) {
  if (col.key === "client_name") return clientName(c);
  if (col.type === "date") return fmtDate(c[col.key]);
  return fmtLeads(c[col.key]);
}

function sortValue(c, col) {
  if (col.type === "date") {
    const d = parseDate(c[col.key]);
    return d ? d.getTime() : null;
  }
  const t = cellText(c, col).toLowerCase();
  return t || null;
}

export async function renderClientAdmin(container, portalState) {
  const project = portalState.project;

  try {
    container.innerHTML = `
      <section class="card">
        <h2>Clients for ${escapeHtml(portalState.display_name || portalState.project)}</h2>

        <div style="display:flex; align-items:flex-start; gap:20px; flex-wrap:wrap; margin-bottom:6px;">
          <label style="display:flex; flex-direction:column;">
            <span>Search Client or Team Member</span>
            <input type="text" id="clientSearch" style="min-width:240px;">
            <div style="font-size:0.75em; color:#666; margin-top:2px;">
              Tip: Leave blank for full list.
            </div>
          </label>
        </div>

        <div style="display:flex; gap:10px; margin-bottom:12px;">
          <button id="btnApplyClientsFilter" class="secondary">Apply Filter</button>
          <button id="btnClearClientsFilter" class="secondary">Clear Filter</button>
        </div>

        <div id="clientTable">(loading…)</div>
      </section>
    `;

    const tableDiv    = container.querySelector("#clientTable");
    const searchInput = container.querySelector("#clientSearch");
    const alive = () => container.contains(tableDiv) && portalState.project === project;

    let clients = [];
    let fields = [];
    let appliedSearch = "";
    let sortField = "client_name";
    let sortDir = "asc";
    let openId = null;

    const [clientsRes, fieldsRes] = await Promise.all([
      fetch(`${CONTACTS_API}/nyfo/clients?${new URLSearchParams({ project })}`, { cache: "no-cache" }),
      fetch(`${ONBOARDING_API}/api/contact_onboarding/fields?${new URLSearchParams({ project })}`, { cache: "no-cache" })
    ]);
    const clientsData = await clientsRes.json();
    const fieldsData = await fieldsRes.json();

    if (!clientsRes.ok) throw new Error(clientsData?.error || `Clients: HTTP ${clientsRes.status}`);
    if (!fieldsRes.ok) throw new Error(fieldsData?.error || `Fields: HTTP ${fieldsRes.status}`);
    if (!alive()) return;

    clients = Array.isArray(clientsData) ? clientsData : [];
    fields = Array.isArray(fieldsData) ? fieldsData : [];

    /* -------------------------------------------------------
       FILTER + SORT
    ------------------------------------------------------- */
    function visibleClients() {
      const q = appliedSearch.trim().toLowerCase();
      let list = clients;

      if (q && q !== "all") {
        list = clients.filter(c =>
          COLUMNS.filter(col => col.type !== "date")
            .map(col => cellText(c, col))
            .join(" ")
            .toLowerCase()
            .includes(q)
        );
      }

      const col = COLUMNS.find(x => x.key === sortField) || COLUMNS[0];
      const dir = sortDir === "asc" ? 1 : -1;

      return [...list].sort((a, b) => {
        const av = sortValue(a, col);
        const bv = sortValue(b, col);
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        if (typeof av === "number") return (av - bv) * dir;
        return av.localeCompare(bv, undefined, { numeric: true }) * dir;
      });
    }

    /* -------------------------------------------------------
       RENDER TABLE
    ------------------------------------------------------- */
    function renderTable() {
      const sorted = visibleClients();

      const headers = COLUMNS.map(col => {
        const isSorted = sortField === col.key;
        const upArrow   = isSorted && sortDir === "asc"  ? "▲" : "△";
        const downArrow = isSorted && sortDir === "desc" ? "▼" : "▽";
        return `
          <th class="sortable" data-field="${col.key}">
            ${escapeHtml(col.label)}
            <span class="sort-arrows" style="margin-left:4px; font-size:0.8em;">
              <span class="sort-up">${upArrow}</span>
              <span class="sort-down">${downArrow}</span>
            </span>
          </th>`;
      }).join("");

      const rows = sorted.map(c => {
        const cells = COLUMNS.map(col => `<td>${escapeHtml(cellText(c, col))}</td>`).join("");
        const editing = openId === c.contact_id;

        const mainRow = `
          <tr>
            ${cells}
            <td><button class="btn-primary btn-edit-client" data-id="${escapeHtml(c.contact_id)}">${editing ? "Close" : "Edit"}</button></td>
          </tr>`;

        const editRow = editing ? `
          <tr class="client-edit-row">
            <td colspan="${COLUMNS.length + 1}" style="padding:12px 16px;">
              <div data-edit-body="${escapeHtml(c.contact_id)}">(loading…)</div>
            </td>
          </tr>` : "";

        return mainRow + editRow;
      }).join("");

      tableDiv.innerHTML = `
        <h4>Showing ${sorted.length} client${sorted.length === 1 ? "" : "s"}</h4>
        <table class="notes-table">
          <thead><tr>${headers}<th>Actions</th></tr></thead>
          <tbody>
            ${rows || `<tr><td colspan="${COLUMNS.length + 1}">(no clients found)</td></tr>`}
          </tbody>
        </table>
      `;

      tableDiv.querySelectorAll("th.sortable").forEach(th => {
        th.addEventListener("click", () => {
          const field = th.dataset.field;
          if (sortField === field) {
            sortDir = sortDir === "asc" ? "desc" : "asc";
          } else {
            sortField = field;
            sortDir = "asc";
          }
          renderTable();
        });
      });

      tableDiv.querySelectorAll(".btn-edit-client").forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          openId = openId === id ? null : id;
          renderTable();
        });
      });

      if (openId) loadEditForm(openId);
    }

    /* -------------------------------------------------------
       INLINE EDIT FORM (shared onboarding form)
    ------------------------------------------------------- */
    async function loadEditForm(contactId) {
      const holder = tableDiv.querySelector(`[data-edit-body="${CSS.escape(contactId)}"]`);
      if (!holder) return;

      try {
        const res = await fetch(
          `${ONBOARDING_API}/api/contact_onboarding?${new URLSearchParams({ project, contact_id: contactId })}`,
          { cache: "no-cache" }
        );
        const current = await res.json();
        if (!res.ok) throw new Error(current?.error || `HTTP ${res.status}`);
        if (!alive() || openId !== contactId) return;

        if (!fields.length) {
          holder.innerHTML = `<p>No onboarding fields are configured for this project.</p>`;
          return;
        }

        holder.innerHTML = `
          <form style="max-width:520px;">
            ${sectionsHtml(fields, current, "ca")}
            <button type="submit" class="btn-primary" data-save>Save</button>
            <button type="button" class="secondary" data-cancel style="margin-left:6px;">Cancel</button>
            <span data-msg role="status" style="margin-left:10px;"></span>
          </form>`;

        const form = holder.querySelector("form");
        const saveBtn = holder.querySelector("[data-save]");
        const msg = holder.querySelector("[data-msg]");

        wireLeadControls(form, fields);

        holder.querySelector("[data-cancel]").addEventListener("click", () => {
          openId = null;
          renderTable();
        });

        form.addEventListener("submit", async event => {
          event.preventDefault();
          saveBtn.disabled = true;
          saveBtn.textContent = "Saving…";
          msg.textContent = "";

          const values = collectValues(form, fields);

          try {
            const saveRes = await fetch(`${ONBOARDING_API}/api/contact_onboarding`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                project,
                contact_id: contactId,
                staff_id: currentStaffId(portalState),
                values
              })
            });
            const result = await saveRes.json().catch(() => ({}));
            if (!saveRes.ok || !result.success) throw new Error(result?.error || `HTTP ${saveRes.status}`);

            const row = clients.find(c => c.contact_id === contactId);
            if (row) Object.assign(row, values);

            openId = null;
            renderTable();
          } catch (err) {
            console.error("[Clients] Save failed:", err);
            msg.textContent = `Save failed: ${err.message || "Unknown error"}`;
            msg.style.color = "#dc3545";
            saveBtn.disabled = false;
            saveBtn.textContent = "Save";
          }
        });
      } catch (err) {
        console.error("[Clients] Edit load failed:", err);
        holder.innerHTML = `<p>Error loading client: ${escapeHtml(err.message || "Unknown error")}</p>`;
      }
    }

    /* -------------------------------------------------------
       FILTER BUTTONS
    ------------------------------------------------------- */
    searchInput.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        container.querySelector("#btnApplyClientsFilter").click();
      }
    });

    container.querySelector("#btnApplyClientsFilter").addEventListener("click", () => {
      appliedSearch = searchInput.value;
      openId = null;
      renderTable();
    });

    container.querySelector("#btnClearClientsFilter").addEventListener("click", () => {
      searchInput.value = "";
      appliedSearch = "";
      sortField = "client_name";
      sortDir = "asc";
      openId = null;
      renderTable();
    });

    renderTable();

  } catch (err) {
    container.innerHTML = `
      <h4>Clients</h4>
      <p>Error loading clients: ${escapeHtml(err.message || "Unknown error")}</p>
    `;
    console.error("[Clients] Error in renderClientAdmin:", err);
  }
}
