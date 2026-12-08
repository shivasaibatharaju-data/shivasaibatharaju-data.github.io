// A small, image-based rig keeps the original portrait and its mouth artwork aligned.
class AvatarMotion {
  constructor(rig, portrait, mouth) {
    this.rig = rig;
    this.portrait = portrait;
    this.mouth = mouth;
    this.stage = rig.querySelector(".avatar-motion");
    this.output = this.stage.getContext("2d");
    this.source = document.createElement("canvas");
    this.source.width = this.source.height = 768;
    this.paint = this.source.getContext("2d");
    this.startTime = 0;
  }

  stop() {
    this.rig.classList.remove("is-moving");
    this.startTime = 0;
  }

  render(now, audioTime) {
    if (!this.output || !this.paint || !this.portrait.naturalWidth) return;
    this.startTime ||= now;
    const elapsed = (now - this.startTime) / 1000;
    const speaking = audioTime !== null;
    const time = speaking ? audioTime : elapsed;
    const fade = Math.min(elapsed, 1);
    const lean = fade * (speaking ? 7 * Math.sin(time * 2.3) : 3.2 * Math.sin(time * 1.5));
    const nod = fade * (speaking ? 3.8 * Math.sin(time * 3.1) : Math.sin(time * 1.2));
    const greeting = elapsed < 2.6 ? 21 * Math.sin(elapsed * 7.5) * Math.sin(elapsed * Math.PI / 2.6) ** 2 : 0;
    const gesture = speaking
      ? 14 * Math.sin(time * 4.1) * (0.25 + 0.75 * Math.sin(time * 1.28) ** 2)
      : 6 * Math.sin(time * 2.6) * Math.sin(time * .63) ** 6;
    const blinkPhase = (elapsed + 3.65) % 4.85;
    const blink = blinkPhase < .19 ? Math.sin(Math.PI * blinkPhase / .19) : 0;

    this.paint.clearRect(0, 0, 768, 768);
    this.paint.drawImage(this.portrait, 0, 0);
    this.paint.drawImage(this.mouth, 340, 207);
    if (blink > .035) this.drawLids(blink);

    this.output.clearRect(0, 0, 768, 768);
    this.output.drawImage(this.source, 0, 0);
    this.drawHead(lean, nod);
    this.drawHand(greeting + gesture);
    this.rig.classList.add("is-moving");
  }

  drawLids(blink) {
    const ctx = this.paint;
    // Each lid follows the corresponding eye's angle in the 768px artwork.
    const eyes = [
      { x: 312, y: 181, end: 368, endY: 175, upper: 165, lower: 190, shade: "#b57051" },
      { x: 392, y: 169, end: 442, endY: 162, upper: 149, lower: 179, shade: "#a85f4d" }
    ];
    for (const { x, y, end, endY, upper, lower, shade } of eyes) {
      const dx = end - x;
      const edge = upper + (lower - upper) * blink;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + dx * .23, upper - 3, end - dx * .16, upper - 2, end, endY);
      ctx.bezierCurveTo(end - dx * .14, edge - 4, x + dx * .23, edge + 4, x, y);
      ctx.closePath();
      ctx.clip();
      const skin = ctx.createLinearGradient(x, upper, x, lower + 1);
      skin.addColorStop(0, shade);
      skin.addColorStop(1, "#e39a71");
      ctx.fillStyle = skin;
      ctx.fillRect(x, upper - 4, dx, lower - upper + 12);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(x + 1, y);
      ctx.bezierCurveTo(x + dx * .23, edge + 4, end - dx * .14, edge - 4, end - 1, endY);
      ctx.strokeStyle = "#502c2a";
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }
  }

  drawHead(lean, nod) {
    const ctx = this.output;
    const left = 214;
    const right = 533;
    const center = 381;
    const neck = 364;
    for (let y = 0; y < neck; y += 3) {
      const height = Math.min(3, neck - y);
      const weight = Math.max(0, Math.min(1, (neck - y) / 96));
      const shift = lean * weight * (1.15 - y / (neck * 1.7));
      const sourceY = Math.max(0, y - nod * weight * Math.sin(Math.PI * y / neck));
      ctx.clearRect(left, y, right - left, height);
      ctx.drawImage(this.source, left, sourceY, center - left, height,
        left, y, center - left + shift, height);
      ctx.drawImage(this.source, center, sourceY, right - center, height,
        center + shift, y, right - center - shift, height);
    }
  }

  drawHand(movement) {
    const ctx = this.output;
    for (let y = 171; y < 440; y += 3) {
      const height = Math.min(3, 440 - y);
      const right = y < 320 ? 225 : Math.max(155, 225 - (y - 320) * .61);
      const elbow = 111;
      const shift = movement * Math.min(1, (440 - y) / 210);
      ctx.clearRect(0, y, right, height);
      ctx.drawImage(this.source, 0, y, elbow, height, shift, y, elbow, height);
      ctx.drawImage(this.source, elbow, y, right - elbow, height,
        elbow + shift, y, right - elbow - shift, height);
    }
  }
}
