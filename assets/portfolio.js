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

// The active mouth pose follows the audio clock, so seeking and pausing stay in sync.
const portrait = document.querySelector(".avatar");
const mouthLayer = document.querySelector(".avatar-mouth");
const mouthContext = mouthLayer.getContext("2d");
const mouthPatch = { left: 340, top: 207, width: 112, height: 68 };
const avatar = new AvatarMotion(portrait.closest(".avatar-rig"), portrait, mouthLayer);

// Opening in portrait pixels and relative width for each SAPI mouth cue.
const mouthPoses = [
  [0, 1], [12, 1], [16, .92], [13, .76], [10, .96], [7, .76],
  [6, 1.05], [10, .53], [12, .66], [13, .83], [10, .72], [11, 1],
  [9, .9], [6, .7], [8, .88], [4, .98], [7, .63], [6, .92],
  [3, .96], [5, .9], [7, .88], [0, .96]
];

let jawOpening = 0;
let mouthWidth = 1;

function resetMouth() {
  jawOpening = 0;
  mouthWidth = 1;
  mouthContext?.clearRect(0, 0, mouthPatch.width, mouthPatch.height);
}

function drawMouth() {
  const ctx = mouthContext;
  const { left, top, width, height } = mouthPatch;
  ctx.clearRect(0, 0, width, height);
  if (jawOpening < .5) return;

  ctx.drawImage(portrait, left, top, width, height, 0, 0, width, height);
  const center = 52;
  const radius = 33 * mouthWidth;
  const first = Math.ceil(center - radius);
  const last = Math.floor(center + radius);
  const outline = [];

  // Stretch the original lower lip and cheek shading. Keep the edges fixed.
  for (let x = first; x <= last; x++) {
    const distance = (x - center) / radius;
    const curve = Math.max(0, 1 - distance * distance);
    const upper = 22.2 - (x - center) * .19 + 1.3 * curve;
    const gap = jawOpening * curve * curve;
    const lower = upper + gap;
    ctx.drawImage(portrait, left + x, top + upper, 1, height - upper,
      x, lower, 1, height - lower);
    outline.push([x, upper, lower]);
  }

  ctx.beginPath();
  for (const [x, upper] of outline) ctx.lineTo(x, upper);
  for (let i = outline.length - 1; i >= 0; i--) ctx.lineTo(outline[i][0], outline[i][2]);
  ctx.closePath();
  const interior = ctx.createLinearGradient(0, 18, 0, 43);
  interior.addColorStop(0, "#2c1419");
  interior.addColorStop(1, "#7a3e47");
  ctx.fillStyle = interior;
  ctx.fill();

  if (jawOpening > 5 && mouthWidth > .76) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "#e2bdab";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.min(3.6, jawOpening * .27);
    ctx.beginPath();
    ctx.moveTo(center - radius * .65, 27);
    ctx.quadraticCurveTo(center, 26, center + radius * .68, 20);
    ctx.stroke();
    ctx.restore();
  }
}

// Try audible playback on the homepage. Each spoken chapter advances at the end of its clip.
const hero = document.querySelector(".hero");
const tour = document.querySelector(".avatar-tour");
const tourPanels = [...tour.querySelectorAll(".tour-panel")];
const tourControls = tour.querySelector(".tour-controls");
const tourCount = tour.querySelector(".tour-count");
const previousTour = tour.querySelector('[data-tour="previous"]');
const nextTour = tour.querySelector('[data-tour="next"]');
const toggleTour = tour.querySelector('[data-tour="toggle"]');
const voiceToggles = [...document.querySelectorAll(".voice-toggle")];
const followButton = hero.querySelector(".follow-avatar");
const guide = document.querySelector(".guided-tour");
const stopFollowingButton = guide.querySelector(".stop-following");
const avatarRig = portrait.closest(".avatar-rig");
const avatarHome = avatarRig.parentElement;
const speakerDock = guide.querySelector(".guide-speaker");
const captionDock = guide.querySelector(".guide-caption");
const tourHome = tour.parentElement;
const narration = document.querySelector("#tour-audio");
const tourError = hero.querySelector(".tour-error");
const noticeHome = tourError.parentElement;
const tourStatus = document.querySelector("#tour-status");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const narrationPath = "assets/narration/";
const mutePreference = "portfolio-tour-muted";
const opensAtHero = ["", "#top", "#home", "#main"].includes(location.hash) && window.scrollY < 64;
let heroVisible = opensAtHero;
let openingAutoplay = opensAtHero && !visitorMutedVoice();
let followAfterIntro = openingAutoplay;
let following = false;
let walking = false;
let walkTimer;
let cueSheet = {};
let tourIndex = 0;
let tourVisible = false;
let tourPlaying = !reducedMotion.matches;
let tourFinished = false;
let voiceEnabled = false;
let loadedChapter;
let tourTimer;
let avatarVisible = false;
let speaking = false;
let avatarFrame = 0;
let lastPaint = 0;

fetch(narrationPath + "cues.json?v=3")
  .then(response => response.ok ? response.json() : {})
  .then(cues => { cueSheet = cues; })
  .catch(() => { /* Narration and captions remain available on a cue request failure. */ });

function visitorMutedVoice() {
  try {
    return localStorage.getItem(mutePreference) === "1";
  } catch {
    return false;
  }
}

function saveMutePreference(muted) {
  try {
    if (muted) localStorage.setItem(mutePreference, "1");
    else localStorage.removeItem(mutePreference);
  } catch {
    // The button still works for this visit when browser storage is blocked.
  }
}

function updateMouth() {
  if (mouthContext && portrait.naturalWidth) {
    const cues = cueSheet[loadedChapter] ?? [];
    const time = narration.currentTime * 1000 + 18;
    const cue = cues.findLast(([at]) => at <= time);
    const [opening, width] = mouthPoses[cue?.[1] ?? 0];
    jawOpening += (opening - jawOpening) * .48;
    mouthWidth += (width - mouthWidth) * .48;
    drawMouth();
  }
}

function scheduleAvatar() {
  const visible = avatarVisible && !document.hidden;
  const move = visible && !reducedMotion.matches;
  if (!move) avatar.stop();
  if (!visible || (!move && !speaking)) {
    cancelAnimationFrame(avatarFrame);
    avatarFrame = 0;
    return;
  }
  if (avatarFrame) return;
  avatarFrame = requestAnimationFrame(now => {
    avatarFrame = 0;
    if (now - lastPaint >= 29) {
      lastPaint = now;
      if (speaking) updateMouth();
      if (move) avatar.render(now, speaking ? narration.currentTime : null);
    }
    scheduleAvatar();
  });
}

function stopSpeechAnimation() {
  speaking = false;
  resetMouth();
  scheduleAvatar();
}

function setVoice(enabled) {
  voiceEnabled = enabled;
  for (const button of voiceToggles) {
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = enabled ? "Turn voice off" : "Turn voice on";
  }
}

function startNarration() {
  const chapter = tourPanels[tourIndex].dataset.narration;
  if (loadedChapter !== chapter) {
    loadedChapter = chapter;
    narration.src = narrationPath + chapter + ".mp3?v=3";
  }
  if (!narration.paused) return;
  if (narration.ended) narration.currentTime = 0;
  const automatic = openingAutoplay;
  openingAutoplay = false;
  narration.play().then(() => {
    tourError.hidden = true;
  }).catch(error => {
    if (error.name === "AbortError" || !voiceEnabled || loadedChapter !== chapter) return;
    setVoice(false);
    followAfterIntro = false;
    if (tourIndex === tourPanels.length - 1) {
      tourPlaying = false;
      tourFinished = true;
    } else if (automatic && reducedMotion.matches) {
      tourPlaying = false;
    }
    tourError.textContent = error.name === "NotAllowedError"
      ? "Your browser requires a tap before playing sound."
      : "Sound couldn’t start. Select Turn voice on to try again.";
    tourError.hidden = false;
    syncTourControls();
  });
}

function scheduleTour() {
  clearTimeout(tourTimer);
  const visible = following || (voiceEnabled ? heroVisible : tourVisible);
  if (!tourPlaying || walking || !visible || document.hidden) {
    narration.pause();
    return;
  }
  if (voiceEnabled) {
    startNarration();
  } else {
    narration.pause();
    tourTimer = setTimeout(() => showTourPanel(tourIndex + 1), 10500);
  }
}

// Move the existing caption card and talking portrait together. The audio stays mounted.
function startFollowing() {
  following = true;
  followAfterIntro = false;
  document.body.classList.add("is-following");
  guide.hidden = false;
  guide.insertBefore(tourError, captionDock);
  captionDock.append(tour);
  followButton.textContent = "Stop following";
}

function stopFollowing() {
  followAfterIntro = false;
  following = false;
  document.body.classList.remove("is-following");
  walking = false;
  tourPlaying = false;
  clearTimeout(walkTimer);
  guide.classList.remove("is-walking");
  avatarHome.append(avatarRig);
  tourHome.append(tour);
  noticeHome.append(tourError);
  guide.hidden = true;
  followButton.textContent = "Follow my avatar";
  syncTourControls();
}

function walkToStop() {
  clearTimeout(walkTimer);
  walking = false;
  guide.classList.remove("is-walking");
  const destination = document.querySelector(tourPanels[tourIndex].dataset.stop);
  const atIntroduction = destination === hero && window.scrollY < 64;
  (destination === hero ? avatarHome : speakerDock).append(avatarRig);
  if (atIntroduction) return;
  destination.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
  if (reducedMotion.matches) return;
  walking = true;
  void guide.offsetWidth;
  guide.classList.add("is-walking");
  walkTimer = setTimeout(() => {
    walking = false;
    guide.classList.remove("is-walking");
    scheduleTour();
  }, 1150);
}

function syncTourControls() {
  tourCount.textContent = `${tourIndex + 1} / ${tourPanels.length}`;
  previousTour.disabled = tourIndex === 0;
  nextTour.disabled = tourIndex === tourPanels.length - 1;
  toggleTour.textContent = tourPlaying ? "Pause tour" : tourFinished ? "Replay tour" : "Play tour";
  scheduleTour();
}

function showTourPanel(index, announce = false) {
  narration.pause();
  tourPanels[tourIndex].hidden = true;
  tourIndex = index;
  tourPanels[index].hidden = false;
  tourFinished = !voiceEnabled && index === tourPanels.length - 1;
  if (tourFinished) tourPlaying = false;
  if (announce) {
    tourStatus.textContent = `Stop ${index + 1} of ${tourPanels.length}. ${tourPanels[index].querySelector("h3").textContent}.`;
  }
  if (following) walkToStop();
  syncTourControls();
}

function stepTour(offset) {
  followAfterIntro = false;
  tourPlaying = voiceEnabled || following;
  showTourPanel(tourIndex + offset, true);
}

previousTour.addEventListener("click", () => stepTour(-1));
nextTour.addEventListener("click", () => stepTour(1));
toggleTour.addEventListener("click", () => {
  tourPlaying = !tourPlaying;
  if (tourPlaying && tourFinished) showTourPanel(0, true);
  else syncTourControls();
});
followButton.addEventListener("click", () => {
  if (following) {
    stopFollowing();
    return;
  }
  startFollowing();
  if (!visitorMutedVoice()) setVoice(true);
  tourPlaying = true;
  if (loadedChapter === tourPanels[0].dataset.narration) narration.currentTime = 0;
  showTourPanel(0, true);
  stopFollowingButton.focus({ preventScroll: true });
});
stopFollowingButton.addEventListener("click", () => {
  stopFollowing();
  (header.querySelector("[aria-current]") || followButton).focus({ preventScroll: true });
});
for (const button of voiceToggles) button.addEventListener("click", () => {
  openingAutoplay = false;
  setVoice(!voiceEnabled);
  saveMutePreference(!voiceEnabled);
  tourError.hidden = true;
  if (voiceEnabled) {
    heroVisible = true;
    tourPlaying = true;
    tourFinished = false;
    followAfterIntro = !following && tourIndex === 0;
    if (loadedChapter === tourPanels[tourIndex].dataset.narration) narration.currentTime = 0;
  } else {
    followAfterIntro = false;
    narration.pause();
    stopSpeechAnimation();
    if (tourIndex === tourPanels.length - 1) {
      tourPlaying = false;
      tourFinished = true;
    }
  }
  syncTourControls();
});

narration.addEventListener("playing", () => {
  resetMouth();
  speaking = true;
  scheduleAvatar();
});
narration.addEventListener("pause", stopSpeechAnimation);
narration.addEventListener("waiting", stopSpeechAnimation);
narration.addEventListener("ended", () => {
  stopSpeechAnimation();
  if (!voiceEnabled || !tourPlaying) return;
  if (tourIndex + 1 < tourPanels.length) {
    if (tourIndex === 0 && followAfterIntro) startFollowing();
    showTourPanel(tourIndex + 1);
  } else {
    tourPlaying = false;
    tourFinished = true;
    syncTourControls();
  }
});

// Let visitors take over the page without the next chapter jumping away.
function stopForManualScroll(event) {
  if (guide.contains(event.target)) return;
  followAfterIntro = false;
  if (following) stopFollowing();
}
window.addEventListener("wheel", stopForManualScroll, { passive: true });
window.addEventListener("touchmove", stopForManualScroll, { passive: true });
document.addEventListener("click", event => {
  if (!event.target.closest("a[href^='#']")) return;
  followAfterIntro = false;
  if (following) stopFollowing();
});
document.addEventListener("keydown", event => {
  if (following && event.key === "Escape") {
    stopFollowing();
    (header.querySelector("[aria-current]") || followButton).focus({ preventScroll: true });
  }
});

tour.addEventListener("focusin", event => {
  if (event.target.closest(".tour-panel")) {
    tourPlaying = false;
    syncTourControls();
  }
});
document.addEventListener("visibilitychange", () => {
  scheduleTour();
  scheduleAvatar();
});
reducedMotion.addEventListener("change", event => {
  if (event.matches) {
    tourPlaying = false;
    syncTourControls();
  }
  scheduleAvatar();
});
const tourObserver = new IntersectionObserver(([entry]) => {
  tourVisible = entry.intersectionRatio >= 0.35;
  scheduleTour();
}, { threshold: 0.35 });
tourObserver.observe(tour);
const heroObserver = new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  scheduleTour();
});
heroObserver.observe(hero);
const avatarObserver = new IntersectionObserver(([entry]) => {
  avatarVisible = entry.isIntersecting;
  scheduleAvatar();
});
avatarObserver.observe(avatarRig);
tourCount.hidden = false;
tourControls.hidden = false;
voiceToggles[0].hidden = false;
followButton.hidden = false;
if (openingAutoplay) {
  setVoice(true);
  tourPlaying = true;
}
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
