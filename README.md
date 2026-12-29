# Loom & Micrometer

A single-screen 2D HTML canvas game about calibrating a shuttle-weft bridge in a fantasy weaving loft. The interface and game artwork are rendered on one canvas, with plain JavaScript handling input and scoring.

## Play

1. Install dependencies with `npm install`.
2. Start the local development server with `npm run dev`.
3. Choose **Play** on the title screen. **Instructions** opens the rules; **Restart** begins a fresh commission.
4. Compare the current bridge marker with the target marker on the 0–5 mm calibration scale. Use the on-canvas `± 0.10 mm` and `± 0.01 mm` controls to match the required bridge gap, then choose **Calibrate bridge**.
5. Weave all five strands to finish the celestial tapestry. Each strand must be within `± 0.02 mm`.

The in-game HUD shows the current level, target measurement, game status, and moves remaining. Each bridge allows 40 dial adjustments; when they run out, retry that bridge to reset its reading and restore all 40 moves.

The micrometer places the weft shuttle between two measuring nodes. Its coarse screw-thimble adjusts by `0.10 mm`; the fine thimble adjusts by `0.01 mm`.

The instrument readout separates the coarse and fine dial values and shows their combined bridge gap in millimeters as the dials turn. The scale shows the current gap and required target; calibration succeeds within `± 0.02 mm`.

After a successful calibration, three enchanted marbles roll across the bridge scale as a visual confirmation.

Mouse: click the left/right half of the coarse screw-thimble for `−/+ 0.10 mm`; click the left/right half of the fine thimble for `−/+ 0.01 mm`.

Keyboard: on the title screen, Enter plays, I opens instructions, and R restarts. During play, left/right arrows make fine adjustments; hold Shift for coarse adjustments. Press Enter to calibrate the bridge or continue, Escape to return to the title, or R to restart.

Build the production version with `npm run build`.
