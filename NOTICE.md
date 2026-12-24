# Licences of the parts

The code is MIT, see [LICENSE](LICENSE). These files are not:

| File | Licence | From |
|---|---|---|
| `src/hand_landmarker.task` | [Apache 2.0](LICENSES/Apache-2.0.txt) | [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) by Google, unchanged |
| `src/shapes.json`, `src/poses.json`, `test/shapes.check.json` | [CC BY-SA 4.0](LICENSES/CC-BY-SA-4.0.txt) | Made from the hand landmarks in [HaGRIDv2](https://github.com/hukenovs/hagrid) |

## HaGRIDv2

By Anton Nuzhdin, Alexander Nagaev, Alexander Sautin, Alexander Kapitanov and Karina Kvanchiani,
under [their variant of CC BY-SA 4.0](https://github.com/hukenovs/hagrid/blob/master/license/en_us.pdf),
without warranties. They do not endorse this project.

What was changed: `src/shapes.json` is a small neural net trained on the landmarks.
`src/poses.json` and `test/shapes.check.json` hold a few single hands, rescaled.
None of the dataset's photos are in this repository.

## Installed with npm

`@mediapipe/tasks-vision` is Apache 2.0. The font Fredoka, from `@fontsource/fredoka`, is OFL 1.1.
