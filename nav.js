(() => {
  if (document.getElementById("glean-nav-toggle")) return;

  const navStyle = document.createElement("style");

  navStyle.textContent = `
    /* Menu navigation */

    #glean-nav-toggle {
      position: fixed;
      top: 12px;
      left: 12px;
      z-index: 1000;
      width: 36px;
      height: 36px;
      border: 1px solid #d9b7f5;
      border-radius: 9px;
      background: white;
      color: var(--dark-purple, #7e22ce);
      font-size: 1.4rem;
      padding: 0;
      cursor: pointer;
    }
    
    #glean-nav {
      position: fixed;
      inset: 0 auto 0 0;
      margin: 0;
      padding: 1rem;
      width: min(280px, 80vw);
      max-width: none;
      height: 100%;
      max-height: none;
      box-sizing: border-box;
      border: none;
      border-right: 1px solid #e9deff;
      background: #faf7ff;
      color: #1f2937;
      box-shadow: 4px 0 24px rgba(0,0,0,0.12);
      overflow-y: auto;
      text-align: left;
    }
    
    #glean-nav[open] {
      animation: gleanNavSlide 0.2s ease-out;
    }
    
    #glean-nav:not([open]) {
      display: none;
    }
    
    #glean-nav::backdrop {
      background: rgba(0,0,0,0.35);
    }
    
    .glean-nav-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 1rem;
      border-bottom: 1px solid #e9deff;
      font-size: 1.3rem;
      color: var(--dark-purple, #7e22ce);
    }
    
    #glean-nav-close {
      background: transparent;
      border: none;
      color: inherit;
      font-size: 1.6rem;
      cursor: pointer;
    }
    
    .glean-nav-links {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      padding-top: 1rem;
    }
    
    .glean-nav-label {
      color: #888;
      font-size: 0.85rem;
      margin: 1rem 0 0.25rem;
      font-weight: 600;
    }
    
    .glean-nav-links a,
    #glean-nav #open-account-settings {
      padding: 0.8rem;
      border-radius: 8px;
      text-decoration: none;
      color: var(--dark-purple, #7e22ce);
      font-size: 1rem;
      font-weight: 600;
      text-align: left;
    }
    
    .glean-nav-links a:hover,
    #glean-nav #open-account-settings:hover {
      background: #e9deff;
      transform: none;
      box-shadow: none;
    }
    
    #glean-nav #open-account-settings {
      position: static;
      width: 100%;
      height: auto;
      margin: 1rem 0 0;
      background: transparent;
      border: none;
      justify-content: flex-start;
    }
    
    @keyframes gleanNavSlide {
      from { transform: translateX(-100%); }
      to { transform: translateX(0); }
    }
    
    @media (prefers-reduced-motion: reduce) {
      #glean-nav[open] {
        animation: none;
      }
    }
    
    .glean-nav-links hr {
      width: 100%;
      border: 0;
      border-top: 1px solid #e9deff;
      margin: 1rem 0 0.5rem;
    }
    
    body.home-page #open-account-settings {
      left: 56px;
    }
  `;
  
  document.head.appendChild(navStyle);
  
  const toggle = document.createElement("button");
  toggle.id = "glean-nav-toggle";
  toggle.type = "button";
  toggle.textContent = "☰";
  toggle.setAttribute("aria-label", "Open navigation");
  toggle.setAttribute("aria-controls", "glean-nav");
  toggle.setAttribute("aria-expanded", "false");

  const drawer = document.createElement("dialog");
  drawer.id = "glean-nav";
  drawer.setAttribute("aria-label", "Navigation");

  drawer.innerHTML = `
    <div class="glean-nav-header">
      <strong> Glean 🔮 </strong>
      <button id="glean-nav-close" type="button"
        aria-label="Close navigation">×</button>
    </div>

    <nav class="glean-nav-links">
      <a href="/home"> 🏠 Home </a>

      <div class="glean-nav-label"> 🔮 Forecasting </div>
      <a href="/finance"> 📈 Finance </a>
      <a href="/temps"> 🌞 Temps </a>
      <a href="/qs"> 🧠 Questions </a>

      <div class="glean-nav-label"> 🎮 Minigames </div>
      <a href="/set"> 🎴 Pet Set </a>
      <a href="/bunsweeper"> ⚡ Bunsweeper </a>
      <a href="/ptp"> ⏮️ Predict the Past </a>

      <hr>
      <a href="/history"> 📅 History </a>
      <a href="/stats"> 📊 Stats </a>
      <a href="/leaderboard"> 🏆 Leaderboard </a>
    </nav>
  `;

  document.body.append(toggle, drawer);
  toggle.addEventListener("click", () => {
    drawer.showModal();
    toggle.setAttribute("aria-expanded", "true");
  });

  drawer.querySelector("#glean-nav-close")
    .addEventListener("click", () => drawer.close());

  drawer.addEventListener("close", () => {
    toggle.setAttribute("aria-expanded", "false");
  });

  drawer.addEventListener("click", (e) => {
    const rect = drawer.getBoundingClientRect();

    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      drawer.close();
    }
  });
})();
