# The map layer: a gallery

**Takeaway.** A film whose story moves across the world can be told on one map: pins, a line that draws along the
shortest path, and a camera that flies between stops.

**Viewer.** Someone about to build a film with the map layer who wants to see what it does.

**Questions the film answers, in order.** What is on the map? How does a line get from one place to another? How does
the camera move? What happens when a diagram needs the screen?

The `> ` lines are the narration, exactly as spoken. The table under each paragraph is its beat sheet.

## 1. Pins

> This is the whole world on one canvas, with the Pacific in the middle. A pin marks a place, and it keeps its size wherever the camera goes.

| on the words | change | then on screen |
|---|---|---|
| (start) | HOLD the world map with the title | map, title |
| the Pacific | ADD the ocean's name, engraved on the map | map, title, ocean name |
| A pin marks | ADD pins on Taipei and San Francisco | map, title, two pins |
| keeps its size | MOVE the camera in to frame the two pins | map, title, two pins |

## 2. The line

> A line draws itself along the shortest path between two pins. From Taipei to San Francisco that's about ten thousand four hundred kilometres. And on a flat map, the shortest path bends toward the north.

| on the words | change | then on screen |
|---|---|---|
| A line draws | DRAW the line from Taipei to San Francisco | map, two pins, line |
| ten thousand four hundred | COUNT the distance up to 10,400 km | map, two pins, line, distance |
| bends toward the north | ADD a mark at the line's most northern point, with its latitude | map, two pins, line, distance, north mark |

## 3. The camera

> The camera can fly to a stop and push in. A long flight pulls back first, so you can see where you're going. And when the line starts carrying something else, it changes how it's drawn.

| on the words | change | then on screen |
|---|---|---|
| fly to a stop | MOVE the camera in on Taipei | map, Taipei pin, line |
| A long flight | MOVE the camera to San Francisco, pulling back on the way | map, San Francisco pin, line |
| something else | ADD a pin on Seattle; DRAW a dashed line to it from San Francisco | map, two pins, line, dashed line |

## 4. The hand-off

> When a diagram needs the screen, the map dims and waits underneath. Then it comes back, and the line carries on from where it stopped.

| on the words | change | then on screen |
|---|---|---|
| a diagram needs | CHANGE the map to dim; ADD a three-box diagram over it | dim map, diagram |
| it comes back | REMOVE the diagram; CHANGE the map back to full | map, pins, lines |
| carries on | ADD a pin on Honolulu; DRAW a dotted line to it from Seattle | map, pins, three lines |

## Sources

- City positions, as [longitude, latitude] in degrees: Taipei 121.56, 25.03; San Francisco -122.42, 37.77; Seattle
  -122.33, 47.61; Honolulu -157.86, 21.31 (city centres, rounded to a hundredth of a degree).
- The distance and the northern point are computed in the film by `map.js` from those positions: a great circle on a
  sphere of radius 6371.0088 km (the IUGG mean radius). Taipei to San Francisco comes to 10,359 km, said and shown as
  about 10,400. The film calls `film.problem` if the computed value stops rounding to that.
- Coastlines: Natural Earth 1:110m and 1:50m (public domain), simplified at this scale.
- The projection is Equal Earth (Savric, Patterson and Jenny, 2018).
