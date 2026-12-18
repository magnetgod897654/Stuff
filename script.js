document.getElementById("year").textContent = new Date().getFullYear();

// Add your Roblox game URL below. Discord is already connected.
const siteLinks = {
  game: "#",       // Roblox experience URL
  verify: "#",     // Account verification URL
  roblox: "#",
  telegram: "#",
  x: "#",
  youtube: "#",
  tiktok: "#",
  wiki: "#",
  pokedex: "#",
  catching: "#",
  map: "#",
  walkthrough: "#",
  typechart: "#"
};
document.querySelectorAll("[data-link]").forEach(link => {
  const url = siteLinks[link.dataset.link];
  if (url && url !== "#") link.href = url;
  else link.addEventListener("click", event => {
    event.preventDefault();
    alert("This link has not been configured yet.");
  });
});
