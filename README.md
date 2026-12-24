# Paw Puppets

A camera game for kids. Make a hand shape and it becomes an animal puppet on your hand, with your
fingers as its ears, horns and beak. There are 15 animals to find, and two or three kids can play
at once.

![The puppets](docs/puppets.png)

## Everything stays in your browser

**The camera picture never leaves your device.** Finding the hands, reading the shapes and drawing
the puppets all happen in the browser, on your own computer or phone.

- **Nothing is sent.** There is no server behind the game, no account and no tracking. The page only
  loads its own files.
- **Nothing is saved.** No pictures, no video, no hand data and no cookies.
- **Your browser enforces it.** A rule in [`index.html`](index.html) stops the page from contacting
  any other site, and a test checks that the rule is there.
- **See for yourself.** Load the page, turn off your internet and press Play. It still works.

If you put the game on a website, the host sees that someone opened the page, as with any website.
It never sees the camera.

## Play

You need [Node.js](https://nodejs.org) 22 or newer, [pnpm](https://pnpm.io) and a camera.

```
pnpm install
pnpm dev
```

Open http://127.0.0.1:18811. To play on a phone, put the output of `pnpm build` (the `dist` folder)
on any static host with https. Browsers only allow the camera on https or localhost.

The cards at the bottom show the shapes to make. Two need both hands: put two open hands side by
side for one, and two claws for the other. Press `L` for live speed numbers.

## How it works

1. `src/tracker.ts` cuts each camera frame into two overlapping zones, so that small hands further
   back are still found. Each zone goes to MediaPipe Hand Landmarker.
2. `src/shape.ts` reads the 21 points of each hand with a tiny neural net.
3. `src/cast.ts` keeps hands apart from frame to frame, smooths them and picks the animal.
4. `src/puppets.ts` draws each animal on the points of the hand itself.
5. `src/stage.ts` shows the picture the hands were found in, not a newer one, so a puppet cannot
   trail its hand.

On an M6 Mac mini it takes about 35 to 50 ms from camera frame to drawn puppet, depending on how
many hands there are.

## Add an animal

1. Pick a hand shape from HaGRIDv2 and add it to `ANIMALS` in `tools/train.py`. Retrain, and give
   `SHAPES` in `src/shape.ts` the same order.
2. Add a typical hand to `src/poses.json`. `tools/poses.py` shows some to choose from.
3. Draw it in `src/puppets.ts` and give it a voice in `src/sound.ts`.

`dev/gallery.html` shows all the puppets at once.

## Train

You need Python with `numpy`, `torch` and `pillow`, and the
[HaGRIDv2](https://github.com/hukenovs/hagrid) annotations (0.7 GB).

```
python tools/extract.py annotations.zip npz
python tools/train.py npz src/shapes.json
```

That takes a few minutes. On 128,494 hands of people it was not trained on, the net is right 99.1%
of the time. `tools/claw.py` prints how far the fingers must bend before an open hand is a lion.

## Test

`pnpm test` runs the unit tests. `dev/eval.html` and `dev/bench.html` run the whole chain on real
photos, which are not in this repository. `python tools/fetch_photos.py testdata.local 5` downloads
some from HaGRID. `node dev/serve.mjs dist 18820` serves a build in a sandboxed frame without
workers.

## Licences

The code is MIT. The hand model is Apache 2.0, and the files made from HaGRIDv2 are CC BY-SA 4.0.
[NOTICE.md](NOTICE.md) says which is which.
