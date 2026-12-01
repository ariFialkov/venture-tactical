# Venture Tactical

A 3D "simulated multiplayer" betting game. You stake seed capital, steer a startup
through six quarters against a market of rival firms, and either exit at a multiple
of your stake or go bankrupt.

Installable PWA, works on phone and desktop. Built with Vite + three.js.

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/ (static, host anywhere over HTTPS)
```

## How a round works

1. **Outcome draw** (`src/fair.js`) – before the first quarter the payout multiple is
   drawn from the paytable (`TIERS`, ~96.3% RTP) using `SHA-256(seed:clientSeed:round)`.
   The seed's hash is shown before the round and the seed is revealed afterwards.
2. **Director** (`src/main.js`) – plans a noisy valuation path to that fixed end point.
   Each quarter the player picks a Safe / Balanced / Bold move, which sets the size of
   the immediate swing; market events driven by the simulated rival firms (client
   withdrawals, hostile bids, sector booms…) then carry the valuation to the quarter's
   checkpoint. Player choices change the story, never the payout.
3. **Finale** – an exit offer / IPO at the drawn multiple, or a collapse on bust rounds.

`src/scene.js` renders the city: firm towers that grow with valuation, sector
districts where firms open and close offices, deal "couriers", particles and collapse.

## Before real-money use

- Move the seed and outcome draw to a server; the client must never hold the seed.
- Balances here are local play credits.
- The in-game "?" panel states that results are chance-based and rivals are simulated.
  Keep an equivalent disclosure; most gambling regulators require it.
