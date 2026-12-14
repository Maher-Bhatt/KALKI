/** Use local monospace fonts so receipts render without a font service. */
export const pixelFont = { className: "font-mono" };

export const PIXEL_STEP =
  "polygon(0 8px, 8px 8px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) calc(100% - 8px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 8px), 0 calc(100% - 8px))";

export const PIXEL_STEP_SM =
  "polygon(0 4px, 4px 4px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px))";

export const PIXEL_SURFACE_STYLE = {
  clipPath: PIXEL_STEP,
  backgroundImage:
    "radial-gradient(rgb(249 115 22 / 0.10) 1px, transparent 1px), repeating-linear-gradient(0deg, rgb(255 255 255 / 0.025) 0 1px, transparent 1px 3px)",
  backgroundSize: "6px 6px, auto",
} as const;
