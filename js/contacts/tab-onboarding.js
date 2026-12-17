// js/contacts/tab-onboarding.js
// Contact Onboarding Tab — fields come from project_contact_fields (contact_tab = 'onboarding').
// Form building is shared with NYFO > Clients via ../shared/onboarding-fields.js

import { escapeHtml } from "../utilities.js";
import { sectionsHtml, collectValues, wireLeadControls } from "../shared/onboarding-fields.js";

const API_BASE = "https://client-portal-api.dennis-e64.workers.dev";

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

    wireLeadControls(form, fieldList);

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
          body: JSON.stringify({
            project,
            contact_id: contactId,
            staff_id: portalState.user_id || "",
            values
          })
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
