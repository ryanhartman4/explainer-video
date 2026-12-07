# Stage: the film engine and its tools

`video/stage.js` draws the film; `tools/` time it, look at it, check it and render it. No dependencies beyond a
Chrome and ffmpeg. The worked example is `assets/demo/bloom/video/film.html` in this skill: read it before writing
a film, and copy from it. For a film whose picture is 3D (points, simulations, a space), `references/stage3d.md`
adds a three.js point layer under the stage; everything here still applies.

Contents: the idea · a film file · when (paragraphs) · where (scenes) · things · animating · camera · a picture with depth · a map · text helpers ·
numbers, code, charts, canvas · sound hits · the tools · splitting a long film · traps

## The idea

**A film is a pure function of time.** Every animated value is a track: a base value plus keyframes "from time t,
go to v over dur". `film.seek(t)` evaluates every track at t and writes the page. So any frame can be drawn in any
order and has the same state, the order you write the code in does not matter (keyframes sort by time), and there
is no playback state to get wrong. (Chrome's pixels can still differ by a hair with the frame drawn before, where a
thing sits at a fraction of a pixel; the tools repaint the whole frame before each capture, and `render.mjs` gives
each page a fixed order of frames, so a render can be repeated exactly.) Never use `Math.random()` (use `Stage.rng(seed)`), `Date`, timers or CSS
animations: they would make a frame depend on something other than t.

**Times come from words.** `p.at("fault lines")` is the second the narrator says those words. Never type a clock
time. Before the voice exists the clock is a placeholder at normal speaking pace; after recording, rerun
`node tools/clock.mjs` and every cue moves to the real word.

Coordinates are pixels on the 1920 by 1080 frame, origin top-left. A film with a vertical cut has a second film
file composed for a 1080 by 1920 frame: see "A vertical cut" below.

## A film file

```html
<link rel="stylesheet" href="stage.css">
<script src="data/timing.js"></script>
<script src="data/captions.js"></script>
<script src="stage.js"></script>
<script>
Stage.film({ look: "paper" }, film => {
  const [p1, p2, p3] = film.paras;                 // one per "## N." paragraph of SCRIPT.md
  const A = film.scene(p1, p2);                    // a picture that lives across paragraphs 1 and 2
  const title = A.text("Is this word\nin the set?", { x: 120, y: 120, size: "display" });
  const box = A.box({ x: 1300, y: 130, w: 340, h: 116, label: "heron" }).show(p1.at("this word"));
  title.hide(p2.at("To add a word", -0.25));
  box.to(p2.at("switched on"), { fill: "blue", color: "bg" });
});
</script>
```

Open `video/film.html` in a browser to play it: space plays, the bar scrubs, arrow keys step one frame (shift: one
second), `?t=12.4` opens at a time, `?look=slate` tries another look, `?captions=1` shows the burned-in captions.
The player uses `video/assets/audio/mix.wav` when it exists, so the user can judge sync by ear.

## When: paragraphs

| | |
|---|---|
| `film.paras` | the paragraphs in order; `film.para(3)` by number |
| `p.at("some words")` | when the phrase is spoken, 0.12 s early so the picture lands on the word |
| `p.at("words", -0.3)`, `p.at("words", 0.5)` | shifted earlier or later by seconds |
| `p.at("the", { occ: 2, shift: 0.1 })` | the second time it is said |
| `p.after("some words")` | when the phrase has just been said |
| `p.start`, `p.end` | the paragraph's whole window |
| `p.voiceStart`, `p.voiceEnd` | first and last word |

A phrase must match the narration **as spoken** (case and punctuation ignored): where `SAY` in
`narration/script.mjs` respells something for the voice ("52 bits" spoken as "fifty-two bits"), the cue is
`p.at("fifty-two bits")`. Prefer two or three words: a phrase names one moment where a single word may repeat. A
phrase that is not found prints `missing cue` in red on the frame, fails `check.mjs` and blocks `render.mjs`.

## Where: scenes and layers

| | |
|---|---|
| `film.scene(p)` | a layer that lives while paragraph p is spoken; it fades in over 0.4 s and out over 0.3 s |
| `film.scene(p2, p4)` | one layer across paragraphs 2 to 4: use this whenever the picture carries on |
| `scene.hud` | a layer on top that the scene's camera does not move: headings, counters |
| `film.front`, `film.back` | layers above and below every scene, for the whole film: a running head, a backdrop |

Things made on a scene exist only in that scene, and for all of it: a thing with no `show()` is there from the
scene's first frame, and nothing leaves until you `hide()` it. That includes `hud` text: when a scene spans several
paragraphs, hide each heading as the next one arrives.
The first scene does not fade in: frame 0 is the thumbnail, so compose it as a poster. The last scene fades out.

## Things

Every creator works on a scene, on `scene.hud`, on `film.front`/`film.back`, and on a group. Each returns a node.
Common options: `x`, `y`, `opacity`, `scale`, `rotate`, `id` (a name for checker messages; give one to anything
you make in a loop), `z` (stacking), `overlap: true` (this is meant to sit on other things; the checker skips it).

| Creator | Options | Notes |
|---|---|---|
| `text("words", o)` | `size` display, title, head, body, label, note, or px · `font` display, text, mono · `color` · `w` wrap width · `align` left, center, right · `valign` top, middle, bottom · `weight` · `italic` | x, y is the top-left, or the edge or centre named by align and valign. `\n` breaks lines. Inline `<b>` `<i>` `<sub>` allowed. |
| `number(0, o)` | text options plus `decimals`, `prefix`, `suffix`, `fmt: v => string` | animate with `.to(t, { value: 9585 })` |
| `box(o)` | `w`, `h`, `fill`, `stroke`, `radius`, `lw`, `label`, `labelSize`, `labelFont`, `labelColor` | x, y is the top-left. With neither fill nor stroke given it is an ink outline. |
| `circle(o)` | `r`, `fill`, `stroke`, `lw`, `label`, ... | x, y is the centre |
| `line(o)` | `from: [x, y]`, `to: [x, y]`, `stroke`, `lw`, `dash: [8, 10]` | ends animate as `x1 y1 x2 y2` |
| `arrow(a, b, o)` | a and b are `[x, y]` or nodes · `bend` 0.2 curves it · `gap` · `fromSide`, `toSide` left, right, top, bottom · `head: false` | between nodes it runs edge to edge |
| `path("M..", o)` | `stroke`, `fill`, `lw`, `dash` | SVG path data in scene coordinates |
| `group(o)` | `x`, `y`, `w`, `h` | children are placed relative to it and move, fade and scale with it |
| `image(src, o)` | `w`, `h`, `radius` | a JPEG or PNG under `video/assets/`, about 1.5 times its display width |
| `clip(p, o)` | `w`, `h`, `radius`, `focus`, `who`, `source` | the real recording paragraph `p` plays: see "Clips" below |
| `code(src, o)` | `w` panel width, `size` font size in px (default 28), `start` first line number, `title`, `numbers: false` | `.focus(t, 6, 8)` lights lines 6 to 8 and dims the rest; `.unfocus(t)`. A line holding only `…` marks elided lines. Lines never wrap: one wider than the panel is cut off, and the checker reports it. A character is about 0.6 × size wide. |
| `axes(o)` | `w`, `h`, `xr`, `yr`, `xticks`, `yticks`, `xlabel`, `ylabel`, `fmt` | `.plot(fn or [[x, y]..], o)`, `.dot(x, y, o)`, `.bar(x, v, o).grow(t)`, `.at(x, y)` gives scene coordinates |
| `canvas((ctx, t) => .., o)` | `w`, `h` | for hundreds of parts; draw only from t and `film.value()` tracks |
| `tex("\\frac{a}{b}", o)` | text options | needs `sh tools/add_katex.sh` (a download: ask first) |

Colours are look tokens (`ink`, `muted`, `faint`, `panel`, `bg`, `accent`, `blue`, `green`, `red`, `yellow`,
`purple`) or any CSS colour. Use tokens: the film then works in every look.

`node.bounds()` gives a node's resting `{ x, y, w, h }` and `node.center()` its centre, for placing things relative
to others. `Stage.cols(n, { x, w, gap })` gives n evenly spaced `{ x, w, cx }` cells.

## Animating

Every method takes the start time first and returns the node, so calls chain.

| | |
|---|---|
| `node.show(t, { by, dur, from })` | enter. `by`: `rise` (text default), `pop` (boxes, circles), `draw` (lines, arrows, paths; also boxes and circles), `fade`, `wipe` (left to right), `words` (text, word by word). `from: node` flies it in from that node. |
| `node.hide(t)` | leave, in 0.25 s. `show()` again later brings it back. |
| `node.to(t, { x: 600, fill: "blue" }, { dur, ease })` | go to these values from wherever they are: `x y scale rotate opacity` on anything; `w h r fill stroke` on shapes; `color` (a text's colour, or a box's or circle's label colour); `label` (a box's or circle's label) and `text`, which switch at t; `x1 y1 x2 y2 lw` on lines and arrows; `value` on a number. `fill: "none"` or `stroke: "none"` switches one off. |
| `node.set(t, { .. })` | the same, instantly |
| `node.pulse(t)` | a short swell: look here |
| `node.dim(t)`, `node.undim(t)` | drop to 30% and back |
| `Stage.each(list, t, (node, t, i) => node.show(t))` | stagger a list 0.08 s apart; a fourth argument changes the gap |

Easings: `out` (entrances), `inOut` (moves, the default for `to`), `in` (exits), `linear` (steady progress),
`out5` (snappier), `sine`. `back` overshoots and is for a character's posture only.

Two `to()` calls on the same property are fine: the later one starts from wherever the earlier one has got to.

## Camera

`scene.camera.to(t, { x, y, zoom }, { dur })` centres the view on a point; `scene.camera.frame(t, node, { pad })`
fits a node or `{ x, y, w, h }`; `scene.camera.reset(t)` returns. The camera moves the scene's world, not its `hud`.
Zoom modestly (1.1 to 1.6) and come back out before the next beat.

## A picture with depth on one canvas

When the subject is a place (a field, a board, a map, a floor plan) and the film wants a camera that tilts and
swings over it, draw it on one `canvas()` node with a small pinhole camera. It needs nothing from the 3D layer.
`assets/demo/formations/video/field.js` is a complete one, and the pattern is:

- **The camera is `film.value()` tracks:** angle around, angle up, distance, focal length, the target on the ground,
  and where the target sits on screen. A named seat is a set of those values; a swing is one `to()` per track.
  The scale at the target is focal length over distance, in pixels per unit.
- **Everything is in the subject's own units** (yards there). Project a ground point to the screen, draw ground
  marks as projected polylines, and draw standing things far to near so the near one covers the far one.
- **A thing that should stay readable keeps its size on screen** and lifts off the ground as the camera tilts, with
  a shadow under it. Letters are never drawn in perspective.
- **Type stays in the DOM**, on `scene.hud`, over the canvas. Give the canvas `overlap: true`, and draw a soft shade
  on the canvas where the type sits, after the ground marks and before the standing things.
- **What happens at each phrase is in the subject's units too**, so one choreography file serves a wide and a
  vertical cut; each film file brings its own positions, camera seats and type.

The checker cannot see inside a canvas: it checks the type over it and nothing else, so look at more frames.

## A map

When the story moves across the world (a supply chain, a voyage, a route, a border), tell it on a map.
`node <skill>/scripts/new_film.mjs <project> --map` adds `video/map/`: `map.js` and Natural Earth coastlines
(public domain, bundled, nothing downloaded). `assets/demo/map/` is a short film that uses all of it.

```html
<script src="map/map-world.js"></script>
<script src="map/map-detail.js"></script>      <!-- only when the camera goes closer than zoom 2.5 -->
<script src="map/map.js"></script>
```

```js
const M = StageMap(film, scene, {
  centre: -170,                                   // the meridian in the middle of the map
  places: { taipei: [121.56, 25.03], sf: [-122.42, 37.77] },      // [longitude, latitude], east and north positive
  start: { fit: "world" }, shade: { top: 250 } });
M.pin("taipei", p1.at("A pin marks"), { label: "Taipei", side: "left" });
M.cam.fit(p1.at("keeps its size"), ["taipei", "sf"], { pad: 330, dur: 2.2 });
const line = M.route("taipei", { color: "accent" });
line.to("sf", p2.at("A line draws"), { dur: 2.6 });              // a great circle, drawn from its start to its head
```

| | |
|---|---|
| `M.cam.to(t, { at, zoom, cx, cy }, { dur, hop })` | fly to a place. Zoom 1 is the whole world across the frame; 2.5 an ocean; 6 a continent; 9 to 12 a country; past about 20 the coast turns to facets. `cx`, `cy`: where the place sits on the frame. A long flight pulls back on the way so both ends are seen; `hop: 0` stops that. |
| `M.cam.fit(t, [places], { pad, area, dur })` | frame those places, inside the screen rectangle `area` when the type needs the rest |
| `M.route(start, { color, lw, style })` then `.to(place, t, { dur, style, color, bend })` | one line, one leg per call, each along a great circle at a constant weight on screen. `style`: `solid`, `dash` or `dots`. `bend` bows a leg sideways, for two legs between the same places. `.fade(t, 0.3)` lets an old line recede. |
| `line.km`, `line.legs[i].km`, `line.legs[i].north`, `M.km(a, b)` | great-circle lengths and a leg's highest latitude, computed |
| `M.pin(place, t, { label, note, side, color, until })` | a dot that keeps its size, with its name beside it (`side`: left, right, top, bottom). `.pulse(t)`, `.hide(t)`. |
| `M.label(place, "PACIFIC OCEAN", { minZoom, maxZoom, from, italic })` | a name engraved on the map in spaced capitals, shown between two zooms |
| `M.dim(t, { ground: 0.3, marks: 0.25 })` | fade the map, and separately its lines and pins, while a diagram on `scene.hud` has the screen; `{ ground: 1, marks: 1 }` brings it back |
| `M.shade(t, { top: 0 })` | the soft shade under the type on one side, in px, changed when the type leaves or arrives |
| `M.screen(place, t)` | where a place is on the frame at t, for a thing placed while the camera rests |

The colours come from the look's tokens, so the map works in every look. Options: `borders: true` draws Natural
Earth's land borders (they are today's, and de facto: leave them off for a story set in another time, or one where a
border is the dispute); `graticule: 0` removes the dotted grid; `colors: { sea, land, coast }` overrides.

- **Centre the map on the story.** A line that crosses the map's edge is reported as a problem on the frame. For a
  story that crosses the Pacific, `centre` is about -170.
- **Write camera moves in the order they happen.** Each starts from where the one before left the camera.
- **`fit` frames the dots, not their names.** Leave `pad` for the names, or give an `area`.
- **Put distances on screen from `line.km`,** rounded the way the narration rounds them, and call `film.problem`
  when the two stop agreeing (the demo does).
- **Type stays in the DOM** on `scene.hud`, over a shaded side. Pin names and engraved names are on the canvas, where
  the checker cannot see them: shoot every stop and look.
- **Coastlines are simplified.** The detail set is 1:50m: good for a country, coarse for a city. Push in as far as
  the region, then hand over to a diagram. Say "coastlines simplified" in `## Sources`.
- **The hand-off to a diagram:** `M.dim()` on the phrase, the diagram on `scene.hud`, and the map back on a later
  phrase with the next leg of the line. One scene spans the whole film, so the line is still there.

## Text helpers

- `text.mark("phrase", t, { color, until })`: the phrase takes the accent colour and an underline draws under it.
  Use it for the key term at the moment the narrator says it.
- `text.strike("phrase", t)`: a line draws through it.
- `text.show(t, { by: "words", dur })`: the words appear one by one over dur, for a quotation read aloud.

## Sound hits

`film.hit("tick", t, { pitch: 3 })` on the line that schedules the picture event. `tools/audio.sh` reads them from
the film and synthesizes each on its exact sample. From quietest to loudest:

| Kind | Sound | For |
|---|---|---|
| `bell` | a high soft bell | the end card |
| `tick` (`pitch` 0 to 8) | a glassy tick | small things arriving one after another |
| `chord` | a resolving chord | things coming together, the answer, the close |
| `rise` | two rising notes | a split, a question opening |
| `pop` | a small round "bup" | a small object appearing |
| `pluck` (`pitch` 0 to 8) | a soft string | a value landing, a point reached |
| `scratch` | a dry pencil stroke | a strike-through |
| `thock` | a soft wooden knock | a big part settling into place |
| `thump` | a low felt drum, the loud one | the turn of the film, once |

## The tools

Run all of them from the project folder.

| Command | Does |
|---|---|
| `node tools/doctor.mjs` | checks Node, ffmpeg, uv, headless Chrome and the engine files |
| `node tools/script_check.mjs --target 90` | lints SCRIPT.md: cue phrases exist, pacing, sentence length, length against the target |
| `node tools/clock.mjs` | SCRIPT.md + voice takes → `video/data/timing.js`, then the captions. Rerun after any change to the narration or the voice. |
| `node tools/shots.mjs [n]` | a contact sheet per paragraph in `shots/`, a frame at every beat, each labelled with the words being spoken |
| `node tools/shots.mjs --film` | twelve frames of the whole film |
| `node tools/shots.mjs --at 12.4,31` | full-size frames at those seconds; `--cue "3:fault lines"` for a phrase; `--look slate`; `--captions` |
| `node tools/check.mjs [--captions]` | the mechanical review; exit 1 on an ERROR |
| `sh tools/audio.sh` | voice post, clips cut (when SCRIPT.md has `@clip` lines), clock, captions, hits, music, mix, loudness report, in the one safe order |
| `node tools/render.mjs` | `out/<project folder's name>.mp4`, 1080p30 with the mix. `--out out/name.mp4`, `--fps 60`, `--captions`, `--from 10 --to 20`, `--look`, `--format 9x16` |
| `node tools/captions.mjs` | `out/captions.srt` and the burned-in caption data (the clock runs it; run it alone after editing its `WRITE` list) |
| `node tools/wave.mjs` | `video/data/wave.js`: the mix's loudness envelope, for a film that draws its own soundtrack (run after `audio.sh`) |

Settings for the clock live in `film.config.json`: `lead` and `tail` (silence around each paragraph, 0.6 and 0.5;
use a `tail` of 1.2 when a scene's picture is taken over before the next paragraph starts, as with the 3D layer),
`first` (opening frame before the first word, 0.8), `end` (after the last word, 3.0), `pad` (extra seconds before a
paragraph, `{ "3": 1.5 }`), `bpm` (voices start on the music's beats; `null` turns it off). `script_check` uses the
same settings, so its length estimate is the clock's. To hit a target length, change the words first; trim `end`
or the silences only for the last second or two.

`check.mjs` reports ERROR for missing cues, script errors, fonts that failed, text off the frame, text on text, a
line through text, a code line cut off by its panel, text under 24 px and text without contrast; WARN for stillness
over 4.5 s under narration, a picture that stays small or in one band of the frame, blank frames, an empty frame 0,
sentences on screen, too many words, text shown too briefly to read, pile-ups of entrances, text cut by a camera
move and characters the bundled fonts lack. Fix every ERROR. For each WARN, fix it
or be able to say why it is right.

Rendering needs a Chrome that Playwright can drive. `tools/lib/browser.mjs` looks for `$STAGE_CHROME`, a Playwright
install, HyperFrames' cached Chrome, then Google Chrome, Chromium or Edge. In a project without Playwright, run
`npm install --save-dev playwright-core` (8 MB, no browser download; ask the user first).

## A vertical cut (only for a film whose user asked for one)

A film with a vertical cut is two film files that share one script, one clock and one soundtrack:

| | wide cut | vertical cut |
|---|---|---|
| film file | `video/film.html` | `video/film-9x16.html` |
| frame (`film.W`, `film.H`) | 1920 by 1080 | 1080 by 1920 |
| content area (`film.area`) | `{ x: 120, y: 96, w: 1680, h: 888 }` | `{ x: 72, y: 200, w: 936, h: 1300 }` |
| `film.portrait`, `film.format` | `false`, `"16x9"` | `true`, `"9x16"` |
| output | `out/<name>.mp4` | `out/<name>-9x16.mp4` |

Start it with `node <skill>/scripts/new_film.mjs <project> --vertical`. That adds `video/film-9x16.html` and lists
both cuts in `film.config.json` (`"formats": ["16x9", "9x16"]`). The vertical file differs from `film.html` in one
line of its head, which must come before `stage.js`:

```html
<script>window.STAGE_FORMAT = "9x16";</script>
```

Each file is composed for its own frame: `references/method.md` section 13. The engine has nothing that turns one
layout into the other, on purpose. Both files read the same `data/timing.js`, so `p.at("phrase")` is the same
moment in both, and both should make every change in the beat sheet. Put shared data and computed numbers in
`video/shared.js` and load it from both files.

`check.mjs`, `shots.mjs` and `render.mjs` work on every cut the film lists, one after the other; `--format 9x16` or
`--format 16x9` picks one. The vertical cut's sheets end in `-9x16` (`shots/film-9x16.jpg`). To preview, open the
file itself in a browser. `check.mjs` applies each frame's own text limits.

Sound hits (`film.hit`) are read from `film.html`, because one mix serves both cuts. Give the vertical film the
same `film.hit` calls, so its preview matches, and change a hit in both.

## Clips (only for a film that uses them)

A paragraph can play a real recording in place of the narrator. In SCRIPT.md it carries an `@clip` line under its
heading and the clip's own words on its `> ` lines:

```
## 4. Karpathy on compression

@clip clips/karpathy.mp4 5.55 11.2
> A trained network is, in some sense, a compressed file.
```

The file is named from the project folder; the two numbers are where the clip starts and ends in that file, in
seconds or `m:ss.s`. `sh tools/audio.sh` cuts it (`tools/clips.py`): the sound becomes that paragraph's take at
the narrator's level, the picture becomes JPEG frames in `video/assets/clips/sNN/`, and the typed words get
estimated times, so captions and `p.at("phrase")` work. The paragraph is as long as the clip. The voice tools
never record it.

```js
const p4 = film.para(4), C = film.scene(p4);
C.clip(p4, { x: 120, y: 216, w: 984, who: "Andrej Karpathy", source: "Intro to Large Language Models, 2023" });
```

`clip(p, o)` puts the picture's top-left at `x`, `y`. `w` sets its width and `h` defaults to 16:9 of that; when
the box is narrower than the recording (a vertical cut), `focus` from 0 to 1 says which part of the width to keep.
`who` and `source` print under the picture, about 110 px tall: leave that room. Always give both. The picture
keeps step with the film's clock, so the render is repeatable like any other frame.

Word times in a clip are estimated from its pauses, good to about a third of a second. Cue on a phrase that starts
a sentence, where the estimate is best. Until a clip is cut, the film reports `paragraph N has no clip yet`.

## Splitting a long film

One `film.html` is right up to about three minutes. Past that, or whenever several builders will work at once, put
each paragraph in its own file. `video/scenes/s03.js` holds

```js
(window.SCENES = window.SCENES || []).push({ n: 3, build(film, p) { /* p is paragraph 3 */ } });
```

and `film.html` loads the files, then builds each scene inside its own try block, so one broken scene shows as a
problem on the frame and does not stop the others:

```js
Stage.film({ look }, film => (window.SCENES || []).sort((a, b) => a.n - b.n).forEach(s => {
  try { s.build(film, film.para(s.n)); } catch (e) { film.problem(`scene ${s.n} threw: ${e && e.message}`); }
}));
```

Until a scene is written, its file is a stub that pushes an empty `build`, so the film loads with no 404.
Shared geometry and helpers go in one `video/shared.js` that one person owns. Give every node an id that starts
with its scene (`s3-`), so checker messages name the scene.

**Building in parallel.** The lead locks the script, builds one scene as the worked example and writes a brief:
which file each builder owns, what to read, the craft bar, the check loop (`shots.mjs N`, look, `check.mjs`), and
notes for each scene. `assets/demo/one-sitting/video/BRIEF.md` is one that worked. Then, per scene, three
different contexts: a builder; a reviewer who looks at the frames only and lists findings with times and concrete
fixes; a fixer who applies them. When the voice is recorded, review the whole film once more through separate
lenses: the joins between scenes, every word on screen, sync against the beat sheets, and motion (short silent
renders tiled at 10 to 30 frames a second: `ffmpeg -i clip.mp4 -vf "fps=10,scale=640:-1,tile=6x5" -frames:v 1 sheet.jpg`).
A script change after the builders start costs a round, because cue phrases break: lock the script first.

## Traps

- **Fonts cover Latin only.** No `→ ← ≈ ≤ ≥`, no Greek. Draw arrows with `arrow()`, write "about", or use `tex()`.
  `×`, `÷`, `±`, `·`, `−`, `↑`, `↓`, curly quotes and dashes are fine. The checker warns on anything else.
- **Create things at their resting place.** `arrow(a, b)` between nodes reads their resting bounds when it is made;
  it does not follow a node that moves later. Animate the arrow's own ends (`x2`, `y2`) for that.
- **A scene's things die with the scene.** To keep a picture across paragraphs, span them: `film.scene(p2, p4)`.
  To bring a picture back later (the close), build it again in its final state with a small function, as the demo's
  `bitRow()` does.
- **Text inside a zoom:** headings and counters belong on `scene.hud`.
- **Loops need ids.** Sixteen boxes made in a loop should get `id: "bit" + i`, or checker messages cannot say which.
- **Do not edit `stage.js` for one film.** Put film-specific helpers at the top of `film.html`. `new_film.mjs --update`
  refreshes the engine and would overwrite your change.
- **`video/data/` is generated.** Never edit `timing.js`, `captions.js` or `hits.json` by hand.
- **Never build the vertical cut by rearranging the wide one** (or the other way round). Each film file is composed
  for its own frame. Copying `film.html` and shifting coordinates gives a frame that looks rearranged.
- **A clip paragraph is never voiced.** If a narrator take exists for it in `narration/audio/`, delete that take:
  `voice_post.sh` would put it back in place of the clip.
- **The captioned cut is its own page.** `check.mjs --captions`, `shots.mjs --captions` and `render.mjs --captions`
  open the film with `?captions=1`. A film may lay itself out differently there (the 3D layer's `captionLift` raises
  the whole picture clear of the caption strip), so check and shoot the captioned cut with the flag.
- **A thing that should start hidden gets `show()` as its first call.** `hide(0)` leaves it visible for the first
  quarter second, which is frame 0, the thumbnail.
- **A negative `z` puts a thing behind the stage's own background.** Order things by creating them in order.
- **A caption above a value that pulses** needs about 16 px more room than above a still one: the checker reports
  the overlap only during the pulse.
- **On a canvas with a tilted camera, standing things hide the ground behind them.** Put a ground mark on the near
  side of the thing it belongs to, or downfield of it.
- **A number shown on screen about the film itself** (lines of code, frames) goes stale with the next edit. Write
  it from a script as the last step before the render, and have the film call `film.problem` when it disagrees.
