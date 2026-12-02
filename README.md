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

It plays as an idle tycoon sim built on the original design document: you found a
company in one industry, grow it through the industry web, and decide which exit offer to
take.

- **Founding.** Once the city is drawn you choose an industry (12 to start from;
  Technology must be unlocked in play), a sub-industry for your first venture, and how the
  stake is allocated (property, people or cash). Cities favour different industries
  (Hospitality booms in Paris and Dubai, Finance in London, and so on).
- **The industry web** (`EDGES` in `src/main.js`). Industries are linked by easy, medium
  and hard branches. You unlock a neighbour by building up venture levels in an industry
  you already have, then paying a fee. A *phantom branch* (earned by a monopoly or by
  completing all milestones) unlocks any industry.
- **Synergy and monopoly.** Each venture earns +15% for every neighbouring industry you
  also operate in (up to 3), +25% in your home industry, and +50% if you hold more than
  half of that industry in the city.
- **Districts host industries.** Each of the five districts hosts two to four industries;
  you can only start a venture where one of your unlocked industries lives. Real Estate
  lets you buy any building.
- **Tap anything on the map**: a free building to start a venture there, a rival's
  building for a hostile bid, your own building or a firm's tower to manage it.
- **The bottom menu**:
  - *Portfolio* – every asset by industry with its signature move (flash sale, viral
    stunt, supply contract, hedge…), Upgrade and Sell.
  - *Districts* – which industries each hosts, market heat, your share; start ventures.
  - *Rivals* – licensing deal, partnership, merger, competing product, lawsuit, poach,
    hostile bid, hostile takeover, plus covert espionage and rumours.
  - *HQ* – Overview (milestones, where your money is), Web, Team, Money, Covert, Inbox.
- **News** (interest rates, strikes, breakthroughs…) heats up and cools down industries.
- **Covert moves** pay well but can get you caught: a fine and a lock-out.
- **Threats** are announced a few seconds ahead and can be defended, hedged, or headed off
  by a partnership or lawsuit.
- **Exit offers.** The company starts at 30% of the stake and grows until a buyer makes
  an offer. Take it and that is your payout. Hold out and the next offer may be bigger,
  but one offer is the hidden peak: hold past it and your value falls. On the way down
  there may be a smaller rescue offer or two; otherwise the company goes to zero.
  Offers wait for your decision (no timer).

### How this ties to the fixed script

1. **Script draw** (`src/fair.js`) – before the round, `SHA-256(seed:clientSeed:round)`
   seeds `buildScript()`, which lays out the whole ladder: the offers on the way up (the
   last one is the peak) and any rescue offers after it. The seed's hash is shown before
   the round; the seed and ladder are revealed afterwards.
2. **RTP 96%.** A first offer arrives in 92% of rounds, worth 0.55×–1.54× the stake
   (0.92 × mean 1.043 = 0.96). After each declined offer the next is `g` times bigger
   with probability `(1 − S) / (g − S)`, where `S = 0.3` is the expected rescue value past
   the peak. That makes holding and taking equal in expectation at every offer on the way
   up, so every strategy returns 96% unless it refuses rescue offers (which returns less).
   Simulated over 3M rounds: taking the 1st, 2nd or 3rd offer each returns 96.0%.
3. **Simulation** (`startSeg()` / `tick()`) – net worth is walked from one scripted level
   to the next with growth, news and shocks. Player moves shift value between cash and
   assets and push net worth off the path for a while (`R.offset`); success rolls on
   risky moves are real but only affect the path. The only decision that changes the
   payout is which offer is taken.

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
- The server must also own the offer decisions (take / hold) and persist a round in
  progress: today a round abandoned mid-way simply loses the stake.
