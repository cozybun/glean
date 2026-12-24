(() => {
  if (document.getElementById("glean-nav-toggle")) return;

  if (!document.querySelector('link[href="/nav.css"]')) {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "/nav.css";
    document.head.appendChild(stylesheet);
  }
  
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

      <div class="glean-nav-label">Forecasting</div>
      <a href="/finance"> 📈 Finance </a>
      <a href="/temps"> 🌞 Temps </a>
      <a href="/qs"> 🧠 Questions </a>

      <div class="glean-nav-label"> 🎮 Minigames </div>
      <a href="/minigames"> 🎮 All Minigames </a>
      <a href="/set"> 🎴 Pet Set </a>
      <a href="/bunsweeper"> ⚡ Bunsweeper </a>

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
