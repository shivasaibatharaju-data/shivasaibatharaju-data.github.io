// Keep the sticky navigation in sync with the section nearest the top.
const header = document.querySelector(".site-header");
const sectionLinks = [...header.querySelectorAll('nav a[href^="#"]')].map(link => ({
  link,
  section: document.querySelector(link.hash)
}));

let framePending = false;
let currentLink;

function updateNavigation() {
  framePending = false;
  const marker = header.getBoundingClientRect().bottom + 46;
  const scroller = document.scrollingElement;
  const atBottom = Math.ceil(scroller.scrollTop + window.innerHeight) >= scroller.scrollHeight - 6;
  const nextLink = atBottom
    ? sectionLinks.at(-1).link
    : sectionLinks.findLast(({ section }) => section.getBoundingClientRect().top <= marker)?.link;

  if (currentLink === nextLink) return;
  currentLink?.removeAttribute("aria-current");
  nextLink?.setAttribute("aria-current", "location");
  currentLink = nextLink;
}

function scheduleNavigation() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(updateNavigation);
}

window.addEventListener("scroll", scheduleNavigation, { passive: true });
window.addEventListener("resize", scheduleNavigation);
window.addEventListener("pageshow", scheduleNavigation);
document.fonts.ready.then(scheduleNavigation);
scheduleNavigation();

// Advance through the captions only while the tour is visible.
const tour = document.querySelector(".avatar-tour");
const tourPanels = [...tour.querySelectorAll(".tour-panel")];
const tourControls = tour.querySelector(".tour-controls");
const tourCount = tour.querySelector(".tour-count");
const previousTour = tour.querySelector('[data-tour="previous"]');
const nextTour = tour.querySelector('[data-tour="next"]');
const toggleTour = tour.querySelector('[data-tour="toggle"]');
const tourStatus = document.querySelector("#tour-status");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let tourIndex = 0;
let tourVisible = false;
let tourPlaying = !reducedMotion.matches;
let tourTimer;

function scheduleTour() {
  clearTimeout(tourTimer);
  if (!tourPlaying || !tourVisible || document.hidden) return;
  tourTimer = setTimeout(() => {
    showTourPanel(tourIndex + 1);
  }, 10500);
}

function syncTourControls() {
  const atEnd = tourIndex === tourPanels.length - 1;
  tourCount.textContent = `${tourIndex + 1} / ${tourPanels.length}`;
  previousTour.disabled = tourIndex === 0;
  nextTour.disabled = atEnd;
  toggleTour.textContent = tourPlaying ? "Pause tour" : atEnd ? "Replay tour" : "Play tour";
  scheduleTour();
}

function showTourPanel(index, announce = false) {
  tourPanels[tourIndex].hidden = true;
  tourIndex = index;
  tourPanels[index].hidden = false;
  if (index === tourPanels.length - 1) tourPlaying = false;
  if (announce) {
    tourStatus.textContent = `Stop ${index + 1} of ${tourPanels.length}. ${tourPanels[index].querySelector("h3").textContent}.`;
  }
  syncTourControls();
}

previousTour.addEventListener("click", () => {
  tourPlaying = false;
  showTourPanel(tourIndex - 1, true);
});
nextTour.addEventListener("click", () => {
  tourPlaying = false;
  showTourPanel(tourIndex + 1, true);
});
toggleTour.addEventListener("click", () => {
  tourPlaying = !tourPlaying;
  if (tourPlaying && tourIndex === tourPanels.length - 1) {
    showTourPanel(0, true);
  } else {
    syncTourControls();
  }
});
tour.addEventListener("focusin", event => {
  if (event.target.closest(".tour-panel")) {
    tourPlaying = false;
    syncTourControls();
  }
});
document.addEventListener("visibilitychange", scheduleTour);
reducedMotion.addEventListener("change", event => {
  if (event.matches) {
    tourPlaying = false;
    syncTourControls();
  }
});
const tourObserver = new IntersectionObserver(([entry]) => {
  tourVisible = entry.intersectionRatio >= 0.35;
  scheduleTour();
}, { threshold: 0.35 });
tourObserver.observe(tour);
tourCount.hidden = false;
tourControls.hidden = false;
syncTourControls();

// Keep links on the hidden face out of the keyboard and accessibility trees.
const idCard = document.querySelector("#digital-id");
const idFront = document.querySelector("#id-front");
const idBack = document.querySelector("#id-back");
const flipButton = idCard.querySelector(".id-toggle");
const flipLabel = flipButton.querySelector("span");
idBack.inert = true;
idCard.classList.add("has-flip");
flipButton.hidden = false;

flipButton.addEventListener("click", () => {
  const showBack = flipButton.getAttribute("aria-expanded") === "false";
  idCard.dataset.side = showBack ? "back" : "front";
  idFront.inert = showBack;
  idBack.inert = !showBack;
  flipButton.setAttribute("aria-expanded", String(showBack));
  flipLabel.textContent = showBack ? "Flip to the front" : "Flip for contact details";
});

// The tiles use native disclosure controls. The filters are progressive enhancement.
const skillFilters = document.querySelector(".skill-filters");
const filterButtons = [...skillFilters.querySelectorAll("button")];
const elements = [...document.querySelectorAll(".element")];
const skillCount = document.querySelector("#skill-count");

filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    const selection = button.dataset.filter;
    for (const filter of filterButtons) {
      filter.setAttribute("aria-pressed", String(filter === button));
    }
    let visibleCount = 0;
    for (const element of elements) {
      element.hidden = selection !== "All" && element.dataset.group !== selection;
      if (!element.hidden) visibleCount++;
    }
    skillCount.textContent = `${visibleCount} skills shown.`;
  });
});
skillFilters.hidden = false;

// The image link still opens the original file without dialog support.
const previewLink = document.querySelector("#open-preview");
const previewDialog = document.querySelector("#image-preview");

if (typeof previewDialog.showModal === "function") {
  previewLink.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    previewDialog.showModal();
  });
  previewDialog.addEventListener("close", () => previewLink.focus({ preventScroll: true }));
}
