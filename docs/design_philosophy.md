# Design philosophy — ឆ័ត្រ (Chhat)

> Placeholder name and logo (an umbrella: protection). Change freely.

A family hit by a shock should see where to go in one glance. Every rule below serves that.

## 1. Picture first
- A picture comes before any sentence: icon, pill, number, progress bar or drawing.
- Status is never colour alone. Always icon + colour + a one-word label.

## 2. Say little
- A screen has a title and **at most one short line (~10 words)**. No paragraphs.
- Anything longer goes behind the **"!"** hint. Nothing explanatory stays on screen.
- Labels are one or two words, named by what the thing *is* ("Clinic", never "Check-in portal").
- Exception: lesson-style body text, if we ever add it.

## 3. Khmer first
- Khmer is the default language; English is one tap away.
- Khmer is written short and natural, **not translated word for word**.
- Every Khmer string is a draft until a native speaker reviews it.
- Switching language must not move anything (stable layouts, below).

## 4. Phone first, stable layout
- Design at **~390 px**. Desktop is the same layout with more room (centred, max width).
- Switching language or theme never shifts a layout. Labels sit in fixed-height slots.
- Nothing overflows sideways. Wide content scrolls **inside its own box**, and scrolling rows get **arrow buttons**.
- Tap targets are **36–44 px**.
- Scenes are **one SVG drawing** scaled to the space it gets. The **home page fits one screen**.
- In the installed app: navigation moves to the **bottom bar**, the **logo stays on top**.

## 5. Colour: neutral surfaces, three accents
- Surfaces and text are black and white. Accents are **blue, teal and amber** only.
  - Teal = has it. Amber = waiting / needs attention. Neutral grey = none.
  - Blue = brand and actions.
- All colour comes from **tokens** (CSS variables). A screen never hard-codes a colour, so it follows light and dark on its own.
- **Theme is changeable** (a palette is one block of tokens). Default: **pastel blue**.
- **Every theme has a dark twin.** Light and dark are chosen separately from the palette.

## 6. Trust, in the interface
- Official ministry answers and our own suggestions are **never mixed**: official = solid card with the ministry named; suggestion = dashed card labelled "Suggestion".
- No consent, no data. The consent state is always visible and one tap to revoke.
- Every access is logged and visible to the citizen.
- We store consent and the access log only. Ministry data is fetched, shown and dropped.

## 7. Checks before calling a screen done
Look at it at **~390 px and ~1280 px**, in **Khmer and English**, in **light and dark**. Nothing moves, nothing overflows, every target is tappable.
