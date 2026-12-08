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
