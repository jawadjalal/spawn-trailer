# spawn-trailer

Give it a game on [Spawn](https://spawn.co). It makes the trailer out of clips the game's own players already recorded.

```sh
npx github:jawadjalal/spawn-trailer https://www.spawn.co/@j/the-ninth-bell --song your-song.mp3
```

A few minutes later there's a `trailer.mp4`: 1080p, about 25 to 30 seconds, cut on the beat.

You need [Node](https://nodejs.org) 20 or newer and [ffmpeg](https://ffmpeg.org). There's nothing else to install, no account and no key.

## Why

A trailer filmed by a script mostly shows a menu, or somebody standing still. But when a player keeps a clip, something happened in it. So this looks there.

## What it does

1. Reads the game's page and downloads the players' clips.
2. Measures every tenth of a second: how much moves, and how loud it is.
3. Listens to your song and finds its beat and its drop.
4. Cuts a calm walk in, puts the best moment on the drop, then the other moments.
5. Fills a wall with nine fights, one a hit, then flies into the ninth. It needs three clips for that.
6. Sets the game's own tagline and name in huge letters, one word at a time, lit by the game that plays inside them.

Menus, score screens and bare sky are measured too, and lose.

No AI model is involved. The same clips and song give the same cut.

## It isn't a Spawn game?

Give it a folder of clips instead. At least two, wide, longer than 4 seconds.

```sh
npx github:jawadjalal/spawn-trailer ./clips --title "My Game" --line "out now" --words "one more run|or not" --song song.mp3
```

## Change the cut

The first cut is a start. Next to the film you get:

- `clips.jpg`: every clip, one frame a second, one row each
- `trailer.json`: every shot, with its clip, where it starts in ms, and how many beats it lasts. The `wall` has eight `tiles` round its edge

Change `trailer.json`, then:

```sh
npx github:jawadjalal/spawn-trailer again trailer-the-ninth-bell
```

| Option | What it does |
| --- | --- |
| `--song file` | the song. Without one you hear only the game |
| `--drop ms`, `--bpm n` | when the drop or the beat was found wrong |
| `--title`, `--line` | the name at the end, and the small line under it |
| `--words "a\|b"` | up to three short lines before the drop. `--words ""` for none |
| `--skip c2,c5` | clips to leave out |
| `--font file` | your own .ttf or .otf |
| `--out folder` | where everything goes |

## Where it falls short

- It knows where something happened, not what. It can't tell a win from a loss, so look at the film before you post it.
- The beat was right on all five songs I tried, and the drop on four. On the fifth it was one beat early. That's what `--drop` is for.
- Some game pages show no clips. Record a few yourself and give it the folder.
- Upright clips are left out.

## Before you post one

The clips belong to the people who made and played the game, so ask them. The song needs a licence that covers you. None of either is in this repo.

This isn't made by Spawn.

## Licence

The code is [MIT](LICENSE). The font is [Dela Gothic One](https://github.com/syakuzen/DelaGothic), under the [Open Font License](font/OFL.txt).
