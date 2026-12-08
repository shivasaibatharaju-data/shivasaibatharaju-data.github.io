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

const resultSwitch = document.querySelector(".result-switch");
const resultTabs = [...resultSwitch.querySelectorAll("button")];
const resultPanels = resultTabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));

function selectResult(index) {
  resultTabs.forEach((tab, tabIndex) => {
    const active = tabIndex === index;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    resultPanels[tabIndex].hidden = !active;
  });
}

resultSwitch.setAttribute("role", "tablist");
resultSwitch.setAttribute("aria-labelledby", "showcase-title");
resultTabs.forEach((tab, index) => {
  const panel = resultPanels[index];
  tab.setAttribute("role", "tab");
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", tab.id);
  panel.tabIndex = 0;
  tab.addEventListener("click", () => selectResult(index));
  tab.addEventListener("keydown", event => {
    const destinations = {
      ArrowLeft: (index - 1 + resultTabs.length) % resultTabs.length,
      ArrowRight: (index + 1) % resultTabs.length,
      Home: 0,
      End: resultTabs.length - 1
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const nextIndex = destinations[event.key];
    selectResult(nextIndex);
    resultTabs[nextIndex].focus();
  });
});
selectResult(0);
resultSwitch.hidden = false;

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
