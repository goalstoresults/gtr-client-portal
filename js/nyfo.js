// js/nyfo.js
import { renderClientAdmin } from "./nyfo/client-admin.js";

export async function loadNyfoTab({ portalState, tabContent }) {
  tabContent.innerHTML = `
    <section class="card">
      <nav id="nyfo-subtabs" class="subtabs" style="margin-bottom:12px;">
        <button data-subtab="clients">Clients</button>
      </nav>
      <div id="nyfo-content"></div>
    </section>
  `;

  const nav = tabContent.querySelector("#nyfo-subtabs");
  const content = tabContent.querySelector("#nyfo-content");

  const subtabMap = {
    "clients": ({ portalState, content }) => renderClientAdmin(content, portalState)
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
