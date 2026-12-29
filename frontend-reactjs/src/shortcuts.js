// Content for the lysn logo's shortcuts popover (see ShortcutsPopover in App.jsx).
//
// WELCOME_TITLE / WELCOME_TEXT: the heading and intro shown at the top of the popover.
//   Blank lines in WELCOME_TEXT become paragraphs. Links use [label](https://url).
//
// SHORTCUTS / TILE_EDITING_HINTS: each row is { keys: string[], suffix?: string, desc: string }
//   - keys: rendered as one or more <kbd> chips, joined by "/" if there's more than one
//   - suffix: optional plain text appended right after the key chip(s), e.g. "+click"
//   - desc: the action description
//
// Keep SHORTCUTS/TILE_EDITING_HINTS in sync with the actual keydown handler and tier mousedown
// handler in App.jsx — this file is documentation of that behavior, not the source of truth for it.

export const WELCOME_TITLE = 'Welcome to lysn';

export const WELCOME_TEXT = `An open-source software for speech transcription, alignment, and annotation.

This tool was created by members of the [Gwilliams Laboratory of Speech Neuroscience](https://gwilliamslab.stanford.edu) in order to more easily generate and revise word- and phoneme-level annotations of speech stimuli.

We hope you find it useful! Before you get started, here are some helpful keyboard shortcuts you should know about:`;

export const SHORTCUTS = [
  { keys: ['Space'], desc: 'Play / pause' },
  { keys: ['L'], desc: 'Toggle loop' },
  { keys: ['R'], desc: 'Force spectrogram refresh' },
  { keys: ['1'], desc: 'Toggle view-only mode' },
  { keys: ['←', '→'], desc: 'Pan the view by 20% of the current span' },
  { keys: ['↑', '↓'], desc: 'Adjust viewing window size' },
  { keys: ['+', '-'], desc: 'Adjust waveform amplitude, or tile text size' },
  { keys: ['Ctrl/Cmd+S'], desc: 'Save the TextGrid to disk' },
  { keys: ['Shift'], suffix: '+click', desc: 'When unlocked: range-select in this tier (keeps other tiers selected), without setting the play region. When locked: same as a plain click.' },
  { keys: ['Ctrl/Cmd'], suffix: '+click (or drag)', desc: 'When unlocked: toggle tiles into/out of a multi-selection across tiers without replacing the selection or setting the play region; drag adds tiles in the starting tier. When locked: same as a plain click.' },
];

export const TILE_EDITING_HINTS = [
  { keys: ['Click'], desc: 'Select one tile exclusively and set the play region to it (replaces any previous multi-selection)' },
  { keys: ['Shift'], suffix: '+click', desc: 'Select an anchored contiguous range in this tier while keeping selections in other tiers' },
  { keys: ['B'], desc: 'Set the review bookmark to the end of the selected tile, or to the playhead. Also moves forward on its own as you edit tiles.' },
  { keys: ['Shift+B'], desc: 'Jump to the review bookmark (same as clicking "Reviewed N%" in the toolbar)' },
  { keys: ['Ctrl/Cmd'], suffix: '+click', desc: 'Add or remove that tile from the multi-selection without clearing others or changing the play region' },
  { keys: ['Ctrl/Cmd+Z'], desc: 'Undo' },
  { keys: ['Ctrl/Cmd+Y'], desc: 'Redo' },
  { keys: ['Ctrl/Cmd+C'], desc: 'Copy the selected tile(s) (edit mode only)' },
  { keys: ['Ctrl/Cmd+V'], desc: 'Paste the copied tile(s) as new tile(s) anchored at playhead (edit mode only)' },
  { keys: ['Delete'], desc: 'Delete the selected tile(s) (edit mode only)' },
  { keys: ['Double-click'], desc: 'On a tile: rename it (opens the label editor). On empty space: create a new tile there and open the label editor for it.' },
  { keys: ['Right-click'], desc: 'Open the context menu — set the review bookmark to the tile end (or cursor time in empty space), or rename, merge, delete, or validate the tile' },
  { keys: ['Click+Drag'], desc: 'On empty space: set a loop selection region. On a tile edge: resize it. On a tile body: move it (or the whole selected group). Edge/body drags snap to nearby boundaries within 10px.' },
  { keys: ['Click+Alt+Drag'], desc: 'Drag a tile edge or body without snapping to nearby boundaries (Alt can be toggled mid-drag)' },
];

// TILE_COLOR_LEGEND: each row is { swatchKey: string, label: string, desc: string }
//   - swatchKey looks up the actual color in TILE_COLOR_SWATCHES (App.jsx) — kept there
//     since that's where the real color constants (EDITED_GREEN, default tile hue) live.
export const TILE_COLOR_LEGEND = [
  { swatchKey: 'default', label: 'No confidence score', desc: 'Default color for a any tile without a confidence score' },
  { swatchKey: 'edited', label: 'Edited / validated', desc: 'A word that was manually created, edited, or marked "Validate word" — always this color regardless of score' },
];
