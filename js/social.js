// Social media image maker: draws the TruPASS logo, a headline and the NWO acknowledgement on a canvas.
// Everything stays in the browser. NWO's rules: full-colour logo on white only, so the background is white.
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("m-canvas");
  const load = (src) => { const i = new Image(); i.src = src; i.onload = draw; return i; };
  const logo = load("assets/trupass-logo.webp");
  const nwo = load("assets/nwo-logo.png");
  const NAVY = "#143060", GREEN = "#36B34B", YELLOW = "#EDE928";

  function wrap(ctx, text, width) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  function draw() {
    const [w, h] = $("m-size").value.split("x").map(Number);
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    const pad = 72;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = NAVY; ctx.fillRect(0, 0, w * 0.6, 14);
    ctx.fillStyle = GREEN; ctx.fillRect(w * 0.6, 0, w * 0.25, 14);
    ctx.fillStyle = YELLOW; ctx.fillRect(w * 0.85, 0, w * 0.15, 14);
    if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, pad, pad, 80 * logo.naturalWidth / logo.naturalHeight, 80);

    // Shrink the headline until it fits between the logo and the footer.
    const top = pad + 80 + 40, bottom = h - pad - 130, width = w - 2 * pad;
    const sub = $("m-sub").value.trim();
    let size = 84, head, subLines, height;
    do {
      ctx.font = `600 ${size}px "IBM Plex Serif", Georgia, serif`;
      head = wrap(ctx, $("m-head").value, width);
      ctx.font = `400 34px "IBM Plex Sans", Arial, sans-serif`;
      subLines = wrap(ctx, sub, width);
      height = head.length * size * 1.18 + (subLines.length ? 24 + subLines.length * 44 : 0);
      size -= 4;
    } while (height > bottom - top && size > 28);
    size += 4;
    let y = top + Math.max(0, (bottom - top - height) / 2);
    ctx.textBaseline = "top";
    ctx.fillStyle = NAVY; ctx.font = `600 ${size}px "IBM Plex Serif", Georgia, serif`;
    for (const line of head) { ctx.fillText(line, pad, y, width); y += size * 1.18; }
    y += 24; ctx.font = `400 34px "IBM Plex Sans", Arial, sans-serif`; ctx.fillStyle = "#1D7A32";
    for (const line of subLines) { ctx.fillText(line, pad, y, width); y += 44; }

    const markH = 96;
    let x = pad;
    if (nwo.complete && nwo.naturalWidth) {
      const markW = markH * nwo.naturalWidth / nwo.naturalHeight;
      ctx.drawImage(nwo, x, h - pad - markH + 20, markW, markH);
      x += markW + 28;
    }
    ctx.fillStyle = NAVY; ctx.font = `400 24px "IBM Plex Sans", Arial, sans-serif`;
    const note = wrap(ctx, "TruPASS is funded by NWO (KICH1.DI01.24.007).", w - x - pad);
    note.forEach((line, i) => ctx.fillText(line, x, h - pad - markH / 2 + 8 + i * 30));
  }

  for (const id of ["m-head", "m-sub", "m-size"]) $(id).addEventListener("input", draw);
  document.fonts.ready.then(draw);
  // The page's fonts load only when used: ask for the two faces the picture needs, then draw again.
  Promise.all([document.fonts.load('600 40px "IBM Plex Serif"'), document.fonts.load('400 24px "IBM Plex Sans"')]).then(draw, () => {});

  $("m-save").addEventListener("click", () => {
    canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "trupass-" + $("m-size").value + ".png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
  });
})();
