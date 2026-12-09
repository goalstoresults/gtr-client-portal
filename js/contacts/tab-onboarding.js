// js/contacts/tab-onboarding.js
// Contact Onboarding Tab — fields come from project_contact_fields (contact_tab = 'onboarding')
// Any field whose key ends in "_lead" (or input_type = "multiselect") renders as checkboxes.
// Multi values are stored as ";"-separated strings (e.g. "Alice Tseng;Dennis Riley")

import { escapeHtml } from "../utilities.js";

const API_BASE = "https://client-portal-api.dennis-e64.workers.dev";
const SEP = ";";

const splitVals = v =>
  String(v || "").split(SEP).map(s => s.trim()).filter(Boolean);

const isMulti = f =>
  f.input_type === "multiselect" || /_lead$/.test(f.field_key || "");

function inputHtml(f, value) {
  const id = `onb_${f.field_key}`;
  const style = `display:block; width:100%; margin:4px 0 14px;`;
  const type = isMulti(f) ? "multiselect" : (f.input_type || "text");

  if (type === "multiselect") {
    const opts = Array.isArray(f.options) ? f.options : [];
    const selected = splitVals(value);
    const knownVals = new Set(opts.map(o => o.value));
    const unknown = selected.filter(v => !knownVals.has(v));

    const box = (val, label, checked) => `
      <label style="display:block; margin:2px 0; font-weight:normal;">
        <input type="checkbox" data-ms="${escapeHtml(f.field_key)}" value="${escapeHtml(val)}"${checked ? " checked" : ""}>
        ${escapeHtml(label)}
      </label>`;

    const html = [
      ...unknown.map(v => box(v, `(Former/unknown: ${v})`, true)),
      ...opts.map(o => box(o.value, o.label, selected.includes(o.value)))
    ].join("");

    return `<div id="${id}" style="margin:4px 0 14px;">${html || "<em>No options configured</em>"}</div>`;
  }

  if (type === "select") {
    const opts = Array.isArray(f.options) ? f.options : [];
    const known = opts.some(o => o.value === value);
    const html = [`<option value="">— Unassigned —</option>`];
    if (value && !known) {
      html.push(`<option value="${escapeHtml(value)}" selected>(Former/unknown: ${escapeHtml(value)})</option>`);
    }
    for (const o of opts) {
      html.push(`<option value="${escapeHtml(o.value)}"${o.value === value ? " selected" : ""}>${escapeHtml(o.label)}</option>`);
    }
    return `<select id="${id}" name="${escapeHtml(f.field_key)}" style="${style}">${html.join("")}</select>`;
  }

  if (type === "textarea") {
    return `<textarea id="${id}" name="${escapeHtml(f.field_key)}" rows="3" style="${style}">${escapeHtml(value)}</textarea>`;
  }

  const htmlType = ["email", "date", "tel", "number"].includes(type) ? type : "text";
  return `<input type="${htmlType}" id="${id}" name="${escapeHtml(f.field_key)}" value="${escapeHtml(value)}" style="${style}">`;
}

function sectionsHtml(fields, values) {
  const groups = new Map();
  for (const f of fields) {
    const s = f.section || "";
    if (!groups.has(s)) groups.set(s, []);
    groups.get(s).push(f);
  }
  let out = "";
  for (const [section, list] of groups) {
    if (section) out += `<h3 style="margin:16px 0 8px;">${escapeHtml(section)}</h3>`;
    out += list.map(f => `
      <label${isMulti(f) ? "" : ` for="onb_${escapeHtml(f.field_key)}"`}>${escapeHtml(f.label)}</label>
      ${inputHtml(f, values[f.field_key] || "")}
    `).join("");
  }
  return out;
}

function collectValues(form, fieldList) {
  const values = {};
  fieldList.forEach(f => {
    if (isMulti(f)) {
      values[f.field_key] = [...form.querySelectorAll("input[data-ms]:checked")]
        .filter(cb => cb.dataset.ms === f.field_key)
        .map(cb => cb.value)
        .join(SEP);
    } else {
      values[f.field_key] = form.elements[f.field_key]?.value ?? "";
    }
  });
  return values;
}

export async function renderContactOnboarding(container, portalState) {
  const contactId = portalState.selectedContactId;
  const project = portalState.project;

  if (!contactId) {
    container.innerHTML = `
      <section class="card">
        <h2>Onboarding</h2>
        <p>Select a contact from the List tab first.</p>
      </section>`;
    return;
  }

  container.innerHTML = `
    <section class="card">
      <h2>Onboarding for ${escapeHtml(portalState.selectedContactName || "")}</h2>
      <div id="onboardingBody">(loading…)</div>
    </section>`;

  const body = container.querySelector("#onboardingBody");
  const stillHere = () =>
    portalState.selectedContactId === contactId &&
    portalState.project === project &&
    container.contains(body);

  try {
    const [cfgRes, curRes] = await Promise.all([
      fetch(`${API_BASE}/api/contact_onboarding/fields?${new URLSearchParams({ project })}`, { cache: "no-cache" }),
      fetch(`${API_BASE}/api/contact_onboarding?${new URLSearchParams({ project, contact_id: contactId })}`, { cache: "no-cache" })
    ]);

    const fields = await cfgRes.json();
    const current = await curRes.json();

    if (!cfgRes.ok) throw new Error(fields?.error || `Fields: HTTP ${cfgRes.status}`);
    if (!curRes.ok) throw new Error(current?.error || `Contact: HTTP ${curRes.status}`);
    if (!stillHere()) return;

    const fieldList = Array.isArray(fields) ? fields : [];
    if (!fieldList.length) {
      body.innerHTML = `<p>No onboarding fields are configured for this project.</p>`;
      return;
    }

    body.innerHTML = `
      <form id="onboardingForm" style="max-width:520px;">
        ${sectionsHtml(fieldList, current)}
        <button type="submit" class="btn-primary" id="onbSave">Save</button>
        <span id="onbMessage" role="status" style="margin-left:10px;"></span>
      </form>`;

    const form = body.querySelector("#onboardingForm");
    const saveBtn = body.querySelector("#onbSave");
    const msg = body.querySelector("#onbMessage");

    form.addEventListener("submit", async event => {
      event.preventDefault();
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      msg.textContent = "";

      const values = collectValues(form, fieldList);

      try {
        const res = await fetch(`${API_BASE}/api/contact_onboarding`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ project, contact_id: contactId, values })
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok || !result.success) throw new Error(result?.error || `HTTP ${res.status}`);

        msg.textContent = "Saved.";
        msg.style.color = "#198754";
      } catch (err) {
        console.error("[Onboarding] Save failed:", err);
        msg.textContent = `Save failed: ${err.message || "Unknown error"}`;
        msg.style.color = "#dc3545";
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save";
      }
    });
  } catch (err) {
    console.error("[Onboarding] Load failed:", err);
    body.innerHTML = `<p>Error loading onboarding: ${escapeHtml(err.message || "Unknown error")}</p>`;
  }
}
