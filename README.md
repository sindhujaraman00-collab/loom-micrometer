# Loom & Micrometer

A single-screen 2D HTML canvas game about calibrating a shuttle-weft bridge in a fantasy weaving loft. The interface and game artwork are rendered on one canvas, with plain JavaScript handling input and scoring.

## Play

1. Install dependencies with `npm install`.
2. Start the local development server with `npm run dev`.
3. Choose **Play** on the title screen. **Instructions** opens the rules; **Restart** begins a fresh commission.
4. Compare the current bridge marker with the target marker on the 0–5 mm calibration scale. Use the on-canvas `± 0.10 mm` and `± 0.01 mm` controls to match the required bridge gap, then choose **Calibrate bridge**.
5. Weave all five strands to finish the celestial tapestry. Each strand must be within `± 0.02 mm`.

The in-game HUD shows the current level, target measurement, game status, and moves remaining. Each calibration starts with 40 dial adjustments. An exact match to the displayed `0.01 mm` target refunds five moves once for that calibration; merely falling within the `± 0.02 mm` calibration tolerance does not earn the refund. When moves run out, retry the current calibration to reset its reading and restore the base 40 moves.

Level 2 is a double-weave challenge: calibrate `1.84 mm`, then `3.28 mm`, within `± 0.02 mm` each. Each gap gets its own 40-move budget, and the marbles are released only after both calibrations succeed. Other levels require one calibration before their marble run.

The micrometer places the weft shuttle between two measuring nodes. Its coarse screw-thimble adjusts by `0.10 mm`; the fine thimble adjusts by `0.01 mm`.

The instrument readout separates the coarse and fine dial values and shows their combined bridge gap in millimeters as the dials turn. The scale shows the current gap and required target; calibration succeeds within `± 0.02 mm`.

Level 1 includes an on-screen lesson: turn the dials with the click controls or arrow keys, match the target gap, then calibrate the bridge. Calibration starts the marble run automatically; wait for a marble to reach the goal.

The introductory loom keeps its warp threads straight, and its marble bridge has no bumpers or moving hazards. Later bridges add three visible bumpers and moving tangled warp threads. Thread hits knock marbles backward without consuming dial moves; the third hit fails the current bridge and allows a retry. The strike count resets on retry.

A marble must reach the visible goal on each calibrated bridge before advancing. Reach all five goals to win. Running out of moves displays defeat; retry the same bridge to restore its 40-move budget.

Mouse: click the left/right half of the coarse screw-thimble for `−/+ 0.10 mm`; click the left/right half of the fine thimble for `−/+ 0.01 mm`.

Keyboard: on the title screen, Enter plays, I opens instructions, and R restarts. During play, left/right arrows make fine adjustments; hold Shift for coarse adjustments. Press Enter to calibrate the bridge or continue, Escape to return to the title, or R to restart.

Build the production version with `npm run build`.
