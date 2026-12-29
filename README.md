# Loom & Micrometer

A single-screen 2D HTML canvas game about measuring enchanted yarn in a fantasy weaving loft. The interface and game artwork are rendered on one canvas, with plain JavaScript handling input and scoring.

## Play

1. Install dependencies with `npm install`.
2. Start the local development server with `npm run dev`.
3. Use the on-canvas `± 0.10 mm` and `± 0.01 mm` controls to match the requested thread thickness, then choose **Check the thread**.
4. Weave all five strands to finish the celestial tapestry. Each strand must be within `± 0.02 mm`.

Keyboard: left/right arrows make fine adjustments; hold Shift for coarse adjustments. Press Enter to check the thread or continue.

Build the production version with `npm run build`.
