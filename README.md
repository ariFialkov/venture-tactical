# Venture Tactical

A 3D "simulated multiplayer" betting game. You stake capital, buy and sell businesses
across a real city alongside rival firms, choose how much risk to take, and cash out
for whatever your portfolio is worth.

Installable PWA, works on phone and desktop. Built with Vite + three.js.

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/ (static, host anywhere over HTTPS)
```

## How a round works

1. Pick a stake. A 4% fee comes off once and the rest is your capital (a $25 stake starts you with $24.00).
2. Every building in the city is a business (a few are vacant lots). Tap one to see its **risk tier**, price and odds, and buy it if you have the cash. The Market panel and the coloured price tags on the map are a few ready-made picks.
3. Each business **reports results three times**, a few seconds apart. Every report moves its value up or down. After the third it has matured and stops changing.
4. Sell any business at any time for what it is worth right now. That frees the cash for another deal.
5. A vacant lot lets you expand a business you already own: the price is added to its value and it gets two more reports.
6. Five rival firms grow alongside you. **Every few seconds the biggest rival swallows the smallest firm left** and grows by its size. The HUD always shows the countdown and who is smallest.
7. If the smallest firm is you, you get a seven-second warning. Outgrow the next smallest rival in that time and the predator turns on them instead; otherwise you are **bought out** and paid exactly what your cash and businesses are worth.
8. Tap a rival to **take it over** when you have the cash. It joins your portfolio as a Growth business and is out of the race.
9. The round ends when you are bought out, when you cash out, when you run out of capital, or when you are the **last firm standing**. Rounds last under a minute on average.

The whole interface is three buttons: Market, Portfolio and Cash out.

### Risk tiers

The risk tier is the only thing about a business that affects the outcome. Names, industries, staff, floors and districts are decoration.

| Tier | Report goes up | Report goes down | Bust | Best case over 3 reports |
| --- | --- | --- | --- | --- |
| Steady | 80%, +5% to +13% | 20%, −24% to −48% | never | ×1.4 |
| Growth | 58%, +25% to +65% | 42%, −44% to −80% | never | ×4.5 |
| Moonshot | 30%, +100% to +260% | 40%, −45% to −75% | 30% | ×46.7 |

### How the return is fixed at 96%

Every tier's report multiplier has a mean of exactly 1, so every purchase, every hold and every sale is an even bet. Taking over a rival is the same bet at Growth odds. Being bought out pays current value, and when it happens depends only on sizes at that moment, never on rolls still to come, so it does not change the average either. The only edge is the 4% fee at the start, which means the long-run return is 96% whichever tiers the player picks, however they size their deals and whenever they sell. Riskier tiers widen the spread of results; they do not change the average. Simulating three million rounds for each of seven very different play styles (all Steady, all-in Moonshot, cutting losers early, banking winners early, random mixes) gave 95.9% to 96.2% for every one. A further 1,000 rounds played inside the real game with the takeover race running (four play styles) averaged 0.92 to 1.02 of the stake, each within sampling error of 96%.

Net worth is capped at 500× the stake. Near the cap the good outcomes of a report are replaced by a single jump to the cap, with its chance set so the bet stays even.

### How results are fixed before the round

Before the round the game shows a commit, the SHA-256 hash of a secret seed. The roll for report `q` of deal `k` is a pure function of `SHA-256(seed:clientSeed:round)`, `k` and `q` (see `src/fair.js`), so it does not depend on timing or on which building was bought. After the round the seed and every deal's multipliers are shown under "Round verification".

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
- Rival sizes and takeover timing are simulated in the browser with ordinary random
  numbers. They decide when a round ends, so they must move to the server too.
- The server must also own every buy, sell and report, and persist a round in
  progress: today a round abandoned mid-way simply loses the stake.
