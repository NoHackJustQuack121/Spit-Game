# Spit

A fast two-player card game against a bot, in a pixel arcade style. There are no turns: clear your five piles before the bot clears its own.

## Play

Open `index.html` in a browser. There is nothing to install.

- Drag a card onto a pile, or click it and then click a pile that turns green.
- Keyboard: `1` to `5` picks a pile, left and right arrows play it on a shared pile.

## Rules

- A card goes on a shared pile if it is one higher or one lower. Aces go next to both kings and twos.
- Matching cards can be stacked on each other. A stacked set always moves and plays together.
- The top of a pile can move into an empty spot.
- When nobody can move, both players flip a card from their spit piles.
- Clear your piles first and you choose which shared pile to keep. The other player gets the other one.
- If you have no spit pile left and clear your piles first, you win the game.

The menu has bot speed, setup (1-1-6-1-1 or 1-2-3-4-5), game length, and shuffling between rounds.

## Files

- `index.html`: the table, controls, bot timing and art
- `engine.js`: the rules, with no drawing code, so a server can reuse it for online multiplayer
- `test.js`: rule checks and simulated full games

## Test

Needs [Node.js](https://nodejs.org).

```
node test.js 100
```

The number is how many games to simulate for each combination of settings.

## Next

- Online two-player games
