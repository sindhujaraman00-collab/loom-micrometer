# Loom & Micrometer

A single-screen 2D HTML canvas game about calibrating a shuttle-weft bridge in a fantasy weaving loft. The interface and game artwork are rendered on one canvas, with plain JavaScript handling input and scoring.

## Play

1. Install dependencies with `npm install`.
2. Start the local development server with `npm run dev`.
3. Choose **Play** on the title screen. **Instructions** opens the rules; **Restart** begins a fresh commission.
4. Compare the current bridge marker with the target marker on the 0–5 mm calibration scale. Use the on-canvas `± 0.10 mm` and `± 0.01 mm` controls to match the required bridge gap, then choose **Calibrate bridge**.
5. Complete Level 1, then conquer the Level 2 finale to finish the celestial tapestry. Each calibration must be within `± 0.02 mm`.

The in-game HUD shows the current level, target measurement, game status, and moves remaining. Level 1 has 40 dial adjustments. Level 2 has one shared 40-move budget across both targets. An exact match to either displayed `0.01 mm` target refunds five moves once for that target; merely falling within the `± 0.02 mm` calibration tolerance does not earn the refund, and retries do not re-award a claimed target bonus. The Level 2 micrometer reading carries over from the first target to the second. If moves run out, retrying Level 2 restarts its first target and restores the shared budget.

Level 2 is the final double-weave challenge: calibrate `1.84 mm`, then `3.28 mm`, within `± 0.02 mm` each. The reading carries over, and both gaps share one 40-move budget. After both calibrations succeed, watch the moving warp threads and press **Release Marbles** (or Enter) when a gap is clear. Three thread hits fail the finale; retry starts again at the first target.

The micrometer places the weft shuttle between two measuring nodes. Its coarse screw-thimble adjusts by `0.10 mm`; the fine thimble adjusts by `0.01 mm`.

The instrument readout separates the coarse and fine dial values and shows their combined bridge gap in millimeters as the dials turn. The scale shows the current gap and required target; calibration succeeds within `± 0.02 mm`.

Level 1 includes an on-screen lesson: turn the dials with the click controls or arrow keys, match the target gap, then calibrate the bridge. Calibration starts the marble run automatically; wait for a marble to reach the goal.

The introductory loom keeps its warp threads straight, and its marble bridge has no bumpers or moving hazards. The Level 2 finale adds three visible bumpers and moving tangled warp threads. Thread hits knock marbles backward without consuming dial moves; the third hit fails the finale. Retrying resets the strike count and starts the two-target sequence over.

A marble must reach the visible goal after each successful calibration sequence. Reach the Level 2 goal to win. Running out of moves displays defeat; retry to restore the applicable move budget.

Dial markers ease into each new measurement, and rolling marbles leave a subtle motion trail. Locally generated sound effects accompany dial turns, calibration, thread collisions, victory, and defeat; audio starts after the first mouse or keyboard input and uses no external sound assets.

Mouse: click title/menu and in-game action buttons. Click the left/right half of the coarse screw-thimble for `−/+ 0.10 mm`; click the left/right half of the fine thimble for `−/+ 0.01 mm`.

Keyboard: on the title screen, Enter/Space plays, I opens instructions, and R starts a fresh game. During play, arrow keys make fine adjustments; hold Shift for coarse adjustments. Home/End turn the micrometer toward its limit one dial step per move. Press Enter/Space to calibrate, release marbles, or continue; Escape returns to the title, Shift+R instantly restarts the current challenge (Level 2 restarts at gap one), and R starts a fresh game.

Build the production version with `npm run build`.

In VS Code, choose **Launch Loom & Micrometer** and press **F5** to start Vite and open the game automatically. From a terminal, run `npm run dev` and open `http://127.0.0.1:5173/`.
