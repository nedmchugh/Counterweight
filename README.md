# Counterweight

A trebuchet siege game for the browser. Drop the counterweight, let the arm swing, and open the sling
at the right moment. Ten castles, three machines, five stones and one unimpressed siege master.

## Play now

**[Play Counterweight in your browser](https://nedmchugh.github.io/Counterweight/)**

[![A stone strikes the castle of Windy Coast](docs/screenshot.png)](https://nedmchugh.github.io/Counterweight/)

1. Open <https://nedmchugh.github.io/Counterweight/> on a computer, phone or tablet. There is nothing to install.
2. Choose **Begin the siege**.
3. Press **Space**, click or tap to drop the counterweight, and again to open the sling.

## About

The swing, the flight and the falling masonry are all simulated. Nothing nudges the stone: if it
lands on the tower, that is where you threw it.

## How to play

1. Choose a trebuchet and a stone. Heavy stones hurt more, light ones fly farther.
2. Press **Space** to drop the counterweight. Time slows down.
3. Press **Space** again to open the sling. Early throws go high or backward, late ones low and short.
4. Bring the wall down to the mark before you run out of stones.

| Key   | Does                                                    |
| ----- | ------------------------------------------------------- |
| Space | Trigger, release, and move on. So does a click or a tap |
| R     | Start the level again                                   |
| Esc   | Pause, or go back                                       |
| M     | Mute                                                    |

On a phone or tablet, tap anywhere on the field instead of pressing Space.

Stars: one for the breach, one for a shot to spare, one for staying within budget. Winning the last
level opens Endless Siege.

Settings has separate volumes, reduced motion, high contrast, spoken lines, and an assist mode with
slower swings and a glow on the good part of every swing.

## Setup

To run the game from its source instead, you need [Node.js](https://nodejs.org) 22.12 or later.

```sh
npm ci
npm run dev                        # http://localhost:5173
npm run dev -- --host 0.0.0.0      # also reachable from other machines
```

## Docker

`./build-and-run` builds a Docker image from the working folder, serves the game from it with nginx
in the background, and replaces the container from the last run. It needs Docker, but not Node.

```sh
./build-and-run                                     # http://localhost:8080, this machine only
./build-and-run --network                           # also reachable from other machines
./build-and-run --https                             # https://localhost:8443, self-signed
./build-and-run --cert fullchain.pem --key key.pem  # HTTPS with your own certificate
```

| Option                | Does                                                                   |
| --------------------- | ---------------------------------------------------------------------- |
| `--local`             | Accept connections from this machine only (default)                    |
| `--network [ADDRESS]` | Serve on this machine's network address, detected unless given         |
| `--port PORT`         | Publish another port than 8080, or 8443 with HTTPS                     |
| `--https`             | Serve HTTPS, with a self-signed certificate unless `--cert` is given   |
| `--cert`, `--key`     | Serve HTTPS with this certificate and private key (PEM, no passphrase) |
| `--help`              | Show the options                                                       |

`--network` takes one of the machine's own addresses, such as `192.168.1.20`, not a subnet. With it,
the game answers on that address and not on `localhost`.

HTTPS also needs `openssl`, and a normal user who may use Docker and read the key, not root. Browsers
warn about the self-signed certificate. It is kept in `.certs/` and made again when it is about to
expire or does not cover the address. The script does not request or renew real certificates: after
renewing one, run it again with the same options.

```sh
docker logs -f counterweight  # follow the log
docker rm -f counterweight    # stop the game
```

The container does not start again by itself after a reboot.

## Commands

| Command                   | Does                                                           |
| ------------------------- | -------------------------------------------------------------- |
| `npm run dev`             | Development server                                             |
| `npm run build`           | Production build in `dist/`, which can be served from any path |
| `npm run preview`         | Serve the production build                                     |
| `npm test`                | Unit tests with coverage                                       |
| `npm run solve`           | Check that every level is fair and can be won                  |
| `npm run test:e2e`        | Browser tests (first: `npx playwright install --with-deps`)    |
| `npm run test:e2e:docker` | The same in Playwright's Docker image, with nothing to install |
| `npm run lint`            | ESLint and Prettier                                            |
| `npm run typecheck`       | TypeScript                                                     |
| `npm run check`           | Everything CI runs                                             |

The screenshot baselines belong to the Docker image. After an intended change to the art, run
`npm run test:e2e:docker -- --project=chromium --update-snapshots`, and look at the new pictures.

## Architecture

| Folder         | Holds                                                                      |
| -------------- | -------------------------------------------------------------------------- |
| `src/sim`      | Physics: swing, flight, castle. No DOM, no clock, no randomness of its own |
| `src/levels`   | Level data, its checks, the solver and the Endless Siege generator         |
| `src/game`     | States, clocks, scoring and saves                                          |
| `src/narrator` | Shot classifier, script and line picker                                    |
| `src/render`   | PixiJS scene, camera, and the code that paints every texture               |
| `src/audio`    | Synthesized sound                                                          |
| `src/ui`       | Menus and in-game panels in plain HTML                                     |
| `tools`        | The level solver's command line                                            |
| `docker`       | nginx configuration for the Docker image                                   |

A shot is decided by time stamps, not frames. The trigger computes the whole swing ahead. The release
uses the key event's own time stamp to look up the exact launch. See `DECISIONS.md` for the reasons
behind this and for the constants worth adjusting.

## Adding a level

1. Add an entry to `LEVELS` in `src/levels/data.ts`. `src/levels/schema.ts` explains each field.
2. Write at least three introductions for it in `INTROS` in `src/narrator/lines.ts`.
3. For a new landscape, add a theme to `THEMES` in `src/levels/schema.ts`, its look to
   `src/render/themes.ts` and its sounds to `src/audio/ambience.ts`.
4. Give it a place on the map in `MAP_PLACES` in `src/ui/art.ts`.
5. Run `npm run solve`. Move the castle or change `timeScale` until the hit window fits between its
   neighbors, and `strength`, `target` and `budget` until the win does.
6. Run `npm run check`.

## License

[MPL-2.0](LICENSE). Bundled fonts and libraries keep their own licenses, listed in
[THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
