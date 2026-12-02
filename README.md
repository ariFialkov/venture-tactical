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

It plays as an idle tycoon sim. Your stake buys an HQ and a first office (together
worth 30% of the stake); from there net worth grows (and sometimes drops) until an exit
or a crash ends the round.

- **Choose your industry.** Once the city is drawn you pick what your company does
  (Tech, Energy, Biotech, Retail or Finance). That sets your product, your home district
  and your place in the supply chain.
- **The industry web.** Energy → Tech → Retail → Finance → Biotech → Energy. Offices in
  your core industry earn +50%; any office whose supplier industry you also own earns
  +30% (income, growth share and move pay-offs). You can pivot to another core later.
- **Net worth = cash + assets.** Assets are your HQ, offices (by industry), real estate
  (buildings outside the industry districts) and subsidiaries (rivals you bought).
- **Tap anything on the map**: a free building to buy it (price depends on its size), a
  rival's building to launch a hostile bid, your own building or a firm's tower to manage it.
- **The bottom menu** controls everything:
  - *Portfolio* – every asset by category, each with Use / Upgrade / Sell buttons. "Use"
    differs by kind: product launch (Tech), supply contract (Energy), clinical trial
    (Biotech), flash sale (Retail), hedge (Finance), lease (real estate), dividend (subsidiary).
  - *Districts* – market heat and how each relates to your business; flies the camera
    there; open an office or run a marketing blitz.
  - *Rivals* – trade deal (pays more with a supply-chain partner), partnership, merger
    (needs a partnership, 80%), poach talent (70%), hostile bid for a building (50%),
    hostile takeover (35%).
  - *HQ* – Overview (where your money is, what is in effect), Strategy (the industry web,
    pivot), Team (engineers, sales, lawyers), Finance (seed / growth rounds) and Inbox
    (event log and pending threats).
- **Threats** are announced a few seconds ahead and can be defended for a fee, by a hedge, or by a partnership.
- **Exit buzz** sometimes builds before the end, sometimes there are false alarms, and sometimes the end is a surprise.
- **Ending:** an acquisition or IPO at a premium or haircut to your net worth, or a crash that seizes everything.

### How this ties to the fixed result

1. **Outcome draw** (`src/fair.js`) – before the round the payout multiple is drawn from
   the paytable (`TIERS`, ~96.3% RTP) using `SHA-256(seed:clientSeed:round)`. The seed's
   hash is shown before the round and the seed is revealed afterwards.
2. **Plan** (`plan()` in `src/main.js`) – picks the round length, a pre-exit net worth
   near the drawn result, a growth curve, and a list of timed market shocks that add up to it.
3. **Simulation** (`tick()`) – net worth follows `plan + offset`. Player moves shift value
   between cash and assets and push `offset` up or down (a pay-off now, repaid through
   slower market growth as it decays). Success rolls on risky moves are real, but only
   affect the path.
4. **Ending** – the deal premium/haircut is whatever makes the payout equal the drawn
   multiple exactly; on bust rounds the crash takes everything.

## The map

Each round is played in a randomly drawn city (never the same twice in a row), over a dense, gridded, stylised model of a real city. Cities are
data (`src/cities.js`): river or coastline shape, parks, avenues, bridges, neighbourhoods
(position, skyline height, building mix, roof style, and the industry they stand for),
landmarks and HQ sites. `src/scene.js` turns that into a few thousand instanced
buildings with shader-drawn windows, traffic and boats; `src/landmarks.js` holds the
low-poly landmark models.

| City | Recognisable structure | Industry neighbourhoods |
| --- | --- | --- |
| London | Thames with the Isle of Dogs loop, Big Ben, London Eye, St Paul's, Gherkin, Shard, Tower Bridge, Battersea Power Station | The City (finance), Shoreditch (tech), King's Cross (biotech), West End (retail), Battersea (energy) |
| Paris | Seine with both islands, Haussmann blocks, avenues radiating from the Arc de Triomphe, Eiffel Tower, Louvre, Notre-Dame, Sacré-Cœur on its hill | Bourse (finance), Sentier (tech), Quartier Latin (biotech), Champs-Élysées (retail), La Défense (energy) |
| New York | Manhattan between the Hudson and East River, long avenue blocks, Central Park, Broadway, Empire State, Chrysler, One WTC, the East River bridges, Statue of Liberty | Wall Street (finance), Silicon Alley (tech), Kips Bay (biotech), SoHo (retail), Long Island City (energy) |
| Tokyo | Tokyo Bay, Sumida River, Imperial Palace grounds, Tokyo Tower, Skytree, Senso-ji, Rainbow Bridge, Odaiba | Marunouchi (finance), Shibuya (tech), Nihonbashi (biotech), Ginza (retail), Toranomon (energy) |
| Hong Kong | Victoria Harbour between Kowloon and the Island, the Peak and hills behind a strip of thin towers, IFC, ICC, Bank of China | Central (finance), Kwun Tong (tech), Science Park (biotech), Causeway Bay (retail), Kwai Chung (energy) |
| San Francisco | Peninsula with the Golden Gate and Bay bridges, Alcatraz, Market Street diagonal, pastel houses, Twin Peaks, Transamerica Pyramid | Financial District (finance), SoMa (tech), Mission Bay (biotech), Union Square (retail), Dogpatch (energy) |
| Dubai | Gulf coast, Palm Jumeirah, the Creek, Marina and Canal, Sheikh Zayed Road, Burj Khalifa, Burj Al Arab, desert | DIFC (finance), Internet City (tech), Healthcare City (biotech), Downtown (retail), Jebel Ali (energy) |
| Sydney | Harbour with its coves, Opera House, Harbour Bridge, Darling Harbour, terracotta-roofed suburbs | CBD (finance), Pyrmont (tech), Camperdown (biotech), Paddington (retail), North Sydney (energy) |

Firms "take over" real buildings in a neighbourhood (they turn the firm's colour) and
HQ towers grow with valuation. Camera: drag to pan, pinch/scroll to zoom, two fingers or
right-drag to rotate; the top-bar buttons jump to your HQ or the whole city.

To add a city, add an entry to `CITIES`; new landmark types go in `landmarks.js`.

## Before real-money use

- Move the seed and outcome draw to a server; the client must never hold the seed.
- Balances here are local play credits.
- The in-game "?" panel states that results are chance-based and rivals are simulated.
  Keep an equivalent disclosure; most gambling regulators require it.
