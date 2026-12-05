// home.js — the homepage hero film and the film dialog.
// The hero is a muted film rendered from the atlas's own Three.js splash scene. It never starts for visitors
// who ask for reduced motion, it can be paused, and it stops while a film is open.
(() => {
  const hero = document.querySelector(".hero-film");
  const toggle = document.querySelector(".hero-toggle");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let userPaused = false;
  function setLabel() {
    const playing = hero && !hero.paused;
    toggle.setAttribute("aria-pressed", String(!playing));
    toggle.textContent = playing ? "Pause background film" : "Play background film";
  }
  function startHero() {
    if (!hero || userPaused) return;
    if (!hero.currentSrc && !hero.src) hero.src = matchMedia("(min-width: 900px)").matches ? "hero/hero-1080.mp4" : "hero/hero-720.mp4";
    hero.play().then(() => hero.classList.add("on")).catch(() => {}).finally(setLabel);
  }
  if (hero && toggle) {
    toggle.hidden = false;
    hero.addEventListener("ended", () => { // an intentional replay, not a seamless loop: dip, rewind, return
      hero.classList.remove("on");
      setTimeout(() => { hero.currentTime = 0; startHero(); }, 600);
    });
    hero.addEventListener("pause", setLabel);
    hero.addEventListener("playing", setLabel);
    toggle.addEventListener("click", () => {
      if (hero.paused) { userPaused = false; startHero(); } else { userPaused = true; hero.pause(); }
    });
    // only play while the hero is on screen
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { if (!reduce.matches) startHero(); } else if (!hero.paused) hero.pause();
    }, { threshold: 0.25 }).observe(hero);
    if (reduce.matches) userPaused = true; // stays on the poster until asked
    setLabel();
  }

  // ---- film dialog: any link marked data-film opens here; without JavaScript it is an ordinary link
  const dialog = document.querySelector("#film");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const frame = dialog.querySelector("iframe");
  const heading = dialog.querySelector("#film-title");
  let heroWasPlaying = false;
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-film]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    for (const v of document.querySelectorAll(".card video")) v.pause(); // one thing playing at a time
    heroWasPlaying = !!hero && !hero.paused;
    if (heroWasPlaying) hero.pause();
    const url = new URL(link.href);
    url.searchParams.set("embed", "1");
    url.searchParams.set("autoplay", "1"); // this click is the user action that allows sound
    heading.textContent = link.dataset.film || link.textContent.trim();
    frame.src = url.href;
    dialog.showModal();
  });
  dialog.addEventListener("close", () => {
    frame.src = "about:blank"; // stops playback and sound
    if (heroWasPlaying && !userPaused) startHero();
  });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }); // click on the backdrop
})();
