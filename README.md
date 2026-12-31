<img src="assets/icon.svg" width="64" height="64" alt="">

# Durak

The Russian card game where nobody wins and the last one with cards is the fool, for two to six people, each on their own phone. It runs at [durak.nicolas-mahn.de](https://durak.nicolas-mahn.de): open a table, send the link, and bots take the seats that stay empty. It is the sister of [Kanaster](https://github.com/NicolasMahn/kanaster) and shares its look and structure.

## The rules worth knowing

The app explains all rules in German, in the menu at the table. The options follow [Durak Online](https://play.google.com/store/apps/details?id=com.rstgames.durak): 24, 36 or 52 cards, passing on or off, everybody or only the neighbours throw in, a draw or always a loser, and time to think.

- An attack has at most five cards until the first one of the round was beaten, then six, and never more than the defender holds.
- The attacker has their say first. Then the others may throw in.
- The lowest trump begins every round.

Cheating is an option with three steps: nobody cheats, wrong cards, or every trick. The tricks are to make a card disappear, slip one to somebody, swap a trump with the open one, and look at a hand.

- A wrong card can be pointed out while it lies on the table. A trick can be exposed until the next attack ends.
- Whoever is caught takes it back and must play fair for the rest of the round. A wrong accusation costs one card, and the same promise.
- There is one trick per attack, and the last card cannot disappear.
- What nobody noticed comes out when the round is over.

## Reactions

Everybody at the table can send one of eight reactions at any time, also when it is not their turn. They are playing cards with a face, drawn for this game in `src/web/table/ReactionArt.tsx`, so they look the same on every phone. The server decides who sent it and passes it on to that table, at most one every two seconds per player. A reaction is never saved or sent again, so it does not turn up after a reconnect.

## How it is built

| Folder       | What it does                                                                        |
| ------------ | ----------------------------------------------------------------------------------- |
| `src/game`   | The rules as pure functions, and the bots. Knows nothing about network or screen.   |
| `src/server` | Tables, seats and connections. Deals the cards and judges every move.               |
| `src/web`    | The React interface. Uses the same rule checks to explain a move before it is made. |
| `src/shared` | The messages between the two.                                                       |

ESLint enforces these borders. The browser only ever receives what its player may see (`viewFor`), and the bots decide from the same view. A trick reaches the others only as a glimpse without the card. The table shows it once, for a moment and in the colour of cheating, and waits with that for a player whose screen was off.

Each table is a small JSON file in `DATA_DIR`, so games survive a restart. Tables nobody used for 14 days are deleted. When the saved shape changes, raise `FORMAT` in `src/server/store.ts`.

## Working on it

```sh
npm install
npm run dev        # http://127.0.0.1:5190
npm run check      # types, lint, formatting
npm test           # rules, 1,872 whole rounds with every option, how strong the bots are, and the server over real connections
npm run test:e2e   # the interface in a browser
```

Every pull request gets a comment with the changed lines that no test reached, in the rules, the server and the interface. It does not block a merge, and a line that was reached is not proven right. To see it before pushing, with [uv](https://docs.astral.sh/uv/):

```sh
npm run coverage unit
npm run coverage browsers
uvx diff-cover coverage/*/lcov.info --compare-branch origin/main
```

ESLint also refuses functions with more than 20 branches. `eslint-suppressions.json` lists the three that were there before. After splitting one, run `npx eslint . --prune-suppressions`.

Every merge to `main` goes live once its checks have passed. `gh workflow run CI --ref <branch>` puts a branch live to try it there, until the next merge. The game shares the web server with other sites and costs nothing extra. Its address is `web-server/caddy/sites/durak.caddy` in the [devops](https://github.com/NicolasMahn/devops) repository, which owns that server's Caddy.
