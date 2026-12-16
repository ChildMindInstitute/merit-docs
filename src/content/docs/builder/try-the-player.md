---
title: "Try the player"
description: "Play a MERIT task in the browser with the JavaScript player, on a phone or a desktop."
terms: [task, config-file]
sidebar: { order: 6 }
---

[Open the player](../../play/) to play a MERIT task in the browser. It runs the JavaScript player from `packages/merit-player` in [merit-js](https://github.com/ChildMindInstitute/merit-js), which follows the Unity engine's rules as written on [How the engine plays a task](../../reference/engine/). **Play the flanker** starts the preloaded task: the colour-fixed flanker exported by the React builder at merit-js `59284d6`, with one welcome screen and eight trials. Each trial shows a fixation cross and then a row of arrows. Tap **Left** or **Right** for the direction of the middle arrow. In this test file both stimuli (`<<<<<` and `>><>>`) have a middle arrow pointing left, so Left is the correct answer on every trial. At the end the page shows each block's CSV ([Player output](../../reference/player-output/) describes the columns). You can also pick your own exported `.txt` file or give a config URL. The line at the top names the player commit and the preloaded export. On a phone, turn it sideways for a bigger stage.
