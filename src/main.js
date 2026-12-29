import "./style.css";

const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");
const announcement = document.querySelector("#announcement");
const strands = [
  { name: "Moonlit silver", color: "#b9d1c9", target: 2.37, rune: "✦" },
  { name: "Dragonfire silk", color: "#e98662", target: 1.84, rune: "☼" },
  { name: "Glimmering gold", color: "#e4c875", target: 3.16, rune: "✧" },
  { name: "Deepwood moss", color: "#89a879", target: 2.62, rune: "❋" },
  { name: "Twilight violet", color: "#ad91cf", target: 1.48, rune: "☾" },
];
const roman = ["I", "II", "III", "IV", "V"];
const tolerance = 0.02;
const state = {
  width: 0,
  height: 0,
  pixelRatio: 1,
  round: 0,
  reading: 0,
  score: 0,
  streak: 0,
  locked: false,
  feedback: "Set the micrometer to the requested thickness.",
  feedbackType: "quiet",
  hits: [],
  pointer: { x: -1, y: -1 },
};

if (!context) throw new Error("This browser does not support the 2D canvas game.");

const palette = {
  ink: "#171915",
  panel: "#20211d",
  panelLight: "#272821",
  border: "#46463c",
  gold: "#d3b77b",
  paper: "#e9e1d0",
  muted: "#a09b8d",
  quiet: "#858174",
  green: "#b8cf9e",
  orange: "#d7a07d",
};

function roundedRect(x, y, width, height, radius = 4) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function box(x, y, width, height, fill, stroke = null, radius = 4) {
  roundedRect(x, y, width, height, radius);
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1;
    context.stroke();
  }
}

function text(value, x, y, size, color, options = {}) {
  const {
    font = "sans",
    align = "left",
    weight = 400,
    letterSpacing = 0,
  } = options;
  const families = {
    sans: '"DM Sans", "Segoe UI", sans-serif',
    serif: '"Playfair Display", Georgia, serif',
    mono: '"DM Mono", Consolas, monospace',
  };
  context.font = `${weight} ${size}px ${families[font]}`;
  context.textAlign = align;
  context.textBaseline = "alphabetic";
  context.fillStyle = color;
  if (!letterSpacing) {
    context.fillText(value, x, y);
    return;
  }
  const chars = [...value];
  const total = context.measureText(value).width + letterSpacing * (chars.length - 1);
  let cursor = x;
  if (align === "center") cursor -= total / 2;
  if (align === "right") cursor -= total;
  for (const char of chars) {
    context.fillText(char, cursor, y);
    cursor += context.measureText(char).width + letterSpacing;
  }
}

function line(x1, y1, x2, y2, color, thickness = 1) {
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.strokeStyle = color;
  context.lineWidth = thickness;
  context.stroke();
}

function circle(x, y, radius, fill, stroke = null) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1;
    context.stroke();
  }
}

function star(x, y, outer, inner, points, color, rotation = -Math.PI / 2) {
  context.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i * Math.PI) / points;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function currentStrand() {
  return strands[Math.min(state.round, strands.length - 1)];
}

function completedCount() {
  return Math.min(state.round + (state.locked ? 1 : 0), strands.length);
}

function updateReading(value) {
  state.reading = Math.max(0, Math.min(5, Math.round(value * 100) / 100));
  draw();
}

function announce(message) {
  announcement.textContent = "";
  requestAnimationFrame(() => { announcement.textContent = message; });
}

function adjust(amount) {
  if (!state.locked) {
    updateReading(state.reading + amount);
    announce(`Reading ${state.reading.toFixed(2)} millimeters. Target ${currentStrand().target.toFixed(2)} millimeters.`);
  }
}

function resetGame() {
  state.round = 0;
  state.reading = 0;
  state.score = 0;
  state.streak = 0;
  state.locked = false;
  state.feedback = "Set the micrometer to the requested thickness.";
  state.feedbackType = "quiet";
  announce("New tapestry. " + currentStrand().name + " needs " + currentStrand().target.toFixed(2) + " millimeters.");
  draw();
}

function checkReading() {
  if (state.locked) {
    if (state.round >= strands.length - 1) resetGame();
    else {
      state.round += 1;
      state.reading = 0;
      state.locked = false;
      state.feedback = "Set the micrometer to the requested thickness.";
      state.feedbackType = "quiet";
      announce("Next strand: " + currentStrand().name + ". " + currentStrand().target.toFixed(2) + " millimeters.");
      draw();
    }
    return;
  }

  const strand = currentStrand();
  const difference = Math.abs(state.reading - strand.target);
  if (difference <= tolerance) {
    const earned = difference < 0.005 ? 100 : difference < 0.015 ? 80 : 60;
    state.streak += 1;
    state.score += earned + Math.min((state.streak - 1) * 10, 40);
    state.locked = true;
    if (state.round === strands.length - 1) {
      state.feedback = `Tapestry complete! You gathered ${state.score} stars. The loft is aglow.`;
      state.feedbackType = "success";
    } else {
      state.feedback = difference < 0.005
        ? `A perfect thread! ${earned} stars gathered.`
        : `Beautifully woven! ${earned} stars gathered.`;
      state.feedbackType = "success";
    }
  } else {
    state.streak = 0;
    state.feedback = `Not quite — this thread needs to be ${state.reading < strand.target ? "a little thicker" : "a little finer"}.`;
    state.feedbackType = "miss";
  }
  announce(state.feedback);
  draw();
}

function addHit(id, x, y, width, height) {
  state.hits.push({ id, x, y, width, height });
}

function drawButton(label, detail, x, y, width, height, id, emphasis = false) {
  const hit = state.hits.find((item) => item.id === id);
  const hovered = hit && state.pointer.x >= x && state.pointer.x <= x + width && state.pointer.y >= y && state.pointer.y <= y + height;
  const fill = emphasis
    ? (hovered ? "#8c754b" : "#72603e")
    : (hovered ? "#34342b" : "#292a24");
  box(x, y, width, height, fill, emphasis ? "#a9915d" : "#4a4a40", 3);
  if (detail) {
    text(label, x + width / 2, y + height / 2 - 1, 16, palette.paper, { font: "sans", weight: 500, align: "center" });
    text(detail, x + width / 2, y + height - 7, 8, "#aaa38f", { font: "mono", align: "center" });
  } else {
    text(label, x + width / 2, y + height / 2 + 3, 10, "#eee3cb", { font: "mono", align: "center", letterSpacing: 1 });
  }
}

function drawBackground(width, height) {
  const gradient = context.createRadialGradient(width * 0.48, height * 0.43, 20, width * 0.5, height * 0.45, Math.max(width, height) * 0.78);
  gradient.addColorStop(0, "#29291f");
  gradient.addColorStop(0.65, "#1c1e19");
  gradient.addColorStop(1, palette.ink);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  for (let i = 0; i < 40; i += 1) {
    const x = (i * 197 + 97) % width;
    const y = (i * 131 + 47) % height;
    const opacity = 0.12 + ((i * 7) % 8) * 0.025;
    circle(x, y, i % 7 === 0 ? 1.3 : 0.8, `rgba(222, 201, 145, ${opacity})`);
  }
}

function drawHeader(width, mobile) {
  const headerHeight = mobile ? 48 : 58;
  const headerGradient = context.createLinearGradient(0, 0, 0, headerHeight);
  headerGradient.addColorStop(0, "#1a1b17");
  headerGradient.addColorStop(1, "#1a1b1700");
  context.fillStyle = headerGradient;
  context.fillRect(0, 0, width, headerHeight);
  line(0, headerHeight - 1, width, headerHeight - 1, "#ffffff12");
  star(mobile ? 22 : 42, headerHeight / 2, 11, 5, 8, palette.gold);
  text("THE WEAVER'S LOFT", mobile ? 41 : 62, headerHeight / 2 - 1, mobile ? 9 : 10, palette.paper, { weight: 700, letterSpacing: 1.3 });
  text("THREAD & MEASURE", mobile ? 41 : 62, headerHeight / 2 + 12, 7, palette.gold, { font: "mono", letterSpacing: 1.5 });
  if (!mobile) {
    circle(width - 106, headerHeight / 2 - 1, 3, "#a4bd88");
    text("FREE PLAY", width - 42, headerHeight / 2 + 2, 8, palette.gold, { font: "mono", align: "right", letterSpacing: 1 });
  }
}

function drawTitle(width, mobile, compact) {
  const titleY = compact ? 87 : mobile ? 99 : 110;
  const eyebrowY = compact ? 57 : mobile ? 69 : 76;
  text("A LITTLE CRAFT OF PRECISION", width / 2, eyebrowY, 8, palette.gold, { font: "mono", align: "center", letterSpacing: 1.4 });
  line(width / 2 - 132, eyebrowY - 3, width / 2 - 115, eyebrowY - 3, "#796c4d");
  line(width / 2 + 115, eyebrowY - 3, width / 2 + 132, eyebrowY - 3, "#796c4d");
  text("Loom", width / 2 - 27, titleY, mobile ? 27 : 32, "#f0e9db", { font: "serif", align: "right" });
  text("&", width / 2, titleY, mobile ? 26 : 31, palette.gold, { font: "serif", align: "center" });
  text("Micrometer", width / 2 + 27, titleY, mobile ? 27 : 32, "#f0e9db", { font: "serif" });
  text("Every spell begins with a single, perfectly measured thread.", width / 2, titleY + (compact ? 14 : mobile ? 20 : 23), mobile ? 8 : 9, palette.muted, { align: "center" });
}

function drawLoom(x, y, width, height, mobile) {
  const dense = height < 95;
  box(x, y, width, height, "#25261f", "#414137", 4);
  const captionY = y + (dense ? 11 : 16);
  text("THE OLD LOOM", x + 12, captionY, 7, "#a49b84", { font: "mono", letterSpacing: 1 });
  text("EST. BEFORE THE MOON", x + width - 12, captionY, 7, "#777465", { font: "mono", align: "right", letterSpacing: 0.8 });

  const loomLeft = x + width * 0.12;
  const loomWidth = width * 0.76;
  const beamTop = y + (dense ? 20 : 34);
  const beamHeight = dense ? 6 : mobile ? 8 : 10;
  const fabricTop = y + (dense ? 28 : mobile ? 44 : 52);
  const fabricHeight = Math.min(mobile ? 37 : 68, height * (dense ? 0.31 : mobile ? 0.34 : 0.39));
  const fabricX = x + width * 0.22;
  const fabricWidth = width * 0.56;
  const wood = context.createLinearGradient(loomLeft, beamTop, loomLeft, beamTop + beamHeight);
  wood.addColorStop(0, "#a48756");
  wood.addColorStop(0.35, "#4b3b27");
  wood.addColorStop(0.72, "#30271d");
  wood.addColorStop(1, "#a1814e");
  box(loomLeft, beamTop, loomWidth, beamHeight, wood, "#92784f", 2);
  const lowerBeamY = fabricTop + fabricHeight + 8;
  box(loomLeft, lowerBeamY, loomWidth, beamHeight, wood, "#92784f", 2);

  const fabricGradient = context.createLinearGradient(fabricX, fabricTop, fabricX + fabricWidth, fabricTop + fabricHeight);
  fabricGradient.addColorStop(0, "#494b35");
  fabricGradient.addColorStop(0.5, "#636449");
  fabricGradient.addColorStop(1, "#464833");
  box(fabricX, fabricTop, fabricWidth, fabricHeight, fabricGradient, "#95845b", 1);
  context.save();
  roundedRect(fabricX, fabricTop, fabricWidth, fabricHeight, 1);
  context.clip();
  for (let i = 0; i < 30; i += 1) {
    const threadX = fabricX + i * (fabricWidth / 29);
    line(threadX, fabricTop, threadX, fabricTop + fabricHeight, i % 3 === 0 ? "#d6c98a44" : "#e5dca51a", 1);
  }
  line(fabricX, fabricTop + 4, fabricX + fabricWidth, fabricTop + 4, "#d4c37b99");
  line(fabricX, fabricTop + fabricHeight - 5, fabricX + fabricWidth, fabricTop + fabricHeight - 5, "#d4c37b88");
  const motifSize = Math.min(13, fabricHeight * 0.2);
  star(fabricX + fabricWidth * 0.25, fabricTop + fabricHeight * 0.36, motifSize, motifSize * 0.38, 4, "#e8d28a");
  star(fabricX + fabricWidth * 0.5, fabricTop + fabricHeight * 0.66, motifSize * 0.8, motifSize * 0.3, 4, "#c3d6c1");
  star(fabricX + fabricWidth * 0.75, fabricTop + fabricHeight * 0.36, motifSize, motifSize * 0.38, 4, "#e8d28a");
  context.save();
  context.translate(x + width * 0.5, fabricTop + fabricHeight * 0.5);
  context.rotate(Math.PI / 4);
  context.strokeStyle = "#d5bd79";
  context.strokeRect(-fabricHeight * 0.22, -fabricHeight * 0.22, fabricHeight * 0.44, fabricHeight * 0.44);
  context.restore();
  context.restore();

  for (let i = 0; i < 18; i += 1) {
    const warpX = loomLeft + 5 + i * ((loomWidth - 10) / 17);
    line(warpX, beamTop + beamHeight, warpX, lowerBeamY, "#b8a16c99", 1);
  }
  for (const sideX of [loomLeft, loomLeft + loomWidth - 8]) {
    box(sideX, beamTop + beamHeight, 8, lowerBeamY - beamTop - beamHeight, "#755a35", "#96774b", 1);
  }
  if (!mobile) {
    for (let i = 0; i < 14; i += 1) {
      const fringeX = fabricX + 5 + i * ((fabricWidth - 10) / 13);
      line(fringeX, fabricTop + fabricHeight - 2, fringeX - 2, fabricTop + fabricHeight + 9, "#b8a260", 2);
    }
  }

  const threadY = y + height - (dense ? 8 : mobile ? 12 : 14);
  const strand = currentStrand();
  circle(x + 16, threadY - 1, dense ? 4 : mobile ? 6 : 8, strand.color, "#ffffff44");
  text("THREAD ON THE BOBBIN", x + (mobile ? 27 : 31), threadY + 2, 6, "#898575", { font: "mono", letterSpacing: 0.7 });
  text(strand.name, x + (mobile ? 27 : 31), threadY + (mobile ? 12 : 14), mobile ? 9 : 11, palette.paper, { font: "serif", weight: 500 });
  text(strand.rune, x + width - 15, threadY + 3, 14, palette.gold, { align: "center" });
}

function drawInstrument(x, y, width, height, mobile, compact) {
  box(x, y, width, height, "#20211d", "#424239", 4);
  const strand = currentStrand();
  const small = mobile;
  const tiny = compact && height < 230;
  const headingY = y + (tiny ? 16 : small ? 19 : 23);
  text("YOUR INSTRUMENT", x + 14, headingY - 2, 7, palette.gold, { font: "mono", letterSpacing: 1.1 });
  text("The Loft Micrometer", x + 14, headingY + (tiny ? 11 : small ? 13 : 17), small ? 12 : 16, palette.paper, { font: "serif", weight: 500 });
  text("LOFT & SONS  ·  NO. 07", x + width - 14, headingY + 5, 7, "#8f8978", { font: "mono", align: "right", letterSpacing: 0.5 });

  const left = x + 18;
  const right = x + width - 20;
  const bodyY = y + (tiny ? 40 : small ? 59 : 72);
  const bodyHeight = tiny ? 24 : small ? 31 : 39;
  const anvilX = left + 2;
  const thimbleWidth = small ? 38 : 48;
  const ratchetWidth = small ? 10 : 13;
  const thimbleX = right - thimbleWidth - ratchetWidth - 4;
  const sleeveX = left + 23;
  const sleeveWidth = Math.max(70, thimbleX - sleeveX + 4);
  const metal = context.createLinearGradient(0, bodyY, 0, bodyY + bodyHeight);
  metal.addColorStop(0, "#b8baaf");
  metal.addColorStop(0.25, "#62665e");
  metal.addColorStop(0.53, "#b8b9af");
  metal.addColorStop(0.76, "#656960");
  metal.addColorStop(1, "#393d36");
  box(sleeveX, bodyY + 5, sleeveWidth, bodyHeight - 10, metal, "#aaa99c", 2);
  box(anvilX, bodyY + 4, 7, bodyHeight - 8, metal, "#aaa99c", 2);
  box(sleeveX - 10, bodyY + bodyHeight * 0.39, 12, bodyHeight * 0.22, "#1b1c18", "#a9a99f", 1);
  box(sleeveX - 10, bodyY + bodyHeight * 0.46, 12, 3, strand.color, null, 1);
  box(thimbleX, bodyY, thimbleWidth, bodyHeight, metal, "#52564e", 4);
  box(thimbleX + thimbleWidth + 2, bodyY + 3, ratchetWidth, bodyHeight - 6, "#696d63", "#a5a79d", 2);
  for (let i = 0; i < 11; i += 1) {
    const markX = sleeveX + 10 + i * Math.max(5, sleeveWidth / 13);
    const length = i % 5 === 0 ? 8 : 5;
    line(markX, bodyY + 8, markX, bodyY + 8 + length, "#30312c", 1);
    line(markX, bodyY + bodyHeight - 8, markX, bodyY + bodyHeight - 8 - length, "#30312c", 1);
  }
  const rotation = (state.reading * 68) % 360;
  context.save();
  context.translate(thimbleX + 9, bodyY + bodyHeight / 2);
  context.rotate((rotation * Math.PI) / 180);
  circle(0, 0, 2.2, "#292a24");
  line(0, -bodyHeight / 2 + 2, 0, -bodyHeight / 2 + 7, "#34352e", 1);
  context.restore();
  text(String(Math.round((state.reading * 100) % 50)), thimbleX + thimbleWidth - 5, bodyY + bodyHeight * 0.65, 7, "#30312b", { font: "mono", align: "right" });

  const readingY = y + (tiny ? 73 : small ? 111 : 132);
  text("YOUR READING", x + 15, readingY, 7, "#929082", { font: "mono", letterSpacing: 0.8 });
  text(state.reading.toFixed(2), x + width - 35, readingY + 4, tiny ? 15 : small ? 17 : 20, "#dfca8b", { font: "mono", align: "right" });
  text("mm", x + width - 27, readingY + 3, 8, "#a7a08a", { font: "mono" });

  const controlsY = y + (tiny ? 84 : small ? 127 : 151);
  const controlH = tiny ? 22 : small ? 28 : 32;
  const gap = 6;
  const buttonWidth = Math.max(48, Math.min(small ? 66 : 78, (width - 100) / 4));
  const centerX = x + width / 2;
  const centers = [
    x + 17 + buttonWidth / 2,
    x + 23 + buttonWidth * 1.5,
    x + width - 23 - buttonWidth * 1.5,
    x + width - 17 - buttonWidth / 2,
  ];
  const controls = [
    ["fine-down", "−", "− 0.01"],
    ["coarse-down", "−", "− 0.10"],
    ["coarse-up", "+", "+ 0.10"],
    ["fine-up", "+", "+ 0.01"],
  ];
  controls.forEach(([id, label, detail], index) => {
    const bx = centers[index] - buttonWidth / 2;
    const by = controlsY;
    addHit(id, bx, by, buttonWidth, controlH);
    drawButton(label, detail, bx, by, buttonWidth, controlH, id);
  });
  if (!small && !tiny) text("TURN THE THIMBLE", centerX, controlsY + controlH / 2 + 3, 7, "#79786b", { font: "mono", align: "center", letterSpacing: 0.6 });

  const actionY = y + height - (tiny ? 30 : small ? 38 : 45);
  const actionH = tiny ? 20 : small ? 27 : 31;
  const actionLabel = state.locked && state.round === strands.length - 1
    ? "WEAVE AGAIN"
    : state.locked ? "NEXT STRAND" : "CHECK THE THREAD";
  addHit("check", x + 14, actionY, width - 28, actionH);
  drawButton(actionLabel, null, x + 14, actionY, width - 28, actionH, "check", true);
  const feedbackY = y + height - (tiny ? 4 : small ? 8 : 10);
  const feedbackColor = state.feedbackType === "success" ? palette.green : state.feedbackType === "miss" ? palette.orange : "#979285";
  text(state.feedback, x + width / 2, feedbackY, tiny ? 7 : small ? 7 : 8, feedbackColor, { align: "center" });
}

function drawSidebar(x, y, width, height) {
  const innerX = x + 19;
  const innerWidth = width - 38;
  const strand = currentStrand();
  text("TODAY'S COMMISSION", innerX, y + 22, 7, "#c3b187", { font: "mono", letterSpacing: 1 });
  circle(x + width - 34, y + 17, 12, "#2c2b23", "#776847");
  star(x + width - 34, y + 17, 5, 2, 6, palette.gold);

  text("The Celestial", innerX, y + 57, 22, "#eee5d5", { font: "serif", weight: 500 });
  text("Tapestry", innerX, y + 82, 22, "#eee5d5", { font: "serif", weight: 500 });
  text("The night sky has come undone.", innerX, y + 105, 9, "#9d998e");
  text("Weave its constellations back into being.", innerX, y + 119, 8, "#9d998e");
  line(innerX, y + 139, innerX + innerWidth, y + 139, "#3d3d34");
  star(x + width / 2, y + 139, 4, 2, 4, "#b8a374");

  const targetY = y + 153;
  const targetH = 110;
  box(innerX, targetY, innerWidth, targetH, "#292922", "#49463a", 3);
  text("THREAD THICKNESS NEEDED", innerX + 12, targetY + 19, 7, "#b3a47e", { font: "mono", letterSpacing: 0.6 });
  text(strand.target.toFixed(2), innerX + 12, targetY + 55, 31, "#e6d39c", { font: "mono" });
  text("mm", innerX + 89, targetY + 54, 9, "#a7a08a", { font: "mono" });
  line(innerX + 11, targetY + 68, innerX + innerWidth - 11, targetY + 68, "#414035");
  star(innerX + 15, targetY + 88, 4, 2, 4, palette.gold);
  text("within ± 0.02 mm to weave true", innerX + 25, targetY + 91, 7, "#bcb39d");

  circle(innerX + 10, targetY + targetH + 20, 7, strand.color, "#ffffff44");
  text("SEEKING", innerX + 24, targetY + targetH + 17, 6, "#858174", { font: "mono", letterSpacing: 0.7 });
  text(strand.name, innerX + 24, targetY + targetH + 32, 11, palette.paper, { font: "serif", weight: 500 });
  line(innerX, targetY + targetH + 45, innerX + innerWidth, targetY + targetH + 45, "#393a32");

  const statsY = targetY + targetH + 65;
  text("STARS GATHERED", innerX, statsY, 7, "#888477", { font: "mono", letterSpacing: 0.5 });
  text(String(state.score).padStart(3, "0"), innerX, statsY + 23, 16, "#d8c68f", { font: "mono" });
  text("/ 600", innerX + 45, statsY + 22, 8, "#837e70", { font: "mono" });
  star(x + width - 67, statsY + 14, 5, 2, 4, palette.gold);
  text(String(state.streak), x + width - 54, statsY + 18, 14, "#d5bb78", { font: "mono" });
  text("STREAK", x + width - 55, statsY + 31, 6, "#858174", { font: "mono", letterSpacing: 0.5 });

  const progressY = statsY + 46;
  box(innerX, progressY, innerWidth, 3, "#3a3b32", null, 2);
  const progress = innerWidth * (completedCount() / strands.length);
  if (progress > 0) box(innerX, progressY, progress, 3, "#c3ad72", null, 2);
  text("YOUR TAPESTRY", innerX, progressY + 15, 6, "#888477", { font: "mono", letterSpacing: 0.5 });
  text(`${completedCount()} OF ${strands.length} STRANDS`, innerX + innerWidth, progressY + 15, 6, "#888477", { font: "mono", align: "right" });

  const hintY = Math.min(progressY + 27, y + height - 52);
  if (height - hintY > 26) {
    box(innerX, hintY, innerWidth, Math.min(43, y + height - hintY - 5), "#252620", "#3b3b32", 2);
    star(innerX + 12, hintY + 15, 5, 2, 4, palette.gold);
    text("A note from the old weaver", innerX + 23, hintY + 16, 8, "#c9bea5", { font: "serif", weight: 500 });
    text("Fine turns are for the final little nudge.", innerX + 23, hintY + 30, 7, "#938f82");
  }
}

function drawCompactSidebar(x, y, width, height) {
  const innerX = x + 15;
  const innerW = width - 30;
  const strand = currentStrand();
  text("TODAY'S COMMISSION", innerX, y + 20, 7, "#c3b187", { font: "mono", letterSpacing: 0.7 });
  text("Celestial Tapestry", innerX, y + 40, 15, "#eee5d5", { font: "serif", weight: 500 });
  box(innerX, y + 50, innerW, 70, "#292922", "#49463a", 3);
  text("THREAD NEEDED", innerX + 10, y + 66, 6, "#b3a47e", { font: "mono", letterSpacing: 0.5 });
  text(strand.target.toFixed(2), innerX + 10, y + 94, 24, "#e6d39c", { font: "mono" });
  text("mm ± 0.02", innerX + 77, y + 93, 7, "#bcb39d", { font: "mono" });
  circle(innerX + 10, y + 108, 4, strand.color, "#ffffff44");
  text(strand.name, innerX + 20, y + 111, 8, palette.paper, { font: "serif", weight: 500 });
  text("STARS", innerX, y + 144, 6, "#888477", { font: "mono", letterSpacing: 0.6 });
  text(String(state.score).padStart(3, "0"), innerX, y + 163, 13, "#d8c68f", { font: "mono" });
  star(innerX + 72, y + 155, 4, 2, 4, palette.gold);
  text(String(state.streak), innerX + 82, y + 159, 10, "#d5bb78", { font: "mono" });
  const progressY = Math.max(y + 180, y + height - 33);
  box(innerX, progressY, innerW, 3, "#3a3b32", null, 2);
  if (completedCount() > 0) box(innerX, progressY, innerW * completedCount() / strands.length, 3, "#c3ad72", null, 2);
  text(`${completedCount()} / ${strands.length} STRANDS WOVEN`, innerX, progressY + 13, 6, "#888477", { font: "mono" });
}

function drawMobileOrder(x, y, width, height, compact) {
  const strand = currentStrand();
  box(x, y, width, height, "#22231e", "#414137", 4);
  if (compact) {
    text("ORDER", x + 11, y + 14, 6, "#c3b187", { font: "mono", letterSpacing: 0.8 });
    text("Celestial Tapestry", x + 11, y + 29, 10, "#eee5d5", { font: "serif", weight: 500 });
    text(`${strand.target.toFixed(2)} mm  ·  ± 0.02`, x + 11, y + 47, 8, "#e6d39c", { font: "mono" });
    text(`✦ ${state.score} STARS`, x + width - 12, y + 47, 7, "#d8c68f", { font: "mono", align: "right" });
    return;
  }
  text("TODAY'S COMMISSION", x + 12, y + 17, 7, "#c3b187", { font: "mono", letterSpacing: 0.8 });
  text("THE CELESTIAL TAPESTRY", x + 12, y + 34, 11, "#eee5d5", { font: "serif", weight: 500 });
  line(x + 12, y + 44, x + width - 12, y + 44, "#3d3d34");

  text("NEED", x + 13, y + 60, 6, "#b3a47e", { font: "mono", letterSpacing: 0.7 });
  text(strand.target.toFixed(2), x + 13, y + 83, 21, "#e6d39c", { font: "mono" });
  text("mm ± 0.02", x + 88, y + 82, 7, "#bcb39d", { font: "mono" });
  circle(x + width * 0.54, y + 68, 6, strand.color, "#ffffff44");
  text(strand.name, x + width * 0.54 + 11, y + 72, 8, palette.paper, { font: "serif", weight: 500 });

  text("STARS", x + width - 97, y + 59, 6, "#888477", { font: "mono", letterSpacing: 0.5 });
  text(String(state.score).padStart(3, "0"), x + width - 97, y + 79, 13, "#d8c68f", { font: "mono" });
  star(x + width - 38, y + 69, 4, 2, 4, palette.gold);
  text(String(state.streak), x + width - 28, y + 73, 10, "#d5bb78", { font: "mono" });

  const progressX = x + 12;
  const progressY = y + height - 20;
  const progressWidth = width - 24;
  box(progressX, progressY, progressWidth, 3, "#3a3b32", null, 2);
  if (completedCount() > 0) box(progressX, progressY, progressWidth * completedCount() / strands.length, 3, "#c3ad72", null, 2);
  const noteY = Math.max(y + 101, y + height * 0.58);
  if (noteY < progressY - 19) {
    star(x + 19, noteY, 5, 2, 4, palette.gold);
    text("THE NIGHT SKY HAS COME UNDONE.", x + 31, noteY + 2, 7, "#bdb49d", { font: "mono", letterSpacing: 0.25 });
    text("Weave its constellations back into being.", x + 31, noteY + 15, 7, "#898577");
  }
  text("TAPESTRY", progressX, progressY + 12, 6, "#888477", { font: "mono" });
  text(`${completedCount()} / ${strands.length} STRANDS`, progressX + progressWidth, progressY + 12, 6, "#888477", { font: "mono", align: "right" });
}

function draw() {
  const { width, height, pixelRatio } = state;
  if (!width || !height) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawBackground(width, height);
  const mobile = width < 800;
  const compact = height < 600;
  drawHeader(width, mobile);
  drawTitle(width, mobile, compact);
  state.hits = [];

  const panelX = mobile ? 12 : Math.max(28, (width - Math.min(1120, width - 56)) / 2);
  const panelY = compact ? (mobile ? 112 : 118) : mobile ? 134 : 158;
  const panelWidth = mobile ? width - 24 : Math.min(1120, width - 56);
  const panelHeight = mobile
    ? compact ? Math.max(230, height - panelY - 12) : Math.min(620, height - panelY - 18)
    : compact ? Math.max(180, height - panelY - 12) : Math.min(620, height - panelY - 56);
  box(panelX, panelY, panelWidth, panelHeight, "#1e1f1b", "#49483d", 5);

  const topBarHeight = compact ? 31 : mobile ? 34 : 44;
  const divider = mobile ? 0 : Math.round(panelWidth * 0.715);
  line(panelX, panelY + topBarHeight, panelX + panelWidth, panelY + topBarHeight, "#393a32");
  const orderName = state.locked && state.round === strands.length - 1
    ? "COMMISSION COMPLETE · THE STARWEAVER"
    : `ORDER ${roman[state.round]} · THE STARWEAVER`;
  star(panelX + (mobile ? 18 : 22), panelY + topBarHeight / 2, 5, 2, 4, palette.gold);
  text(orderName, panelX + (mobile ? 31 : 36), panelY + topBarHeight / 2 + 3, mobile ? 7 : 8, "#b7ad98", { font: "mono", letterSpacing: 0.55 });
  text(`STRAND ${String(Math.min(state.round + 1, strands.length)).padStart(2, "0")}  /  ${String(strands.length).padStart(2, "0")}`, panelX + panelWidth - (mobile ? 12 : 18), panelY + topBarHeight / 2 + 3, mobile ? 7 : 8, "#b7ad98", { font: "mono", align: "right", letterSpacing: 0.4 });

  if (mobile) {
    const inset = 10;
    const innerX = panelX + inset;
    const innerW = panelWidth - inset * 2;
    const sceneY = panelY + topBarHeight + (compact ? 6 : 9);
    const sceneH = compact ? Math.min(70, Math.max(56, panelHeight * 0.2)) : Math.min(128, Math.max(105, panelHeight * 0.2));
    drawLoom(innerX, sceneY, innerW, sceneH, true);
    const instrumentY = sceneY + sceneH + (compact ? 6 : 9);
    const instrumentH = compact ? Math.min(152, Math.max(135, panelHeight * 0.45)) : Math.min(224, Math.max(207, panelHeight * 0.34));
    drawInstrument(innerX, instrumentY, innerW, instrumentH, true, compact);
    const orderY = instrumentY + instrumentH + (compact ? 6 : 9);
    const orderH = Math.max(compact ? 48 : 111, panelY + panelHeight - orderY - (compact ? 7 : 10));
    drawMobileOrder(innerX, orderY, innerW, orderH, compact);
  } else {
    const leftWidth = divider;
    const sceneX = panelX + 17;
    const sceneY = panelY + topBarHeight + (compact ? 8 : 14);
    const sceneW = leftWidth - 34;
    const sceneH = compact ? 72 : Math.min(218, Math.max(174, panelHeight * 0.34));
    drawLoom(sceneX, sceneY, sceneW, sceneH, false);
    const instrumentY = sceneY + sceneH + (compact ? 6 : 12);
    const instrumentH = panelY + panelHeight - instrumentY - (compact ? 8 : 12);
    drawInstrument(sceneX, instrumentY, sceneW, instrumentH, false, compact);
    if (compact) drawCompactSidebar(panelX + divider, panelY + topBarHeight + 1, panelWidth - divider, panelHeight - topBarHeight - 2);
    else drawSidebar(panelX + divider, panelY + topBarHeight + 1, panelWidth - divider, panelHeight - topBarHeight - 2);
  }

  if (!compact) text("✦  TAKE YOUR TIME. THE THREAD KNOWS THE WAY.  ✦", width / 2, height - (mobile ? 6 : 18), 7, "#777366", { font: "mono", align: "center", letterSpacing: 0.75 });
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  state.width = rect.width;
  state.height = rect.height;
  state.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(state.width * state.pixelRatio);
  canvas.height = Math.round(state.height * state.pixelRatio);
  draw();
}

function runAction(id) {
  if (id === "fine-down") adjust(-0.01);
  if (id === "fine-up") adjust(0.01);
  if (id === "coarse-down") adjust(-0.1);
  if (id === "coarse-up") adjust(0.1);
  if (id === "check") checkReading();
}

canvas.addEventListener("pointerdown", (event) => {
  const bounds = canvas.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  canvas.focus();
  const hit = state.hits.find((item) => x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height);
  if (hit) runAction(hit.id);
});

canvas.addEventListener("pointermove", (event) => {
  const bounds = canvas.getBoundingClientRect();
  state.pointer.x = event.clientX - bounds.left;
  state.pointer.y = event.clientY - bounds.top;
  canvas.style.cursor = state.hits.some((item) =>
    state.pointer.x >= item.x && state.pointer.x <= item.x + item.width &&
    state.pointer.y >= item.y && state.pointer.y <= item.y + item.height
  ) ? "pointer" : "default";
  draw();
});

canvas.addEventListener("pointerleave", () => {
  state.pointer.x = -1;
  state.pointer.y = -1;
  canvas.style.cursor = "default";
  draw();
});

canvas.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    event.preventDefault();
    adjust(event.shiftKey ? 0.1 : 0.01);
  } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    event.preventDefault();
    adjust(event.shiftKey ? -0.1 : -0.01);
  } else if (event.key === "Home") {
    event.preventDefault();
    updateReading(0);
  } else if (event.key === "End") {
    event.preventDefault();
    updateReading(5);
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    checkReading();
  }
});

window.addEventListener("resize", resize);
resize();
announce(`Order I. ${currentStrand().name} needs ${currentStrand().target.toFixed(2)} millimeters.`);
