import "./style.css";

type Strand = {
  name: string;
  color: string;
  target: number;
  rune: string;
};

const strands: Strand[] = [
  { name: "Moonlit silver", color: "#b9d1c9", target: 2.37, rune: "✦" },
  { name: "Dragonfire silk", color: "#e98662", target: 1.84, rune: "☼" },
  { name: "Glimmering gold", color: "#e4c875", target: 3.16, rune: "✧" },
  { name: "Deepwood moss", color: "#89a879", target: 2.62, rune: "❋" },
  { name: "Twilight violet", color: "#ad91cf", target: 1.48, rune: "☾" },
];

const tolerance = 0.02;
const roundCount = strands.length;
let roundIndex = 0;
let reading = 0;
let score = 0;
let streak = 0;
let locked = false;

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing game element: ${id}`);
  return element as T;
};

const readingValue = byId("reading-value");
const sleeveReading = byId("sleeve-reading");
const spindle = byId("spindle");
const sampleThread = byId("sample-thread");
const feedback = byId("feedback");
const measureButton = byId<HTMLButtonElement>("measure-button");
const scoreValue = byId("score");
const streakValue = byId("streak");
const progressFill = byId("progress-fill");
const nextOrder = byId("order-name");

function currentStrand(): Strand {
  return strands[roundIndex];
}

function showStrand(): void {
  const strand = currentStrand();
  byId("round-number").textContent = String(roundIndex + 1).padStart(2, "0");
  byId("round-total").textContent = String(roundCount).padStart(2, "0");
  byId("target-value").textContent = strand.target.toFixed(2);
  byId("thread-name").textContent = strand.name;
  byId("target-thread-name").textContent = strand.name;
  byId("thread-swatch").style.backgroundColor = strand.color;
  byId("target-swatch").style.backgroundColor = strand.color;
  byId("thread-rune").textContent = strand.rune;
  sampleThread.style.backgroundColor = strand.color;
  sampleThread.style.boxShadow = `0 0 12px ${strand.color}88`;
  nextOrder.textContent = `ORDER ${["I", "II", "III", "IV", "V"][roundIndex]} · THE STARWEAVER`;
  setReading(0);
  feedback.className = "feedback";
  feedback.textContent = "Set the micrometer to the requested thickness.";
  measureButton.disabled = false;
  measureButton.innerHTML = "<span>CHECK THE THREAD</span><span aria-hidden='true'>↗</span>";
  locked = false;
}

function setReading(value: number): void {
  reading = Math.min(5, Math.max(0, Math.round(value * 100) / 100));
  readingValue.textContent = reading.toFixed(2);
  const wholeMm = Math.floor(reading);
  sleeveReading.textContent = String(wholeMm);
  spindle.style.width = `${Math.max(14, (reading / 5) * 55)}%`;
  document.querySelector<HTMLElement>(".thimble-number")!.textContent = String(Math.round((reading * 100) % 50));
  document.querySelector<HTMLElement>(".thimble")!.style.setProperty("--turn", `${(reading * 68) % 360}deg`);
}

function adjust(amount: number): void {
  if (!locked) setReading(reading + amount);
}

function updateProgress(): void {
  progressFill.style.width = `${(roundIndex / roundCount) * 100}%`;
  byId("progress-caption").textContent = `${roundIndex} OF ${roundCount} STRANDS`;
}

function checkReading(): void {
  if (locked) {
    if (roundIndex < roundCount) showStrand();
    return;
  }

  const difference = Math.abs(reading - currentStrand().target);
  if (difference <= tolerance) {
    const earned = difference < 0.005 ? 100 : difference < 0.015 ? 80 : 60;
    streak += 1;
    score += earned + Math.min((streak - 1) * 10, 40);
    scoreValue.textContent = String(score).padStart(3, "0");
    streakValue.textContent = String(streak);
    feedback.className = "feedback success";
    feedback.textContent = difference < 0.005
      ? `A perfect thread! ${earned} stars gathered.`
      : `Beautifully woven! ${earned} stars gathered.`;
    roundIndex += 1;
    updateProgress();
    locked = true;
    if (roundIndex === roundCount) {
      progressFill.style.width = "100%";
      byId("progress-caption").textContent = `${roundCount} OF ${roundCount} STRANDS`;
      measureButton.innerHTML = "<span>WEAVE AGAIN</span><span aria-hidden='true'>↻</span>";
      feedback.textContent = `Tapestry complete! You gathered ${score} stars. The loft is aglow.`;
      nextOrder.textContent = "COMMISSION COMPLETE · THE STARWEAVER";
    } else {
      measureButton.innerHTML = "<span>NEXT STRAND</span><span aria-hidden='true'>↗</span>";
    }
    return;
  }

  streak = 0;
  streakValue.textContent = "0";
  const direction = reading < currentStrand().target ? "a little thicker" : "a little finer";
  feedback.className = "feedback miss";
  feedback.textContent = `Not quite — this thread needs to be ${direction}. Adjust and try again.`;
}

document.querySelectorAll<HTMLButtonElement>(".adjust-button").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.id === "fine-down") adjust(-0.01);
    if (button.id === "fine-up") adjust(0.01);
    if (button.id === "coarse-down") adjust(-0.1);
    if (button.id === "coarse-up") adjust(0.1);
  });
});
measureButton.addEventListener("click", () => {
  if (roundIndex === roundCount && locked) {
    roundIndex = 0;
    score = 0;
    streak = 0;
    scoreValue.textContent = "000";
    streakValue.textContent = "0";
    progressFill.style.width = "0%";
    byId("progress-caption").textContent = `0 OF ${roundCount} STRANDS`;
    showStrand();
    return;
  }
  checkReading();
});

showStrand();
