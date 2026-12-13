# JUMNOUY · ជំនួយ

**Connecting ministry data so shock-affected families get help in time.**

A person shows a short-lived QR code. An institution scans it, the person approves with a PIN, and the institution sees
only what its type needs, for ten minutes. Built on the CamDX **sandbox**: all data is synthetic, and photos and the
face check are simulated.

## Run it

You need Docker with Compose, and a CamDX sandbox team token.

Copy `.env.example` to `.env` and put the token after `CAMDX_TOKEN=`. Then:

```bash
./run.sh deploy start
```

It builds, waits until the app is ready and prints the address: **http://127.0.0.1:18732**.
Stop it with `./run.sh deploy stop`.

On Windows without a Bash shell, use `docker compose up -d --build` and `docker compose down` instead.

## Try it (about 3 minutes)

Use two windows, one normal and one private, so both sides can be signed in. The app starts in Khmer; tap **EN** at the
top for English.

1. **Citizen (first window).** Choose *Citizen* → *Scan ID card* → *Image*, and upload
   `demo/id-cards/0135_MAO-Pisey_ok.png`. The first time, run the face check (demo) and choose any 6-digit PIN.
2. **Institution (private window).** Choose *Institution* and sign in with code `HP-01`, passcode `demo-hp01`
   (a hospital). Open the scanner.
3. **Scan.** Take a screenshot of the citizen's QR and upload it in the scanner with *Image*, within a minute.
4. **Approve** in the citizen window with your PIN. The hospital now sees that person's records.

More cases:

- *Don't approve*: the institution gets no data.
- Sign in as `SW-01` / `demo-sw01` (social office) to see a different set of records.
- Upload `demo/id-cards/0083_PHAN-Sophea_expired.png`: the card is refused.

To scan with a phone camera instead, the app must be served over HTTPS (for example through a tunnel).

## More info

| You want | Read |
|---|---|
| Why it works this way | [docs/design_philosophy_v2.md](docs/design_philosophy_v2.md) |
| How data moves, animated (open in a browser) | [docs/data_flow.html](docs/data_flow.html) |
| Architecture, security and known limits | [docs/technical.md](docs/technical.md) |
| The 35 CamDX endpoints used | [docs/technical.md, section 6](docs/technical.md#6-camdx-api-usage) |
| Every field of every endpoint | [docs/technical.md, section 10](docs/technical.md#10-field-reference) |
| All institution accounts and what each sees | [demo/institutions.md](demo/institutions.md) |
| All demo ID cards and expected results | [demo/README.md](demo/README.md) |
