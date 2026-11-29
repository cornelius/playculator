# ADR 008: the look, loud but readable

**Status**: accepted
**Date**: 2026-11-29

## Context

The first version looked like a generic form. A score app is used at a game night, on a phone, often in dim light, by several people looking at one table.

## Decision

Pop art: flat red, yellow, blue and black on white, Ben-Day dots, thick black lines, Anton for headings, labels and numbers that are announced, Archivo Narrow for everything that is read. A serif next to Anton looked like two designs at once, and a normal-width sans beside the condensed Anton looked wide; Archivo Narrow is a plain grotesque close to its proportions. Both fonts are bundled through `@fontsource` (OFL), so the app works offline and loads nothing from third parties.

The rules the stylesheet follows:

- Text on dots always sits on a shape: a white box with a black border, or the burst. Text set straight on the dots is unreadable. Large headings are the exception.
- The score table is a paper pad: white, clear boxes, a black total row. The leader's column is yellow and has the trophy; ranks are small, names are large.
- The number pad is one sheet of thin lines without boxes; only "done" is coloured.
- Buttons are flat: a thick border and a solid fill, no shadow, never see-through. Blue is the main action.
- Short labels (a game in progress) are small tilted stamps.
- Pale blue dots behind the page are fine under headings and short notes, never under the table or the pad.
- One burst, on the start screen.
- Light only.

## Consequences

Four players with long names do not fit on a narrow phone; names are cut with an ellipsis and the full name is in the header cell's title.
