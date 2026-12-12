# Design philosophy — ជំនួយ (JUMNOUY)

> JUMNOUY = "help". Logo: an ID card with a verified shield (`frontend/public/logo.png`).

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

## 7. Two sides, one portal
- **Citizen** signs in by scanning their ID card (checked against government records), then sees **only their own record**. Their home is a **rotating QR** (a new code every ~25 s). The citizen makes no data choices.
- **Government approval decides what each type of institution receives** (12 types, e.g. health centre: HEF + IDPoor + NSSF; hospital: + health record; social office: everything incl. score; school: education; business office: owned businesses; vehicle office: vehicles; commune: residence + civil + lost reports; service counter: applications and their evidence; flood response: flood alerts in the area).
- **Institution** (seeded accounts) signs in and sees a home with **one button: scan**. It gets its type's slice for a short visit; its screen wipes itself at the end of the visit or the moment the citizen ends it. The first institution to scan a code owns it.
- No list of people exists anywhere in the client. The app shows data and does not recommend actions. The citizen sees every scan, and sees all of their own data (including applications, health record, residence and more).
- Motion tells the story of help: hearts flow from institutions to a family, hands lift and hold, a scan hands help on.

- Every record an institution receives carries its identifiers and references, so staff can log against the right record. The slice (which records) is limited by type; the detail is not.

## 8. Checks before calling a screen done
Look at it at **~390 px and ~1280 px**, in **Khmer and English**, in **light and dark**. Nothing moves, nothing overflows, every target is tappable.
