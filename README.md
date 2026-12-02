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
company in one industry, grow it through the industry web, and are paid whatever it is
worth when the exit comes.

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
- **Ending.** Net worth arrives at its final value and holds there while a buyer values
  the company; you are paid exactly that. There is no crash to zero.

### How this ties to the fixed result

1. **Outcome draw** (`src/fair.js`) – before the round, `SHA-256(seed:clientSeed:round)`
   picks a payout band from `TIERS` and a point inside it, so results are uneven amounts
   (never zero; lowest band 0.04×–0.40×; ~95% RTP). The seed's hash is shown before the
   round and the seed is revealed afterwards.
2. **Plan** (`plan()` in `src/main.js`) – picks the round length, a growth curve and a
   list of timed market shocks that add up to exactly the drawn result.
3. **Simulation** (`tick()`) – net worth follows `plan + offset`. Player moves shift value
   between cash and assets and push `offset` up or down (a pay-off now, repaid through
   slower market growth as it decays). Success rolls on risky moves are real, but only
   affect the path.
4. **Settle** – in the last seconds the books lock, `offset` drains away and net worth
   rests on the drawn result; the exit deal is signed at that value.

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
