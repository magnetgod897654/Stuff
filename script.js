const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav-links");
toggle?.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(open));
});
document.querySelectorAll(".nav-links a").forEach(link => {
  link.addEventListener("click", () => {
    nav.classList.remove("open");
    toggle?.setAttribute("aria-expanded", "false");
  });
});
document.getElementById("year").textContent = new Date().getFullYear();

// Add your real Roblox game and Discord invite URLs here.
const siteLinks = {
  game: "#",     // Example: https://www.roblox.com/games/...
  discord: "https://discord.gg/pbe"   // Bronze Empire Discord invite
};
document.querySelectorAll("[data-link]").forEach(link => {
  const destination = siteLinks[link.dataset.link];
  if (destination && destination !== "#") link.href = destination;
  else link.addEventListener("click", event => {
    event.preventDefault();
    alert("Add your " + link.dataset.link + " URL in script.js to activate this button.");
  });
});
