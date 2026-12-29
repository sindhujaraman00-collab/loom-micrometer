import "./style.css";

const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");
const announcement = document.querySelector("#announcement");
const strands = [
  { name: "Moonlit silver", color: "#b9d1c9", target: 2.37, rune: "✦" },
  { name: "Dragonfire silk", color: "#e98662", target: 1.84, rune: "☼" },
];
const levelTwoTargets = [1.84, 3.28];
const tolerance = 0.02;
const moveBudget = 40;
const marbleDestination = 0.90;
const marbleObstaclePositions = [0.70, 0.78, 0.94];
const warpThreadStrikeLimit = 3;
const movingWarpThreads = [
  { center: 0.67, amplitude: 0.05, speed: 1.9, phase: 4.55, color: "#e98662" },
  { center: 0.90, amplitude: 0.06, speed: 1.35, phase: 0.45, color: "#ad91cf" },
];
const state = {
  screen: "title",
  width: 0,
  height: 0,
  pixelRatio: 1,
  round: 0,
  calibrationStep: 0,
  reading: 0,
  movesLeft: moveBudget,
  movesUsed: 0,
  score: 0,
  roundScoreStart: 0,
  levelTwoRewardedTargets: [false, false],
  streak: 0,
  locked: false,
  failed: false,
  failedByWarp: false,
  awaitingLaunch: false,
  warpThreadHits: 0,
  bridgeArrived: false,
  victory: false,
  exactRewarded: false,
  marbles: [
    { position: 0.11, velocity: 0.25, rotation: 0 },
    { position: 0.19, velocity: -0.12, rotation: 1.5 },
    { position: 0.84, velocity: 0.10, rotation: 3 },
  ],
  marbleRadiusRatio: 0,
  obstacleHalfWidthRatio: 0,
  warpThreadTime: 0,
  warpThreadHalfWidthRatio: 0,
  lastWarpCollisionTime: -Infinity,
  feedback: "Adjust the bridge gap to the required measurement.",
  feedbackType: "quiet",
  dialAnimation: {
    coarse: { offset: 0, startedAt: 0 },
    fine: { offset: 0, startedAt: 0 },
  },
  hits: [],
  pointer: { x: -1, y: -1 },
};

if (!context) throw new Error("This browser does not support the 2D canvas game.");

let marbleAnimationFrame = 0;
let marbleLastFrameTime = 0;
let dialAnimationFrame = 0;
let audioContext;
let audioResumePromise = null;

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

function unlockAudio() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return Promise.resolve(false);
  if (!audioContext) {
    try {
      audioContext = new AudioContextConstructor();
    } catch (error) {
      console.warn("Sound effects could not be initialized.", error);
      return Promise.resolve(false);
    }
  }
  if (audioContext.state === "running") return Promise.resolve(true);
  if (!audioResumePromise) {
    audioResumePromise = audioContext.resume()
      .then(() => audioContext.state === "running")
      .catch((error) => {
        console.warn("Sound effects could not be enabled.", error);
        return false;
      })
      .finally(() => {
        audioResumePromise = null;
      });
  }
  return audioResumePromise;
}

function playTone(frequency, startTime, duration, waveform, volume, endFrequency = frequency) {
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(volume, startTime + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(envelope);
  envelope.connect(audioContext.destination);
  oscillator.addEventListener("ended", () => {
    oscillator.disconnect();
    envelope.disconnect();
  }, { once: true });
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.01);
}

function playSound(effect) {
  if (!audioContext) return;
  if (audioContext.state !== "running") {
    void unlockAudio().then((ready) => {
      if (ready) playSound(effect);
    });
    return;
  }

  const now = audioContext.currentTime + 0.005;
  const notes = {
    "dial-fine": [[680, 0, 0.04, "triangle", 0.025, 510]],
    "dial-coarse": [[340, 0, 0.06, "square", 0.018, 250]],
    calibrate: [[523, 0, 0.1, "sine", 0.035], [784, 0.09, 0.14, "sine", 0.03]],
    reward: [[880, 0, 0.08, "triangle", 0.035], [1175, 0.07, 0.11, "triangle", 0.03]],
    "thread-hit": [[180, 0, 0.12, "sawtooth", 0.04, 75]],
    miss: [[240, 0, 0.09, "triangle", 0.025, 150]],
    victory: [[523, 0, 0.16, "sine", 0.035], [659, 0.12, 0.16, "sine", 0.035], [784, 0.24, 0.2, "sine", 0.04], [1047, 0.39, 0.3, "sine", 0.035]],
    defeat: [[392, 0, 0.16, "triangle", 0.035, 330], [294, 0.13, 0.18, "triangle", 0.035, 247], [196, 0.29, 0.26, "triangle", 0.035, 147]],
  }[effect];
  if (!notes) return;
  notes.forEach(([frequency, offset, duration, waveform, volume, endFrequency]) =>
    playTone(frequency, now + offset, duration, waveform, volume, endFrequency)
  );
}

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

function currentCalibrationTarget() {
  return state.round === 1 ? levelTwoTargets[state.calibrationStep] : currentStrand().target;
}

function isTwoStepCalibrationLevel() {
  return state.round === 1;
}

function measurementParts() {
  const coarse = Math.floor((state.reading + 0.000001) * 10) / 10;
  const fine = Math.round((state.reading - coarse) * 100) / 100;
  return { coarse, fine, total: state.reading };
}

function isExactMeasurement(reading, target) {
  return Math.round(reading * 100) === Math.round(target * 100);
}

function isBridgeCalibrated() {
  return state.screen === "game" &&
    state.locked &&
    Math.abs(state.reading - currentCalibrationTarget()) <= tolerance;
}

function isMarbleRunActive() {
  return isBridgeCalibrated() && !state.awaitingLaunch && !state.bridgeArrived && !state.victory && !state.failed;
}

function completedCount() {
  return Math.min(state.round + (state.bridgeArrived ? 1 : 0), strands.length);
}

function dialTurn(reading, scale) {
  return (Math.round(reading * scale) % 10) * 36;
}

function dialAngleDifference(previous, next) {
  return ((next - previous + 540) % 360) - 180;
}

function dialOffset(animation, timestamp) {
  const progress = Math.max(0, Math.min(1, (timestamp - animation.startedAt) / 140));
  const remaining = 1 - progress;
  return animation.offset * remaining * remaining * remaining;
}

function animateDialFrame(timestamp) {
  const coarseActive = timestamp - state.dialAnimation.coarse.startedAt < 140;
  const fineActive = timestamp - state.dialAnimation.fine.startedAt < 140;
  draw();
  if (coarseActive || fineActive) {
    dialAnimationFrame = requestAnimationFrame(animateDialFrame);
    return;
  }
  state.dialAnimation.coarse.offset = 0;
  state.dialAnimation.fine.offset = 0;
  dialAnimationFrame = 0;
}

function animateDialTurn(previousReading, nextReading) {
  const now = performance.now();
  [
    ["coarse", 10],
    ["fine", 100],
  ].forEach(([dial, scale]) => {
    const difference = dialAngleDifference(dialTurn(previousReading, scale), dialTurn(nextReading, scale));
    if (!difference) return;
    const animation = state.dialAnimation[dial];
    const previousOffset = animation.startedAt
      ? dialOffset(animation, now)
      : 0;
    animation.offset = previousOffset - difference;
    animation.startedAt = now;
  });
  if (!dialAnimationFrame) dialAnimationFrame = requestAnimationFrame(animateDialFrame);
}

function updateReading(value) {
  const previousReading = state.reading;
  state.reading = Math.max(0, Math.min(5, Math.round(value * 100) / 100));
  if (state.reading !== previousReading) animateDialTurn(previousReading, state.reading);
  draw();
}

function announce(message) {
  announcement.textContent = "";
  requestAnimationFrame(() => { announcement.textContent = message; });
}

function resetMarbles() {
  state.warpThreadTime = 0;
  state.lastWarpCollisionTime = -Infinity;
  state.warpThreadHits = 0;
  state.marbles = state.round === 0
    ? [
      { position: 0.11, velocity: 0.25, rotation: 0, obstacleHitMask: 0, warpThreadHitMask: 0 },
      { position: 0.19, velocity: -0.12, rotation: 1.5, obstacleHitMask: 0, warpThreadHitMask: 0 },
      { position: 0.84, velocity: 0.10, rotation: 3, obstacleHitMask: 0, warpThreadHitMask: 0 },
      ]
    : [
      { position: 0.11, velocity: 0.22, rotation: 0, obstacleHitMask: 0, warpThreadHitMask: 0 },
      { position: 0.19, velocity: 0.18, rotation: 1.5, obstacleHitMask: 0, warpThreadHitMask: 0 },
      { position: 0.27, velocity: 0.14, rotation: 3, obstacleHitMask: 0, warpThreadHitMask: 0 },
      ];
}

function advanceMarbles(elapsedSeconds) {
  const radius = state.marbleRadiusRatio;
  if (!radius) return;
  const obstacleReach = radius + state.obstacleHalfWidthRatio;
  const previousWarpThreadTime = state.warpThreadTime;
  if (state.round > 0) state.warpThreadTime += elapsedSeconds;

  for (const marble of state.marbles) {
    const previousPosition = marble.position;
    marble.position += marble.velocity * elapsedSeconds;

    if (marble.velocity > 0 && previousPosition < marbleDestination && marble.position >= marbleDestination) {
      marble.position = marbleDestination;
      state.bridgeArrived = true;
      if (state.round === strands.length - 1) {
        state.victory = true;
        state.feedback = `VICTORY! The final marble reached the destination. ${state.score} stars gathered.`;
      } else {
        state.feedback = `Bridge ${state.round + 1} complete! The marble reached its destination.`;
      }
      state.feedbackType = "success";
      announce(state.feedback);
      if (state.victory) playSound("victory");
      return;
    }

    if (marble.position < radius) {
      marble.position = radius;
      marble.velocity = Math.abs(marble.velocity);
    } else if (marble.position > 1 - radius) {
      marble.position = 1 - radius;
      marble.velocity = -Math.abs(marble.velocity);
    }

    if (state.round > 0) {
      for (let index = 0; index < marbleObstaclePositions.length; index += 1) {
        const hitMask = 1 << index;
        if (marble.obstacleHitMask & hitMask) continue;
        const obstacle = marbleObstaclePositions[index];
        const nearEdge = obstacle - obstacleReach;
        const farEdge = obstacle + obstacleReach;
        if (marble.velocity > 0 && previousPosition <= nearEdge && marble.position >= nearEdge) {
          marble.position = nearEdge;
          marble.velocity = -Math.abs(marble.velocity);
          marble.obstacleHitMask |= hitMask;
          break;
        }
        if (marble.velocity < 0 && previousPosition >= farEdge && marble.position <= farEdge) {
          marble.position = farEdge;
          marble.velocity = Math.abs(marble.velocity);
          marble.obstacleHitMask |= hitMask;
          break;
        }
        if (marble.position > nearEdge && marble.position < farEdge) {
          marble.position = marble.velocity > 0 ? nearEdge : farEdge;
          marble.velocity *= -1;
          marble.obstacleHitMask |= hitMask;
          break;
        }
      }

      for (let index = 0; index < movingWarpThreads.length; index += 1) {
        const hitMask = 1 << index;
        if (marble.warpThreadHitMask & hitMask) continue;
        const thread = movingWarpThreads[index];
        const previousThreadPosition = movingWarpThreadPosition(thread, previousWarpThreadTime);
        const threadPosition = movingWarpThreadPosition(thread, state.warpThreadTime);
        const relativeStart = previousPosition - previousThreadPosition;
        const relativeEnd = marble.position - threadPosition;
        const threadReach = radius + state.warpThreadHalfWidthRatio;
        if (Math.min(relativeStart, relativeEnd) <= threadReach &&
          Math.max(relativeStart, relativeEnd) >= -threadReach) {
          const direction = marble.velocity >= 0 ? 1 : -1;
          marble.position = Math.max(radius, Math.min(1 - radius, marble.position - direction * Math.max(threadReach * 2, 0.05)));
          marble.velocity = -direction * Math.max(Math.abs(marble.velocity), 0.15);
          marble.warpThreadHitMask |= hitMask;
          state.warpThreadHits += 1;
          playSound("thread-hit");
          if (state.warpThreadHits >= warpThreadStrikeLimit) {
            state.failed = true;
            state.failedByWarp = true;
            state.streak = 0;
            state.feedback = "DEFEAT! Three tangled warp-thread strikes stopped the finale.";
            state.feedbackType = "miss";
            state.lastWarpCollisionTime = state.warpThreadTime;
            announce(state.feedback);
            playSound("defeat");
            return;
          }
          state.feedback = `Warp-thread strike ${state.warpThreadHits}/${warpThreadStrikeLimit}; marble knocked backward.`;
          state.feedbackType = "warning";
          if (state.warpThreadTime - state.lastWarpCollisionTime > 1) {
            state.lastWarpCollisionTime = state.warpThreadTime;
            announce(state.feedback);
          }
          break;
        }
      }
    }

    marble.rotation += (marble.velocity * elapsedSeconds) / radius;
  }

  for (let first = 0; first < state.marbles.length; first += 1) {
    for (let second = first + 1; second < state.marbles.length; second += 1) {
      const firstMarble = state.marbles[first];
      const secondMarble = state.marbles[second];
      const left = firstMarble.position <= secondMarble.position ? firstMarble : secondMarble;
      const right = left === firstMarble ? secondMarble : firstMarble;
      const distance = right.position - left.position;
      const minimumDistance = radius * 2;
      if (distance < minimumDistance) {
        const overlap = minimumDistance - distance;
        left.position -= overlap / 2;
        right.position += overlap / 2;
        if (left.velocity > right.velocity) {
          const velocity = left.velocity;
          left.velocity = right.velocity;
          right.velocity = velocity;
        }
      }
    }
  }
}

function animateCalibratedBridge(timestamp) {
  if (state.screen !== "game" || (!isMarbleRunActive() && !state.awaitingLaunch)) {
    marbleAnimationFrame = 0;
    marbleLastFrameTime = 0;
    return;
  }
  if (timestamp - marbleLastFrameTime >= 1000 / 30) {
    const elapsed = marbleLastFrameTime ? timestamp - marbleLastFrameTime : 1000 / 30;
    const elapsedSeconds = Math.min(elapsed / 1000, 0.05);
    if (state.awaitingLaunch) state.warpThreadTime += elapsedSeconds;
    else advanceMarbles(elapsedSeconds);
    marbleLastFrameTime = timestamp;
    draw();
  }
  if (state.screen === "game" && (isMarbleRunActive() || state.awaitingLaunch)) {
    marbleAnimationFrame = requestAnimationFrame(animateCalibratedBridge);
  } else {
    marbleAnimationFrame = 0;
    marbleLastFrameTime = 0;
  }
}

function startMarbleAnimation() {
  if (state.screen === "game" && (isMarbleRunActive() || state.awaitingLaunch) && !marbleAnimationFrame) {
    marbleLastFrameTime = 0;
    marbleAnimationFrame = requestAnimationFrame(animateCalibratedBridge);
  }
}

function stopGameAnimations() {
  if (marbleAnimationFrame) cancelAnimationFrame(marbleAnimationFrame);
  marbleAnimationFrame = 0;
  marbleLastFrameTime = 0;
  if (dialAnimationFrame) cancelAnimationFrame(dialAnimationFrame);
  dialAnimationFrame = 0;
  Object.values(state.dialAnimation).forEach((animation) => {
    animation.offset = 0;
    animation.startedAt = 0;
  });
}

function adjust(amount, playDialEffect = true) {
  if (state.locked || state.failed || state.movesLeft <= 0) return;
  state.movesUsed += 1;
  state.movesLeft -= 1;
  state.feedback = "Adjust the bridge gap to the required measurement.";
  state.feedbackType = "quiet";
  const previousReading = state.reading;
  updateReading(state.reading + amount);
  if (playDialEffect && state.reading !== previousReading) {
    playSound(Math.abs(amount) >= 0.05 ? "dial-coarse" : "dial-fine");
  }

  const target = currentCalibrationTarget();
  if (isExactMeasurement(state.reading, target) && !state.exactRewarded) {
    state.exactRewarded = true;
    if (isTwoStepCalibrationLevel()) state.levelTwoRewardedTargets[state.calibrationStep] = true;
    state.movesLeft += 5;
    state.feedback = "Exact match! 5 moves refunded.";
    state.feedbackType = "success";
    announce(state.feedback);
    playSound("reward");
    draw();
    return;
  }

  if (state.movesLeft <= 0) {
    if (Math.abs(state.reading - target) <= tolerance) {
      checkReading();
      return;
    }
    state.failed = true;
    state.failedByWarp = false;
    state.streak = 0;
    state.feedback = "DEFEAT! No moves remain. Retry this bridge to try again.";
    state.feedbackType = "miss";
    announce(state.feedback);
    playSound("defeat");
    draw();
    return;
  }

  const measurements = measurementParts();
  announce(`Coarse ${measurements.coarse.toFixed(2)} millimeters. Fine ${measurements.fine.toFixed(2)} millimeters. Bridge gap ${measurements.total.toFixed(2)} millimeters. Required ${target.toFixed(2)} millimeters.`);
}

function adjustToLimit(limit) {
  const initialReading = state.reading;
  const difference = Math.round(limit * 100) - Math.round(state.reading * 100);
  const direction = Math.sign(difference);
  const coarseSteps = Math.floor(Math.abs(difference) / 10);
  const fineSteps = Math.abs(difference) % 10;

  for (let step = 0; step < coarseSteps; step += 1) {
    if (state.locked || state.failed || state.movesLeft <= 0) return;
    adjust(direction * 0.1, false);
  }
  for (let step = 0; step < fineSteps; step += 1) {
    if (state.locked || state.failed || state.movesLeft <= 0) return;
    adjust(direction * 0.01, false);
  }
  if (state.reading !== initialReading) playSound("dial-coarse");
}

function resetGame() {
  stopGameAnimations();
  state.screen = "game";
  state.round = 0;
  state.calibrationStep = 0;
  state.reading = 0;
  state.movesLeft = moveBudget;
  state.movesUsed = 0;
  state.score = 0;
  state.roundScoreStart = 0;
  state.levelTwoRewardedTargets = [false, false];
  state.streak = 0;
  state.locked = false;
  state.failed = false;
  state.failedByWarp = false;
  state.awaitingLaunch = false;
  state.bridgeArrived = false;
  state.victory = false;
  state.exactRewarded = false;
  resetMarbles();
  state.feedback = "Adjust the bridge gap to the required measurement.";
  state.feedbackType = "quiet";
  announce("New calibration. Set the bridge gap to " + currentCalibrationTarget().toFixed(2) + " millimeters.");
  draw();
}

function retryBridge() {
  stopGameAnimations();
  const retryingFinale = isTwoStepCalibrationLevel();
  state.reading = 0;
  state.movesLeft = moveBudget;
  state.movesUsed = 0;
  state.failed = false;
  state.failedByWarp = false;
  state.awaitingLaunch = false;
  state.bridgeArrived = false;
  state.victory = false;
  state.locked = false;
  state.score = state.roundScoreStart;
  state.streak = 0;
  if (retryingFinale) {
    state.calibrationStep = 0;
    state.exactRewarded = state.levelTwoRewardedTargets[0];
  }
  resetMarbles();
  state.feedback = "Adjust the bridge gap to the required measurement.";
  state.feedbackType = "quiet";
  announce(retryingFinale
    ? `Finale retry. ${moveBudget} shared moves available. Start with ${currentCalibrationTarget().toFixed(2)} millimeters.`
    : `Bridge retry. ${moveBudget} moves available. Required gap ${currentCalibrationTarget().toFixed(2)} millimeters.`);
  draw();
}

function checkReading() {
  if (state.failed) {
    retryBridge();
    return;
  }
  if (state.victory) {
    resetGame();
    return;
  }
  if (state.awaitingLaunch) {
    state.awaitingLaunch = false;
    state.feedback = "Marbles released! Watch them weave through the moving warp.";
    state.feedbackType = "success";
    announce(state.feedback);
    draw();
    startMarbleAnimation();
    return;
  }
  if (state.locked) {
    if (!state.bridgeArrived) return;
    if (state.round >= strands.length - 1) resetGame();
    else {
      stopGameAnimations();
      state.round += 1;
      state.roundScoreStart = state.score;
      state.calibrationStep = 0;
      state.reading = 0;
      state.movesLeft = moveBudget;
      state.movesUsed = 0;
      state.locked = false;
      state.failed = false;
      state.failedByWarp = false;
      state.awaitingLaunch = false;
      state.bridgeArrived = false;
      state.victory = false;
      state.exactRewarded = false;
      resetMarbles();
      state.feedback = "Adjust the bridge gap to the required measurement.";
      state.feedbackType = "quiet";
      announce("Next bridge calibration: " + currentCalibrationTarget().toFixed(2) + " millimeters.");
      draw();
    }
    return;
  }

  const strand = currentStrand();
  const target = currentCalibrationTarget();
  const difference = Math.abs(state.reading - target);
  if (difference <= tolerance) {
    playSound("calibrate");
    const earned = difference < 0.005 ? 100 : difference < 0.015 ? 80 : 60;
    state.streak += 1;
    state.score += earned + Math.min((state.streak - 1) * 10, 40);
    if (isTwoStepCalibrationLevel() && state.calibrationStep === 0) {
      state.calibrationStep = 1;
      state.exactRewarded = state.levelTwoRewardedTargets[1];
      state.feedback = `First gap calibrated. Adjust from ${state.reading.toFixed(2)} mm to ${levelTwoTargets[1].toFixed(2)} mm; ${state.movesLeft} shared moves remain.`;
      state.feedbackType = state.movesLeft > 0 ? "success" : "miss";
      if (state.movesLeft <= 0) {
        state.failed = true;
        state.failedByWarp = false;
        state.streak = 0;
        state.feedback = "DEFEAT! No moves remain for the second gap. Retry the finale from gap one.";
        playSound("defeat");
      }
      announce(state.feedback);
      draw();
      return;
    }

    state.locked = true;
    state.bridgeArrived = false;
    state.victory = false;
    resetMarbles();
    state.awaitingLaunch = isTwoStepCalibrationLevel();
    if (state.round === strands.length - 1) {
      state.feedback = state.awaitingLaunch
        ? "Finale set! Watch the moving warp; press Enter when the gap is clear."
        : `Bridge calibration complete! You gathered ${state.score} stars. The loft is aglow.`;
      state.feedbackType = "success";
    } else {
      state.feedback = difference < 0.005
        ? `Perfect bridge alignment! ${earned} stars gathered.`
        : `Bridge calibrated! ${earned} stars gathered.`;
      state.feedbackType = "success";
    }
  } else {
    state.streak = 0;
    playSound("miss");
    state.feedback = state.reading < target
      ? "Bridge gap is too narrow. Widen it to match the required measurement."
      : "Bridge gap is too wide. Narrow it to match the required measurement.";
    state.feedbackType = "miss";
  }
  announce(state.feedback);
  draw();
  if (state.locked) startMarbleAnimation();
}

function addHit(id, x, y, width, height) {
  state.hits.push({ id, x, y, width, height });
}

function pointerOverHit(id) {
  return state.hits.some((hit) =>
    hit.id === id &&
    state.pointer.x >= hit.x && state.pointer.x <= hit.x + hit.width &&
    state.pointer.y >= hit.y && state.pointer.y <= hit.y + hit.height
  );
}

function drawButton(label, detail, x, y, width, height, id, emphasis = false, disabled = false) {
  const hit = state.hits.find((item) => item.id === id);
  const hovered = hit && state.pointer.x >= x && state.pointer.x <= x + width && state.pointer.y >= y && state.pointer.y <= y + height;
  const fill = disabled ? "#252620" : emphasis
    ? (hovered ? "#8c754b" : "#72603e")
    : (hovered ? "#34342b" : "#292a24");
  box(x, y, width, height, fill, disabled ? "#39392f" : emphasis ? "#a9915d" : "#4a4a40", 3);
  if (detail) {
    text(label, x + width / 2, y + height / 2 - 1, 16, disabled ? "#77766b" : palette.paper, { font: "sans", weight: 500, align: "center" });
    text(detail, x + width / 2, y + height - 7, 8, disabled ? "#68675e" : "#aaa38f", { font: "mono", align: "center" });
  } else {
    text(label, x + width / 2, y + height / 2 + 3, 10, disabled ? "#77766b" : "#eee3cb", { font: "mono", align: "center", letterSpacing: 1 });
  }
}

function drawTimberBeam(x, y, width, height, vertical = false) {
  const gradient = vertical
    ? context.createLinearGradient(x, y, x + width, y)
    : context.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, "#715437");
  gradient.addColorStop(0.28, "#382b20");
  gradient.addColorStop(0.72, "#2a211b");
  gradient.addColorStop(1, "#8c6940");
  context.fillStyle = gradient;
  context.fillRect(x, y, width, height);
  context.strokeStyle = "#b08b5638";
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  if (!vertical && height > 5) {
    line(x + 6, y + height * 0.3, x + width - 6, y + height * 0.3, "#e1bd7530");
    line(x + 6, y + height * 0.74, x + width - 6, y + height * 0.74, "#17130f66");
  }
}

function drawStainedWindow(x, y, width, height) {
  context.save();
  context.beginPath();
  context.moveTo(x, y + height);
  context.lineTo(x, y + height * 0.34);
  context.quadraticCurveTo(x, y, x + width / 2, y);
  context.quadraticCurveTo(x + width, y, x + width, y + height * 0.34);
  context.lineTo(x + width, y + height);
  context.closePath();
  const glass = context.createLinearGradient(x, y, x + width, y + height);
  glass.addColorStop(0, "#526574");
  glass.addColorStop(0.45, "#615477");
  glass.addColorStop(1, "#8f754f");
  context.fillStyle = glass;
  context.globalAlpha = 0.54;
  context.fill();
  context.clip();

  context.fillStyle = "#8ab0a340";
  context.fillRect(x + width * 0.08, y + height * 0.12, width * 0.24, height * 0.76);
  context.fillStyle = "#c9a86838";
  context.fillRect(x + width * 0.67, y + height * 0.13, width * 0.25, height * 0.75);
  line(x + width / 2, y + 4, x + width / 2, y + height, "#d5b978aa", 3);
  line(x, y + height * 0.57, x + width, y + height * 0.57, "#d5b978aa", 3);
  circle(x + width * 0.69, y + height * 0.3, Math.max(6, width * 0.1), "#e8d39b");
  circle(x + width * 0.73, y + height * 0.27, Math.max(6, width * 0.1), "#575574");
  star(x + width * 0.29, y + height * 0.34, Math.max(3, width * 0.04), Math.max(1.5, width * 0.018), 4, "#f2dfaa");
  star(x + width * 0.42, y + height * 0.74, Math.max(3, width * 0.04), Math.max(1.5, width * 0.018), 4, "#d8c6f0");
  context.restore();

  context.beginPath();
  context.moveTo(x - 3, y + height);
  context.lineTo(x - 3, y + height * 0.34);
  context.quadraticCurveTo(x - 3, y - 4, x + width / 2, y - 4);
  context.quadraticCurveTo(x + width + 3, y - 4, x + width + 3, y + height * 0.34);
  context.lineTo(x + width + 3, y + height);
  context.strokeStyle = "#a07d4f";
  context.lineWidth = 5;
  context.stroke();
  line(x + width / 2, y + 3, x + width / 2, y + height, "#c2a16b", 2);
  line(x, y + height * 0.57, x + width, y + height * 0.57, "#c2a16b", 2);
}

function drawBackdropLoom(x, y, width, height) {
  const beam = Math.max(5, width * 0.065);
  drawTimberBeam(x, y, width, beam);
  drawTimberBeam(x, y + height - beam, width, beam);
  drawTimberBeam(x, y, beam, height, true);
  drawTimberBeam(x + width - beam, y, beam, height, true);

  const clothX = x + beam * 1.65;
  const clothY = y + beam * 1.7;
  const clothW = width - beam * 3.3;
  const clothH = height - beam * 3.4;
  const cloth = context.createLinearGradient(clothX, clothY, clothX + clothW, clothY + clothH);
  cloth.addColorStop(0, "#5b5941");
  cloth.addColorStop(0.5, "#4a5441");
  cloth.addColorStop(1, "#4e4656");
  context.fillStyle = cloth;
  context.globalAlpha *= 0.78;
  context.fillRect(clothX, clothY, clothW, clothH);
  for (let i = 0; i < 9; i += 1) {
    const threadX = clothX + (i * clothW) / 8;
    line(threadX, clothY, threadX, clothY + clothH, i % 2 ? "#d5bd7990" : "#b3c29d90", 1);
  }
  for (let i = 0; i < 7; i += 1) {
    const threadY = clothY + (i * clothH) / 6;
    line(clothX, threadY, clothX + clothW, threadY, i % 2 ? "#d5bd7970" : "#b3c29d70", 1);
  }
  star(x + width / 2, y + height / 2, Math.max(6, beam), Math.max(2, beam * 0.38), 4, "#e1c77d");
  context.globalAlpha /= 0.78;
}

function drawSpoolShelf(x, y, width, spoolCount) {
  drawTimberBeam(x, y, width, 7);
  drawTimberBeam(x + 3, y + 7, 5, 28, true);
  drawTimberBeam(x + width - 8, y + 7, 5, 28, true);
  const colors = ["#c87667", "#d4b86e", "#829e86", "#8e81b2", "#d68b66", "#81a4ac"];
  const gap = width / (spoolCount + 1);
  for (let i = 0; i < spoolCount; i += 1) {
    const spoolX = x + gap * (i + 1);
    const color = colors[i % colors.length];
    context.globalAlpha *= 0.82;
    box(spoolX - 5, y - 21, 10, 25, color, "#e4d3ae66", 3);
    line(spoolX - 5, y - 17, spoolX + 5, y - 17, "#f1dfb477");
    line(spoolX - 5, y - 7, spoolX + 5, y - 7, "#2c211d77");
    context.globalAlpha /= 0.82;
  }
}

function drawHangingSkein(x, y, color, size) {
  context.save();
  context.globalAlpha = Math.max(context.globalAlpha, 0.9);
  context.strokeStyle = "#b99b6755";
  context.lineWidth = 1;
  line(x, y - size * 1.8, x, y - size * 0.8, "#b99b6777");

  const glow = context.createRadialGradient(x, y, 2, x, y, size * 1.8);
  glow.addColorStop(0, `${color}55`);
  glow.addColorStop(1, `${color}00`);
  circle(x, y + size * 0.15, size * 1.8, glow);

  const spoolGradient = context.createLinearGradient(x - size / 2, y, x + size / 2, y);
  spoolGradient.addColorStop(0, "#342a22");
  spoolGradient.addColorStop(0.25, color);
  spoolGradient.addColorStop(0.7, color);
  spoolGradient.addColorStop(1, "#403027");
  box(x - size * 0.43, y - size * 0.65, size * 0.86, size * 1.55, spoolGradient, "#dec58d88", size * 0.22);
  line(x - size * 0.38, y - size * 0.36, x + size * 0.38, y - size * 0.36, "#f2dfb899");
  line(x - size * 0.4, y - size * 0.08, x + size * 0.4, y - size * 0.08, "#482f3577");
  line(x - size * 0.4, y + size * 0.21, x + size * 0.4, y + size * 0.21, "#f2dfb966");
  context.beginPath();
  context.moveTo(x, y + size * 0.9);
  context.bezierCurveTo(x + size * 0.7, y + size * 1.25, x - size * 0.65, y + size * 1.6, x + size * 0.15, y + size * 2.2);
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.stroke();
  star(x + size * 0.15, y + size * 2.2, 2.5, 1, 4, "#e7d59b");
  context.restore();
}

function drawTapestryRunner(width, height) {
  const rugWidth = Math.min(width * 0.46, 560);
  const rugHeight = Math.max(42, height * 0.115);
  const x = (width - rugWidth) / 2;
  const y = height * 0.855;
  context.save();
  context.globalAlpha = Math.max(context.globalAlpha, 0.82);
  const rug = context.createLinearGradient(x, y, x, y + rugHeight);
  rug.addColorStop(0, "#514052");
  rug.addColorStop(0.5, "#3d3442");
  rug.addColorStop(1, "#252932");
  box(x, y, rugWidth, rugHeight, rug, "#b89a5c", 5);
  line(x + 12, y + 8, x + rugWidth - 12, y + 8, "#d0b77999");
  line(x + 12, y + rugHeight - 8, x + rugWidth - 12, y + rugHeight - 8, "#d0b77999");
  for (let i = 0; i < 13; i += 1) {
    const motifX = x + 20 + i * ((rugWidth - 40) / 12);
    star(motifX, y + rugHeight / 2, i === 6 ? 8 : 4, 1.7, 4, i % 3 === 0 ? "#dfc578" : "#b9c9ad");
  }
  for (let i = 0; i < 18; i += 1) {
    const fringeX = x + (i * rugWidth) / 17;
    line(fringeX, y + rugHeight, fringeX - 2, y + rugHeight + 5, i % 2 ? "#b4935c" : "#9784a4");
  }
  context.restore();
}

function drawFloor(width, height) {
  const floorY = height * 0.84;
  const floor = context.createLinearGradient(0, floorY, 0, height);
  floor.addColorStop(0, "#30271f");
  floor.addColorStop(1, "#171612");
  context.fillStyle = floor;
  context.fillRect(0, floorY, width, height - floorY);
  drawTimberBeam(0, floorY, width, 5);
  for (let row = 1; row < 5; row += 1) {
    const plankY = floorY + row * ((height - floorY) / 5);
    line(0, plankY, width, plankY, "#b18a5230");
    const offset = (row % 2) * (width * 0.12);
    for (let seam = -1; seam < 7; seam += 1) {
      const seamX = offset + seam * (width / 6);
      line(seamX, plankY, seamX, plankY + (height - floorY) / 5, "#0b0b092d");
    }
  }
  drawTapestryRunner(width, height);
}

function drawIntroLoftBackground(width, height) {
  const wall = context.createLinearGradient(0, 0, 0, height);
  wall.addColorStop(0, "#302d23");
  wall.addColorStop(0.7, "#20211c");
  wall.addColorStop(1, "#171915");
  context.fillStyle = wall;
  context.fillRect(0, 0, width, height);

  drawTimberBeam(0, 0, width, Math.max(8, height * 0.02));
  drawTimberBeam(0, height * 0.13, width, Math.max(4, height * 0.01));
  drawTimberBeam(0, 0, Math.max(9, width * 0.012), height, true);
  drawTimberBeam(width - Math.max(9, width * 0.012), 0, Math.max(9, width * 0.012), height, true);

  const windowWidth = Math.min(108, width * 0.12);
  const windowHeight = Math.min(190, height * 0.34);
  drawStainedWindow(width * 0.055, height * 0.2, windowWidth, windowHeight);
  drawSpoolShelf(
    width * 0.81,
    height * 0.68,
    Math.min(148, width * 0.16),
    4
  );
  drawFloor(width, height);

  for (let i = 0; i < 10; i += 1) {
    const moteX = (i * 193 + 61) % width;
    const moteY = height * (0.2 + ((i * 17) % 46) / 100);
    star(moteX, moteY, 2.5 + (i % 2), 1, 4, "#d8c28b66");
  }
}

function drawBackground(width, height) {
  if (state.screen === "game" && state.round === 0) {
    drawIntroLoftBackground(width, height);
    return;
  }

  const gradient = context.createRadialGradient(width * 0.48, height * 0.43, 20, width * 0.5, height * 0.45, Math.max(width, height) * 0.78);
  gradient.addColorStop(0, "#29291f");
  gradient.addColorStop(0.65, "#1c1e19");
  gradient.addColorStop(1, palette.ink);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  context.save();
  context.globalAlpha = 0.76;
  drawTimberBeam(0, 0, width, Math.max(8, height * 0.018));
  drawTimberBeam(0, height * 0.13, width, Math.max(4, height * 0.009));
  drawTimberBeam(0, height * 0.82, width, Math.max(5, height * 0.012));
  drawTimberBeam(0, 0, Math.max(10, width * 0.014), height, true);
  drawTimberBeam(width - Math.max(10, width * 0.014), 0, Math.max(10, width * 0.014), height, true);

  const windowW = Math.min(108, width * 0.12);
  const windowH = Math.min(218, height * 0.3);
  drawStainedWindow(width * 0.035, height * 0.17, windowW, windowH);
  drawStainedWindow(width - width * 0.035 - windowW, height * 0.17, windowW, windowH);

  const skeinColors = ["#d77b68", "#d9bd6e", "#8ba98c", "#ad8bc2", "#76a6b0"];
  const skeinY = height * 0.09;
  for (let i = 0; i < skeinColors.length; i += 1) {
    const offset = width * (0.025 + i * 0.023);
    drawHangingSkein(offset, skeinY + (i % 2) * 5, skeinColors[i], Math.max(11, Math.min(17, width * 0.014)));
    drawHangingSkein(width - offset, skeinY + (i % 2) * 5, skeinColors[ skeinColors.length - 1 - i ], Math.max(11, Math.min(17, width * 0.014)));
  }

  const loomW = Math.min(190, width * 0.17);
  const loomY = height * 0.37;
  const loomH = Math.min(height * 0.43, height - loomY - 38);
  drawBackdropLoom(width * 0.018, loomY, loomW, loomH);
  drawBackdropLoom(width - width * 0.018 - loomW, loomY, loomW, loomH);
  drawSpoolShelf(width * 0.025, height * 0.72, Math.min(155, width * 0.16), 5);
  drawSpoolShelf(width - width * 0.025 - Math.min(155, width * 0.16), height * 0.72, Math.min(155, width * 0.16), 5);
  drawFloor(width, height);

  const yarnColors = ["#d67c68", "#d8bf72", "#8eaa91", "#a48fc4", "#76a6b0"];
  for (let i = 0; i < yarnColors.length; i += 1) {
    const startX = width * (0.18 + i * 0.16);
    context.beginPath();
    context.moveTo(startX, height * 0.015);
    context.bezierCurveTo(startX + 22, height * 0.045, startX - 18, height * 0.065, startX + 4, height * 0.1);
    context.strokeStyle = yarnColors[i];
    context.globalAlpha = 0.34;
    context.lineWidth = 2;
    context.stroke();
  }
  context.restore();

  for (let i = 0; i < 40; i += 1) {
    const x = (i * 197 + 97) % width;
    const y = (i * 131 + 47) % height;
    const opacity = 0.12 + ((i * 7) % 8) * 0.025;
    circle(x, y, i % 7 === 0 ? 1.3 : 0.8, `rgba(222, 201, 145, ${opacity})`);
  }
  for (let i = 0; i < 12; i += 1) {
    const edgeX = i % 2 === 0 ? 24 + (i * 13) % 110 : width - 24 - (i * 17) % 110;
    const moteY = height * (0.22 + ((i * 19) % 56) / 100);
    star(edgeX, moteY, 3 + (i % 3), 1.2, 4, i % 3 === 0 ? "#dec47e55" : "#b8c8a455");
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
  if (state.screen === "game") {
    const menuWidth = mobile ? 46 : 54;
    const restartWidth = mobile ? 59 : 70;
    const gap = 6;
    const restartX = width - (mobile ? 10 : 24) - restartWidth;
    const menuX = restartX - gap - menuWidth;
    const buttonY = (headerHeight - 22) / 2;
    addHit("title", menuX, buttonY, menuWidth, 22);
    addHit("restart", restartX, buttonY, restartWidth, 22);
    drawButton("MENU", null, menuX, buttonY, menuWidth, 22, "title");
    drawButton("RESTART", null, restartX, buttonY, restartWidth, 22, "restart");
  } else if (!mobile) {
    circle(width - 106, headerHeight / 2 - 1, 3, "#a4bd88");
    text("FREE PLAY", width - 42, headerHeight / 2 + 2, 8, palette.gold, { font: "mono", align: "right", letterSpacing: 1 });
  }
}

function drawTitleScreen(width, height, mobile, compact) {
  const cardWidth = Math.min(mobile ? 430 : 640, width - 30);
  const cardHeight = compact ? Math.min(370, height - 90) : mobile ? 470 : 430;
  const x = (width - cardWidth) / 2;
  const y = Math.max(mobile ? 96 : 72, (height - cardHeight) / 2);
  box(x, y, cardWidth, cardHeight, "rgba(25, 26, 22, 0.94)", "#786744", 7);
  box(x + 7, y + 7, cardWidth - 14, cardHeight - 14, "rgba(22, 23, 19, 0.38)", "#ffffff12", 4);
  star(x + 25, y + 25, 5, 2, 4, palette.gold);
  star(x + cardWidth - 25, y + 25, 5, 2, 4, palette.gold);
  star(x + 25, y + cardHeight - 25, 5, 2, 4, palette.gold);
  star(x + cardWidth - 25, y + cardHeight - 25, 5, 2, 4, palette.gold);

  text("A FANTASY THREADCRAFT", width / 2, y + (compact ? 48 : 65), 8, palette.gold, { font: "mono", align: "center", letterSpacing: 1.8 });
  text("Loom & Micrometer", width / 2, y + (compact ? 105 : 132), mobile ? 30 : compact ? 38 : 44, palette.paper, { font: "serif", align: "center", weight: 500 });
  text("MEASURE ENCHANTED THREAD. WEAVE THE NIGHT SKY.", width / 2, y + (compact ? 129 : 160), mobile ? 7 : 8, "#aaa18c", { font: "mono", align: "center", letterSpacing: mobile ? 0.45 : 1 });
  line(x + cardWidth * 0.25, y + (compact ? 151 : 188), x + cardWidth * 0.75, y + (compact ? 151 : 188), "#60543a");
  star(width / 2, y + (compact ? 151 : 188), 5, 2, 4, palette.gold);

  const stacked = mobile || compact;
  const buttonY = y + (compact ? 171 : mobile ? 211 : 224);
  const buttonH = compact ? 38 : mobile ? 49 : 57;
  const gap = compact ? 6 : 10;
  const buttonWidth = stacked ? Math.min(290, cardWidth - 48) : (cardWidth - 88) / 3;
  const buttonX = stacked ? width / 2 - buttonWidth / 2 : x + 24;
  const buttons = [
    { id: "play", label: "PLAY", detail: "BEGIN WEAVING", emphasis: true },
    { id: "instructions", label: "INSTRUCTIONS", detail: "HOW TO PLAY", emphasis: false },
    { id: "restart", label: "RESTART", detail: "FRESH COMMISSION", emphasis: false },
  ];
  buttons.forEach((button, index) => {
    const bx = stacked ? buttonX : buttonX + index * (buttonWidth + gap);
    const by = buttonY + (stacked ? index * (buttonH + gap) : 0);
    addHit(button.id, bx, by, buttonWidth, buttonH);
    drawButton(button.label, button.detail, bx, by, buttonWidth, buttonH, button.id, button.emphasis);
  });

  const footerY = stacked ? buttonY + 3 * buttonH + 2 * gap + (compact ? 18 : 28) : buttonY + buttonH + 41;
  text("✦", width / 2 - 105, footerY, 10, "#c8ac6e", { align: "center" });
  text("TWO BRIDGES · ONE CELESTIAL TAPESTRY", width / 2, footerY, 7, "#888477", { font: "mono", align: "center", letterSpacing: 1 });
  text("✦", width / 2 + 105, footerY, 10, "#c8ac6e", { align: "center" });
}

function drawInstructions(width, height, mobile, compact) {
  const cardWidth = Math.min(mobile ? 430 : 620, width - 30);
  const cardHeight = compact ? Math.min(360, height - 90) : mobile ? 520 : 470;
  const x = (width - cardWidth) / 2;
  const y = Math.max(mobile ? 96 : 72, (height - cardHeight) / 2);
  box(x, y, cardWidth, cardHeight, "rgba(25, 26, 22, 0.95)", "#786744", 7);
  text("THE OLD WEAVER'S NOTES", width / 2, y + 43, 8, palette.gold, { font: "mono", align: "center", letterSpacing: 1.5 });
  text("How to weave true", width / 2, y + 83, mobile ? 25 : 31, palette.paper, { font: "serif", align: "center", weight: 500 });
  line(x + 28, y + 101, x + cardWidth - 28, y + 101, "#484337");

  const items = [
    ["01", "Match the bridge gap within ± 0.02 mm."],
    ["02", "One shared 40-move pool; exact hits refund five."],
    ["03", "Time the launch; 3 thread strikes fail the finale."],
  ];
  const firstY = y + (compact ? 132 : 145);
  const step = compact ? 43 : 54;
  items.forEach(([number, description], index) => {
    const rowY = firstY + index * step;
    circle(x + 39, rowY - 4, 12, "#302d23", "#7d6a43");
    text(number, x + 39, rowY - 1, 7, palette.gold, { font: "mono", align: "center" });
    text(description, x + 60, rowY, mobile ? 8 : 10, "#d0c8b7");
  });

  const keyY = firstY + items.length * step + 3;
  box(x + 25, keyY, cardWidth - 50, compact ? 48 : 63, "#22231e", "#3c3b32", 3);
  text("CONTROLS", x + 38, keyY + 16, 7, palette.gold, { font: "mono", letterSpacing: 0.8 });
  text("Arrows: ± 0.01 mm · Shift + arrows: ± 0.10 mm · Home/End: limits", x + 38, keyY + 32, mobile ? 6 : 8, "#cbc2ae", { font: "mono" });
  text("Click dials · Enter: action · Esc: menu · R: new game · Shift+R: restart", x + 38, keyY + 46, mobile ? 5 : 7, "#969080", { font: "mono" });

  const backY = y + cardHeight - (compact ? 44 : 61);
  const backWidth = Math.min(220, cardWidth - 64);
  addHit("back", width / 2 - backWidth / 2, backY, backWidth, compact ? 32 : 40);
  drawButton("BACK TO TITLE", null, width / 2 - backWidth / 2, backY, backWidth, compact ? 32 : 40, "back", true);
}

function drawTitle(width, mobile, compact) {
  const titleY = compact ? 87 : mobile ? 99 : 110;
  const eyebrowY = compact ? 57 : mobile ? 69 : 76;
  text(state.round === 1 ? "THE DOUBLE-WEAVE CHALLENGE" : "A LITTLE CRAFT OF PRECISION", width / 2, eyebrowY, 8, palette.gold, { font: "mono", align: "center", letterSpacing: 1.4 });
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
  const loomCaption = state.round === 0 ? "APPRENTICE'S LOOM" : state.round === 1 ? "DOUBLE-WEAVE LOOM" : "THE OLD LOOM";
  text(loomCaption, x + 12, captionY, 7, "#a49b84", { font: "mono", letterSpacing: 1 });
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
  if (state.round !== 0) {
    context.save();
    context.translate(x + width * 0.5, fabricTop + fabricHeight * 0.5);
    context.rotate(Math.PI / 4);
    context.strokeStyle = "#d5bd79";
    context.strokeRect(-fabricHeight * 0.22, -fabricHeight * 0.22, fabricHeight * 0.44, fabricHeight * 0.44);
    context.restore();
  }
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

function drawScrewThimble(x, y, width, height, rotation, reverse = false, hovered = false) {
  const metal = context.createLinearGradient(0, y, 0, y + height);
  metal.addColorStop(0, "#c7c9bd");
  metal.addColorStop(0.18, "#74786f");
  metal.addColorStop(0.48, "#bfc0b6");
  metal.addColorStop(0.75, "#676b62");
  metal.addColorStop(1, "#353932");
  box(x, y + 2, width, height - 4, metal, hovered ? "#f0d99d" : "#a9aa9f", 4);

  const grooveCount = Math.max(5, Math.floor(width / 5));
  for (let i = 1; i < grooveCount; i += 1) {
    const grooveX = x + (i * width) / grooveCount;
    line(grooveX, y + 4, grooveX, y + height - 4, i % 2 ? "#393d36a8" : "#e2e3d988", 1);
  }

  const faceX = reverse ? x + width - height * 0.48 : x + height * 0.48;
  circle(faceX, y + height / 2, height * 0.3, "#74786f", "#d4d4c8");
  circle(faceX, y + height / 2, height * 0.17, "#42463f", "#c5c6bb");
  context.save();
  context.translate(faceX, y + height / 2);
  context.rotate((rotation * Math.PI) / 180);
  line(0, -height * 0.14, 0, height * 0.14, "#e5d39a", 1.5);
  context.restore();
}

function drawShuttle(x, y, width, height, threadColor) {
  const hull = context.createLinearGradient(x, y - height / 2, x, y + height / 2);
  hull.addColorStop(0, "#d0b879");
  hull.addColorStop(0.48, "#795b38");
  hull.addColorStop(1, "#493726");
  context.beginPath();
  context.moveTo(x - width / 2, y);
  context.quadraticCurveTo(x - width * 0.25, y - height / 2, x + width * 0.32, y - height * 0.34);
  context.lineTo(x + width / 2, y);
  context.quadraticCurveTo(x + width * 0.25, y + height / 2, x - width * 0.32, y + height * 0.34);
  context.closePath();
  context.fillStyle = hull;
  context.fill();
  context.strokeStyle = "#ddc78b";
  context.lineWidth = 1;
  context.stroke();
  line(x - width * 0.25, y, x + width * 0.25, y, threadColor, Math.max(2, height * 0.18));
  circle(x, y, Math.max(1.5, height * 0.12), "#f0d998");
}

function movingWarpThreadPosition(thread, time) {
  return thread.center + Math.sin(time * thread.speed + thread.phase) * thread.amplitude;
}

function drawMovingWarpThreads(start, span, trackY, compact) {
  const loopSize = compact ? 5 : 7;
  movingWarpThreads.forEach((thread) => {
    const threadX = start + movingWarpThreadPosition(thread, state.warpThreadTime) * span;
    const sway = Math.sin(state.warpThreadTime * 4 + thread.phase) * loopSize * 0.35;
    context.save();
    context.globalAlpha = 0.95;
    context.strokeStyle = thread.color;
    context.lineWidth = compact ? 1.4 : 1.8;
    context.beginPath();
    context.moveTo(threadX - loopSize, trackY - loopSize);
    context.bezierCurveTo(threadX + loopSize + sway, trackY - loopSize * 0.45, threadX - loopSize - sway, trackY + loopSize * 0.45, threadX + loopSize, trackY + loopSize);
    context.moveTo(threadX + loopSize, trackY - loopSize);
    context.bezierCurveTo(threadX - loopSize - sway, trackY - loopSize * 0.45, threadX + loopSize + sway, trackY + loopSize * 0.45, threadX - loopSize, trackY + loopSize);
    context.stroke();
    circle(threadX, trackY, compact ? 1.8 : 2.4, "#f5e4ad", thread.color);
    context.restore();
  });
}

function drawBridgeScale(x, y, width, reading, target, compact, marbles, calibrated) {
  const start = x + 24;
  const end = x + width - 24;
  const span = end - start;
  const trackY = y + 4;
  line(start, trackY, end, trackY, "#8c897e", 2);
  for (let tick = 0; tick <= 10; tick += 1) {
    const tickX = start + (span * tick) / 10;
    const major = tick % 2 === 0;
    line(tickX, trackY - (major ? 4 : 2), tickX, trackY + (major ? 4 : 2), major ? "#c0ad7b" : "#76766d");
  }

  const targetX = start + (target / 5) * span;
  const readingX = start + (reading / 5) * span;
  context.beginPath();
  context.moveTo(targetX, trackY - 4);
  context.lineTo(targetX + 4, trackY);
  context.lineTo(targetX, trackY + 4);
  context.lineTo(targetX - 4, trackY);
  context.closePath();
  context.fillStyle = "#e29a76";
  context.fill();

  const aligned = Math.abs(reading - target) <= tolerance;
  const indicatorColor = aligned ? palette.green : palette.gold;
  context.beginPath();
  context.arc(readingX, trackY, 2.5, 0, Math.PI * 2);
  context.fillStyle = indicatorColor;
  context.fill();
  context.strokeStyle = "#24251f";
  context.lineWidth = 1;
  context.stroke();
  const marbleTrackY = trackY - 9;
  const goalX = start + marbleDestination * span;
  const goalColor = state.bridgeArrived ? palette.green : palette.gold;
  line(goalX - 6, marbleTrackY - 4, goalX - 6, marbleTrackY + 4, goalColor);
  line(goalX + 6, marbleTrackY - 4, goalX + 6, marbleTrackY + 4, goalColor);
  line(goalX - 6, marbleTrackY - 4, goalX + 6, marbleTrackY - 4, goalColor);
  star(goalX, marbleTrackY - 7, 3, 1.4, 4, goalColor);
  if (calibrated) {
    const marbleColors = ["#c8a9e7", "#92cec3", "#f0d184"];
    const radius = compact ? 2.5 : 3.5;
    const obstacleHalfWidth = 4;
    state.marbleRadiusRatio = radius / span;
    state.obstacleHalfWidthRatio = state.round === 0 ? 0 : obstacleHalfWidth / span;
    state.warpThreadHalfWidthRatio = state.round === 0 ? 0 : (compact ? 5 : 7) / span;
    line(start, marbleTrackY, end, marbleTrackY, "#65786d", 1);
    box(start - 3, marbleTrackY - 5, 6, 10, "#62593f", "#c5a96c", 2);
    box(end - 3, marbleTrackY - 5, 6, 10, "#62593f", "#c5a96c", 2);
    if (state.round > 0) {
      marbleObstaclePositions.forEach((position) => {
        const obstacleX = start + position * span;
        box(obstacleX - obstacleHalfWidth, marbleTrackY - 5, obstacleHalfWidth * 2, 10, "#756443", "#d0b779", 2);
        circle(obstacleX, marbleTrackY - 1, 1.4, "#f5e4ad");
      });
      drawMovingWarpThreads(start, span, marbleTrackY, compact);
    }
    marbles.forEach((marble, index) => {
      const color = marbleColors[index % marbleColors.length];
      const marbleX = start + marble.position * span;
      context.beginPath();
      context.ellipse(marbleX, marbleTrackY + radius * 0.8, radius * 0.8, radius * 0.28, 0, 0, Math.PI * 2);
      context.fillStyle = "rgba(12, 14, 12, 0.45)";
      context.fill();
      if (isMarbleRunActive() && Math.abs(marble.velocity) > 0.02) {
        const trailDirection = Math.sign(marble.velocity);
        context.save();
        context.globalAlpha = 0.32;
        line(
          marbleX - trailDirection * radius * 2.2,
          marbleTrackY,
          marbleX - trailDirection * radius * 0.8,
          marbleTrackY,
          color,
          1.2
        );
        context.restore();
      }
      const gradient = context.createRadialGradient(
        marbleX - radius * 0.35,
        marbleTrackY - radius * 0.4,
        0.2,
        marbleX,
        marbleTrackY,
        radius
      );
      gradient.addColorStop(0, "#fff9e8");
      gradient.addColorStop(0.35, color);
      gradient.addColorStop(1, "#48443a");
      context.beginPath();
      context.arc(marbleX, marbleTrackY, radius, 0, Math.PI * 2);
      context.fillStyle = gradient;
      context.fill();
      const rollAngle = marble.rotation;
      line(
        marbleX,
        marbleTrackY,
        marbleX + Math.cos(rollAngle) * radius * 0.65,
        marbleTrackY + Math.sin(rollAngle) * radius * 0.65,
        "#fff5d5",
        0.7
      );
    });
  }
  if (!compact) {
    text("0", start, y + 17, 5, "#858174", { font: "mono" });
    text("5 mm", end, y + 17, 5, "#858174", { font: "mono", align: "right" });
  }
}

function drawInstrument(x, y, width, height, mobile, compact) {
  box(x, y, width, height, "#20211d", "#424239", 4);
  const strand = currentStrand();
  const target = currentCalibrationTarget();
  const small = mobile;
  const tiny = compact && height < 230;
  const headingY = y + (tiny ? 16 : small ? 19 : 23);
  text("TWO-NODE SHUTTLE / WEFT", x + 14, headingY - 2, small ? 6 : 7, palette.gold, { font: "mono", letterSpacing: 0.7 });
  const instrumentTitle = state.round === 0
    ? "Apprentice's Micrometer"
    : state.round === 1 ? "Double-Weave Micrometer" : "The Loft Micrometer";
  text(instrumentTitle, x + 14, headingY + (tiny ? 11 : small ? 13 : 17), small ? 12 : 16, palette.paper, { font: "serif", weight: 500 });
  text("DUAL SCREW-THIMBLES", x + width - 14, headingY + 5, small ? 6 : 7, "#8f8978", { font: "mono", align: "right", letterSpacing: 0.35 });

  const left = x + 18;
  const right = x + width - 20;
  const bodyY = y + (tiny ? 40 : small ? 59 : 72);
  const bodyHeight = tiny ? 24 : small ? 31 : 39;
  const centerY = bodyY + bodyHeight / 2;
  const mechanismCenterX = x + width / 2;
  const thimbleWidth = small ? 35 : 46;
  const thimbleXLeft = left + 4;
  const thimbleXRight = right - thimbleWidth - 4;
  const shuttleWidth = small ? 25 : 34;
  const minimumGap = shuttleWidth + 11;
  const maximumGap = Math.min(width * 0.34, 144);
  const nodeGap = minimumGap + (state.reading / 5) * (maximumGap - minimumGap);
  const nodeAX = mechanismCenterX - nodeGap / 2;
  const nodeBX = mechanismCenterX + nodeGap / 2;
  const nodeWidth = small ? 8 : 10;
  const shaftLeft = thimbleXLeft + thimbleWidth;
  const shaftRight = thimbleXRight;
  const shaftGradient = context.createLinearGradient(0, bodyY, 0, bodyY + bodyHeight);
  shaftGradient.addColorStop(0, "#bdc0b5");
  shaftGradient.addColorStop(0.4, "#666b62");
  shaftGradient.addColorStop(0.55, "#c0c2b7");
  shaftGradient.addColorStop(1, "#555950");
  box(left, bodyY + bodyHeight * 0.28, right - left, bodyHeight * 0.44, "#292b25", "#696b61", 3);
  box(shaftLeft, centerY - 3, Math.max(4, nodeAX - nodeWidth / 2 - shaftLeft), 6, shaftGradient, "#aeb0a4", 2);
  box(nodeBX + nodeWidth / 2, centerY - 3, Math.max(4, shaftRight - nodeBX - nodeWidth / 2), 6, shaftGradient, "#aeb0a4", 2);

  const coarseTurn = (Math.round(state.reading * 10) % 10) * 36;
  const fineTurn = (Math.round(state.reading * 100) % 10) * 36;
  const dialTime = performance.now();
  const animatedCoarseTurn = coarseTurn + dialOffset(state.dialAnimation.coarse, dialTime);
  const animatedFineTurn = fineTurn + dialOffset(state.dialAnimation.fine, dialTime);
  const controlsEnabled = !state.locked && !state.failed;
  const dialHitHeight = bodyHeight + 8;
  const dialHitY = bodyY - 4;
  if (controlsEnabled) {
    addHit("dial-coarse-down", thimbleXLeft, dialHitY, thimbleWidth / 2, dialHitHeight);
    addHit("dial-coarse-up", thimbleXLeft + thimbleWidth / 2, dialHitY, thimbleWidth / 2, dialHitHeight);
    addHit("dial-fine-down", thimbleXRight, dialHitY, thimbleWidth / 2, dialHitHeight);
    addHit("dial-fine-up", thimbleXRight + thimbleWidth / 2, dialHitY, thimbleWidth / 2, dialHitHeight);
  }
  const coarseHovered = controlsEnabled && (pointerOverHit("dial-coarse-down") || pointerOverHit("dial-coarse-up"));
  const fineHovered = controlsEnabled && (pointerOverHit("dial-fine-down") || pointerOverHit("dial-fine-up"));
  drawScrewThimble(thimbleXLeft, bodyY, thimbleWidth, bodyHeight, animatedCoarseTurn, false, coarseHovered);
  drawScrewThimble(thimbleXRight, bodyY, thimbleWidth, bodyHeight, animatedFineTurn, true, fineHovered);

  const nodeGradient = context.createLinearGradient(0, bodyY, 0, bodyY + bodyHeight);
  nodeGradient.addColorStop(0, "#dbdcd1");
  nodeGradient.addColorStop(0.42, "#82877e");
  nodeGradient.addColorStop(0.7, "#d3d4c9");
  nodeGradient.addColorStop(1, "#62665e");
  box(nodeAX - nodeWidth / 2, bodyY + 2, nodeWidth, bodyHeight - 4, nodeGradient, "#d1c9a7", 2);
  box(nodeBX - nodeWidth / 2, bodyY + 2, nodeWidth, bodyHeight - 4, nodeGradient, "#d1c9a7", 2);
  const nodeBadgeRadius = tiny ? 3 : 4;
  const nodeBadgeY = bodyY + nodeBadgeRadius + 3;
  [[nodeAX, "A"], [nodeBX, "B"]].forEach(([nodeX, label]) => {
    circle(nodeX, nodeBadgeY, nodeBadgeRadius, "#d3b77b", "#39372e");
    text(label, nodeX, nodeBadgeY + 2, tiny ? 4 : 5, "#292820", { font: "mono", align: "center", weight: 700 });
  });
  box(nodeAX + nodeWidth / 2 - 1, centerY - 2, 4, 4, "#e4d7b3", "#857753", 1);
  box(nodeBX - nodeWidth / 2 - 3, centerY - 2, 4, 4, "#e4d7b3", "#857753", 1);

  line(nodeAX + nodeWidth / 2 + 3, centerY, mechanismCenterX - shuttleWidth * 0.42, centerY, strand.color, 2.5);
  line(mechanismCenterX + shuttleWidth * 0.42, centerY, nodeBX - nodeWidth / 2 - 3, centerY, strand.color, 2.5);
  drawShuttle(mechanismCenterX, centerY, shuttleWidth, Math.max(10, bodyHeight * 0.44), strand.color);
  text("COARSE SCREW · 0.10", thimbleXLeft + thimbleWidth / 2, bodyY - 4, 6, "#a89b7b", { font: "mono", align: "center" });
  text("SHUTTLE / WEFT", mechanismCenterX, bodyY - 4, 6, "#d3b77b", { font: "mono", align: "center" });
  text("FINE THIMBLE · 0.01", thimbleXRight + thimbleWidth / 2, bodyY - 4, 6, "#a89b7b", { font: "mono", align: "center" });
  const bridgeScaleY = bodyY + bodyHeight + (tiny ? 3 : 5);
  drawBridgeScale(x + 14, bridgeScaleY, width - 28, state.reading, target, tiny, state.marbles, isBridgeCalibrated());

  const measurements = measurementParts();
  const readingY = y + (tiny ? 82 : small ? 120 : 138);
  const readingColumns = [x + 15, x + width * 0.36, x + width - 28];
  const labels = ["COARSE", "FINE", "BRIDGE GAP"];
  const values = [measurements.coarse, measurements.fine, measurements.total];
  const labelColor = "#929082";
  const valueSize = tiny ? 12 : small ? 13 : 17;
  readingColumns.forEach((columnX, index) => {
    const align = index === 2 ? "right" : "left";
    const valueColor = index === 2 ? "#dfca8b" : "#c8c0ab";
    text(labels[index], columnX, readingY, 6, labelColor, { font: "mono", align, letterSpacing: 0.6 });
    text(values[index].toFixed(2), columnX, readingY + 15, valueSize, valueColor, { font: "mono", align });
    if (index < 2) line(columnX + width * 0.24, readingY - 2, columnX + width * 0.24, readingY + 17, "#45453c");
  });
  text("mm", x + width - 15, readingY + 14, 7, "#a7a08a", { font: "mono", align: "right" });

  const controlsY = y + (tiny ? 105 : small ? 149 : 169);
  const controlH = tiny ? 17 : small ? 25 : 32;
  const gap = 6;
  const buttonWidth = Math.max(48, Math.min(small ? 66 : 78, (width - 100) / 4));
  const controlsCenterX = x + width / 2;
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
    if (controlsEnabled) addHit(id, bx, by, buttonWidth, controlH);
    drawButton(label, detail, bx, by, buttonWidth, controlH, id, false, !controlsEnabled);
  });
  if (!small && !tiny) text("FINE ← / → · COARSE SHIFT + ← / →", controlsCenterX, controlsY + controlH / 2 + 3, 6, "#a19a87", { font: "mono", align: "center", letterSpacing: 0.2 });

  const actionY = y + height - (tiny ? 22 : small ? 36 : 45);
  const actionH = tiny ? 18 : small ? 24 : 31;
  const actionLabel = state.failed
    ? "RETRY BRIDGE"
    : state.victory
      ? "WEAVE AGAIN"
      : state.awaitingLaunch
        ? "RELEASE MARBLES"
        : state.locked && !state.bridgeArrived
          ? "MARBLE IN TRANSIT"
          : state.locked
            ? "NEXT STRAND"
            : isTwoStepCalibrationLevel()
              ? `CALIBRATE GAP ${state.calibrationStep + 1}/2`
              : "CALIBRATE BRIDGE";
  const actionEnabled = !state.locked || state.failed || state.bridgeArrived || state.victory || state.awaitingLaunch;
  if (actionEnabled) addHit("check", x + 14, actionY, width - 28, actionH);
  drawButton(actionLabel, null, x + 14, actionY, width - 28, actionH, "check", true, !actionEnabled);
  const feedbackY = tiny ? actionY - 4 : y + height - (small ? 7 : 10);
  const feedbackColor = state.feedbackType === "success" ? palette.green : state.feedbackType === "miss" || state.feedbackType === "warning" ? palette.orange : "#979285";
  const feedback = isIntroTutorial() && small ? introTutorialHint() : state.feedback;
  text(feedback, x + width / 2, feedbackY, tiny ? 7 : small ? 7 : 8, feedbackColor, { align: "center" });
}

function drawLevelTwoSidebar(x, y, width, height, compact) {
  const gutter = compact ? 15 : 19;
  const innerX = x + gutter;
  const innerWidth = width - gutter * 2;
  const listY = y + 52;
  const listHeight = compact ? 116 : 156;
  const rowHeight = listHeight / levelTwoTargets.length;
  const firstComplete = state.calibrationStep > 0 || state.locked || state.bridgeArrived || state.victory;
  const secondComplete = state.locked || state.bridgeArrived || state.victory;
  const completed = [firstComplete, secondComplete];

  text("LEVEL 2 FINALE · DOUBLE WEAVE", innerX, y + 20, compact ? 7 : 8, "#c3b187", { font: "mono", letterSpacing: 0.6 });
  text("Two calibration gaps", innerX, y + 41, compact ? 14 : 17, "#eee5d5", { font: "serif", weight: 500 });
  box(innerX, listY, innerWidth, listHeight, "#292922", "#49463a", 3);

  levelTwoTargets.forEach((target, index) => {
    const rowY = listY + index * rowHeight;
    const isComplete = completed[index];
    const isCurrent = !isComplete && index === state.calibrationStep;
    const status = isComplete ? "SET" : state.failed && isCurrent ? "RETRY" : isCurrent ? "NOW" : "NEXT";
    const statusColor = isComplete ? palette.green : isCurrent ? palette.gold : "#898577";
    if (index > 0) line(innerX + 8, rowY, innerX + innerWidth - 8, rowY, "#414035");
    text(`GAP ${index + 1}`, innerX + 10, rowY + 15, 6, "#b3a47e", { font: "mono", letterSpacing: 0.5 });
    text(`${target.toFixed(2)} mm`, innerX + 10, rowY + (compact ? 36 : 43), compact ? 15 : 18, "#e6d39c", { font: "mono" });
    text("± 0.02", innerX + (compact ? 91 : 104), rowY + (compact ? 35 : 42), 6, "#bcb39d", { font: "mono" });
    text(status, innerX + innerWidth - 10, rowY + 15, 6, statusColor, { font: "mono", align: "right", letterSpacing: 0.4 });
  });

  const noteY = listY + listHeight + 17;
  text("One 40-move pool; the gap carries over.", innerX, noteY, compact ? 6 : 8, "#c9bea5");
  text(`Strikes ${state.warpThreadHits}/3; press Enter when threads clear.`, innerX, noteY + (compact ? 12 : 15), compact ? 6 : 8, "#c9bea5");
  const strand = currentStrand();
  const detailY = noteY + (compact ? 34 : 43);
  circle(innerX + 4, detailY - 2, 4, strand.color, "#ffffff44");
  text(strand.name, innerX + 14, detailY, 8, palette.paper, { font: "serif", weight: 500 });
  text(`${state.score} STARS`, innerX + innerWidth, detailY, 7, "#d8c68f", { font: "mono", align: "right" });

  if (!compact) {
    const progressY = Math.min(detailY + 19, y + height - 19);
    box(innerX, progressY, innerWidth, 3, "#3a3b32", null, 2);
    const progress = innerWidth * (completedCount() / strands.length);
    if (progress > 0) box(innerX, progressY, progress, 3, "#c3ad72", null, 2);
    text(`${completedCount()} OF ${strands.length} BRIDGES WOVEN`, innerX, progressY + 13, 6, "#888477", { font: "mono" });
  }
}

function drawSidebar(x, y, width, height) {
  if (isTwoStepCalibrationLevel()) {
    drawLevelTwoSidebar(x, y, width, height, false);
    return;
  }
  if (isIntroTutorial()) {
    drawIntroTutorialSidebar(x, y, width, height, false);
    return;
  }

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
  text("REQUIRED BRIDGE GAP", innerX + 12, targetY + 19, 7, "#b3a47e", { font: "mono", letterSpacing: 0.6 });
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
  text("/ 330", innerX + 45, statsY + 22, 8, "#837e70", { font: "mono" });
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
    text(state.round > 0 ? "Beware the moving warp threads" : "A note from the old weaver", innerX + 23, hintY + 16, 8, "#c9bea5", { font: "serif", weight: 500 });
    text(state.round > 0 ? `Strikes ${state.warpThreadHits}/${warpThreadStrikeLimit}; three fail this bridge.` : "Fine turns are for the final little nudge.", innerX + 23, hintY + 30, 7, "#938f82");
  }
}

function drawCompactSidebar(x, y, width, height) {
  if (isTwoStepCalibrationLevel()) {
    drawLevelTwoSidebar(x, y, width, height, true);
    return;
  }
  if (isIntroTutorial()) {
    drawIntroTutorialSidebar(x, y, width, height, true);
    return;
  }

  const innerX = x + 15;
  const innerW = width - 30;
  const strand = currentStrand();
  text("TODAY'S COMMISSION", innerX, y + 20, 7, "#c3b187", { font: "mono", letterSpacing: 0.7 });
  text("Celestial Tapestry", innerX, y + 40, 15, "#eee5d5", { font: "serif", weight: 500 });
  box(innerX, y + 50, innerW, 70, "#292922", "#49463a", 3);
  text("GAP NEEDED", innerX + 10, y + 66, 6, "#b3a47e", { font: "mono", letterSpacing: 0.5 });
  text(strand.target.toFixed(2), innerX + 10, y + 94, 24, "#e6d39c", { font: "mono" });
  text("mm ± 0.02", innerX + 77, y + 93, 7, "#bcb39d", { font: "mono" });
  circle(innerX + 10, y + 108, 4, strand.color, "#ffffff44");
  text(strand.name, innerX + 20, y + 111, 8, palette.paper, { font: "serif", weight: 500 });
  text("STARS", innerX, y + 144, 6, "#888477", { font: "mono", letterSpacing: 0.6 });
  text(String(state.score).padStart(3, "0"), innerX, y + 163, 13, "#d8c68f", { font: "mono" });
  star(innerX + 72, y + 155, 4, 2, 4, palette.gold);
  text(String(state.streak), innerX + 82, y + 159, 10, "#d5bb78", { font: "mono" });
  if (state.round > 0) {
    text(`THREAD STRIKES ${state.warpThreadHits}/${warpThreadStrikeLimit}`, innerX, y + 178, 6, "#d6b189", { font: "mono" });
  }
  const progressY = Math.max(y + 180, y + height - 33);
  box(innerX, progressY, innerW, 3, "#3a3b32", null, 2);
  if (completedCount() > 0) box(innerX, progressY, innerW * completedCount() / strands.length, 3, "#c3ad72", null, 2);
  text(`${completedCount()} / ${strands.length} STRANDS WOVEN`, innerX, progressY + 13, 6, "#888477", { font: "mono" });
}

function isIntroTutorial() {
  return state.screen === "game" && state.round === 0;
}

function introTutorialStage() {
  if (state.bridgeArrived || state.victory) return 3;
  if (state.locked || Math.abs(state.reading - currentStrand().target) <= tolerance) return 2;
  return state.movesUsed > 0 ? 1 : 0;
}

function introTutorialHint() {
  if (state.failed) return "Retry, then turn coarse with Shift and fine with arrows.";
  if (state.bridgeArrived) return "Marble arrived! Press Enter to continue to Level 2.";
  if (state.locked) return "Marbles roll automatically; wait for one to reach the goal.";
  if (Math.abs(state.reading - currentStrand().target) <= tolerance) {
    return "Gap matched! Press CALIBRATE BRIDGE or Enter to release marbles.";
  }
  if (state.movesUsed > 0) return "Match target ±0.02 mm; Shift + arrows make coarse turns.";
  return "Click dial halves or use ←/→; Shift + arrows make coarse turns.";
}

function drawIntroTutorialSidebar(x, y, width, height, compact) {
  const gutter = compact ? 15 : 19;
  const innerX = x + gutter;
  const innerWidth = width - gutter * 2;
  const targetY = y + 50;
  const targetHeight = compact ? 70 : 96;
  const lessonY = targetY + targetHeight + 8;
  const lessonHeight = Math.min(y + height - lessonY - 8, compact ? 142 : 190);
  const strand = currentStrand();

  text("LEVEL 1 · FIRST THREAD", innerX, y + 20, compact ? 7 : 8, "#c3b187", { font: "mono", letterSpacing: 0.7 });
  text("Your weaving lesson", innerX, y + 41, compact ? 14 : 17, "#eee5d5", { font: "serif", weight: 500 });

  box(innerX, targetY, innerWidth, targetHeight, "#292922", "#49463a", 3);
  text("TARGET BRIDGE GAP", innerX + 10, targetY + 16, 6, "#b3a47e", { font: "mono", letterSpacing: 0.5 });
  text(strand.target.toFixed(2), innerX + 10, targetY + (compact ? 45 : 54), compact ? 24 : 29, "#e6d39c", { font: "mono" });
  text("mm", innerX + (compact ? 77 : 91), targetY + (compact ? 44 : 53), 7, "#bcb39d", { font: "mono" });
  text("Match within ± 0.02 mm", innerX + 10, targetY + targetHeight - 8, 6, "#bcb39d", { font: "mono" });

  if (lessonHeight < 72) return;
  box(innerX, lessonY, innerWidth, lessonHeight, "#252620", "#3b3b32", 3);
  text("THREE QUICK STEPS", innerX + 10, lessonY + 15, 6, "#c3b187", { font: "mono", letterSpacing: 0.6 });

  const stage = introTutorialStage();
  const steps = [
    ["TURN", "Click dial halves or use arrows; Shift is coarse."],
    ["MATCH", "Bring the bridge gap to the target measurement."],
    ["WEAVE", "Press Calibrate / Enter; marbles roll to the goal."],
  ];
  const rowHeight = (lessonHeight - 24) / steps.length;
  steps.forEach(([label, detail], index) => {
    const rowY = lessonY + 25 + index * rowHeight;
    const complete = index < stage;
    const active = index === stage;
    const markerColor = complete ? palette.green : active ? palette.gold : "#555449";
    circle(innerX + 13, rowY + 5, 6, active ? "#373326" : "#292a24", markerColor);
    text(complete ? "✓" : String(index + 1), innerX + 13, rowY + 7, 5, markerColor, { font: "mono", align: "center", weight: 700 });
    text(label, innerX + 25, rowY + 5, 6, active ? palette.gold : "#d0c8b7", { font: "mono", letterSpacing: 0.5 });
    text(detail, innerX + 25, rowY + 16, 6, active ? "#e1dac9" : "#999486");
  });
}

function drawMobileOrder(x, y, width, height, compact) {
  const strand = currentStrand();
  box(x, y, width, height, "#22231e", "#414137", 4);
  if (isTwoStepCalibrationLevel()) {
    if (compact) {
      text("LEVEL 2 FINALE · DUAL CALIBRATION", x + 11, y + 14, 6, "#c3b187", { font: "mono", letterSpacing: 0.5 });
      text(`${levelTwoTargets[0].toFixed(2)} mm  →  ${levelTwoTargets[1].toFixed(2)} mm`, x + 11, y + 30, 10, "#e6d39c", { font: "mono" });
      text(`40 SHARED · HITS ${state.warpThreadHits}/3 · ENTER WHEN CLEAR`, x + 11, y + 46, 6, "#bcb39d", { font: "mono" });
    } else {
      text("LEVEL 2 FINALE · DOUBLE-WEAVE COMMISSION", x + 12, y + 17, 7, "#c3b187", { font: "mono", letterSpacing: 0.6 });
      text(`${levelTwoTargets[0].toFixed(2)} mm  →  ${levelTwoTargets[1].toFixed(2)} mm`, x + 12, y + 39, 15, "#e6d39c", { font: "mono" });
      text(`CALIBRATION ${state.calibrationStep + 1} OF 2 · ± 0.02 mm EACH`, x + 12, y + 58, 7, "#bcb39d", { font: "mono" });
      text("One shared 40-move pool; the gap carries over.", x + 12, y + 79, 8, "#898577");
      text(`THREAD STRIKES ${state.warpThreadHits}/3 · ENTER WHEN CLEAR`, x + 12, y + 96, 7, "#d6b189", { font: "mono" });
      text(`✦ ${state.score} STARS`, x + width - 12, y + 17, 7, "#d8c68f", { font: "mono", align: "right" });
    }
    return;
  }
  if (compact) {
    text("ORDER", x + 11, y + 14, 6, "#c3b187", { font: "mono", letterSpacing: 0.8 });
    text("Celestial Tapestry", x + 11, y + 29, 10, "#eee5d5", { font: "serif", weight: 500 });
    text(`${strand.target.toFixed(2)} mm  ·  ± 0.02`, x + 11, y + 47, 8, "#e6d39c", { font: "mono" });
    text(state.round > 0 ? `THREADS ${state.warpThreadHits}/3` : `✦ ${state.score} STARS`, x + width - 12, y + 47, 7, state.round > 0 ? "#d6b189" : "#d8c68f", { font: "mono", align: "right" });
    return;
  }
  text("TODAY'S COMMISSION", x + 12, y + 17, 7, "#c3b187", { font: "mono", letterSpacing: 0.8 });
  text("THE CELESTIAL TAPESTRY", x + 12, y + 34, 11, "#eee5d5", { font: "serif", weight: 500 });
  line(x + 12, y + 44, x + width - 12, y + 44, "#3d3d34");

  text("BRIDGE GAP", x + 13, y + 60, 6, "#b3a47e", { font: "mono", letterSpacing: 0.7 });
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
    text(state.round > 0 ? `Thread strikes ${state.warpThreadHits}/3; three fail the bridge.` : "Weave its constellations back into being.", x + 31, noteY + 15, 7, "#898577");
  }
  text("TAPESTRY", progressX, progressY + 12, 6, "#888477", { font: "mono" });
  text(`${completedCount()} / ${strands.length} STRANDS`, progressX + progressWidth, progressY + 12, 6, "#888477", { font: "mono", align: "right" });
}

function gameStatus() {
  if (state.failed) return "DEFEAT";
  if (state.victory) return "VICTORY";
  if (state.bridgeArrived) return "ARRIVED";
  if (state.awaitingLaunch) return "RELEASE";
  if (state.locked) return "CROSSING";
  if (isExactMeasurement(state.reading, currentCalibrationTarget())) return "EXACT";
  if (state.feedbackType === "miss") return "OFF TARGET";
  if (state.movesUsed > 0) return "MEASURING";
  return "READY";
}

function drawGameHud(x, y, width, height, mobile) {
  const level = String(state.round + 1).padStart(2, "0");
  const moves = String(state.movesUsed).padStart(2, "0");
  const movesLeft = String(state.movesLeft).padStart(2, "0");
  const target = currentCalibrationTarget().toFixed(2);
  const status = gameStatus();
  const statusColor = status === "VICTORY" || status === "ARRIVED"
    ? palette.green
    : status === "DEFEAT" || status === "OFF TARGET"
      ? palette.orange
      : status === "CROSSING" || status === "MEASURING" ? palette.gold : status === "EXACT" ? palette.green : "#a4bd88";

  if (mobile) {
    text(`LEVEL ${level} / 0${strands.length}`, x + 12, y + 16, 8, "#e1d3b2", { font: "mono", letterSpacing: 0.35 });
    text(`MOVES LEFT ${movesLeft} · USED ${moves}`, x + width - 12, y + 16, 8, "#c2b9a6", { font: "mono", align: "right" });
    text(`BRIDGE ${target} mm`, x + 12, y + height - 8, 9, "#dfca8b", { font: "mono" });
    if (isTwoStepCalibrationLevel()) {
      text(`CAL ${state.calibrationStep + 1}/2`, x + width * 0.43, y + height - 8, 7, "#d8c68f", { font: "mono" });
    }
    text("STATUS", x + width - 145, y + height - 8, 6, "#a4a08f", { font: "mono" });
    circle(x + width - 100, y + height - 11, 3, statusColor);
    text(status, x + width - 12, y + height - 8, 8, statusColor, { font: "mono", align: "right" });
    return;
  }

  const baseline = y + height / 2 + 3;
  text(`LEVEL ${level} / 0${strands.length}`, x + 20, baseline, 8, "#e1d3b2", { font: "mono", letterSpacing: 0.4 });
  text(`MOVES LEFT ${movesLeft} · USED ${moves}`, x + 245, baseline, 8, "#c2b9a6", { font: "mono" });
  text(isTwoStepCalibrationLevel() ? `CAL ${state.calibrationStep + 1}/2 · BRIDGE ${target} mm` : `BRIDGE ${target} mm`, x + width * 0.61, baseline, 8, "#dfca8b", { font: "mono" });
  text("STATUS", x + width - 185, baseline, 6, "#a4a08f", { font: "mono" });
  circle(x + width - 126, baseline - 3, 3, statusColor);
  text(status, x + width - 20, baseline, 8, statusColor, { font: "mono", align: "right" });
}

function drawOutcomeBanner(width, height) {
  if (!state.failed && !state.victory) return;
  const victory = state.victory;
  const panelWidth = Math.min(420, width - 36);
  const panelHeight = 118;
  const x = (width - panelWidth) / 2;
  const y = Math.max(16, Math.min(height - panelHeight - 16, (height - panelHeight) / 2));
  const accent = victory ? palette.gold : palette.orange;
  const outcomeMessage = victory
    ? "The final marble reached the destination."
    : state.failedByWarp ? "Three moving warp-thread strikes ended the finale." : "The move budget ran out.";
  const outcomeDetail = victory
    ? `${strands.length} bridges woven · ${state.score} stars`
    : state.failedByWarp
      ? isTwoStepCalibrationLevel() ? "Retry from gap 1; strikes and shared moves reset." : "Retry this calibration; the thread strikes will reset."
      : isTwoStepCalibrationLevel() ? "Retry the finale from gap 1 with 40 shared moves." : "Retry the same bridge to restore 40 moves.";
  box(x, y, panelWidth, panelHeight, "rgba(23, 24, 20, 0.96)", victory ? "#a9915d" : "#8d6350", 6);
  star(x + 25, y + 29, 7, 3, 5, accent);
  text(victory ? "VICTORY" : "DEFEAT", width / 2, y + 38, 22, accent, { font: "serif", weight: 600, align: "center" });
  line(x + 20, y + 53, x + panelWidth - 20, y + 53, "#464338");
  text(outcomeMessage, width / 2, y + 75, 8, palette.paper, { align: "center" });
  text(outcomeDetail, width / 2, y + 94, 7, "#aaa38f", { font: "mono", align: "center" });
}

function draw() {
  const { width, height, pixelRatio } = state;
  if (!width || !height) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawBackground(width, height);
  const mobile = width < 800;
  const compact = height < 600;
  state.hits = [];
  const measurements = measurementParts();
  const accessibleLabel = state.screen === "title"
    ? "Loom and Micrometer title screen. Play, instructions, or restart."
    : state.screen === "instructions"
      ? "Loom and Micrometer instructions. Calibrate the bridge gap within 0.02 millimeters of the target."
      : `Level ${state.round + 1} of ${strands.length}. Coarse measurement ${measurements.coarse.toFixed(2)} millimeters. Fine measurement ${measurements.fine.toFixed(2)} millimeters. Bridge gap ${measurements.total.toFixed(2)} millimeters. ${state.movesLeft} moves remaining; ${state.movesUsed} used. Required bridge gap ${currentCalibrationTarget().toFixed(2)} millimeters. ${state.round > 0 ? `Warp-thread strikes ${state.warpThreadHits} of ${warpThreadStrikeLimit}. ` : ""}${state.awaitingLaunch ? "Moving threads animate; press Enter when clear to release marbles. " : ""}${state.failedByWarp ? "Failure: three moving warp-thread strikes. " : ""}${isTwoStepCalibrationLevel() ? `Finale calibration ${state.calibrationStep + 1} of 2; target gaps ${levelTwoTargets[0].toFixed(2)} and ${levelTwoTargets[1].toFixed(2)} millimeters share one move budget. ` : ""}${isIntroTutorial() ? `Tutorial: ${introTutorialHint()} ` : ""}Status ${gameStatus()}.`;
  if (canvas.getAttribute("aria-label") !== accessibleLabel) canvas.setAttribute("aria-label", accessibleLabel);
  if (state.screen === "title") {
    drawHeader(width, mobile);
    drawTitleScreen(width, height, mobile, compact);
    return;
  }
  if (state.screen === "instructions") {
    drawHeader(width, mobile);
    drawInstructions(width, height, mobile, compact);
    return;
  }
  drawHeader(width, mobile);
  drawTitle(width, mobile, compact);

  const panelX = mobile ? 12 : Math.max(28, (width - Math.min(1120, width - 56)) / 2);
  const panelY = compact ? (mobile ? 112 : 118) : mobile ? 134 : 158;
  const panelWidth = mobile ? width - 24 : Math.min(1120, width - 56);
  const panelHeight = mobile
    ? compact ? Math.max(230, height - panelY - 12) : Math.min(620, height - panelY - 18)
    : compact ? Math.max(180, height - panelY - 12) : Math.min(620, height - panelY - 56);
  box(panelX, panelY, panelWidth, panelHeight, "#1e1f1b", "#49483d", 5);

  const topBarHeight = compact ? (mobile ? 42 : 36) : mobile ? 48 : 46;
  const divider = mobile ? 0 : Math.round(panelWidth * 0.715);
  line(panelX, panelY + topBarHeight, panelX + panelWidth, panelY + topBarHeight, "#393a32");
  drawGameHud(panelX, panelY, panelWidth, topBarHeight, mobile);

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
  drawOutcomeBanner(width, height);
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
  if (id === "play") {
    state.screen = "game";
    if (state.failed || state.victory) announce(state.feedback);
    else if (state.bridgeArrived) announce("Marble arrived! Press Enter to continue.");
    else if (state.awaitingLaunch) announce("Moving threads animate. Press Enter when clear to release the marbles.");
    else if (state.locked) announce("Marbles are rolling. Wait for one to reach the goal.");
    else announce("The loom is ready. Set the bridge gap to " + currentCalibrationTarget().toFixed(2) + " millimeters.");
    draw();
    if (isMarbleRunActive() || state.awaitingLaunch) startMarbleAnimation();
    return;
  }
  if (id === "instructions") {
    stopGameAnimations();
    state.screen = "instructions";
    announce("Instructions: match the current bridge marker to the target marker within 0.02 millimeters, then calibrate the bridge.");
    draw();
    return;
  }
  if (id === "back") {
    stopGameAnimations();
    state.screen = "title";
    announce("Loom and Micrometer title screen. Play, instructions, or restart.");
    draw();
    return;
  }
  if (id === "title") {
    stopGameAnimations();
    state.screen = "title";
    announce("Returned to the Loom and Micrometer title screen.");
    draw();
    return;
  }
  if (id === "restart") {
    resetGame();
    return;
  }
  if (id === "dial-coarse-down") adjust(-0.1);
  if (id === "dial-coarse-up") adjust(0.1);
  if (id === "dial-fine-down") adjust(-0.01);
  if (id === "dial-fine-up") adjust(0.01);
  if (id === "fine-down") adjust(-0.01);
  if (id === "fine-up") adjust(0.01);
  if (id === "coarse-down") adjust(-0.1);
  if (id === "coarse-up") adjust(0.1);
  if (id === "check") checkReading();
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const bounds = canvas.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  canvas.focus();
  const hit = state.hits.find((item) => x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height);
  if (hit) {
    void unlockAudio();
    runAction(hit.id);
  }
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

window.addEventListener("keydown", (event) => {
  void unlockAudio();
  if (state.screen === "title") {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      runAction("play");
    } else if (event.key.toLowerCase() === "i") {
      event.preventDefault();
      runAction("instructions");
    } else if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      runAction("restart");
    }
    return;
  }
  if (state.screen === "instructions") {
    if (event.key === "Escape" || event.key === "Backspace" || event.key === "Enter") {
      event.preventDefault();
      runAction("back");
    }
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    runAction("title");
    return;
  }
  if (event.key.toLowerCase() === "r") {
    event.preventDefault();
    if (event.shiftKey) retryBridge();
    else runAction("restart");
    return;
  }
  if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    event.preventDefault();
    adjust(event.shiftKey ? 0.1 : 0.01);
  } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    event.preventDefault();
    adjust(event.shiftKey ? -0.1 : -0.01);
  } else if (event.key === "Home") {
    event.preventDefault();
    adjustToLimit(0);
  } else if (event.key === "End") {
    event.preventDefault();
    adjustToLimit(5);
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    checkReading();
  }
});

window.addEventListener("resize", resize);
resize();
announce("Loom and Micrometer title screen. Choose Play, Instructions, or Restart.");
