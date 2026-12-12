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
- Show records as the ministries hold them, with the ministry named. **No suggestions or recommendations.**
  The one computed value is the social office's priority score, and it is our own formula.
- **No approval, no data.** A scan only asks; the citizen approves with their PIN or refuses.
- Every visit is visible to the citizen, and one tap ends it.
- We store access control and the access log only. Ministry data is fetched, shown and dropped.
- Anything simulated says so on screen (the face check).

## 7. Two sides, one portal
- **Citizen** signs in with their ID card (checked against government records) and a 6-digit PIN; the first time, a
  simulated face check comes before choosing the PIN. They see **only their own record**. Home is a **rotating QR**.
- **The institution's type decides what it asks for** (12 types); the citizen approves or refuses the whole request.
- **Institution** (seeded accounts) has a home with **one button: scan**. After approval it sees the person as an
  **ID card**, then its type's records, for a short visit. The screen wipes itself when the visit ends.
  The first institution to scan a code owns it.
- No list of people exists anywhere in the client.
- **Internal record IDs are never shown.** Dates, amounts, plates and the ID card number are.
- The home drawing tells the product's story: ministry records, your approval, then the institution. No text in it.

## 8. Checks before calling a screen done
Look at it at **~390 px and ~1280 px**, in **Khmer and English**, in **light and dark**. Nothing moves, nothing overflows, every target is tappable.
