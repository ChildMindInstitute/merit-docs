---
title: "Try the player"
description: "Play a MERIT task in the browser with the JavaScript player, on a phone or a desktop."
terms: [task, config-file]
sidebar: { order: 6 }
---

[Open the player](../../play/) to play a MERIT task in the browser. It runs the JavaScript player from `packages/merit-player` in [merit-js](https://github.com/ChildMindInstitute/merit-js), which follows the Unity engine's rules as written on [How the engine plays a task](../../reference/engine/). **Play the flanker** starts the preloaded task: the four-type flanker exported by the React builder at merit-builder `55df216` (file sha256 `8ddb449e`), with one welcome screen and sixteen trials. Each trial shows a fixation cross and then a row of five arrows. Tap **Left** or **Right** for the direction of the middle arrow: `<<<<<` and `>><>>` want Left, `>>>>>` and `<<><<` want Right, four of each per session, so each button is right eight times. At the end the page shows each block's CSV ([Player output](../../reference/player-output/) describes the columns). You can also pick your own exported `.txt` file or give a config URL. A file the Unity player would refuse is not played: the page lists the reasons instead. The line at the top names the player commit and the preloaded export. On a phone, turn it sideways for a bigger stage.

## Try the builder

The task above came from the React builder, which you can open too: [the builder](https://childmindinstitute.github.io/merit-js/). Build a task there and press **Export**, then pick the downloaded `.txt` here with the file picker to play it. Instructions and Basic RT trial templates can be made today; the others wait on resource set types the builder does not make yet ([The builder](../) lists them). Your work saves in the builder's browser; its **Import** reads back only the task name and the buttons for now.
