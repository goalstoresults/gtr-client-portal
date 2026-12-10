// js/shared/onboarding-fields.js
// Shared onboarding form builder — used by Contacts > Onboarding and NYFO > Clients (expand row).
// Fields come from project_contact_fields (contact_tab = 'onboarding').
// Lead fields (key ends in "_lead", or input_type = "multiselect") render as ONE dropdown,
// with a "+ Add another" link for the rare shared case. Stored as ";"-separated values.

import { escapeHtml } from "../utilities.js";

export const SEP = ";";

export const splitVals = v =>
  String(v || "").split(SEP).map(s => s.trim()).filter(Boolean);

export const isMulti = f =>
  f.input_type === "multiselect" || /_lead$/.test(f.field_key || "");

function optionsHtml(f, value) {
  const opts = Array.isArray(f.options) ? f.options : [];
  const known = opts.some(o => o.value === value);
  const html = [`<option value="">— Unassigned —</option>`];
  if (value && !known) {
    html.push(`<option value="${escapeHtml(value)}" selected>(Former/unknown: ${escapeHtml(value)})</option>`);
  }
  for (const o of opts) {
    html.push(`<option value="${escapeHtml(o.value)}"${o.value === value ? " selected" : ""}>${escapeHtml(o.label)}</option>`);
  }
  return html.join("");
}

function leadRowHtml(f, value) {
  return `
    <div class="lead-row" style="display:flex; gap:6px; align-items:center; margin:4px 0;">
      <select data-lead="${escapeHtml(f.field_key)}" style="flex:1;">${optionsHtml(f, value)}</select>
      <button type="button" data-remove-lead title="Remove" aria-label="Remove"
        style="border:none; background:none; cursor:pointer; font-size:16px; color:#888;">✕</button>
    </div>`;
}

function inputHtml(f, value, prefix) {
  const id = `${prefix}_${f.field_key}`;
  const style = `display:block; width:100%; margin:4px 0 14px;`;
  const type = f.input_type || "text";

  if (isMulti(f)) {
    const vals = splitVals(value);
    const rows = (vals.length ? vals : [""]).map(v => leadRowHtml(f, v)).join("");
    return `
      <div id="${id}" data-lead-wrap="${escapeHtml(f.field_key)}" style="margin:4px 0 14px;">
        <div data-lead-rows>${rows}</div>
        <a href="#" data-add-lead="${escapeHtml(f.field_key)}" style="font-size:13px;">+ Add another</a>
      </div>`;
  }

  if (type === "select") {
    return `<select id="${id}" name="${escapeHtml(f.field_key)}" style="${style}">${optionsHtml(f, value)}</select>`;
  }

  if (type === "textarea") {
    return `<textarea id="${id}" name="${escapeHtml(f.field_key)}" rows="3" style="${style}">${escapeHtml(value)}</textarea>`;
  }

  const htmlType = ["email", "date", "tel", "number"].includes(type) ? type : "text";
  return `<input type="${htmlType}" id="${id}" name="${escapeHtml(f.field_key)}" value="${escapeHtml(value)}" style="${style}">`;
}

export function sectionsHtml(fields, values, prefix = "onb") {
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
      <label${isMulti(f) ? "" : ` for="${prefix}_${escapeHtml(f.field_key)}"`}>${escapeHtml(f.label)}</label>
      ${inputHtml(f, values[f.field_key] || "", prefix)}
    `).join("");
  }
  return out;
}

export function collectValues(form, fieldList) {
  const values = {};
  fieldList.forEach(f => {
    if (isMulti(f)) {
      const wrap = form.querySelector(`[data-lead-wrap="${f.field_key}"]`);
      const picked = [...(wrap?.querySelectorAll("select") || [])]
        .map(s => s.value.trim())
        .filter(Boolean);
      values[f.field_key] = [...new Set(picked)].join(SEP);
    } else {
      values[f.field_key] = form.elements[f.field_key]?.value ?? "";
    }
  });
  return values;
}

export function wireLeadControls(form, fieldList) {
  form.addEventListener("click", event => {
    const addLink = event.target.closest("[data-add-lead]");
    if (addLink) {
      event.preventDefault();
      const key = addLink.dataset.addLead;
      const f = fieldList.find(x => x.field_key === key);
      const rows = form.querySelector(`[data-lead-wrap="${key}"] [data-lead-rows]`);
      if (f && rows) rows.insertAdjacentHTML("beforeend", leadRowHtml(f, ""));
      return;
    }

    const removeBtn = event.target.closest("[data-remove-lead]");
    if (removeBtn) {
      const row = removeBtn.closest(".lead-row");
      const rows = row?.parentElement;
      if (!row || !rows) return;
      if (rows.querySelectorAll(".lead-row").length > 1) {
        row.remove();
      } else {
        row.querySelector("select").value = "";
      }
    }
  });
}
