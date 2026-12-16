// js/nyfo.js
import { renderClientAdmin } from "./nyfo/client-admin.js";
import { renderClientSummary } from "./nyfo/client-summary.js";

const NYFO_SHELL = `
  <nav class="subtabs" id="nyfo-subtabs">
    <button data-subtab="clients">Clients</button>
    <button data-subtab="summary">Summary</button>
  </nav>
  <div id="nyfoContent"></div>
`;

export async function loadNyfoTab({ portalState, tabContent }) {
  if (!tabContent.querySelector("#nyfo-subtabs")) {
    tabContent.innerHTML = NYFO_SHELL;
  }

  const nav = tabContent.querySelector("#nyfo-subtabs");
  const content = tabContent.querySelector("#nyfoContent");

  const subtabMap = {
    "clients": ({ portalState, content }) => renderClientAdmin(content, portalState),
    "summary": ({ portalState, content }) => renderClientSummary(content, portalState)
  };

  async function activate(subtab) {
    const loader = subtabMap[subtab];
    if (!loader) return;

    nav.querySelectorAll("button").forEach(btn => btn.classList.remove("active"));
    nav.querySelector(`button[data-subtab="${subtab}"]`)?.classList.add("active");

    content.innerHTML = "";
    try {
      await loader({ portalState, content });
    } catch (err) {
      console.error(`[NYFO] Failed to load ${subtab}:`, err);
      content.innerHTML = `<p>Error loading ${subtab}.</p>`;
    }
  }

  nav.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => activate(btn.dataset.subtab));
  });

  await activate("clients");
}
