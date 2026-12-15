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
const mouthPatch = { left: 340, top: 207, width: 112, height: 68, center: 52, radius: 33, baseline: 22.2, slope: -.19, scale: 1 };
const pointingPortrait = document.querySelector(".guide-presenter img");
const pointingMouth = document.querySelector(".guide-mouth");
const pointingContext = pointingMouth.getContext("2d");
const pointingPatch = { left: 390, top: 105, width: 63, height: 42, center: 33, radius: 19, baseline: 12.4, slope: -.12, scale: .59 };
const avatar = new AvatarMotion(portrait.closest(".avatar-rig"), portrait, mouthLayer);
const stage = portrait.closest(".avatar-stage");
if (stage.dataset.photo) {
  const photo = new Image();
  photo.alt = "Shiva Sai Batharaju";
  photo.className = "headshot";
  photo.onload = () => stage.append(photo);
  photo.src = stage.dataset.photo;
}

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
  pointingContext?.clearRect(0, 0, pointingPatch.width, pointingPatch.height);
}

function drawMouth(picture, ctx, patch) {
  if (!ctx || !picture.naturalWidth) return;
  const { left, top, width, height, center, baseline, slope, scale } = patch;
  ctx.clearRect(0, 0, width, height);
  const opening = jawOpening * scale;
  if (opening < .5) return;

  ctx.drawImage(picture, left, top, width, height, 0, 0, width, height);
  const radius = patch.radius * mouthWidth;
  const first = Math.ceil(center - radius);
  const last = Math.floor(center + radius);
  const outline = [];

  // Stretch the original lower lip and cheek shading. Keep the edges fixed.
  for (let x = first; x <= last; x++) {
    const distance = (x - center) / radius;
    const curve = Math.max(0, 1 - distance * distance);
    const upper = baseline + (x - center) * slope + 1.3 * scale * curve;
    const gap = opening * curve * curve;
    const lower = upper + gap;
    ctx.drawImage(picture, left + x, top + upper, 1, height - upper,
      x, lower, 1, height - lower);
    outline.push([x, upper, lower]);
  }

  ctx.beginPath();
  for (const [x, upper] of outline) ctx.lineTo(x, upper);
  for (let i = outline.length - 1; i >= 0; i--) ctx.lineTo(outline[i][0], outline[i][2]);
  ctx.closePath();
  const interior = ctx.createLinearGradient(0, baseline - 4 * scale, 0, baseline + 21 * scale);
  interior.addColorStop(0, "#2c1419");
  interior.addColorStop(1, "#7a3e47");
  ctx.fillStyle = interior;
  ctx.fill();

  if (jawOpening > 5 && mouthWidth > .76) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "#e2bdab";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.min(3.6 * scale, opening * .27);
    ctx.beginPath();
    ctx.moveTo(center - radius * .65, baseline + 4.8 * scale);
    ctx.quadraticCurveTo(center, baseline + 3.8 * scale, center + radius * .68, baseline - 2.2 * scale);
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
const captionDock = guide.querySelector(".guide-caption");
const tourHome = tour.parentElement;
const narration = document.querySelector("#tour-audio");
const tourError = hero.querySelector(".tour-error");
const noticeHome = tourError.parentElement;
const tourStatus = document.querySelector("#tour-status");
const queueNote = tour.querySelector(".tour-queue");
const figure = guide.querySelector(".guide-figure");
const walker = guide.querySelector(".guide-walker");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const narrationPath = "assets/narration/";
const mutePreference = "portfolio-tour-muted";
const opensAtHero = ["", "#top", "#home", "#main"].includes(location.hash) && window.scrollY < 64;
let heroVisible = opensAtHero;
let following = false;
let walking = false;
let walkFrame = 0;
let activeHeading;
let queuedStop = null;
let cueSheet = {};
let tourIndex = 0;
let tourVisible = false;
let tourPlaying = opensAtHero || !reducedMotion.matches;
let tourFinished = false;
let voiceEnabled = false;
let voiceNeedsGesture = false;
let loadedChapter;
let tourTimer;
let avatarVisible = false;
let speaking = false;
let avatarFrame = 0;
let lastPaint = 0;

fetch(narrationPath + "cues.json?v=4")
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
  const cues = cueSheet[loadedChapter] ?? [];
  const time = narration.currentTime * 1000 + 18;
  const cue = cues.findLast(([at]) => at <= time);
  const [opening, width] = mouthPoses[cue?.[1] ?? 0];
  jawOpening += (opening - jawOpening) * .48;
  mouthWidth += (width - mouthWidth) * .48;
  if (activeHeading) drawMouth(pointingPortrait, pointingContext, pointingPatch);
  else drawMouth(portrait, mouthContext, mouthPatch);
}

function scheduleAvatar() {
  const visible = (avatarVisible || activeHeading) && !document.hidden;
  const move = avatarVisible && !activeHeading && !document.hidden && !reducedMotion.matches;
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
  stage.classList.remove("is-speaking");
  speaking = false;
  resetMouth();
  scheduleAvatar();
}

function setVoice(enabled) {
  voiceEnabled = enabled;
  voiceNeedsGesture = false;
  for (const button of voiceToggles) {
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = enabled ? "Turn voice off" : "Turn voice on";
  }
}

function startNarration() {
  const chapter = tourPanels[tourIndex].dataset.narration;
  if (loadedChapter !== chapter) {
    loadedChapter = chapter;
    narration.src = narrationPath + chapter + ".mp3?v=4";
  }
  if (!narration.paused) return;
  if (narration.ended) narration.currentTime = 0;
  narration.play().then(() => {
    tourError.hidden = true;
  }).catch(error => {
    if (error.name === "AbortError" || !voiceEnabled || loadedChapter !== chapter) return;
    setVoice(false);
    voiceNeedsGesture = error.name === "NotAllowedError";
    queuedStop = null;
    if (tourIndex === tourPanels.length - 1) {
      tourPlaying = false;
      tourFinished = true;
    }
    tourError.textContent = voiceNeedsGesture
      ? "Tap anywhere to hear the introduction."
      : "Sound couldn’t start. Select Turn voice on to try again.";
    tourError.hidden = false;
    syncTourControls();
  });
}

function scheduleTour() {
  clearTimeout(tourTimer);
  const visible = following || (voiceEnabled ? heroVisible : tourVisible);
  if (!tourPlaying || !visible || document.hidden) {
    narration.pause();
    return;
  }
  if (walking) return;
  if (voiceEnabled) {
    startNarration();
  } else {
    narration.pause();
    tourTimer = setTimeout(() => showTourPanel(tourIndex + 1), 10500);
  }
}

// Keep using the same audio element and caption card throughout the tour.
function startFollowing() {
  following = true;
  document.body.classList.add("is-following");
  guide.hidden = false;
  guide.insertBefore(tourError, captionDock);
  captionDock.append(tour);
  tourHome.append(guide);
  followButton.textContent = "Stop following";
}

function clearWalk() {
  cancelAnimationFrame(walkFrame);
  walkFrame = 0;
  walking = false;
  activeHeading?.classList.remove("guide-highlight");
  activeHeading = null;
  guide.classList.remove("is-walking", "is-pointing");
}

function stopFollowing() {
  following = false;
  if (voiceNeedsGesture) tourError.hidden = true;
  voiceNeedsGesture = false;
  document.body.classList.remove("is-following");
  tourPlaying = false;
  queuedStop = null;
  clearWalk();
  tourHome.style.minHeight = "";
  document.body.append(guide);
  tourHome.append(tour);
  noticeHome.append(tourError);
  guide.hidden = true;
  followButton.textContent = "Follow my avatar";
  syncTourControls();
}

function alignToSection(destination) {
  const margin = parseFloat(getComputedStyle(destination).scrollMarginTop) || 0;
  const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const top = destination.getBoundingClientRect().top + window.scrollY - margin - padding;
  return Math.max(0, Math.min(top, document.documentElement.scrollHeight - window.innerHeight));
}

function pointingPosition(heading, scrollDelta) {
  const size = figure.offsetWidth;
  const x = document.documentElement.clientWidth - size - 14;
  const dock = guide.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(heading);
  const label = range.getBoundingClientRect();
  const y = Math.max(header.getBoundingClientRect().bottom + 4, label.top + label.height / 2 - scrollDelta - size * .28);
  if (label.right + 9 < x + size * .19 && y + size < dock.top) return { x, y };
  return { x: dock.right - size - 12, y: dock.top - size };
}

function placeGuide(x, y) {
  guide.style.setProperty("--guide-x", `${x}px`);
  guide.style.setProperty("--guide-y", `${y}px`);
}

function walkToStop() {
  const origin = figure.getBoundingClientRect();
  clearWalk();
  const panel = tourPanels[tourIndex];
  const destination = document.querySelector(panel.dataset.stop);
  if (destination === hero && window.scrollY < 64) {
    tourHome.style.minHeight = "";
    tourHome.append(guide);
    return;
  }
  // Reserve the caption space when the guide leaves the hero.
  if (guide.parentElement === tourHome) {
    tourHome.style.minHeight = guide.offsetHeight + "px";
    document.body.append(guide);
  }
  const heading = (panel.dataset.point && document.querySelector(panel.dataset.point))
    || destination.querySelector("h1, h2, h3");
  const from = window.scrollY;
  const to = alignToSection(destination);
  const delta = to - from;
  const goal = pointingPosition(heading, delta);
  const arrive = () => {
    walking = false;
    guide.classList.remove("is-walking");
    if (destination === hero) {
      tourHome.style.minHeight = "";
      tourHome.append(guide);
    } else {
      placeGuide(goal.x, goal.y);
      activeHeading = heading;
      activeHeading.classList.add("guide-highlight");
      guide.classList.add("is-pointing");
    }
    syncTourControls();
  };
  if (reducedMotion.matches) {
    window.scrollTo({ top: to, behavior: "instant" });
    arrive();
    return;
  }

  walking = true;
  placeGuide(origin.x, origin.y);
  guide.classList.add("is-walking");
  const duration = 1150 + Math.min(690, Math.abs(delta) * .28);
  const start = performance.now();
  let lastX = origin.x;
  function move(now) {
    const progress = reducedMotion.matches ? 1 : Math.min((now - start) / duration, 1);
    const travel = progress * progress * (3 - 2 * progress);
    const sweep = Math.min(85, window.innerWidth * .17) * Math.sin(travel * Math.PI);
    const x = Math.max(5, origin.x + (goal.x - origin.x) * travel - sweep);
    window.scrollTo({ top: from + delta * travel, behavior: "instant" });
    placeGuide(x, origin.y + (goal.y - origin.y) * travel);
    if (Math.abs(x - lastX) > .2) walker.style.transform = x < lastX ? "scaleX(-1)" : "";
    lastX = x;
    if (progress < 1) {
      walkFrame = requestAnimationFrame(move);
    } else {
      walkFrame = 0;
      arrive();
    }
  }
  walkFrame = requestAnimationFrame(move);
}

function syncTourControls() {
  tourCount.textContent = `${tourIndex + 1} / ${tourPanels.length}`;
  previousTour.disabled = walking || tourIndex === 0;
  nextTour.disabled = walking || tourIndex === tourPanels.length - 1;
  queueNote.hidden = queuedStop === null;
  queueNote.textContent = queuedStop === null ? "" : "The guide will move after this explanation.";
  toggleTour.textContent = tourPlaying ? "Pause tour" : tourFinished ? "Replay tour" : "Play tour";
  scheduleTour();
}

function showTourPanel(index, announce = false) {
  narration.pause();
  queuedStop = null;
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
  if (walking) return;
  const destination = tourIndex + offset;
  const currentClip = loadedChapter === tourPanels[tourIndex].dataset.narration;
  if (voiceEnabled && currentClip && !narration.ended && (tourPlaying || narration.currentTime > 0)) {
    queuedStop = destination;
    tourStatus.textContent = "The guide will move after this explanation.";
    syncTourControls();
    return;
  }
  tourPlaying = voiceEnabled || following;
  showTourPanel(destination, true);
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

function enableNarration() {
  const restartIntroduction = voiceNeedsGesture && following;
  setVoice(true);
  tourError.hidden = true;
  heroVisible = true;
  tourPlaying = true;
  tourFinished = false;
  const chapterIndex = restartIntroduction ? 0 : tourIndex;
  if (loadedChapter === tourPanels[chapterIndex].dataset.narration) narration.currentTime = 0;
  if (restartIntroduction) {
    // Return before playing so the browser can start the introduction in this same tap.
    window.scrollTo({ top: 0, behavior: "instant" });
    showTourPanel(0, true);
    return;
  }
  // A click during a walk still has to call play while the browser grants user activation.
  if (walking) startNarration();
  syncTourControls();
}

for (const button of voiceToggles) button.addEventListener("click", () => {
  saveMutePreference(voiceEnabled);
  if (!voiceEnabled) {
    enableNarration();
    return;
  }
  setVoice(false);
  tourError.hidden = true;
  queuedStop = null;
  narration.pause();
  stopSpeechAnimation();
  if (tourIndex === tourPanels.length - 1) {
    tourPlaying = false;
    tourFinished = true;
  }
  syncTourControls();
});

narration.addEventListener("playing", () => {
  stage.classList.add("is-speaking");
  resetMouth();
  speaking = true;
  scheduleAvatar();
});
narration.addEventListener("pause", stopSpeechAnimation);
narration.addEventListener("waiting", stopSpeechAnimation);
narration.addEventListener("ended", () => {
  stopSpeechAnimation();
  if (!voiceEnabled || !tourPlaying) return;
  const nextStop = queuedStop ?? tourIndex + 1;
  if (nextStop < tourPanels.length) {
    showTourPanel(nextStop);
  } else {
    tourPlaying = false;
    tourFinished = true;
    syncTourControls();
  }
});

// Let visitors take over the page without the next chapter jumping away.
function stopForManualScroll(event) {
  if (guide.contains(event.target)) return;
  if (following) stopFollowing();
}
window.addEventListener("wheel", stopForManualScroll, { passive: true });
window.addEventListener("touchmove", stopForManualScroll, { passive: true });
window.addEventListener("resize", () => {
  if (!activeHeading || walking) return;
  const point = pointingPosition(activeHeading, 0);
  placeGuide(point.x, point.y);
}, { passive: true });
document.addEventListener("click", event => {
  if (event.target.closest("a")) {
    if (following) stopFollowing();
    return;
  }
  if (event.isTrusted && voiceNeedsGesture && (tourPlaying || tourFinished) && !visitorMutedVoice()) {
    enableNarration();
  }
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
if (opensAtHero) {
  // Open the captions before attempting audio so blocked sound can fall back to a timed tour.
  startFollowing();
  setVoice(!visitorMutedVoice());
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
