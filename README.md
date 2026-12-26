# Spit

A fast two-player card game in a pixel arcade style. Play the bot, or a friend online with a room code. There are no turns: clear your five piles before the other player does.

## Play

**Against the bot:** open `index.html` in a browser. There is nothing to install.

**Online:** run the game server (needs [Node.js](https://nodejs.org) 18 or newer), then open http://localhost:3000.

```
npm install
npm start
```

To play over the internet, put it on a host that runs Node. `render.yaml` sets it up for Render: make a new Blueprint there and choose this repo. If the page is hosted somewhere else, such as GitHub Pages, put the server's address in `SERVER` in `game.js`.

- Drag a card onto a pile, or click it and then click a pile that turns green.
- Keyboard: `1` to `5` picks a pile, left and right arrows play it on a shared pile, space calls Spit online.

## Rules

- A card goes on a shared pile if it is one higher or one lower. Aces go next to both kings and twos.
- Matching cards can be stacked on each other. A stacked set always moves and plays together.
- The top of a pile can move into an empty spot.
- Against the bot, both players flip a card from their spit piles when nobody can move.
- Power cards: a Triple earns one and Quads earn two, up to three at a time. Freeze stops your opponent for 2.5 seconds, Wild makes your next card fit anywhere, Shove moves a card onto their biggest pile, and Fresh puts a new card on your shared pile.
- Bot ladder: seven bots, one round each, and one loss ends the run. Beating a bot wins its table. You can practice against any of them without affecting your run.
- Tables: each has a curse that only hits the opponent of the player who brought it. The menu can turn powers and curses off for plain Spit.
- Online, the game never tells you that you are stuck or have a move. Press Spit when you think you are out. When both players have, new cards flip. If one player has called and the other does nothing for 10 seconds, they flip anyway.
- Online, a player who leaves or does nothing for 15 seconds loses the match. There is a 5 second warning. A dropped connection has 10 seconds to come back.
- Clear your piles first and you choose which shared pile to keep. The other player gets the other one.
- If you have no spit pile left and clear your piles first, you win the game.

The menu has bot speed, setup (1-1-6-1-1 or 1-2-3-4-5), game length, and shuffling between rounds. History, also in the menu, keeps your wins, losses and game times. It is saved in the browser you play in, not on a server.

## Files

- `index.html`: the page and its styles
- `game.js`: the table, controls, bot and online play
- `curses.js`: what each table does to the other player, used by both the page and the server
- `tables.js`: the animated tables, their colors, card backs and music moods. A random one is drawn each game, and the Furnace is only for the Hard bot
- `sounds.js`: sound effects and music, all made in code, with no audio files
- `engine.js`: the rules, used by both the page and the server
- `server.js`: the online game server. It holds the real cards, so players can't see hidden ones or make illegal moves
- `test.js`, `server-test.js`: rule checks and full matches played automatically

## Test

```
node test.js 100
node server-test.js
```

## Before a real launch

- Remove the test shortcut in `game.js`: typing `unlock` on the table screen wins every table
- Won tables are saved in the player's browser, and the server trusts the page about them. Accounts would fix that
