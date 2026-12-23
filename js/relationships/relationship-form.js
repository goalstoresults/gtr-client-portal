// /js/relationships/relationship-form.js
// Shared Add/Edit Relationship Form Component

import { escapeHtml } from "../utilities.js";

const FINANCIALS_API = "https://financials-module.dennis-e64.workers.dev";
const PAYMENT_DEFAULT_CHECK = 5;

/* -------------------------------------------------------
SHARED RELATIONSHIP FORM (Add/Edit)
------------------------------------------------------- */

export async function openRelationshipForm(container, portalState, {
  mode,
  contactId,
  relationshipId,
  relatedName,
  onDone
}) {

  const projectId = portalState.project;
  if (!projectId) {
    container.innerHTML = `<section class="card"><p>Missing project.</p></section>`;
    return;
  }

  /* -------------------------------------------------------
  LOAD EXISTING RELATIONSHIP (EDIT MODE)
  ------------------------------------------------------- */
  let relationship = null;

  if (mode === "edit" && relationshipId) {
    const res = await fetch(
      `https://contacts-module.dennis-e64.workers.dev/contact_relationships/${relationshipId}?project=${encodeURIComponent(projectId)}`,
      { cache: "no-cache" }
    );
    const rows = await res.json().catch(() => []);
    relationship = Array.isArray(rows) ? rows[0] : rows;
  }

  /* -------------------------------------------------------
  LOAD CONTACT LIST (for name resolution)
  ------------------------------------------------------- */
  const contactsRes = await fetch(
    `https://contacts-module.dennis-e64.workers.dev/contacts/list?project=${encodeURIComponent(projectId)}&limit=500`,
    { cache: "no-cache" }
  );

  const contacts = await contactsRes.json().catch(() => []);
  const contactMap = {};

  (Array.isArray(contacts) ? contacts : []).forEach(c => {
    const name = c.contact_name || `${c.first_name || ""} ${c.last_name || ""}`.trim();
    if (c.contact_id) contactMap[c.contact_id] = name || c.contact_id;
  });

  const sourceId = relationship?.source_contact_id || contactId || "";
  const relatedId = relationship?.related_contact_id || "";

  const sourceName = contactMap[sourceId] || sourceId || "(unknown)";
  const resolvedRelatedName =
    relatedName ||
    contactMap[relatedId] ||
    relatedId ||
    "(unknown)";

  /* -------------------------------------------------------
  RENDER FORM
  ------------------------------------------------------- */
  container.innerHTML = `
    <section class="card">
      <h3>${mode === "edit" ? "Edit Relationship" : "Add Relationship"}</h3>

      <form id="relationshipForm">

        <div class="row" style="gap:12px; align-items:center;">
          <label style="min-width:160px;">Source contact</label>
          <input type="hidden" name="source_contact_id" value="${escapeHtml(sourceId)}">
          <span class="muted">${escapeHtml(sourceName)}</span>
        </div>

        <div class="row" style="gap:12px; align-items:center;">
          <label style="min-width:160px;">Related contact</label>
          <input type="hidden" name="related_contact_id" value="${escapeHtml(relatedId)}">
          <span class="muted">${escapeHtml(resolvedRelatedName)}</span>
          <button type="button" class="secondary" id="btnPickRelated">Pick</button>
        </div>

        <div class="row" style="gap:12px;">
          <label style="min-width:160px;">Relationship type</label>
          <select name="relationship_type" id="relTypeSelect" class="form-control">
            <option value="">-- Select Type --</option>
          </select>
        </div>

        <div class="row" style="gap:12px;">
          <label style="min-width:160px;">Relationship role</label>
          <select name="relationship_role" id="relRoleSelect" class="form-control">
            <option value="">-- Select Role --</option>
          </select>
        </div>

        <div class="row" style="gap:12px; align-items:center;">
          <label style="min-width:160px;">Financial referral</label>
          <input type="checkbox" name="financial_referral" ${relationship?.financial_referral ? "checked" : ""}>
        </div>

        <div class="row" style="gap:12px;">
          <label style="min-width:160px;">Notes</label>
          <textarea name="notes" rows="3" style="width:100%;">${escapeHtml(relationship?.notes || "")}</textarea>
        </div>

        <div style="margin-top:16px; display:flex; gap:12px;">
          <button type="submit" class="btn-primary">${mode === "edit" ? "Save changes" : "Add relationship"}</button>
          <button type="button" class="btn-secondary" id="btnCancel">Cancel</button>
        </div>

      </form>

      <!-- Related Contact Picker -->
      <section id="relatedPicker" class="card" style="display:none; margin-top:16px;">
        <h4>Find related contact</h4>

        <div class="row" style="gap:8px; margin-bottom:8px;">
          <input id="rel-first" placeholder="First name">
          <input id="rel-last" placeholder="Last name">
          <button id="btnFindRel" class="primary">Find</button>
        </div>

        <div id="relResults" class="muted">(enter a name and click Find)</div>
      </section>

      <!-- Past payments grid (filled after a financial referral is saved) -->
      <div id="pastPaymentsPanel" style="margin-top:20px;"></div>

    </section>
  `;

  /* -------------------------------------------------------
  POPULATE LOOKUPS: TYPE + ROLE
  ------------------------------------------------------- */
  const typeSelect = document.getElementById("relTypeSelect");

  fetch(`https://lookups-module.dennis-e64.workers.dev/lookups?lookup_type=relationship_type&project=${encodeURIComponent(projectId)}`)
    .then(r => r.json())
    .then(values => {
      if (!Array.isArray(values)) return;
      values.sort((a, b) => (a.label || a.value || "").localeCompare(b.label || b.value || ""));
      values.forEach(v => {
        const opt = document.createElement("option");
        opt.value = v.value;
        opt.textContent = v.label || v.value;
        if (v.value === relationship?.relationship_type) opt.selected = true;
        typeSelect.appendChild(opt);
      });
    })
    .catch(err => console.error("Could not load relationship types", err));

  // Auto-check financial referral when type = Referral
  typeSelect.addEventListener("change", () => {
    if (typeSelect.value === "Referral") {
      document.querySelector('input[name="financial_referral"]').checked = true;
    }
  });

  const roleSelect = document.getElementById("relRoleSelect");

  fetch(`https://lookups-module.dennis-e64.workers.dev/lookups?lookup_type=relationship_role&project=${encodeURIComponent(projectId)}`)
    .then(r => r.json())
    .then(values => {
      if (!Array.isArray(values)) return;
      values.sort((a, b) => (a.label || a.value || "").localeCompare(b.label || b.value || ""));
      values.forEach(v => {
        const opt = document.createElement("option");
        opt.value = v.value;
        opt.textContent = v.label || v.value;
        if (v.value === relationship?.relationship_role) opt.selected = true;
        roleSelect.appendChild(opt);
      });
    })
    .catch(err => console.error("Could not load relationship roles", err));

  /* -------------------------------------------------------
  CANCEL HANDLER
  ------------------------------------------------------- */
  document.getElementById("btnCancel")?.addEventListener("click", () => {
    if (onDone) onDone();
  });

  /* -------------------------------------------------------
  RELATED CONTACT PICKER
  ------------------------------------------------------- */
  document.getElementById("btnPickRelated")?.addEventListener("click", () => {
    const picker = document.getElementById("relatedPicker");
    picker.style.display = picker.style.display === "none" ? "block" : "none";
  });

  document.getElementById("btnFindRel")?.addEventListener("click", async () => {
    const first = document.getElementById("rel-first").value.trim();
    const last = document.getElementById("rel-last").value.trim();

    if (!first && !last) {
      alert("Enter at least a first or last name.");
      return;
    }

    const filters = [`project.eq.${projectId}`];

    // EXCLUDE the current contact from search results
    if (sourceId) filters.push(`contact_id.neq.${sourceId}`);

    if (first) filters.push(`first_name.ilike.${first}*`);
    if (last) filters.push(`last_name.ilike.${last}*`);

    const query = filters.length > 1 ? `and=(${filters.join(",")})` : filters[0];

    const url = `https://client-portal-api.dennis-e64.workers.dev/api/contacts?${query}&select=contact_id,first_name,last_name,email,contact_type`;

    try {
      const resp = await fetch(url);
      const rows = await resp.json();

      const relResults = document.getElementById("relResults");

      relResults.innerHTML =
        Array.isArray(rows) && rows.length > 0
          ? rows
              .map(r => {
                const fullName = `${r.first_name || ""} ${r.last_name || ""}`.trim();
                return `
                  <div class="contact-result"
                    data-id="${escapeHtml(r.contact_id)}"
                    data-name="${escapeHtml(fullName)}"
                    data-email="${escapeHtml(r.email || "")}">
                    <strong>${escapeHtml(fullName)}</strong><br/>
                    <small>${escapeHtml(r.email || "")}</small><br/>
                    <small>Type: ${escapeHtml(r.contact_type || "")}</small>
                  </div>
                `;
              })
              .join("")
          : "<div class='muted'>No contacts found.</div>";

      // Click handler for selecting a related contact
      relResults.querySelectorAll(".contact-result").forEach(el => {
        el.addEventListener("click", () => {
          const id = el.dataset.id;
          const name = el.dataset.name;

          const hidden = document.querySelector('input[name="related_contact_id"]');
          const label = document.querySelector('input[name="related_contact_id"] + span');

          if (hidden) hidden.value = id || "";
          if (label) label.textContent = name || "(unknown)";

          // Close and reset the picker so it doesn't linger
          const picker = document.getElementById("relatedPicker");
          if (picker) picker.style.display = "none";
          document.getElementById("rel-first").value = "";
          document.getElementById("rel-last").value = "";
          relResults.innerHTML = "(enter a name and click Find)";
        });
      });

    } catch (err) {
      alert("Network error searching contacts.");
      console.error(err);
    }
  });

  /* -------------------------------------------------------
  SUBMIT HANDLER (Add/Edit)
  ------------------------------------------------------- */
  document.getElementById("relationshipForm")?.addEventListener("submit", async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const fd = new FormData(form);

    const payload = {
      project: projectId,
      source_contact_id: fd.get("source_contact_id") || "",
      related_contact_id: fd.get("related_contact_id") || "",
      relationship_type: (fd.get("relationship_type") || "").trim(),
      relationship_role: (fd.get("relationship_role") || "").trim(),
      financial_referral: fd.get("financial_referral") === "on",
      notes: (fd.get("notes") || "").trim(),
      ...(mode === "add" ? { created_at: new Date().toISOString() } : {})
    };

    if (!payload.source_contact_id) {
      alert("Missing source contact.");
      return;
    }

    if (!payload.related_contact_id) {
      alert("Missing related contact.");
      return;
    }

    try {
      // Only one financial referral is allowed per contact: check first
      if (payload.financial_referral) {
        const checkRes = await fetch(
          `https://contacts-module.dennis-e64.workers.dev/contact_relationships?project=${encodeURIComponent(projectId)}&source_contact_id=${encodeURIComponent(payload.source_contact_id)}`,
          { cache: "no-cache" }
        );
        const existingRows = await checkRes.json().catch(() => []);

        const existing = (Array.isArray(existingRows) ? existingRows : []).find(
          r => r.financial_referral && String(r.id ?? r.relationship_id ?? "") !== String(relationshipId || "")
        );

        if (existing) {
          const who = existing.related_contact_name || existing.related_contact_id || "another contact";
          alert(
            `${sourceName} already has a financial referral (${who}).\n\n` +
            `Only one is allowed. To change it, click Edit on the existing referral from the Relationships tab, ` +
            `or uncheck "Financial referral" to save this relationship without it.`
          );
          return;
        }
      }

      const url =
        mode === "edit"
          ? `https://contacts-module.dennis-e64.workers.dev/contact_relationships/${relationshipId}?project=${encodeURIComponent(projectId)}`
          : `https://contacts-module.dennis-e64.workers.dev/contact_relationships?project=${encodeURIComponent(projectId)}`;

      const res = await fetch(url, {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const text = await res.text();

      if (!res.ok) {
        if (text.includes("uniq_financial_referral_per_source")) {
          alert(
            "❌ This contact already has a financial referral.\n\n" +
            "Only one is allowed. Edit or delete the existing financial referral first, " +
            "or save this relationship without the Financial referral box checked."
          );
        } else {
          alert(`❌ Save failed: ${text}`);
        }
        return;
      }

      alert("✅ Relationship saved.");

      // Financial referral newly on (or referrer changed): offer past payments
      const referralTurnedOn =
        payload.financial_referral &&
        (mode === "add" ||
          !relationship?.financial_referral ||
          relationship?.related_contact_id !== payload.related_contact_id);

      if (referralTurnedOn) {
        form.querySelectorAll("input, select, textarea, button")
          .forEach(el => (el.disabled = true));

        const pickerEl = document.getElementById("relatedPicker");
        if (pickerEl) pickerEl.style.display = "none";

        await showPastPaymentsGrid({
          panel: document.getElementById("pastPaymentsPanel"),
          projectId,
          clientContactId: payload.source_contact_id,
          referralId: payload.related_contact_id,
          referralName:
            document.querySelector('input[name="related_contact_id"] + span')?.textContent ||
            payload.related_contact_id,
          onDone
        });
        return;
      }

      if (onDone) {
        await onDone();
      }

    } catch (err) {
      alert("Error saving relationship: " + err.message);
      console.error(err);
    }
  });

} // end openRelationshipForm()

/* -------------------------------------------------------
PAST PAYMENTS GRID (assign new financial referral)
------------------------------------------------------- */
async function showPastPaymentsGrid({
  panel,
  projectId,
  clientContactId,
  referralId,
  referralName,
  onDone
}) {
  if (!panel) {
    if (onDone) await onDone();
    return;
  }

  panel.style.cssText = "margin-top:20px;border-top:1px solid #ddd;padding-top:16px;";
  panel.innerHTML = `<p class="muted">Looking for past payments...</p>`;

  let rows = [];

  try {
    const res = await fetch(
      `${FINANCIALS_API}/payments/details?project=${encodeURIComponent(projectId)}&contact_id=${encodeURIComponent(clientContactId)}`,
      { cache: "no-cache" }
    );
    const data = await res.json();
    rows = Array.isArray(data) ? data : [];
  } catch (err) {
    console.error(err);
    panel.innerHTML = `
      <p style="color:#b00020;">Could not load past payments.</p>
      <button type="button" class="btn-secondary" id="ppDone">Close</button>
    `;
    panel.querySelector("#ppDone").onclick = () => onDone && onDone();
    return;
  }

  // Only payments with no real referral yet (NULL or self-referral)
  rows = rows
    .filter(r => !r.referral_id || String(r.referral_id) === String(r.contact_id))
    .sort((a, b) =>
      String(b.transaction_date || "").localeCompare(String(a.transaction_date || ""))
    );

  if (!rows.length) {
    panel.innerHTML = `
      <p>No past payments need a referral assigned.</p>
      <button type="button" class="btn-primary" id="ppDone">Done</button>
    `;
    panel.querySelector("#ppDone").onclick = () => onDone && onDone();
    return;
  }

  panel.innerHTML = `
    <h4>Assign past payments to ${escapeHtml(referralName)}</h4>
    <p class="muted">Check the payments that should now belong to this referral.</p>

    <table class="notes-table">
      <thead>
        <tr>
          <th><input type="checkbox" id="ppAll"></th>
          <th>Date</th>
          <th>Amount</th>
          <th>Invoice #</th>
          <th>Description</th>
          <th>Current referral</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((r, i) => `
          <tr>
            <td>
              <input type="checkbox" class="ppChk"
                value="${escapeHtml(String(r.revenue_id))}"
                ${i < PAYMENT_DEFAULT_CHECK ? "checked" : ""}>
            </td>
            <td>${escapeHtml(r.transaction_date || "")}</td>
            <td>${escapeHtml((Number(r.amount) || 0).toFixed(2))}</td>
            <td>${escapeHtml(r.invoice_number || "")}</td>
            <td>${escapeHtml(r.description || "")}</td>
            <td>${r.referral_id ? "Self" : "—"}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

    <div style="margin-top:12px; display:flex; gap:12px;">
      <button type="button" class="btn-primary" id="ppAssign">Assign selected</button>
      <button type="button" class="btn-secondary" id="ppSkip">Skip</button>
    </div>
    <div id="ppStatus" class="muted" style="margin-top:8px;"></div>
  `;

  const checks = () => [...panel.querySelectorAll(".ppChk")];

  panel.querySelector("#ppAll").onchange = e =>
    checks().forEach(c => (c.checked = e.target.checked));

  panel.querySelector("#ppSkip").onclick = () => onDone && onDone();

  panel.querySelector("#ppAssign").onclick = async e => {
    const btn = e.currentTarget;
    const ids = checks().filter(c => c.checked).map(c => c.value);

    if (!ids.length) {
      alert("Check at least one payment, or click Skip.");
      return;
    }

    btn.disabled = true;
    panel.querySelector("#ppStatus").textContent = "Assigning...";

    try {
      const res = await fetch(
        `${FINANCIALS_API}/payments/assign-referral?project=${encodeURIComponent(projectId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact_id: clientContactId,
            referral_id: referralId,
            revenue_ids: ids
          })
        }
      );

      const out = await res.json().catch(() => ({}));

      if (!res.ok || out.success !== true) {
        throw new Error(
          (out.error || `Failed (${res.status})`) +
          (out.status ? `\nDB status: ${out.status}` : "") +
          (out.details ? `\n\n${out.details}` : "")
        );
      }

      alert(`✅ ${out.updated} payment(s) assigned.`);
      if (onDone) await onDone();
    } catch (err) {
      btn.disabled = false;
      panel.querySelector("#ppStatus").textContent = "";
      alert("Assign failed: " + err.message);
    }
  };
}
