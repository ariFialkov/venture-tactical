# Venture Tactical

A 3D "simulated multiplayer" territory betting game. You stake capital, start businesses
that spread across a real city on their own, and try to stay ahead of five rival firms
that are swallowing each other. You are paid whatever you are worth when the round ends.

Installable PWA, works on phone and desktop. Built with Vite + three.js.

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/ (static, host anywhere over HTTPS)
```

## How a round works

1. Pick a stake. A 4% fee comes off once and the rest is your cash (a $25 stake starts you with $24.00).
2. **Start a business**: tap any free building, or use the Buy in panel, and put in a quarter, half or all of your cash. Every company shows its own odds.
3. From then on the business runs itself. Every few seconds it gets a **result**: usually a modest move up or down, and now and then a **breakout** worth several times what you put in. A breakout's gain is paid straight into your cash, where later results cannot take it back. The business spreads over the nearest free buildings as it grows and gives them up as it shrinks; your cash shows as territory around your headquarters.
4. **Sell** a business at any time to bank what it is worth right now.
5. Two of your businesses that grow into each other **join up** and get results 50% faster (up to 2× with two neighbours). A booming district gets results 50% faster; a quiet one 30% slower. Speed changes the pace, not the odds.
6. Five rival firms hold territory the same way, in proportion to their size. **Every few seconds the biggest rival swallows the smallest firm left** and takes its territory. The HUD always shows the countdown and who is smallest.
7. If the smallest firm is you, you get a seven-second warning. Outgrow the next smallest rival in that time and the predator turns on them instead; otherwise you are **bought out** and paid exactly what your cash and businesses are worth.
8. Tap a rival to **take it over** when you have the cash. Its territory becomes a Growth business of yours and it is out of the race.
9. The round ends when you are bought out, when you cash out, when you run out of capital, or when you are the **last firm standing**. Rounds last under a minute on average.

The whole interface is three buttons: Start, Businesses and Cash out.

### Risk

Every company has its own odds, shown before you buy in, and they are the only thing about it that affects the outcome. The district sets the kind of company; each company then varies around that (how often it breaks out and how far, how often it gains and by how much), fixed by where it stands on the map. The losses are solved last so that every single company is an even bet. Names and trades are decoration.

A typical company of each kind:

| District | Label | Breakout | Up | Down |
| --- | --- | --- | --- | --- |
| Suburbs | Steady | 5%, +60% to +300% | 55%, +6% to +18% | 40%, −18% to −50% |
| Industry | Steady | 4%, +80% to +400% | 54%, +8% to +22% | 42%, −21% to −53% |
| Health | Steady | 3%, +200% to +1,300% | 52%, +6% to +20% | 45%, −31% to −63% |
| Retail | Growth | 6%, +100% to +700% | 48%, +10% to +28% | 46%, −39% to −71% |
| Finance | Growth | 7%, +100% to +1,000% | 42%, +12% to +38% | 51%, −54% to −86% |
| Tech | Moonshot | 3%, +300% to +4,900% | 28%, +15% to +60% | 69%, −52% to −84% |

Every percentage is of what you put into the business, or of its current value if that is lower. So a healthy business moves in steps of its original size, a struggling one shrinks in proportion and never goes below zero, and breakouts stay big. Breakouts are skewed: most land near the low end of the range and a few are far larger.

This shape is deliberate. Results keep coming for as long as a business is held, and if gains compounded they would mostly be given back; paying breakouts into cash makes big wins stick. In a model of whole rounds (results, rivals and the takeover race), putting everything into one retail company ends above the stake about 25% of the time, at 2× or more 15%, 3× or more 10% and 5× or more 4%, and loses most of the stake otherwise. Half the cash in one tech company reaches 10× about 1.3% of the time. Even the calmest companies swing: with half the cash in one suburban company only about one round in nine ends between 0.9× and 1.1×.

### How the return is fixed at 96%

Every tier's report multiplier has a mean of exactly 1, so starting a business, holding it and selling it are all even bets. How often results arrive (joined-up businesses, booming districts) changes how many of those even bets happen per minute, not their average. Taking over a rival is the same bet at Growth odds. Being bought out pays current value, and when it happens depends only on sizes at that moment, never on rolls still to come, so it does not change the average either. The only edge is the 4% fee at the start, which means the long-run return is 96% whichever tiers the player picks, however they size their deals and whenever they sell. Riskier tiers widen the spread of results; they do not change the average. Checked two ways: each risk level's multiplier averages 1.00000 over a million evenly spaced rolls, and 150,000 modelled rounds for each of six play styles returned 94.4% to 97.1% (sampling noise is wide because of the rare large wins).

Net worth is capped at 500× the stake. Near the cap the good outcomes of a report are replaced by a single jump to the cap, with its chance set so the bet stays even.

### How results are fixed before the round

Before the round the game shows a commit, the SHA-256 hash of a secret seed. The roll for result `q` of business `k` is a pure function of `SHA-256(seed:clientSeed:round)`, `k` and `q` (see `src/fair.js`), so it does not depend on timing or on which building was bought. After the round the seed and every business's multipliers are shown under "Round verification".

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
