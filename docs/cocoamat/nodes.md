# Cocoa Materials node reference

<!-- Written from packages/materials/src/catalog.ts. Do not edit by hand: run
     CW_WRITE_CATALOG=1 npx vitest run packages/materials/test/catalog.test.ts -->

Catalog version 1, for graph format `cocoaworlds.material` version 1. 182 nodes.
How a node is evaluated (uniforms, inputs, uv) is in [the format spec](../cocoamat-format.md), section 5;
the same data as JSON, with the shared GLSL library, is in [nodes.json](nodes.json).

## Make

### Noise — `noise`

Cloudy random patterns: soft (Perlin), blocky (value) or ridged like veins.

Makes: grey · hash `51f0fd0e`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `kind` (Kind) | choice | 0 `perlin`, 1 `value`, 2 `ridged` | `perlin` |
| `scale` (Scale) | int | 1 – 64 | `4` |
| `octaves` (Detail) | int | 1 – 10 | `5` |
| `roughness` (Roughness) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
outColor = vec4(vec3(fbm(uv, p_scale, p_octaves, p_roughness, p_kind, p_seed)), 1.);
```

### Cells — `cells`

Cells around random points (Voronoi): stones, scales, cracked mud.

Makes: grey · hash `d5e50a4b`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `mode` (Shows) | choice | 0 `distance`, 1 `edges`, 2 `random` | `distance` |
| `scale` (Scale) | int | 1 – 64 | `6` |
| `jitter` (Randomness) | number | 0 – 1 | `1` |
| `width` (Edge width) | number | 0.01 – 0.5 | `0.08` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec3 v = voronoi(uv, p_scale, p_jitter, p_seed);
float r = p_mode < 0.5 ? clamp(v.x, 0., 1.) : p_mode < 1.5 ? smoothstep(0., p_width, v.y - v.x) : v.z;
outColor = vec4(vec3(r), 1.);
```

### Bricks and tiles — `bricks`

Rows of bricks or tiles with mortar between them; white is brick, black mortar.

Makes: grey · hash `bad729b2`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `rows` (Rows) | int | 1 – 64 | `8` |
| `columns` (Columns) | int | 1 – 64 | `4` |
| `offset` (Offset) | number | 0 – 1 | `0.5` |
| `mortar` (Mortar) | number | 0 – 0.5 | `0.06` |
| `bevel` (Bevel) | number | 0 – 0.5 | `0.12` |
| `random` (Random brightness) | number | 0 – 1 | `0.3` |
| `distort` (Shape distortion) | number | 0 – 1 | `0` |
| `turn` (Random turn) | number | 0 – 30 (step 0.5) | `0` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float y = uv.y * p_rows; float row = floor(y);
float x = uv.x * p_columns + p_offset * mod(row, 2.); float col = floor(x);
vec2 f = vec2(fract(x), fract(y));
vec2 cell = vec2(mod(col, p_columns), mod(row, p_rows)) + seedv(p_seed);
float d;
if (p_distort <= 0. && p_turn <= 0.) {
  // Distance to the brick's edge, in row heights.
  float dx = min(f.x, 1. - f.x) * p_rows / p_columns, dy = min(f.y, 1. - f.y);
  d = min(dx, dy) - p_mortar * 0.5;
} else {
  // The brick as an uneven eight-cornered outline (corners cut, sides bent), turned a little; in row heights.
  vec2 A = vec2(0.5 * p_rows / p_columns, 0.5) - p_mortar * 0.5;
  vec2 q = (f - 0.5) * vec2(p_rows / p_columns, 1.);
  float ang = radians(p_turn) * (hash12(cell * 1.37 + 5.1) * 2. - 1.);
  q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
  float m = min(A.x, A.y), k = p_distort;
  vec2 v[8];
  // Corners: cut in by a random amount each way.
  for (int i = 1; i < 8; i += 2) {
    vec2 rn = hash22(cell * 7.13 + float(i) * 13.7 + 0.5);
    float t = float(i) * PI * 0.25;
    vec2 c = sign(vec2(cos(t), sin(t)));
    v[i] = c * A - c * rn * k * m * vec2(1.1, 0.9);
  }
  // Middles of the sides: somewhere between their two corners, bulged out a little (never in, so the outline
  // stays convex and every brick is one clean piece).
  for (int i = 0; i < 8; i += 2) {
    vec2 rn = hash22(cell * 7.13 + float(i) * 13.7 + 0.5);
    vec2 a = v[(i + 7) % 8], b = v[i + 1];
    vec2 e = normalize(b - a);
    v[i] = mix(a, b, 0.5 + (rn.x - 0.5) * 0.6 * k) + vec2(e.y, -e.x) * rn.y * k * m * 0.3;
  }
  float out_ = -1e9;
  for (int i = 0; i < 8; i++) {
    vec2 a = v[i], b = v[(i + 1) % 8];
    vec2 e = normalize(b - a);
    out_ = max(out_, dot(q - a, vec2(e.y, -e.x)));
  }
  // (Never past the cell's own edges.)
  float dx = min(f.x, 1. - f.x) * p_rows / p_columns, dy = min(f.y, 1. - f.y);
  d = min(-out_, min(dx, dy) - p_mortar * 0.5);
}
float r = hash12(cell);
float h = d <= 0. ? 0. : (p_bevel > 0. ? smoothstep(0., p_bevel, d) : 1.) * (1. - p_random * r);
outColor = vec4(vec3(h), 1.);
```

### Shape — `shape`

A circle, square, polygon, star, capsule, rounded rectangle, ring, cross or custom mask.

Makes: grey · hash `5e12db05`

| Input | Reads as | Unlinked |
|---|---|---|
| `custom` (Custom mask) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `kind` (Kind) | choice | 0 `circle`, 1 `square`, 2 `polygon`, 3 `star`, 4 `capsule`, 5 `rounded`, 6 `ring`, 7 `cross`, 8 `custom` | `circle` |
| `sides` (Sides) | int | 3 – 12 | `6` |
| `size` (Size) | number | 0 – 1.5 | `0.7` |
| `softness` (Softness) | number | 0 – 1 | `0.05` |
| `tiles` (Repeat) | int | 1 – 32 | `1` |
| `angle` (Turn) | number | 0 – 360 (step 0.1) | `0` |
| `wrap` (Repeat past edges) | bool |  | `true` |

```glsl
vec2 p = p_wrap > 0.5 ? fract(uv * p_tiles) - 0.5 : (uv - 0.5) * p_tiles;
float a0 = radians(p_angle); p = mat2(cos(a0), -sin(a0), sin(a0), cos(a0)) * p;
float d;
if (p_kind < 0.5) d = length(p) * 2.;
else if (p_kind < 1.5) d = max(abs(p.x), abs(p.y)) * 2.;
else if (p_kind < 3.5) {
  float a = atan(p.x, -p.y) + PI; float r = 2. * PI / p_sides;
  d = cos(floor(0.5 + a / r) * r - a) * length(p) * 2.;
  if (p_kind > 2.5) { float k = abs(fract(a / r) - 0.5) * 2.; d *= mix(1.6, 0.8, k); }
}
else if (p_kind < 4.5) d = length(vec2(p.x, max(abs(p.y)-p_size*.22,0.)))*3.2;
else if (p_kind < 5.5) { vec2 q=abs(p)*2.-vec2(p_size*.8,p_size*.55); d=length(max(q,0.))+min(max(q.x,q.y),0.)+p_size*.8; }
else if (p_kind < 6.5) d=abs(length(p)*2.-p_size*.72)*3.4;
else if (p_kind < 7.5) d=min(max(abs(p.x)*2.,abs(p.y)*5.),max(abs(p.x)*5.,abs(p.y)*2.));
else { vec2 q=p/max(p_size,.0001)+.5; float v=all(greaterThanEqual(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))?inG_custom(q):0.;outColor=vec4(vec3(v),1.);return; }
float s = max(p_softness * 0.5, 0.002);
outColor = vec4(vec3(1. - smoothstep(p_size - s, p_size + s, d)), 1.);
```

### Gradient — `gradient`

Dark to light across the square, turned to any angle. Linear doesn’t tile; mirrored and round do (mirrored only at 0/90°). Turn off Repeat past edges for one gradient over the whole square.

Makes: grey · hash `eb6d2913`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `kind` (Kind) | choice | 0 `linear`, 1 `mirrored`, 2 `radial` | `mirrored` |
| `direction` (Direction) | choice | 0 `across`, 1 `down` | `down` |
| `tiles` (Repeat) | int | 1 – 32 | `1` |
| `angle` (Turn) | number | -180 – 180 (step 0.1) | `0` |
| `wrap` (Repeat past edges) | bool |  | `true` |

```glsl
vec2 q = p_wrap > 0.5 ? fract(uv * p_tiles) : (uv - 0.5) * p_tiles + 0.5;
float a0 = radians(p_angle); vec2 d = p_direction < 0.5 ? vec2(cos(a0), sin(a0)) : vec2(-sin(a0), cos(a0));
float t = clamp(dot(q - 0.5, d) / (abs(d.x) + abs(d.y)) + 0.5, 0., 1.);
float v = p_kind < 0.5 ? t : p_kind < 1.5 ? 1. - abs(t * 2. - 1.) : 1. - clamp(length(q - 0.5) * 2., 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Checker — `checker`

Black and white squares.

Makes: grey · hash `e2eb83a1`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `tiles` (Squares across) | int | 1 – 64 | `8` |
| `angle` (Turn) | number | -180 – 180 (step 0.1) | `0` |

```glsl
float a0 = radians(p_angle); vec2 p = mat2(cos(a0), -sin(a0), sin(a0), cos(a0)) * (uv - 0.5) * p_tiles;
float v = mod(floor(p.x) + floor(p.y), 2.); outColor = vec4(vec3(v), 1.);
```

### Scratches — `scratches`

Thin random lines, mostly one way: scuffed metal, scratched paint.

Makes: grey · hash `66661f37`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `density` (How many) | int | 1 – 32 | `8` |
| `length` (Length) | number | 0.05 – 1.5 | `0.6` |
| `width` (Width) | number | 0.002 – 0.1 | `0.01` |
| `angle` (Direction) | number | 0 – 180 (step 0.1) | `30` |
| `spread` (Spread) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 p = uv * p_density; vec2 i = floor(p); float v = 0.;
for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
  vec2 c = i + vec2(x, y); vec2 w = mod(c, p_density) + seedv(p_seed);
  vec2 h = hash22(w);
  vec2 centre = c + h;
  float a = radians(p_angle) + (hash12(w + 3.1) - 0.5) * p_spread * PI;
  // (Half its length in cells, at most what the 5 × 5 cells looked at can hold.)
  vec2 dir = vec2(cos(a), sin(a)) * min(p_length * 0.5 * p_density, 2.2) * (0.5 + 0.5 * hash12(w + 9.2));
  vec2 pa = p - (centre - dir), ba = dir * 2.;
  float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
  float d = length(pa - ba * t) / p_density;
  v = max(v, (1. - smoothstep(0., p_width, d)) * (0.4 + 0.6 * hash12(w + 5.7)));
}
outColor = vec4(vec3(v), 1.);
```

### Grunge — `grunge`

Blotchy dirt and stains (noise warped by noise).

Makes: grey · hash `d1a9bd5f`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `style` (Style) | choice | 0 `blotches`, 1 `streaks`, 2 `speckles`, 3 `rust` | `blotches` |
| `scale` (Scale) | int | 1 – 32 | `3` |
| `warp` (Swirl) | number | 0 – 1 | `0.4` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |
| `amount` (Amount) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q = uv + p_warp * 0.25 * (vec2(fbm(uv, p_scale, 4., 0.5, 0., p_seed), fbm(uv, p_scale, 4., 0.5, 0., p_seed + 11.)) - 0.5);
float v;
if (p_style < 0.5) v = fbm(q, p_scale * 2., 7., 0.55, 0., p_seed + 23.);
// Streaks: stretched up and down (eight times finer across, still tiling).
else if (p_style < 1.5) v = fbm(vec2(q.x * 8., q.y), p_scale * 2., 6., 0.5, 0., p_seed + 23.) * (0.6 + 0.4 * fbm(q, p_scale, 3., 0.5, 0., p_seed + 5.));
// Speckles: small spots, more where a broad noise says so.
else if (p_style < 2.5) v = valueNoise(q * p_scale * 24., p_scale * 24., p_seed + 31.) * (0.4 + 0.8 * fbm(uv, p_scale, 3., 0.5, 0., p_seed + 7.));
// Rust: veined patches.
else v = fbm(q, p_scale * 2., 6., 0.6, 2., p_seed + 41.) * fbm(uv, p_scale, 4., 0.5, 0., p_seed + 3.) * 1.4;
float c = mix(0.5, 0.02, p_contrast); float m = 1. - p_amount;
outColor = vec4(vec3(smoothstep(m - c, m + c, v)), 1.);
```

### Image — `image`

A picture from the project’s textures.

Makes: color · hash `af716a1e`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `image` (Image) | image | image path | `""` |

```glsl
outColor = p_image_ok > 0.5 ? vec4(texture(p_image, uv).rgb, 1.) : vec4(mod(floor(uv.x * 8.) + floor(uv.y * 8.), 2.) * vec3(1., 0., 0.86), 1.);
```

### Colour — `color`

One flat colour.

Makes: color · hash `8ec5675c`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `color` (Colour) | color |  | `#b08c64` |

```glsl
outColor = vec4(p_color, 1.);
```

### Number — `value`

One flat grey (0 black, 1 white): a roughness, a metal amount.

Makes: grey · hash `ecc7ac61`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `value` (Value) | number | 0 – 1 | `0.5` |

```glsl
outColor = vec4(vec3(p_value), 1.);
```

### Waves and stripes — `waves`

Repeating bands: soft waves, hard stripes, saw or zigzag-like ramps, optionally wobbly.

Makes: grey · hash `1d1badd3`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `kind` (Kind) | choice | 0 `sine`, 1 `stripes`, 2 `saw`, 3 `triangle` | `sine` |
| `count` (Count) | int | 1 – 64 | `8` |
| `direction` (Direction) | choice | 0 `across`, 1 `down`, 2 `diagonal`, 3 `custom` | `down` |
| `angle` (Angle) | number | -180 – 180 (step 0.1) | `30` |
| `sharpness` (Sharpness) | number | 0 – 1 | `0.5` |
| `wobble` (Wobble) | number | 0 – 1 | `0` |
| `wobbleScale` (Wobble size) | int | 1 – 16 | `3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float t = p_direction < 0.5 ? uv.x : p_direction < 1.5 ? uv.y : p_direction < 2.5 ? uv.x + uv.y : dot(uv - 0.5, vec2(cos(radians(p_angle)), sin(radians(p_angle))));
t += (fbm(uv, p_wobbleScale, 4., 0.5, 0., p_seed) - 0.5) * p_wobble * 2. / max(p_count, 1.);
float x = fract(t * p_count); int k = int(p_kind + 0.5); float v;
if (k == 0) v = 0.5 + 0.5 * sin(x * 6.2831853);
else if (k == 1) v = 0.5 + 0.5 * sin(x * 6.2831853);
else if (k == 2) v = x;
else v = 1. - abs(x * 2. - 1.);
float e = k == 1 ? (1. - p_sharpness) * 0.45 + 0.01 : (1. - p_sharpness) * 0.5 + 0.02;
if (k == 1 || p_sharpness > 0.) v = mix(v, smoothstep(0.5 - e, 0.5 + e, v), k == 1 ? 1. : p_sharpness);
outColor = vec4(vec3(v), 1.);
```

### Hexagons — `hexagons`

Hexagonal tiles with gaps between them (white tile, black gap).

Makes: grey · hash `f201d517`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Across) | int | 2 – 48 | `6` |
| `gap` (Gap) | number | 0 – 0.4 | `0.06` |
| `bevel` (Bevel) | number | 0 – 0.5 | `0.15` |
| `random` (Random brightness) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float N = p_scale; float M = max(1., floor(N / 1.7320508 + 0.5));
vec2 p = vec2(uv.x * N, uv.y * M * 1.7320508);
vec2 r = vec2(1., 1.7320508); vec2 hh = r * 0.5;
vec2 a = mod(p, r) - hh; vec2 b = mod(p - hh, r) - hh;
vec2 g = dot(a, a) < dot(b, b) ? a : b;
vec2 cid = p - g;
vec2 q = abs(g); float d = max(q.x, dot(q, vec2(0.5, 0.8660254)));
float edge = 0.5 - d - p_gap * 0.5;
float rnd = hash12(floor(mod(cid + 0.01, vec2(N, M * 1.7320508)) * 4.) + seedv(p_seed));
float v = edge <= 0. ? 0. : (p_bevel > 0. ? smoothstep(0., p_bevel * 0.5, edge) : 1.) * (1. - p_random * rnd);
outColor = vec4(vec3(v), 1.);
```

### Weave — `weave`

Threads woven over and under each other: cloth, baskets, wicker (as height).

Makes: grey · hash `3a7ad79b`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `threads` (Threads) | int | 2 – 64 | `8` |
| `width` (Thread width) | number | 0.3 – 1 | `0.8` |

```glsl
vec2 p = uv * p_threads; vec2 c = floor(p); vec2 f = fract(p) - 0.5;
float over = mod(c.x + c.y, 2.); float w = p_width * 0.5;
float hT = 1. - smoothstep(w - 0.08, w, abs(f.y)); float vT = 1. - smoothstep(w - 0.08, w, abs(f.x));
float hH = hT * (0.65 + 0.35 * cos(f.x * 3.14159)); float vH = vT * (0.65 + 0.35 * cos(f.y * 3.14159));
float v = over > 0.5 ? max(hH, vH * 0.55) : max(vH, hH * 0.55);
outColor = vec4(vec3(v), 1.);
```

### Planks — `planks`

Rows of boards of staggered lengths with gaps, each a little different, with grain.

Makes: grey · hash `5c95cd24`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `rows` (Rows) | int | 1 – 32 | `6` |
| `lengths` (Boards per row) | int | 1 – 8 | `2` |
| `gap` (Gap) | number | 0 – 0.2 | `0.03` |
| `random` (Random brightness) | number | 0 – 1 | `0.35` |
| `grain` (Grain) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float y = uv.y * p_rows; float row = floor(y); float fy = fract(y);
float sh = hash12(vec2(mod(row, p_rows), 3.) + seedv(p_seed));
float x = uv.x * p_lengths + sh; float col = floor(x); float fx = fract(x);
float dGap = min(min(fy, 1. - fy), min(fx, 1. - fx) * p_rows / p_lengths);
float board = smoothstep(p_gap * 0.5, p_gap * 0.5 + 0.03, dGap);
float r = hash12(vec2(mod(col, p_lengths), mod(row, p_rows)) + seedv(p_seed) + 5.);
float g = 0.5 + 0.5 * sin((fy * 7. + fbm(uv, 8., 4., 0.5, 0., p_seed + r * 7.) * 3.) * 6.2831853);
outColor = vec4(vec3(board * (1. - p_random * r) * mix(1., 0.72 + 0.28 * g, p_grain)), 1.);
```

### Wood grain — `woodGrain`

Growth rings bent by noise, like sawn wood.

Makes: grey · hash `6cdf0493`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `rings` (Rings) | int | 1 – 48 | `8` |
| `distortion` (Distortion) | number | 0 – 1 | `0.5` |
| `scale` (Noise size) | int | 1 – 16 | `3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float n = fbm(uv, p_scale, 5., 0.55, 0., p_seed);
float t = uv.y * p_rings + n * p_distortion * 4.;
float v = pow(0.5 + 0.5 * sin(t * 6.2831853), 3.);
outColor = vec4(vec3(1. - v * 0.8), 1.);
```

### Cobblestones — `cobblestones`

Rounded stones packed together with gaps (as height).

Makes: grey · hash `dfee0f68`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 2 – 48 | `7` |
| `gap` (Gap) | number | 0 – 0.3 | `0.05` |
| `bevel` (Roundness) | number | 0 – 1 | `0.6` |
| `random` (Random brightness) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec3 v = voronoi(uv, p_scale, 0.9, p_seed);
float d = (v.y - v.x) * 0.5 - p_gap * 0.5;
float h = d <= 0. ? 0. : smoothstep(0., p_bevel * 0.4 + 1e-3, d);
outColor = vec4(vec3(h * (1. - p_random * v.z)), 1.);
```

### Cracks — `cracks`

A network of thin wandering cracks (white): dry mud, old paint, broken stone.

Makes: grey · hash `bfe04a76`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 2 – 48 | `6` |
| `width` (Width) | number | 0.01 – 1 | `0.25` |
| `distortion` (Wander) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 w = vec2(fbm(uv, 4., 4., 0.5, 0., p_seed + 11.), fbm(uv, 4., 4., 0.5, 0., p_seed + 23.)) - 0.5;
vec3 v = voronoi(fract(uv + w * p_distortion * 0.25), p_scale, 1., p_seed);
outColor = vec4(vec3(1. - smoothstep(0., p_width * 0.1 + 1e-3, v.y - v.x)), 1.);
```

### Marble — `marble`

Veins swirled through stone.

Makes: grey · hash `d59c3b35`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `veins` (Veins) | int | 1 – 16 | `3` |
| `turbulence` (Turbulence) | number | 0 – 1 | `0.6` |
| `scale` (Noise size) | int | 1 – 16 | `3` |
| `sharpness` (Thin veins) | number | 0 – 1 | `0.6` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float n = fbm(uv, p_scale, 6., 0.55, 0., p_seed);
float t = (uv.x + uv.y) * p_veins + (n - 0.5) * p_turbulence * 3.;
float v = pow(1. - abs(sin(t * 3.14159265)), mix(1., 6., p_sharpness));
outColor = vec4(vec3(v), 1.);
```

### Blobs — `blobs`

Soft or sharp random patches covering as much as you say: rust spots, puddles, moss.

Makes: grey · hash `0782be38`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 32 | `4` |
| `coverage` (Coverage) | number | 0 – 1 | `0.4` |
| `softness` (Softness) | number | 0 – 1 | `0.2` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float n = fbm(uv, p_scale, 5., 0.5, 0., p_seed);
float e = 1. - p_coverage; float s = p_softness * 0.2 + 0.005;
outColor = vec4(vec3(smoothstep(e - s, e + s, n)), 1.);
```

### Speckles — `speckles`

Small random dots: gravel, terrazzo, stars, dust.

Makes: grey · hash `eb0d1bc8`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `density` (Grid) | int | 4 – 256 | `24` |
| `amount` (Amount) | number | 0 – 1 | `0.35` |
| `size` (Size) | number | 0.05 – 1 | `0.7` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 p = uv * p_density; vec2 c = floor(p); vec2 f = fract(p);
vec2 o = seedv(p_seed); vec2 cm = mod(c, p_density);
float has = step(1. - p_amount, hash12(cm + o));
vec2 at = 0.25 + 0.5 * hash22(cm + o + 3.1);
float r = p_size * 0.3 * (0.5 + hash12(cm + o + 9.2));
float v = has * (1. - smoothstep(r * 0.6, r, length(f - at)));
outColor = vec4(vec3(v), 1.);
```

### Scatter — `scatter`

Copies of a picture scattered over the square, each a different size, turn and brightness: leaves, pebbles, bolts.

Makes: color · hash `d3e9580b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Picture) | color | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Amount X) | int | 1 – 32 | `6` |
| `countY` (Amount Y) | int | 1 – 32 | `6` |
| `size` (Size) | number | 0.05 – 2 | `0.6` |
| `sizeRandom` (Size varies) | number | 0 – 1 | `0.4` |
| `turn` (Turn varies) | number | 0 – 1 | `1` |
| `brightRandom` (Brightness varies) | number | 0 – 1 | `0.3` |
| `apart` (Keep apart) | bool |  | `false` |
| `stack` (No clipping) | bool |  | `false` |
| `margin` (Space between) | number | 0 – 0.5 | `0.05` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 N = vec2(p_count, p_countY); vec2 p = uv * N; vec2 c = floor(p); float best = 0.; vec3 col = vec3(0.); vec2 o = seedv(p_seed);
// Copies are measured in units of a cell's shorter side, so uneven X/Y amounts don't stretch them.
float k = max(N.x, N.y); vec2 dims = k / N;
// Keep apart: each copy stays inside its own cell (its turned corners too, plus the space between), so none touch.
float reach = p_turn > 0. ? 0.70711 : 0.5;
float room = max(0., 1. - p_margin);
// No clipping: copies stack whole, one over another in a fixed random order, instead of mixing pixel by pixel.
// Black counts as empty. Looks two cells out so big copies aren't cut off at cell edges.
bool stk = p_stack > 0.5; float top = -1.;
for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
  if (!stk && (abs(x) > 1 || abs(y) > 1)) continue;
  vec2 cc = c + vec2(float(x), float(y)); vec2 cm = mod(cc, N);
  if (p_apart > 0.5 && (x != 0 || y != 0)) continue;
  float s = p_size * (1. - p_sizeRandom * hash12(cm + o + 1.7));
  if (p_apart > 0.5) s = min(s, room / (2. * reach));
  vec2 slack = p_apart > 0.5 ? max(vec2(0.), (dims - p_margin - 2. * reach * s) / dims) : vec2(0.8);
  vec2 ctr = cc + 0.5 + (hash22(cm + o) - 0.5) * slack;
  float a = hash12(cm + o + 4.4) * 6.2831853 * p_turn;
  vec2 d = mat2(cos(a), -sin(a), sin(a), cos(a)) * ((p - ctr) * dims / max(s, 1e-3));
  if (abs(d.x) < 0.5 && abs(d.y) < 0.5) {
    vec3 t = inC_in(d + 0.5).rgb * (1. - p_brightRandom * hash12(cm + o + 8.8));
    float g = dot(t, vec3(0.3333));
    if (stk) { float z = hash12(cm + o + 6.6); if (g > 0.004 && z > top) { top = z; col = t; } }
    else if (g > best) { best = g; col = t; }
  }
}
outColor = vec4(col, 1.);
```

### Zigzag — `zigzag`

Chevron stripes (herringbone-like bands).

Makes: grey · hash `4033a35d`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Count) | int | 1 – 32 | `6` |
| `amount` (Zig size) | number | 0 – 2 | `0.5` |
| `direction` (Direction) | choice | 0 `down`, 1 `across` | `down` |
| `sharpness` (Sharpness) | number | 0 – 1 | `0.8` |

```glsl
vec2 q = p_direction < 0.5 ? uv : uv.yx;
float t = q.y * p_count + p_amount * (1. - abs(fract(q.x * p_count) * 2. - 1.));
float s = 0.5 + 0.5 * sin(t * 6.2831853); float e = (1. - p_sharpness) * 0.5 + 0.01;
outColor = vec4(vec3(smoothstep(0.5 - e, 0.5 + e, s)), 1.);
```

### Billows — `billows`

Puffy, folded noise (each layer turned inside out): clouds, smoke, lumpy rock.

Makes: grey · hash `a1b35b0e`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `4` |
| `octaves` (Detail) | int | 1 – 10 | `5` |
| `roughness` (Roughness) | number | 0 – 1 | `0.5` |
| `invert` (Turn over (creases up)) | bool |  | `false` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k));
  float n = gradNoise(uv * per, per, p_seed + float(k));
  sum += abs(n * 2. - 1.) * amp; norm += amp; amp *= p_roughness;
}
float v = clamp(sum / max(norm, 1e-5) * 1.15, 0., 1.);
if (p_invert > 0.5) v = 1. - v;
outColor = vec4(vec3(v), 1.);
```

### Warped noise — `warpedNoise`

Noise pushed around by noise, twice over: flowing marble-like swirls, lava, gas giants.

Makes: grey · hash `1ed80d65`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 32 | `3` |
| `octaves` (Detail) | int | 1 – 8 | `5` |
| `warp` (Swirl) | number | 0 – 2 | `1` |
| `contrast` (Contrast) | number | 0 – 1 | `0.4` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float w = p_warp * 0.35;
vec2 q = vec2(fbm(uv, p_scale, p_octaves, 0.5, 0., p_seed), fbm(uv, p_scale, p_octaves, 0.5, 0., p_seed + 5.2)) - 0.5;
vec2 r = vec2(fbm(uv + w * q, p_scale, p_octaves, 0.5, 0., p_seed + 1.7), fbm(uv + w * q, p_scale, p_octaves, 0.5, 0., p_seed + 9.2)) - 0.5;
float v = fbm(uv + w * r, p_scale, p_octaves, 0.5, 0., p_seed + 3.3);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Fibers — `fibers`

Noise stretched one way: brushed metal, wood fibres, bark (ridged), hair, rain on glass.

Makes: grey · hash `6a63d56f`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `kind` (Kind) | choice | 0 `soft`, 1 `ridged` | `soft` |
| `direction` (Lines run) | choice | 0 `across`, 1 `down` | `across` |
| `scale` (Scale) | int | 1 – 32 | `2` |
| `stretch` (Stretch) | int | 1 – 32 | `12` |
| `octaves` (Detail) | int | 1 – 6 | `4` |
| `roughness` (Roughness) | number | 0 – 1 | `0.55` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 P0 = p_direction < 0.5 ? vec2(p_scale, p_scale * p_stretch) : vec2(p_scale * p_stretch, p_scale);
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 6; k++) {
  if (float(k) >= p_octaves) break;
  vec2 P = P0 * exp2(float(k)); vec2 p = uv * P; vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  vec2 o = seedv(p_seed + float(k) * 7.);
  float a = hash12(mod(i, P) + o), b = hash12(mod(i + vec2(1., 0.), P) + o);
  float c = hash12(mod(i + vec2(0., 1.), P) + o), d = hash12(mod(i + vec2(1., 1.), P) + o);
  float n = mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  if (p_kind > 0.5) n = 1. - abs(n * 2. - 1.);
  sum += n * amp; norm += amp; amp *= p_roughness;
}
outColor = vec4(vec3(sum / max(norm, 1e-5)), 1.);
```

### Static — `whiteNoise`

A random grey for every little square (white noise): grain, sand, pixel dither.

Makes: grey · hash `2871f29d`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `grid` (Grid) | int | 2 – 1024 | `256` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float n = hash12(mod(floor(uv * p_grid), p_grid) + seedv(p_seed));
outColor = vec4(vec3(clamp((n - 0.5) * (0.4 + p_contrast * 1.6) + 0.5, 0., 1.)), 1.);
```

### Crystals — `crystals`

Cells, each a flat face tilted its own way: crystals, faceted gems, hammered metal, ice.

Makes: grey · hash `9a70bc66`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `jitter` (Randomness) | number | 0 – 1 | `1` |
| `facet` (Tilt) | number | 0 – 1 | `0.7` |
| `gap` (Gap) | number | 0 – 0.3 | `0.03` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 p = uv * p_scale; vec2 i = floor(p), f = fract(p); vec2 o = seedv(p_seed);
float f1 = 8., f2 = 8., id = 0.; vec2 best = vec2(0.);
for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
  vec2 c = vec2(float(x), float(y)); vec2 w = mod(i + c, p_scale);
  vec2 dv = c + 0.5 + (hash22(w + o) - 0.5) * p_jitter - f; float d = length(dv);
  if (d < f1) { f2 = f1; f1 = d; best = dv; id = hash12(w + o + 7.7); } else if (d < f2) f2 = d;
}
float a = id * 6.2831853;
float face = clamp(0.5 + dot(-best, vec2(cos(a), sin(a))) * 0.9, 0., 1.);
float v = mix(0.25 + 0.5 * id, face, p_facet);
if (p_gap > 0.) v *= smoothstep(0., p_gap, f2 - f1);
outColor = vec4(vec3(v), 1.);
```

### Rings and ripples — `rings`

Rings around the middle of each tile, optionally wobbly: ripples, tree rings, targets, sliced agate.

Makes: grey · hash `65088173`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `tiles` (Repeat) | int | 1 – 16 | `1` |
| `count` (Rings) | number | 1 – 64 (step 1) | `10` |
| `sharpness` (Sharpness) | number | 0 – 1 | `0.3` |
| `fade` (Fade outwards) | number | 0 – 1 | `0` |
| `wobble` (Wobble) | number | 0 – 1 | `0.2` |
| `wobbleScale` (Wobble size) | int | 1 – 16 | `3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q = fract(uv * p_tiles) - 0.5; float r = length(q) * 2.;
float rw = r + (fbm(uv, p_wobbleScale, 4., 0.5, 0., p_seed) - 0.5) * p_wobble * 0.5;
float v = 0.5 + 0.5 * cos(fract(rw * p_count) * 6.2831853);
float e = (1. - p_sharpness) * 0.5 + 0.01; v = mix(v, smoothstep(0.5 - e, 0.5 + e, v), p_sharpness);
v *= mix(1., 1. - clamp(r, 0., 1.), p_fade);
outColor = vec4(vec3(v), 1.);
```

### Truchet — `truchet`

Tiles of quarter-circle arcs or diagonals turned at random, joining into endless paths and mazes.

Makes: grey · hash `b12b41cd`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `style` (Style) | choice | 0 `arcs`, 1 `lines` | `arcs` |
| `tiles` (Tiles across) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.02 – 0.9 | `0.25` |
| `rounded` (Rounded (as height)) | bool |  | `true` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 p = uv * p_tiles; vec2 c = floor(p); vec2 f = fract(p);
if (hash12(mod(c, p_tiles) + seedv(p_seed)) > 0.5) f.x = 1. - f.x;
float d = p_style < 0.5 ? min(abs(length(f) - 0.5), abs(length(f - 1.) - 0.5)) : abs(f.x - f.y) * 0.70711;
float hw = p_width * 0.5; float t = clamp((hw - d) / hw, 0., 1.);
float v = p_rounded > 0.5 ? sqrt(1. - (1. - t) * (1. - t)) : smoothstep(0., 0.08, t);
outColor = vec4(vec3(v), 1.);
```

### Herringbone — `herringbone`

Planks laid in a zigzag herringbone: parquet floors, paving (white plank, black gap).

Makes: grey · hash `d053bc1d`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `repeats` (Repeats) | int | 1 – 16 | `2` |
| `length` (Plank length) | int | 2 – 8 | `3` |
| `gap` (Gap) | number | 0 – 0.4 | `0.06` |
| `bevel` (Bevel) | number | 0 – 0.5 | `0.12` |
| `random` (Random brightness) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float L = p_length; float N = p_repeats * 2. * L;
vec2 p = uv * N; vec2 cell = floor(p); vec2 f = fract(p);
float d = mod(cell.x - cell.y, 2. * L);
vec2 start; float e;
if (d < L) { start = vec2(cell.x - d, cell.y); float lx = p.x - start.x; e = min(min(lx, L - lx), min(f.y, 1. - f.y)); }
else { float j = 2. * L - 1. - d; start = vec2(cell.x, cell.y - j); float ly = p.y - start.y; e = min(min(ly, L - ly), min(f.x, 1. - f.x)); }
e -= p_gap * 0.5;
float r = hash12(mod(start, N) + vec2(d < L ? 0. : 0.5) + seedv(p_seed));
float v = e <= 0. ? 0. : (p_bevel > 0. ? smoothstep(0., p_bevel, e) : 1.) * (1. - p_random * r);
outColor = vec4(vec3(v), 1.);
```

### Scales — `scales`

Overlapping round scales in staggered rows: fish, dragons, roof shingles, chain mail.

Makes: grey · hash `c576c7dd`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Across) | int | 1 – 48 | `8` |
| `size` (Size) | number | 0.55 – 1 | `0.75` |
| `bevel` (Roundness) | number | 0 – 1 | `0.6` |
| `random` (Random brightness) | number | 0 – 1 | `0.25` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 P = vec2(p_count, p_count * 2.); vec2 p = uv * P; float best = 99.; float v = 0.; vec2 o = seedv(p_seed);
for (int dy = -2; dy <= 2; dy++) for (int dx = -1; dx <= 1; dx++) {
  float row = floor(p.y) + float(dy); float off = mod(row, 2.) * 0.5;
  float col = floor(p.x - off) + float(dx);
  vec2 dd = vec2(p.x - (col + 0.5 + off), (p.y - row) * 0.5);
  float t = 1. - length(dd) / p_size;
  // Each row lies over the one below (as roof shingles), so a scale shows its lower edge.
  if (t > 0. && row < best) {
    best = row;
    float rnd = hash12(vec2(mod(col, P.x), mod(row, P.y)) + o);
    v = (p_bevel > 0. ? smoothstep(0., p_bevel * 0.6, t) : 1.) * (0.6 + 0.4 * clamp(1. - dd.y / p_size, 0., 1.)) * (1. - p_random * rnd);
  }
}
outColor = vec4(vec3(v), 1.);
```

### Tread plate — `treadPlate`

Raised bars crossing each other in a diamond pattern: metal floor plates, stairs (as height).

Makes: grey · hash `46a2263e`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Across) | int | 2 – 48 | `8` |
| `length` (Bar length) | number | 0.1 – 0.45 | `0.3` |
| `width` (Bar width) | number | 0.03 – 0.3 | `0.14` |

```glsl
vec2 p = uv * p_count; vec2 c = floor(p); vec2 f = fract(p) - 0.5;
float s = mod(c.x + c.y, 2.) < 0.5 ? 1. : -1.;
vec2 dir = normalize(vec2(1., s));
float t = clamp(dot(f, dir), -p_length, p_length);
float d = length(f - dir * t);
float k = clamp(1. - d / p_width, 0., 1.);
outColor = vec4(vec3(sqrt(k * (2. - k))), 1.);
```

### Studs and rivets — `studs`

Round bumps on a grid, domed or flat-topped: rivets, studs, rubber mats, perforated sheets.

Makes: grey · hash `6b528d4e`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Across) | int | 1 – 64 | `8` |
| `size` (Size) | number | 0.05 – 1 | `0.65` |
| `profile` (Shape) | choice | 0 `dome`, 1 `flat`, 2 `cone` | `dome` |
| `offset` (Offset rows) | bool |  | `false` |
| `random` (Random height) | number | 0 – 1 | `0` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 p = uv * p_count; float row = floor(p.y);
if (p_offset > 0.5) p.x += mod(row, 2.) * 0.5;
vec2 c = floor(p); vec2 f = fract(p) - 0.5;
float t = clamp(1. - length(f) / (p_size * 0.5), 0., 1.);
float v = p_profile < 0.5 ? sqrt(t * (2. - t)) : p_profile < 1.5 ? smoothstep(0., 0.25, t) : t;
v *= 1. - p_random * hash12(mod(c, p_count) + seedv(p_seed));
outColor = vec4(vec3(v), 1.);
```

### Caustics — `caustics`

Bright wavy light lines, as on the floor of a pool: water light, glints, energy shields.

Makes: grey · hash `b5a5827c`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 32 | `5` |
| `width` (Line width) | number | 0.01 – 0.4 | `0.12` |
| `warp` (Wobble) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q = uv + p_warp * 0.12 * (vec2(fbm(uv, 2., 3., 0.5, 0., p_seed), fbm(uv, 2., 3., 0.5, 0., p_seed + 4.)) - 0.5);
vec3 a = voronoi(q, p_scale, 1., p_seed + 1.);
vec3 b = voronoi(q, p_scale * 2., 1., p_seed + 2.);
float la = 1. - smoothstep(0., p_width, a.y - a.x);
float lb = 1. - smoothstep(0., p_width, b.y - b.x);
outColor = vec4(vec3(clamp(pow(la, 1.5) + 0.5 * pow(lb, 2.), 0., 1.)), 1.);
```

### Sand ripples — `dunes`

Lopsided ridges, gentle on one side and steep on the other, wandering a little: sand, dunes, snow drifts.

Makes: grey · hash `fc5d8d1f`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Ridges) | int | 1 – 64 | `12` |
| `direction` (Ridges run) | choice | 0 `across`, 1 `down` | `across` |
| `lean` (Lean) | number | 0.05 – 0.95 | `0.75` |
| `wobble` (Wander) | number | 0 – 1 | `0.5` |
| `wobbleScale` (Wander size) | int | 1 – 16 | `3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float t = p_direction < 0.5 ? uv.y : uv.x;
t += (fbm(uv, p_wobbleScale, 4., 0.5, 0., p_seed) - 0.5) * p_wobble * 3. / p_count;
float x = fract(t * p_count);
float v = x < p_lean ? x / p_lean : (1. - x) / (1. - p_lean);
outColor = vec4(vec3(smoothstep(0., 1., v)), 1.);
```

### Triangles — `triangles`

Triangle tiles pointing up and down in rows (white tile, black gap).

Makes: grey · hash `02e7236c`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Across) | int | 1 – 48 | `6` |
| `gap` (Gap) | number | 0 – 0.4 | `0.05` |
| `bevel` (Bevel) | number | 0 – 1 | `0.3` |
| `random` (Random brightness) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float N = p_count; float M = max(2., 2. * floor(N / 1.7320508 + 0.5));
vec2 p = uv * vec2(N, M); float row = floor(p.y); float fy = fract(p.y);
float x = p.x + mod(row, 2.) * 0.5;
float a = x + fy * 0.5 - 0.5, b = x - fy * 0.5 - 0.5;
float fa = floor(a), fb = floor(b); bool up = fa > fb;
float e = up ? min(min(fract(a), 1. - fract(b)), 1. - fy) : min(min(1. - fract(a), fract(b)), fy);
e = e * 0.866 / 0.2887 - p_gap * 2.;
float rnd = hash12(vec2(mod(fa + fb, 2. * N), mod(row, M)) + seedv(p_seed));
float v = e <= 0. ? 0. : (p_bevel > 0. ? smoothstep(0., p_bevel, e) : 1.) * (1. - p_random * rnd);
outColor = vec4(vec3(v), 1.);
```

### Interference — `interference`

Several waves running different ways, added up: moiré, shimmering water, alien surfaces.

Makes: grey · hash `30fbc5b3`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `waves` (Waves) | int | 1 – 8 | `4` |
| `frequency` (Frequency) | int | 1 – 32 | `6` |
| `sharpness` (Sharpness) | number | 0 – 1 | `0` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float s = 0.; vec2 o = seedv(p_seed);
for (int k = 0; k < 8; k++) {
  if (float(k) >= p_waves) break;
  vec2 h = hash22(vec2(float(k), 1.) + o);
  // Whole numbers of waves across the square, so it tiles.
  vec2 kv = floor((h - 0.5) * 2. * p_frequency + 0.5); if (kv.x == 0. && kv.y == 0.) kv.x = 1.;
  s += cos(6.2831853 * dot(kv, uv) + hash12(vec2(float(k), 2.) + o) * 6.2831853);
}
float v = 0.5 + 0.5 * s / max(1., sqrt(p_waves));
float e = (1. - p_sharpness) * 0.5 + 0.01; v = mix(clamp(v, 0., 1.), smoothstep(0.5 - e, 0.5 + e, v), p_sharpness);
outColor = vec4(vec3(v), 1.);
```

### Spiral — `spiral`

A spiral (or several arms) in each tile: shells, vortices, hypnotic swirls, ammonites.

Makes: grey · hash `dc829510`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `tiles` (Repeat) | int | 1 – 16 | `1` |
| `arms` (Arms) | int | 1 – 12 | `2` |
| `twist` (Twist) | number | -20 – 20 (step 0.1) | `6` |
| `sharpness` (Sharpness) | number | 0 – 1 | `0.3` |

```glsl
vec2 q = fract(uv * p_tiles) - 0.5; float r = length(q) * 2.; float a = atan(q.y, q.x) / 6.2831853;
float v = 0.5 + 0.5 * cos((a * p_arms + r * p_twist) * 6.2831853);
float e = (1. - p_sharpness) * 0.5 + 0.01; v = mix(v, smoothstep(0.5 - e, 0.5 + e, v), p_sharpness);
outColor = vec4(vec3(v), 1.);
```

### Colour cells — `colorCells`

Cells (Voronoi) or squares, each a random colour between two colours or of a random hue: mosaics, stained glass, terrazzo.

Makes: color · hash `d5261809`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `shape` (Cells) | choice | 0 `voronoi`, 1 `squares` | `voronoi` |
| `mode` (Colours) | choice | 0 `between`, 1 `hues` | `between` |
| `a` (Colour A) | color |  | `#2f5d8a` |
| `b` (Colour B) | color |  | `#d9a441` |
| `saturation` (Saturation (any hue)) | number | 0 – 1 | `0.6` |
| `scale` (Scale) | int | 1 – 64 | `8` |
| `gap` (Gap) | number | 0 – 0.3 | `0.04` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float id; float edge;
if (p_shape < 0.5) { vec3 v = voronoi(uv, p_scale, 1., p_seed); id = v.z; edge = v.y - v.x; }
else { vec2 c = floor(uv * p_scale); vec2 f = fract(uv * p_scale); id = hash12(mod(c, p_scale) + seedv(p_seed)); edge = 2. * min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)); }
vec3 col = p_mode < 0.5 ? mix(p_a, p_b, id) : hsv2rgb(vec3(id, p_saturation, 0.55 + 0.4 * hash12(vec2(id * 91.7, 3.))));
if (p_gap > 0.) col *= smoothstep(p_gap * 0.5, p_gap, edge);
outColor = vec4(col, 1.);
```

### Clouds 1 — `clouds1`

Soft, smooth clouds: many layers of Perlin noise.

Makes: grey · hash `e379df04`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `4` |
| `octaves` (Detail) | int | 1 – 10 | `8` |
| `roughness` (Roughness) | number | 0 – 1 | `0.5` |
| `contrast` (Contrast) | number | 0 – 1 | `0.2` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = fbm(uv, p_scale, p_octaves, p_roughness, 0., p_seed);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Clouds 2 — `clouds2`

Large soft clouds with ragged, finely detailed edges: overcast skies, smoke, stains, broad breakup.

Makes: grey · hash `6c3dcb55`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `2` |
| `octaves` (Detail) | int | 1 – 10 | `9` |
| `roughness` (Roughness) | number | 0 – 1 | `0.68` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = fbm(uv, p_scale, p_octaves, p_roughness, 0., p_seed);
v = mix(v, fbm(uv, p_scale * 2., p_octaves, p_roughness, 1., p_seed + 1.), 0.2);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Perlin noise — `perlin`

Plain Perlin noise: smooth round blobs, one size (add detail for more layers).

Makes: grey · hash `e379df04`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `octaves` (Detail) | int | 1 – 10 | `1` |
| `roughness` (Roughness) | number | 0 – 1 | `0.5` |
| `contrast` (Contrast) | number | 0 – 1 | `0` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = fbm(uv, p_scale, p_octaves, p_roughness, 0., p_seed);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Plasma — `plasma`

Rounded bright blobs split by thin, dark, winding lines: organic cells, lava crust, plasma (Sharpness thins the lines).

Makes: grey · hash `1bbb1744`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `octaves` (Detail) | int | 1 – 10 | `2` |
| `roughness` (Roughness) | number | 0 – 1 | `0.45` |
| `contrast` (Sharpness) | number | 0 – 1 | `0.85` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float n = fbm(uv, p_scale, p_octaves, p_roughness, 0., p_seed);
float a = clamp(abs(n * 2. - 1.), 0., 1.);
float v = smoothstep(0., mix(0.3, 0.03, p_contrast), a) * (0.3 + 0.9 * a);
v = clamp(v, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Crystal 1 — `crystal1`

Polygon-shaped shards with dark cracks between them, in layers: crystals, cracked rock, crazed glaze.

Makes: grey · hash `84d5ce24`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `4` |
| `octaves` (Detail) | int | 1 – 10 | `2` |
| `roughness` (Roughness) | number | 0 – 1 | `0.5` |
| `contrast` (Contrast) | number | 0 – 1 | `0.1` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = 0., amp = 1., norm = 0.;
for (int k = 0; k < 6; k++) {
  if (float(k) >= p_octaves) break;
  vec3 c = voronoi(uv, p_scale * exp2(float(k)), 1., p_seed + float(k) * 13.);
  // Distance to the nearest crack: straight-sided rings inside each cell.
  v += clamp((c.y - c.x) * 1.8, 0., 1.) * (0.45 + 0.55 * c.z) * amp; norm += amp; amp *= p_roughness;
}
v /= max(norm, 1e-5);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Crystal 2 — `crystal2`

Long pointed shards running down, each its own brightness, in layers: crystal clusters, ice, splintered wood, streaks.

Makes: grey · hash `9bd5c04a`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `3` |
| `octaves` (Detail) | int | 1 – 10 | `2` |
| `roughness` (Roughness) | number | 0 – 1 | `0.5` |
| `contrast` (Contrast) | number | 0 – 1 | `0.2` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = 0., amp = 1., norm = 0.;
for (int k = 0; k < 6; k++) {
  if (float(k) >= p_octaves) break;
  // Four times as many cells across as down: each cell is tall and thin.
  vec2 P = vec2(p_scale * 4., p_scale) * exp2(float(k)); vec2 p = uv * P; vec2 i = floor(p), f = fract(p); vec2 o = seedv(p_seed + float(k) * 17.);
  float f1 = 8., f2 = 8., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y)); vec2 w = mod(i + c, P);
    float d = length(c + hash22(w + o) - f);
    if (d < f1) { f2 = f1; f1 = d; id = hash12(w + o + 3.3); } else if (d < f2) f2 = d;
  }
  v += (0.25 + 0.75 * id) * mix(0.55, 1., smoothstep(0., 0.3, f2 - f1)) * amp; norm += amp; amp *= p_roughness;
}
v /= max(norm, 1e-5);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Fractal sum 1 — `fractalSum1`

Layers of blocky value noise added up: a rough, grainy base for dirt and stone.

Makes: grey · hash `06f574f0`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `6` |
| `octaves` (Detail) | int | 1 – 10 | `7` |
| `roughness` (Roughness) | number | 0 – 1 | `0.62` |
| `contrast` (Contrast) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k)); vec2 q = uv * per; vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3. - 2. * f);
  vec2 o = seedv(p_seed + float(k) * 3.7) * 0.37 + float(k) * 19.19;
  float a = hash12(mod(i, per) * 1.731 + o), b = hash12(mod(i + vec2(1., 0.), per) * 1.731 + o);
  float c = hash12(mod(i + vec2(0., 1.), per) * 1.731 + o), d = hash12(mod(i + vec2(1., 1.), per) * 1.731 + o);
  sum += mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * amp; norm += amp; amp *= p_roughness;
}
float v = sum / max(norm, 1e-5);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Fractal sum 2 — `fractalSum2`

Smooth Perlin layers with strong fine detail: weathered surfaces, plaster, terrain.

Makes: grey · hash `e379df04`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `2` |
| `octaves` (Detail) | int | 1 – 10 | `9` |
| `roughness` (Roughness) | number | 0 – 1 | `0.68` |
| `contrast` (Contrast) | number | 0 – 1 | `0.4` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = fbm(uv, p_scale, p_octaves, p_roughness, 0., p_seed);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Fractal sum 3 — `fractalSum3`

Folded (billowy) noise layers, turned over: lumpy, cauliflower-like detail, moss, coral.

Makes: grey · hash `d4bb3b25`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `3` |
| `octaves` (Detail) | int | 1 – 10 | `7` |
| `roughness` (Roughness) | number | 0 – 1 | `0.55` |
| `contrast` (Contrast) | number | 0 – 1 | `0.3` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k));
  sum += abs(gradNoise(uv * per, per, p_seed + float(k) * 5.3) * 2. - 1.) * amp; norm += amp; amp *= p_roughness;
}
float v = 1. - clamp(sum / max(norm, 1e-5) * 1.2, 0., 1.);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Fractal sum 4 — `fractalSum4`

Busy, even blotches with grainy edges at a medium size: a general breakup for any surface.

Makes: grey · hash `06f574f0`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `10` |
| `octaves` (Detail) | int | 1 – 10 | `6` |
| `roughness` (Roughness) | number | 0 – 1 | `0.6` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k)); vec2 q = uv * per; vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3. - 2. * f);
  vec2 o = seedv(p_seed + float(k) * 3.7) * 0.37 + float(k) * 19.19;
  float a = hash12(mod(i, per) * 1.731 + o), b = hash12(mod(i + vec2(1., 0.), per) * 1.731 + o);
  float c = hash12(mod(i + vec2(0., 1.), per) * 1.731 + o), d = hash12(mod(i + vec2(1., 1.), per) * 1.731 + o);
  sum += mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * amp; norm += amp; amp *= p_roughness;
}
float v = sum / max(norm, 1e-5);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### B&W spots 1 — `bnwSpots1`

Broad soft light and dark areas, speckled with fine detail: dirt, stains, a mask to mix two materials.

Makes: grey · hash `b3361537`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `3` |
| `octaves` (Detail) | int | 1 – 10 | `9` |
| `roughness` (Roughness) | number | 0 – 1 | `0.72` |
| `contrast` (Contrast) | number | 0 – 1 | `0.6` |
| `balance` (Brightness) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v = fbm(uv, p_scale, p_octaves, p_roughness, 0., p_seed) * 0.75 + fbm(uv, p_scale * 8., 4., p_roughness, 1., p_seed + 2.) * 0.25;
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + p_balance, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### B&W spots 2 — `bnwSpots2`

Mottled spots of every size with ragged edges: lichen, grime, mottled paint.

Makes: grey · hash `e8c7224e`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `6` |
| `octaves` (Detail) | int | 1 – 10 | `8` |
| `roughness` (Roughness) | number | 0 – 1 | `0.7` |
| `contrast` (Contrast) | number | 0 – 1 | `0.45` |
| `balance` (Brightness) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k)); vec2 q = uv * per; vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3. - 2. * f);
  vec2 o = seedv(p_seed + float(k) * 3.7) * 0.37 + float(k) * 19.19;
  float a = hash12(mod(i, per) * 1.731 + o), b = hash12(mod(i + vec2(1., 0.), per) * 1.731 + o);
  float c = hash12(mod(i + vec2(0., 1.), per) * 1.731 + o), d = hash12(mod(i + vec2(1., 1.), per) * 1.731 + o);
  sum += mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * amp; norm += amp; amp *= p_roughness;
}
float v = sum / max(norm, 1e-5);
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + p_balance, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### B&W spots 3 — `bnwSpots3`

Fine, even mottling with darker and lighter clumps: concrete, granite, worn plastic.

Makes: grey · hash `b96bb849`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `octaves` (Detail) | int | 1 – 10 | `7` |
| `roughness` (Roughness) | number | 0 – 1 | `0.72` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |
| `balance` (Brightness) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k)); vec2 q = uv * per; vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3. - 2. * f);
  vec2 o = seedv(p_seed + float(k) * 3.7) * 0.37 + float(k) * 19.19;
  float a = hash12(mod(i, per) * 1.731 + o), b = hash12(mod(i + vec2(1., 0.), per) * 1.731 + o);
  float c = hash12(mod(i + vec2(0., 1.), per) * 1.731 + o), d = hash12(mod(i + vec2(1., 1.), per) * 1.731 + o);
  sum += mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * amp; norm += amp; amp *= p_roughness;
}
float v = sum / max(norm, 1e-5);
v = v * 0.8 + fbm(uv, max(1., floor(p_scale / 3.)), 4., 0.5, 0., p_seed + 9.) * 0.2;
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + p_balance, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### B&W spots 4 — `bnwSpots4`

Fine speckles gathered in clusters by a broad noise: rust pitting, dust, terrazzo, salt and pepper.

Makes: grey · hash `bab76500`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `16` |
| `octaves` (Detail) | int | 1 – 10 | `5` |
| `roughness` (Roughness) | number | 0 – 1 | `0.65` |
| `contrast` (Contrast) | number | 0 – 1 | `0.6` |
| `balance` (Brightness) | number | 0 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float sum = 0., amp = 1., norm = 0.;
for (int k = 0; k < 10; k++) {
  if (float(k) >= p_octaves) break;
  float per = p_scale * exp2(float(k)); vec2 q = uv * per; vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3. - 2. * f);
  vec2 o = seedv(p_seed + float(k) * 3.7) * 0.37 + float(k) * 19.19;
  float a = hash12(mod(i, per) * 1.731 + o), b = hash12(mod(i + vec2(1., 0.), per) * 1.731 + o);
  float c = hash12(mod(i + vec2(0., 1.), per) * 1.731 + o), d = hash12(mod(i + vec2(1., 1.), per) * 1.731 + o);
  sum += mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * amp; norm += amp; amp *= p_roughness;
}
float v = sum / max(norm, 1e-5);
v = v * 0.6 + fbm(uv, max(1., floor(p_scale / 5.)), 4., 0.5, 0., p_seed + 4.) * 0.4;
v = clamp((v - 0.5) * (1. + p_contrast * 3.) + p_balance, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Tile sampler — `tileSampler`

Stamp an input pattern on a periodic grid with per-tile masking, size, rotation and random variation.

Makes: color · hash `0c42fa2e`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Pattern) | color | 0, 0, 0 |
| `mask` (Distribution mask) | grey | 1, 1, 1 |
| `sizeMap` (Scale map) | grey | 1, 1, 1 |
| `rotationMap` (Rotation map) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `columns` (Columns) | int | 1 – 64 | `8` |
| `rows` (Rows) | int | 1 – 64 | `8` |
| `size` (Size) | number | 0.05 – 1.2 (step 0.01) | `0.7` |
| `jitter` (Position random) | number | 0 – 0.9 (step 0.01) | `0.25` |
| `scaleRandom` (Scale random) | number | 0 – 1 (step 0.01) | `0.3` |
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |
| `rotationRandom` (Rotation random) | number | 0 – 360 (step 1) | `180` |
| `mapRotation` (Rotation map strength) | number | 0 – 360 (step 1) | `180` |
| `brightness` (Brightness random) | number | 0 – 1 (step 0.01) | `0.25` |
| `density` (Density) | number | 0 – 1 (step 0.01) | `1` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 grid = vec2(p_columns, p_rows), p = uv * grid, base = floor(p);
vec3 result = vec3(0.); vec2 so = seedv(p_seed);
for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
  vec2 cell = base + vec2(float(x), float(y)), key = mod(cell, grid) + so;
  vec2 centerUV = (mod(cell, grid) + .5) / grid;
  if (hash12(key + 17.7) >= p_density * clamp(inG_mask(centerUV), 0., 1.)) continue;
  float size = p_size * mix(1., hash12(key + 8.3), p_scaleRandom) * clamp(inG_sizeMap(centerUV), 0., 1.);
  if (size < .001) continue;
  vec2 offset = (hash22(key + 3.1) - .5) * p_jitter;
  vec2 q = (p - cell - .5 - offset) / size;
  float a = (p_angle + (hash12(key + 5.8) - .5) * p_rotationRandom + (inG_rotationMap(centerUV) - .5) * 2. * p_mapRotation) * PI / 180.;
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  if (max(abs(q.x), abs(q.y)) >= .5) continue;
  vec3 stamp = h_in > .5 ? inC_in(q + .5).rgb : vec3(1. - smoothstep(.43,.5,length(q)));
  float edge = 1. - smoothstep(.48,.5,max(abs(q.x),abs(q.y)));
  result = max(result, stamp * edge * (1. - p_brightness * hash12(key + 21.)));
}
outColor = vec4(result, 1.);
```

### Splatter circular — `splatterCircular`

Arrange repeated stamps in rings with angular spacing, radial jitter and random sizes.

Makes: color · hash `7f2e2c0c`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Stamps per ring) | int | 1 – 32 | `12` |
| `rings` (Rings) | int | 1 – 4 | `2` |
| `radius` (Outer radius) | number | 0.05 – 0.48 (step 0.005) | `0.35` |
| `size` (Stamp size) | number | 0.01 – 0.35 (step 0.005) | `0.1` |
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |
| `jitter` (Random position) | number | 0 – 1 (step 0.01) | `0.2` |
| `scaleRandom` (Random size) | number | 0 – 1 (step 0.01) | `0.25` |
| `turn` (Random rotation) | number | 0 – 360 (step 1) | `45` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec3 result = vec3(0.); vec2 so = seedv(p_seed);
for (int ring = 0; ring < 4; ring++) {
  if (float(ring) >= p_rings) break;
  float rad = p_radius * float(ring + 1) / p_rings;
  for (int j = 0; j < 32; j++) {
    if (float(j) >= p_count) break;
    vec2 key = vec2(float(j),float(ring)) + so;
    float a = (float(j) + .5 * mod(float(ring),2.) + (hash12(key + 4.) - .5) * p_jitter) * 2. * PI / p_count + p_angle * PI / 180.;
    float r = rad * (1. + (hash12(key + 7.) - .5) * p_jitter * .35);
    vec2 center = .5 + vec2(cos(a),sin(a)) * r;
    vec2 q = fract(uv - center + .5) - .5;
    float s = p_size * mix(1.,max(.15,hash12(key + 13.)),p_scaleRandom);
    q /= s;
    float t = a + (hash12(key + 20.) - .5) * p_turn * PI / 180.;
    q = mat2(cos(t),-sin(t),sin(t),cos(t)) * q;
    if (max(abs(q.x),abs(q.y)) >= .5) continue;
    vec3 c = h_in > .5 ? inC_in(q + .5).rgb : vec3(1. - smoothstep(.4,.5,length(q)));
    result = max(result,c * (1. - smoothstep(.48,.5,max(abs(q.x),abs(q.y)))));
  }
}
outColor = vec4(result,1.);
```

### Gabor noise — `gaborNoise`

Periodic localized directional wave kernels.

Makes: grey · hash `4a5fb0b2`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |
| `frequency` (Frequency) | number | 0.5 – 10 (step 0.01) | `3` |
| `spread` (Spread) | number | 0.15 – 1 (step 0.01) | `0.55` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q=uv*p_scale,c=floor(q); float a=p_angle*PI/180.; vec2 dir=vec2(cos(a),sin(a)); float sum=0.,w=0.;
for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 k=c+vec2(float(x),float(y));vec2 h=mod(k,p_scale)+seedv(p_seed);vec2 d=q-k-hash22(h);float g=exp(-dot(d,d)/(p_spread*p_spread));sum+=g*cos(2.*PI*(dot(d,dir)*p_frequency+hash12(h+3.)));w+=g;}
float v=.5+.5*sum/max(w,1e-5);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Perlin worms — `perlinWorms`

Warped periodic ridges forming winding paths.

Makes: grey · hash `c45dc814`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q=uv*p_scale;float w=gradNoise(q,p_scale,p_seed)-.5;float f=abs(sin(2.*PI*(q.x+3.*p_amount*w)));float v=1.-smoothstep(p_width,p_width+.04,f);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Voronoi fracture — `voronoiFracture`

Cell boundaries form a fracture mask.

Makes: grey · hash `32fbf0e3`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |
| `jitter` (Jitter) | number | 0 – 1 (step 0.01) | `0.9` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec3 f=voronoi(uv,p_scale,p_jitter,p_seed);float v=1.-smoothstep(p_width*.25,p_width*.25+.015,f.y-f.x);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Arabic mosaic — `arabicMosaic`

Interlaced eight-point geometric ornament.

Makes: grey · hash `e39218d6`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |

```glsl
vec2 q=abs(fract(uv*p_scale)-.5);float d1=abs(max(q.x,q.y)-.32);float d2=abs((q.x+q.y)*.70710678-.32);float v=1.-smoothstep(p_width*.2,p_width*.2+.015,min(d1,d2));
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Chainmail — `chainmail`

Alternating interlocking ring pattern.

Makes: grey · hash `eb1be298`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |

```glsl
vec2 q=uv*p_scale;float d=10.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 k=floor(q)+vec2(float(x),float(y));vec2 a=q-k-vec2(.5+.25*mod(mod(k.y,p_scale),2.),.5);float r=length(a*vec2(1.,1.25));d=min(d,abs(r-.43));}float v=1.-smoothstep(p_width*.35,p_width*.35+.025,d);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Fabric knit — `fabricKnit`

Alternating looping yarn ridges.

Makes: grey · hash `193d381a`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |

```glsl
vec2 q=uv*p_scale;vec2 f=fract(q);float t=abs(f.x-.5);float d=abs(t-(.16+.11*sin(2.*PI*f.y)));float v=1.-smoothstep(p_width*.35,p_width*.35+.025,d);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Perforated surface — `perforatedSurface`

Periodic round holes on a square or staggered grid.

Makes: grey · hash `8c19d703`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `hole` (Hole radius) | number | 0.03 – 0.49 (step 0.01) | `0.28` |
| `stagger` (Stagger) | bool |  | `true` |

```glsl
vec2 q=uv*p_scale;q.x+=p_stagger*.25*cos(PI*mod(floor(q.y),p_scale));float d=length(fract(q)-.5);float v=smoothstep(p_hole,p_hole+.02,d);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Roof shingles — `roofShingles`

Staggered overlapping shingle height pattern.

Makes: grey · hash `9936f1d1`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `columns` (Columns) | int | 1 – 32 | `6` |
| `rows` (Rows) | int | 1 – 32 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q=uv*vec2(p_columns,p_rows);float row=mod(floor(q.y),p_rows);q.x+=.5*mod(row,2.);vec2 f=fract(q);float seam=smoothstep(0.,p_width,min(f.x,1.-f.x));float h=hash12(mod(floor(q),vec2(p_columns,p_rows))+seedv(p_seed));float v=seam*(.25+.55*f.y+.2*p_amount*h)*smoothstep(0.,.04,f.y);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

## Change

### Levels — `levels`

Stretch, squeeze and shift the tones: more contrast, darker, lighter.

Makes: color · hash `3e91592b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `inLow` (Black point) | number | 0 – 1 | `0` |
| `inHigh` (White point) | number | 0 – 1 | `1` |
| `gamma` (Midtones) | number | 0.1 – 4 | `1` |
| `outLow` (Darkest) | number | 0 – 1 | `0` |
| `outHigh` (Lightest) | number | 0 – 1 | `1` |

```glsl
vec3 c = inC_in(uv).rgb;
vec3 x = clamp((c - p_inLow) / max(p_inHigh - p_inLow, 1e-4), 0., 1.);
x = pow(x, vec3(1. / p_gamma));
outColor = vec4(mix(vec3(p_outLow), vec3(p_outHigh), x), 1.);
```

### Histogram scan — `histogramScan`

Turn a grey picture into a mask: Position slides the cut from dark to light (more white as it rises), Contrast hardens the edge.

Makes: grey · hash `4f718787`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `position` (Position) | number | 0 – 1 | `0.5` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |

```glsl
float w = max(1. - p_contrast, 0.001);
outColor = vec4(vec3(clamp((inG_in(uv) - (1. - p_position)) / w + 0.5, 0., 1.)), 1.);
```

### Histogram range — `histogramRange`

Squeeze the greys into a narrower range (Range) and place it lighter or darker (Position).

Makes: grey · hash `d26b94e1`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `range` (Range) | number | 0 – 1 | `0.5` |
| `position` (Position) | number | 0 – 1 | `0.5` |

```glsl
outColor = vec4(vec3(clamp((inG_in(uv) - 0.5) * p_range + p_position, 0., 1.)), 1.);
```

### Histogram shift — `histogramShift`

Slide every grey lighter, wrapping white round to black (moves stripes of a gradient along).

Makes: grey · hash `bb5849f5`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `position` (Position) | number | 0 – 1 | `0` |

```glsl
outColor = vec4(vec3(fract(inG_in(uv) + p_position)), 1.);
```

### Histogram select — `histogramSelect`

Pick out one band of greys as white (Position: which grey, Range: how wide, Contrast: how hard its edges).

Makes: grey · hash `5153d044`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `position` (Position) | number | 0 – 1 | `0.5` |
| `range` (Range) | number | 0 – 1 | `0.25` |
| `contrast` (Contrast) | number | 0 – 1 | `0.5` |

```glsl
float half_ = p_range * 0.5; float soft = max((1. - p_contrast) * half_, 0.001);
float d = abs(inG_in(uv) - p_position);
outColor = vec4(vec3(1. - smoothstep(half_ - soft, half_ + soft, d)), 1.);
```

### Curve — `curve`

Reshape the tones with four points (black, dark, light, white).

Makes: color · hash `3c0d9cd6`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `y0` (Black becomes) | number | 0 – 1 | `0` |
| `y1` (Dark becomes) | number | 0 – 1 | `0.333` |
| `y2` (Light becomes) | number | 0 – 1 | `0.667` |
| `y3` (White becomes) | number | 0 – 1 | `1` |

```glsl
vec3 c = clamp(inC_in(uv).rgb, 0., 1.); outColor = vec4(curve4(c.r, p_y0, p_y1, p_y2, p_y3), curve4(c.g, p_y0, p_y1, p_y2, p_y3), curve4(c.b, p_y0, p_y1, p_y2, p_y3), 1.);
```

### Invert — `invert`

Black becomes white, and the other way round.

Makes: color · hash `0f90a61b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

```glsl
outColor = vec4(1. - inC_in(uv).rgb, 1.);
```

### Clamp — `clamp`

Keep values between a lowest and a highest.

Makes: color · hash `42ad37b7`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `min` (Lowest) | number | 0 – 1 | `0` |
| `max` (Highest) | number | 0 – 1 | `1` |

```glsl
outColor = vec4(clamp(inC_in(uv).rgb, p_min, p_max), 1.);
```

### Blur — `blur`

Soften: a share of the square to blur across.

Makes: color · hash `6f7d8cce`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0 – 0.1 (step 0.001) | `0.01` |

```glsl
vec3 s = vec3(0.); float w = 0.;
for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
  vec2 o = vec2(x, y) / 3.; float k = exp(-dot(o, o) * 2.);
  s += inC_in(uv + o * p_radius).rgb * k; w += k;
}
outColor = vec4(s / w, 1.);
```

### Warp — `warp`

Push the picture around by another one: along its slopes, or one way by its brightness.

Makes: color · hash `28ec67b1`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |
| `by` (By) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `mode` (How) | choice | 0 `slope`, 1 `direction` | `slope` |
| `amount` (Amount) | number | 0 – 1 | `0.2` |
| `angle` (Direction) | number | 0 – 360 (step 0.1) | `0` |

```glsl
vec2 off;
if (p_mode < 0.5) { float e = 1. / 256.; off = vec2(inG_by(uv + vec2(e, 0.)) - inG_by(uv - vec2(e, 0.)), inG_by(uv + vec2(0., e)) - inG_by(uv - vec2(0., e))) / (2. * e) * p_amount * 0.01; }
else off = vec2(cos(radians(p_angle)), sin(radians(p_angle))) * (inG_by(uv) - 0.5) * p_amount * 0.25;
outColor = vec4(inC_in(uv + off).rgb, 1.);
```

### Directional warp — `directionalWarp`

Push the picture along one direction by how bright another is: once (a shift), or flowing step by step (smeared, streaky).

Makes: color · hash `aea628e0`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |
| `by` (Intensity) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Direction) | number | 0 – 360 (step 0.1) | `0` |
| `amount` (Amount) | number | 0 – 1 | `0.15` |
| `mode` (How) | choice | 0 `shift`, 1 `flow` | `shift` |
| `centred` (Grey stays put) | bool |  | `true` |

```glsl
vec2 dir = vec2(cos(radians(p_angle)), sin(radians(p_angle)));
float bias = p_centred > 0.5 ? 0.5 : 0.;
vec2 q = uv;
if (p_mode < 0.5) q += dir * (inG_by(uv) - bias) * p_amount;
else for (int k = 0; k < 12; k++) q += dir * (inG_by(q) - bias) * p_amount / 12.;
outColor = vec4(inC_in(q).rgb, 1.);
```

### Flood fill — `floodFill`

Give each separate white shape of a mask (each brick, tile, plank) its own value: a random grey or colour, a gradient across it, or where it is.

Makes: color · hash `a9ea0ba4`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Mask) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `gives` (Gives) | choice | 0 `grey`, 1 `colour`, 2 `gradient`, 3 `position`, 4 `size` | `grey` |
| `direction` (Gradient) | choice | 0 `across`, 1 `down`, 2 `random` | `random` |
| `angleVar` (Random angle) | number | 0 – 1 | `0` |
| `threshold` (White from) | number | 0.01 – 0.99 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
if (inG_in(uv) < p_threshold) { outColor = vec4(0., 0., 0., 1.); return; }
// The shape's middle: the spot that is halfway across the shape both ways (sideways and up-down). Found by
// measuring across the shape (2 pixels a step, then narrowed to the exact edge) and jumping to where those
// halfway points meet, a few times. Every pixel of a shape lands on the same spot, also for uneven, turned or thin
// slanted shapes, so the whole shape gets one id, one extent and one gradient.
float st = u_px * 2.; float hh = u_px * 1.5; vec2 sc = uv; vec2 lo = uv, hi = uv;
for (int it = 0; it < 12; it++) {
  float mid[4]; float ext[4];
  for (int q = 0; q < 4; q++) {
    vec2 o = q == 1 ? sc + vec2(0., hh) : q == 3 ? sc + vec2(hh, 0.) : sc;
    vec2 ax = q < 2 ? vec2(1., 0.) : vec2(0., 1.);
    float e[2];
    for (int w = 0; w < 2; w++) {
      vec2 dir = w == 0 ? -ax : ax;
      float a = 0.;
      for (int k = 1; k <= 160; k++) { if (inG_in(o + dir * float(k) * st) < p_threshold) break; a = float(k) * st; }
      float b = a + st;
      for (int j = 0; j < 6; j++) { float m = 0.5 * (a + b); if (inG_in(o + dir * m) < p_threshold) b = m; else a = m; }
      e[w] = a;
    }
    // (A probe that fell outside the shape tells nothing: it reads as straight up and down.)
    mid[q] = inG_in(o) < p_threshold ? dot(sc, ax) : dot(o, ax) + (e[1] - e[0]) * 0.5;
    if (q == 0) { ext[0] = e[0]; ext[1] = e[1]; }
    if (q == 2) { ext[2] = e[0]; ext[3] = e[1]; }
  }
  lo = sc - vec2(ext[0], ext[2]); hi = sc + vec2(ext[1], ext[3]);
  float ex = mid[0] - sc.x, ey = mid[2] - sc.y;
  float sa = (mid[1] - mid[0]) / hh, sb = (mid[3] - mid[2]) / hh;
  float den = 1. - sa * sb; den = abs(den) < 0.05 ? 0.05 : den;
  float dx = (ex + sa * ey) / den; float dy = ey + sb * dx;
  // (The first rounds only walk part of the way in, so pixels near the edge get well inside first.)
  vec2 nc = it < 4 ? sc + vec2(ex, ey) * 0.6 : sc + vec2(dx, dy);
  if (inG_in(nc) < p_threshold) nc = sc + vec2(ex, ey) * 0.6;
  if (inG_in(nc) < p_threshold) break;
  bool done = it >= 4 && length(nc - sc) < u_px * 0.01;
  sc = nc;
  if (done) break;
}
// The extent once more, from the shape's id spot (the same for every pixel of it, so they all use one extent).
{
  float cs0 = st * 4.;
  vec2 sq = floor(sc / cs0 + 0.5) * cs0;
  if (inG_in(sq) >= p_threshold) sc = sq;
  float ext[4];
  for (int q = 0; q < 4; q++) {
    vec2 dir = q == 0 ? vec2(-1., 0.) : q == 1 ? vec2(1., 0.) : q == 2 ? vec2(0., -1.) : vec2(0., 1.);
    float a = 0.;
    for (int k = 1; k <= 160; k++) { if (inG_in(sc + dir * float(k) * st) < p_threshold) break; a = float(k) * st; }
    float b = a + st;
    for (int j = 0; j < 6; j++) { float m = 0.5 * (a + b); if (inG_in(sc + dir * m) < p_threshold) b = m; else a = m; }
    ext[q] = a;
  }
  lo = sc - vec2(ext[0], ext[2]); hi = sc + vec2(ext[1], ext[3]);
}
// (Wrapped whole, so a shape crossing the square's edge gets one id on both sides.)
float cs = st * 4.; float n = floor(1. / cs + 0.5);
// (Rounded rather than cut: regular tiles have their middles exactly on the grid's lines.)
vec2 id = mod(floor(sc / cs + 0.5), n);
vec2 ctr = fract(sc);
float h = hash12(id + seedv(p_seed));
int g = int(p_gives + 0.5); vec3 c;
if (g == 0) c = vec3(h);
else if (g == 1) c = hsv2rgb(vec3(h, 0.55 + 0.4 * hash12(id + seedv(p_seed) + 3.3), 0.6 + 0.4 * hash12(id + seedv(p_seed) + 7.1)));
else if (g == 2) {
  vec2 t = (uv - lo) / max(hi - lo, vec2(1e-4));
  float a = p_direction < 0.5 ? 0. : p_direction < 1.5 ? 1.5707963 : h * 6.2831853;
  a += (hash12(id + seedv(p_seed) + 11.3) - 0.5) * 6.2831853 * p_angleVar;
  vec2 dv = vec2(cos(a), sin(a));
  float v = dot(t - 0.5, dv) / (abs(dv.x) * 0.5 + abs(dv.y) * 0.5 + 1e-4) * 0.5 + 0.5;
  c = vec3(clamp(v, 0., 1.));
}
else if (g == 3) c = vec3(ctr, 0.);
else c = vec3(clamp((hi - lo) * 1., 0., 1.), 0.);
outColor = vec4(c, 1.);
```

### Flood fill to gradient — `floodGradient`

A gradient across each separate white shape of a mask (each brick, tile, plank): set its angle and how much each shape turns, how steep it is, and its shape. Good for bevels, uneven bricks and lighting each piece differently.

Makes: grey · hash `a22f51e1`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Mask) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Angle) | number | 0 – 360 (step 0.1) | `0` |
| `angleVar` (Angle variation) | number | 0 – 1 | `0` |
| `slope` (Steepness) | number | 0.1 – 4 | `1` |
| `slopeVar` (Steepness variation) | number | 0 – 1 | `0` |
| `form` (Shape) | choice | 0 `linear`, 1 `mirror`, 2 `radial` | `linear` |
| `threshold` (White from) | number | 0.01 – 0.99 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
if (inG_in(uv) < p_threshold) { outColor = vec4(0., 0., 0., 1.); return; }
// The shape's middle: the spot that is halfway across the shape both ways (sideways and up-down). Found by
// measuring across the shape (2 pixels a step, then narrowed to the exact edge) and jumping to where those
// halfway points meet, a few times. Every pixel of a shape lands on the same spot, also for uneven, turned or thin
// slanted shapes, so the whole shape gets one id, one extent and one gradient.
float st = u_px * 2.; float hh = u_px * 1.5; vec2 sc = uv; vec2 lo = uv, hi = uv;
for (int it = 0; it < 12; it++) {
  float mid[4]; float ext[4];
  for (int q = 0; q < 4; q++) {
    vec2 o = q == 1 ? sc + vec2(0., hh) : q == 3 ? sc + vec2(hh, 0.) : sc;
    vec2 ax = q < 2 ? vec2(1., 0.) : vec2(0., 1.);
    float e[2];
    for (int w = 0; w < 2; w++) {
      vec2 dir = w == 0 ? -ax : ax;
      float a = 0.;
      for (int k = 1; k <= 160; k++) { if (inG_in(o + dir * float(k) * st) < p_threshold) break; a = float(k) * st; }
      float b = a + st;
      for (int j = 0; j < 6; j++) { float m = 0.5 * (a + b); if (inG_in(o + dir * m) < p_threshold) b = m; else a = m; }
      e[w] = a;
    }
    // (A probe that fell outside the shape tells nothing: it reads as straight up and down.)
    mid[q] = inG_in(o) < p_threshold ? dot(sc, ax) : dot(o, ax) + (e[1] - e[0]) * 0.5;
    if (q == 0) { ext[0] = e[0]; ext[1] = e[1]; }
    if (q == 2) { ext[2] = e[0]; ext[3] = e[1]; }
  }
  lo = sc - vec2(ext[0], ext[2]); hi = sc + vec2(ext[1], ext[3]);
  float ex = mid[0] - sc.x, ey = mid[2] - sc.y;
  float sa = (mid[1] - mid[0]) / hh, sb = (mid[3] - mid[2]) / hh;
  float den = 1. - sa * sb; den = abs(den) < 0.05 ? 0.05 : den;
  float dx = (ex + sa * ey) / den; float dy = ey + sb * dx;
  // (The first rounds only walk part of the way in, so pixels near the edge get well inside first.)
  vec2 nc = it < 4 ? sc + vec2(ex, ey) * 0.6 : sc + vec2(dx, dy);
  if (inG_in(nc) < p_threshold) nc = sc + vec2(ex, ey) * 0.6;
  if (inG_in(nc) < p_threshold) break;
  bool done = it >= 4 && length(nc - sc) < u_px * 0.01;
  sc = nc;
  if (done) break;
}
// The extent once more, from the shape's id spot (the same for every pixel of it, so they all use one extent).
{
  float cs0 = st * 4.;
  vec2 sq = floor(sc / cs0 + 0.5) * cs0;
  if (inG_in(sq) >= p_threshold) sc = sq;
  float ext[4];
  for (int q = 0; q < 4; q++) {
    vec2 dir = q == 0 ? vec2(-1., 0.) : q == 1 ? vec2(1., 0.) : q == 2 ? vec2(0., -1.) : vec2(0., 1.);
    float a = 0.;
    for (int k = 1; k <= 160; k++) { if (inG_in(sc + dir * float(k) * st) < p_threshold) break; a = float(k) * st; }
    float b = a + st;
    for (int j = 0; j < 6; j++) { float m = 0.5 * (a + b); if (inG_in(sc + dir * m) < p_threshold) b = m; else a = m; }
    ext[q] = a;
  }
  lo = sc - vec2(ext[0], ext[2]); hi = sc + vec2(ext[1], ext[3]);
}
// (Wrapped whole, so a shape crossing the square's edge gets one id on both sides.)
float cs = st * 4.; float n = floor(1. / cs + 0.5);
// (Rounded rather than cut: regular tiles have their middles exactly on the grid's lines.)
vec2 id = mod(floor(sc / cs + 0.5), n);
vec2 ctr = fract(sc);
float h1 = hash12(id + seedv(p_seed)), h2 = hash12(id + seedv(p_seed) + 5.7);
// Where in its shape this pixel is: -1..1 each way.
vec2 t = (uv - lo) / max(hi - lo, vec2(1e-4)) * 2. - 1.;
float a = radians(p_angle) + (h1 - 0.5) * 2. * PI * p_angleVar;
vec2 dv = vec2(cos(a), sin(a));
float v;
int f = int(p_form + 0.5);
if (f == 2) v = 1. - clamp(length(t) / 1.4142, 0., 1.);
else {
  float x = dot(t, dv) / (abs(dv.x) + abs(dv.y) + 1e-4);
  v = f == 1 ? 1. - abs(x) : x * 0.5 + 0.5;
}
float k = p_slope * mix(1., 0.25 + 1.5 * h2, p_slopeVar);
v = clamp((v - 0.5) * k + 0.5, 0., 1.);
outColor = vec4(vec3(v), 1.);
```

### Transform — `transform`

Repeat, scale, slide or turn the picture (quarter turns keep it tiling; a fine turn or a scale other than 1 can break it — turn off Repeat past edges to show black instead of extra copies).

Makes: color · hash `8457c18d`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `tiles` (Repeat) | int | 1 – 32 | `2` |
| `scale` (Scale) | number | 0.1 – 8 (step 0.01) | `1` |
| `x` (Slide across) | number | 0 – 1 | `0` |
| `y` (Slide down) | number | 0 – 1 | `0` |
| `turn` (Turn) | choice | 0 `0`, 1 `90`, 2 `180`, 3 `270` | `0` |
| `angle` (Fine turn) | number | -180 – 180 (step 0.1) | `0` |
| `wrap` (Repeat past edges) | bool |  | `true` |

```glsl
vec2 q = uv - 0.5;
if (p_turn > 0.5 && p_turn < 1.5) q = vec2(-q.y, q.x); else if (p_turn > 1.5 && p_turn < 2.5) q = -q; else if (p_turn > 2.5) q = vec2(q.y, -q.x);
float a0 = radians(p_angle); q = mat2(cos(a0), -sin(a0), sin(a0), cos(a0)) * q;
vec2 k = (q / max(p_scale, 1e-3) + 0.5) * p_tiles + vec2(p_x, p_y);
bool out_ = p_wrap < 0.5 && (any(lessThan(k, vec2(0.))) || any(greaterThan(k, vec2(p_tiles))));
outColor = vec4(out_ ? vec3(0.) : inC_in(k).rgb, 1.);
```

### Slope blur — `slopeBlur`

Smear a picture along the slopes of another: melted, eroded or flowing looks.

Makes: color · hash `50c07456`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |
| `slope` (Slope) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Amount) | number | 0 – 0.2 (step 0.002) | `0.04` |
| `mode` (Mode) | choice | 0 `blur`, 1 `min`, 2 `max` | `blur` |

```glsl
float e = 1. / 256.;
vec2 g = vec2(inG_slope(uv + vec2(e, 0.)) - inG_slope(uv - vec2(e, 0.)), inG_slope(uv + vec2(0., e)) - inG_slope(uv - vec2(0., e)));
vec2 dir = length(g) > 1e-5 ? -normalize(g) : vec2(0.);
vec3 acc = inC_in(uv).rgb; vec3 lo = acc, hi = acc;
for (int i = 1; i <= 12; i++) {
  vec3 c = inC_in(uv + dir * p_amount * float(i) / 12.).rgb;
  acc += c; lo = min(lo, c); hi = max(hi, c);
}
outColor = vec4(p_mode < 0.5 ? acc / 13. : p_mode < 1.5 ? lo : hi, 1.);
```

### Distance — `distance`

A soft edge growing out from white shapes: bevels, glows and wear around marks.

Makes: grey · hash `7e1428f8`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Shapes) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `distance` (How far) | number | 0.005 – 0.25 (step 0.005) | `0.05` |

```glsl
float best = inG_in(uv) > 0.5 ? 0. : 1e3;
for (int r = 1; r <= 10; r++) {
  float rad = p_distance * float(r) / 10.;
  for (int a = 0; a < 16; a++) {
    float t = float(a) / 16. * 6.2831853 + float(r) * 0.37;
    if (inG_in(uv + vec2(cos(t), sin(t)) * rad) > 0.5) best = min(best, rad);
  }
}
outColor = vec4(vec3(clamp(1. - best / p_distance, 0., 1.)), 1.);
```

### Edge detect — `edges`

White lines where the picture changes sharply: outlines of bricks and shapes.

Makes: grey · hash `c04f702d`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `width` (Width) | number | 0.001 – 0.05 (step 0.001) | `0.006` |
| `threshold` (Threshold) | number | 0 – 1 | `0.1` |

```glsl
float e = abs(inG_in(uv + vec2(p_width, 0.)) - inG_in(uv - vec2(p_width, 0.))) + abs(inG_in(uv + vec2(0., p_width)) - inG_in(uv - vec2(0., p_width)));
outColor = vec4(vec3(smoothstep(p_threshold, p_threshold + 0.05, e)), 1.);
```

### Sharpen — `sharpen`

Crisper details: edges pushed apart.

Makes: color · hash `11b96ae1`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Amount) | number | 0 – 4 | `1` |
| `radius` (Radius) | number | 0.001 – 0.02 (step 0.001) | `0.004` |

```glsl
vec3 c = inC_in(uv).rgb; float r = p_radius;
vec3 b = (inC_in(uv + vec2(r, 0.)).rgb + inC_in(uv - vec2(r, 0.)).rgb + inC_in(uv + vec2(0., r)).rgb + inC_in(uv - vec2(0., r)).rgb) * 0.25;
outColor = vec4(clamp(c + (c - b) * p_amount, 0., 1.), 1.);
```

### Posterize — `posterize`

Fewer shades: hard steps instead of smooth changes (good for stylized looks).

Makes: color · hash `4c85520b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `steps` (Steps) | int | 2 – 32 | `4` |

```glsl
outColor = vec4(min(floor(inC_in(uv).rgb * p_steps), vec3(p_steps - 1.)) / max(p_steps - 1., 1.), 1.);
```

### Threshold — `threshold`

Black below a level, white above, with a soft or hard step between: turn any grey into a mask.

Makes: grey · hash `96135181`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `position` (Level) | number | 0 – 1 | `0.5` |
| `contrast` (Hardness) | number | 0 – 1 | `0.8` |

```glsl
float w = (1. - p_contrast) * 0.5 + 0.002;
outColor = vec4(vec3(smoothstep(p_position - w, p_position + w, inG_in(uv))), 1.);
```

### Brightness and contrast — `brightness`

Lighter or darker, more or less contrast, and gamma (mid-tones).

Makes: color · hash `c0accd3f`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `brightness` (Brightness) | number | -1 – 1 | `0` |
| `contrast` (Contrast) | number | 0 – 3 | `1` |
| `gamma` (Gamma) | number | 0.2 – 5 | `1` |

```glsl
vec3 c = (inC_in(uv).rgb - 0.5) * p_contrast + 0.5 + p_brightness;
outColor = vec4(pow(clamp(c, 0., 1.), vec3(1. / p_gamma)), 1.);
```

### Mirror — `mirror`

Make the picture symmetric: left matches right, top matches bottom, or both.

Makes: color · hash `6b153334`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `mode` (Mirror) | choice | 0 `across`, 1 `down`, 2 `both` | `across` |

```glsl
vec2 q = uv;
if (p_mode < 0.5 || p_mode > 1.5) q.x = 0.5 - abs(uv.x - 0.5);
if (p_mode > 0.5) q.y = 0.5 - abs(uv.y - 0.5);
outColor = vec4(inC_in(q).rgb, 1.);
```

### Pixelate — `pixelate`

Big square pixels (retro look).

Makes: color · hash `3dfb4641`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `cells` (Pixels across) | int | 2 – 256 | `32` |

```glsl
outColor = vec4(inC_in((floor(uv * p_cells) + 0.5) / p_cells).rgb, 1.);
```

### Swirl — `swirl`

Twist the middle of the picture round (the edges stay put, so it still tiles).

Makes: color · hash `86dc2217`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Twist) | number | -10 – 10 | `3` |
| `radius` (Radius) | number | 0.05 – 0.5 | `0.45` |

```glsl
vec2 d = uv - 0.5; float t = clamp(1. - length(d) / p_radius, 0., 1.); float a = p_amount * t * t;
outColor = vec4(inC_in(0.5 + mat2(cos(a), -sin(a), sin(a), cos(a)) * d).rgb, 1.);
```

### Outline — `outline`

White where brightness changes quickly: the edges of shapes.

Makes: grey · hash `8e16ab72`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `strength` (Strength) | number | 0 – 10 | `2` |
| `radius` (Radius) | number | 0.001 – 0.02 (step 0.001) | `0.003` |

```glsl
float r = p_radius;
float tl = inG_in(uv + vec2(-r, -r)), tc = inG_in(uv + vec2(0., -r)), tr = inG_in(uv + vec2(r, -r));
float ml = inG_in(uv + vec2(-r, 0.)), mr = inG_in(uv + vec2(r, 0.));
float bl = inG_in(uv + vec2(-r, r)), bc = inG_in(uv + vec2(0., r)), br = inG_in(uv + vec2(r, r));
float gx = tr + 2. * mr + br - tl - 2. * ml - bl; float gy = bl + 2. * bc + br - tl - 2. * tc - tr;
outColor = vec4(vec3(clamp(length(vec2(gx, gy)) * p_strength, 0., 1.)), 1.);
```

### Directional blur — `motionBlur`

Smear the picture one way: streaks, brushed metal, rain.

Makes: color · hash `5e6f8fca`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Direction) | number | 0 – 360 (step 0.1) | `90` |
| `length` (Length) | number | 0 – 0.25 (step 0.002) | `0.04` |

```glsl
vec2 dir = vec2(cos(radians(p_angle)), sin(radians(p_angle))) * p_length;
vec3 s = vec3(0.); for (int k = -8; k <= 8; k++) s += inC_in(uv + dir * float(k) / 8.).rgb;
outColor = vec4(s / 17., 1.);
```

### Light from height — `emboss`

Light a height picture from one side: bright slopes face the light (a quick preview or stylized shading).

Makes: grey · hash `02111cf6`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Light from) | number | 0 – 360 (step 0.1) | `225` |
| `elevation` (Light height) | number | 5 – 85 (step 1) | `40` |
| `strength` (Strength) | number | 0 – 4 | `1` |

```glsl
float e = 1. / 256.;
vec2 g = vec2(inG_in(uv + vec2(e, 0.)) - inG_in(uv - vec2(e, 0.)), inG_in(uv + vec2(0., e)) - inG_in(uv - vec2(0., e))) * p_strength * 32.;
vec3 n = normalize(vec3(-g, 1.)); float el = radians(p_elevation), az = radians(p_angle);
vec3 L = vec3(cos(az) * cos(el), sin(az) * cos(el), sin(el));
outColor = vec4(vec3(clamp(dot(n, L), 0., 1.)), 1.);
```

### Tile shuffle — `tileShuffle`

Cut the picture into a grid and turn or flip each piece at random: breaks up visible repeats.

Makes: color · hash `c06bfb22`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `tiles` (Pieces across) | int | 1 – 32 | `4` |
| `turn` (Turn) | bool |  | `true` |
| `flip` (Flip) | bool |  | `true` |
| `bright` (Brightness varies) | number | 0 – 1 | `0` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 p = uv * p_tiles; vec2 c = floor(p); vec2 f = fract(p) - 0.5; vec2 o = seedv(p_seed); vec2 cm = mod(c, p_tiles);
float r = hash12(cm + o);
if (p_turn > 0.5) { float k = floor(r * 4.); if (k > 0.5 && k < 1.5) f = vec2(-f.y, f.x); else if (k > 1.5 && k < 2.5) f = -f; else if (k > 2.5) f = vec2(f.y, -f.x); }
if (p_flip > 0.5 && hash12(cm + o + 3.3) > 0.5) f.x = -f.x;
vec3 col = inC_in((c + f + 0.5) / p_tiles).rgb * (1. - p_bright * hash12(cm + o + 6.1));
outColor = vec4(col, 1.);
```

### Halftone — `halftone`

Turn a picture into a grid of dots, big where it is light: print looks, perforated metal, LED panels.

Makes: grey · hash `d654f287`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `grid` (Dots across) | int | 2 – 128 | `24` |
| `angle` (Grid) | choice | 0 `square`, 1 `diagonal` | `diagonal` |
| `softness` (Softness) | number | 0 – 1 | `0.2` |
| `invert` (Dark makes big dots) | bool |  | `false` |

```glsl
vec2 p = uv * p_grid; vec2 ctr;
if (p_angle < 0.5) ctr = floor(p) + 0.5;
else { vec2 r = vec2(p.x + p.y, p.x - p.y); vec2 rc = floor(r * 0.5) * 2. + 1.; ctr = vec2(rc.x + rc.y, rc.x - rc.y) * 0.5; }
float dd = length(p - ctr) / (p_angle < 0.5 ? 0.70711 : 1.);
float g = inG_in(ctr / p_grid); if (p_invert > 0.5) g = 1. - g;
float rad = sqrt(clamp(g, 0., 1.)); float s = max(p_softness * 0.3, 0.02);
outColor = vec4(vec3(1. - smoothstep(rad - s, rad, dd)), 1.);
```

### High pass — `highPass`

Keep only the fine detail and drop the broad light and dark (mid grey where flat): evens out a photo, sharpens heights.

Makes: color · hash `d0d367bb`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.1 (step 0.001) | `0.02` |
| `strength` (Strength) | number | 0 – 4 | `1` |

```glsl
vec3 s = vec3(0.); float w = 0.;
for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
  vec2 o = vec2(x, y) / 3.; float k = exp(-dot(o, o) * 2.);
  s += inC_in(uv + o * p_radius).rgb * k; w += k;
}
outColor = vec4(clamp((inC_in(uv).rgb - s / w) * p_strength + 0.5, 0., 1.), 1.);
```

### Grow or shrink — `growShrink`

Make light shapes fatter (grow) or thinner (shrink): thicken lines, close gaps, eat into edges.

Makes: color · hash `ca92a284`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `mode` (Make shapes) | choice | 0 `grow`, 1 `shrink` | `grow` |
| `radius` (Radius) | number | 0 – 0.05 (step 0.0005) | `0.006` |

```glsl
vec3 r = inC_in(uv).rgb; bool grow = p_mode < 0.5;
for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
  vec2 o = vec2(x, y) / 3.; if (dot(o, o) > 1.) continue;
  vec3 c = inC_in(uv + o * p_radius).rgb; r = grow ? max(r, c) : min(r, c);
}
outColor = vec4(r, 1.);
```

### Edge blur — `edgeBlur`

Soften only the edges of light shapes (made by cutting, masks, thresholds) so they blend into what is under them. Inside fades in from the outline and keeps its shape; Outside keeps the shape solid and fades out around it; Both ways blurs across the outline.

Makes: grey · hash `c9e6bb23`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `width` (Width) | number | 0 – 0.2 (step 0.001) | `0.03` |
| `mode` (Fade) | choice | 0 `inside`, 1 `both`, 2 `outside` | `inside` |
| `cut` (Edge at) | number | 0.05 – 0.95 | `0.5` |

```glsl
float v = inG_in(uv); bool inside = v > p_cut;
// The nearest spot on the other side of the outline, searched in rings out to the width.
float near = 1.;
if (p_width > 0.) {
  for (int r = 1; r <= 12; r++) {
    float rr = float(r) / 12.;
    if (rr > near) break;
    for (int k = 0; k < 24; k++) {
      float a = (float(k) + 0.5 * float(r & 1)) * (2. * PI / 24.);
      vec2 dir = vec2(cos(a), sin(a));
      bool other = (inG_in(uv + dir * rr * p_width) > p_cut) != inside;
      if (other) {
        // Narrow it down between this ring and the one before (no steps in the fade).
        float lo = rr - 1. / 12., hi = rr;
        for (int b = 0; b < 5; b++) {
          float m = 0.5 * (lo + hi);
          if ((inG_in(uv + dir * m * p_width) > p_cut) != inside) hi = m; else lo = m;
        }
        near = min(near, hi);
      }
    }
  }
}
float e = near * near * (3. - 2. * near);
float o;
if (p_mode < 0.5) o = v * e;
else if (p_mode > 1.5) o = inside ? v : max(v, 1. - e);
else { float s = inside ? 0.5 + 0.5 * near : 0.5 - 0.5 * near; o = s * s * (3. - 2. * s); }
outColor = vec4(vec3(o), 1.);
```

### Ripple — `rippleWarp`

Wiggle the picture with even sine waves: wavy glass, heat haze, water, flags.

Makes: color · hash `4a05767e`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Waves) | int | 1 – 32 | `4` |
| `amount` (Amount) | number | 0 – 0.1 (step 0.001) | `0.02` |
| `mode` (Moves) | choice | 0 `both`, 1 `across`, 2 `down` | `both` |

```glsl
vec2 o = vec2(sin(uv.y * p_count * 6.2831853), sin(uv.x * p_count * 6.2831853)) * p_amount;
if (p_mode > 0.5 && p_mode < 1.5) o.y = 0.; else if (p_mode > 1.5) o.x = 0.;
outColor = vec4(inC_in(uv + o).rgb, 1.);
```

### Stagger rows — `stagger`

Cut the picture into rows (or columns) and slide every other one: brick-like offsets of any pattern.

Makes: color · hash `afaca1e3`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `rows` (Rows) | int | 1 – 64 | `4` |
| `offset` (Offset) | number | 0 – 1 | `0.5` |
| `direction` (Rows run) | choice | 0 `across`, 1 `down` | `across` |
| `random` (Random offsets) | bool |  | `false` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q = p_direction < 0.5 ? uv : uv.yx; float row = floor(q.y * p_rows);
float s = p_random > 0.5 ? hash12(vec2(mod(row, p_rows), 4.) + seedv(p_seed)) * p_offset : mod(row, 2.) * p_offset;
q.x += s; if (p_direction > 0.5) q = q.yx;
outColor = vec4(inC_in(q).rgb, 1.);
```

### Free transform — `freeTransform`

Place a picture anywhere by hand: drag, turn and size it with the handles in the Flat preview (a bolt, a logo, a crack). One copy wraps around the edges so the square still tiles; or repeat it.

Makes: color · hash `cde9c6d3`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Picture) | color | 1, 1, 1 |
| `bg` (Background) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `x` (Across) | number | 0 – 1 (step 0.001) | `0.5` |
| `y` (Down) | number | 0 – 1 (step 0.001) | `0.5` |
| `angle` (Turn) | number | -180 – 180 (step 0.1) | `0` |
| `w` (Width) | number | 0.01 – 4 (step 0.001) | `0.5` |
| `h` (Height) | number | 0.01 – 4 (step 0.001) | `0.5` |
| `repeat` (Repeat) | bool |  | `false` |
| `wrap` (Wrap across edges) | bool |  | `true` |
| `mode` (Over the background) | choice | 0 `replace`, 1 `max`, 2 `add`, 3 `min` | `replace` |

```glsl
float a = radians(p_angle); mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
vec2 size = max(vec2(p_w, p_h), vec2(1e-4));
vec3 bg = inC_bg(uv).rgb; vec3 col = bg; bool hit = false; vec3 pic = vec3(0.);
if (p_repeat > 0.5) { pic = inC_in(r * (uv - vec2(p_x, p_y)) / size + 0.5).rgb; hit = true; }
else {
  // The copy and its neighbours one square away, so it wraps across the edges.
  for (int oy = -1; oy <= 1; oy++) for (int ox = -1; ox <= 1; ox++) {
    if (p_wrap < 0.5 && (ox != 0 || oy != 0)) continue;
    vec2 q = r * (uv + vec2(float(ox), float(oy)) - vec2(p_x, p_y)) / size;
    if (!hit && abs(q.x) <= 0.5 && abs(q.y) <= 0.5) { pic = inC_in(q + 0.5).rgb; hit = true; }
  }
}
if (hit) { int m = int(p_mode + 0.5); col = m == 0 ? pic : m == 1 ? max(bg, pic) : m == 2 ? bg + pic : min(bg, pic); }
outColor = vec4(col, 1.);
```

### Non-uniform blur — `nonUniformBlur`

Blur a texture locally according to a second greyscale image.

Makes: color · hash `a28475fd`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |
| `mask` (Blur map) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Maximum radius) | number | 0 – 0.15 (step 0.001) | `0.025` |
| `minimum` (Minimum blur) | number | 0 – 1 (step 0.01) | `0` |
| `samples` (Samples) | int | 4 – 32 | `16` |

```glsl
float radius = p_radius * mix(p_minimum,1.,clamp(inG_mask(uv),0.,1.));
vec3 sum = inC_in(uv).rgb; float weight = 1.;
if (radius > .000001) for (int i = 0; i < 32; i++) {
  if (float(i) >= p_samples) break;
  float r = sqrt((float(i)+.5)/p_samples), a = float(i)*2.39996323;
  float w = exp(-2.*r*r);
  sum += inC_in(uv + vec2(cos(a),sin(a))*r*radius).rgb*w; weight += w;
}
outColor = vec4(sum/weight,1.);
```

### Vector warp — `vectorWarp`

Displace UVs using red and green as signed X and Y vectors; neutral is 0.5.

Makes: color · hash `c5ef7211`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |
| `vector` (Vector map) | color | 0.5, 0.5, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Intensity) | number | 0 – 0.25 (step 0.001) | `0.04` |
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |

```glsl
vec2 v = inC_vector(uv).rg * 2. - 1.;
float a = p_angle*PI/180.; v = mat2(cos(a),sin(a),-sin(a),cos(a))*v;
outColor = vec4(inC_in(uv+v*p_amount).rgb,1.);
```

### Multi-directional warp — `multiDirectionalWarp`

Displace along several directions and average, darken or lighten the results.

Makes: color · hash `bbdac0c2`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |
| `mask` (Intensity map) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Intensity) | number | 0 – 0.25 (step 0.001) | `0.04` |
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |
| `directions` (Directions) | int | 2 – 8 | `4` |
| `mode` (Combine) | choice | 0 `average`, 1 `min`, 2 `max` | `average` |

```glsl
float d = (inG_mask(uv)-.5)*2.*p_amount;
vec3 acc = vec3(0.), lo = vec3(1.), hi = vec3(0.);
for(int i=0;i<8;i++){
  if(float(i)>=p_directions) break;
  float a = p_angle*PI/180.+float(i)*2.*PI/p_directions;
  vec3 c = inC_in(uv + vec2(cos(a),sin(a))*d).rgb;
  acc += c; lo=min(lo,c); hi=max(hi,c);
}
outColor=vec4(p_mode<.5?acc/p_directions:p_mode<1.5?lo:hi,1.);
```

### Cartesian to polar — `cartesianToPolar`

Unwrap a circular input into angle and radius axes.

Makes: color · hash `3d019dd2`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |
| `radius` (Radius) | number | 0.01 – 0.5 (step 0.005) | `0.5` |

```glsl
float a=2.*PI*uv.x+p_angle*PI/180.;
vec2 q=vec2(.5)+vec2(cos(a),sin(a))*uv.y*p_radius;
outColor=vec4(inC_in(q).rgb,1.);
```

### Polar to Cartesian — `polarToCartesian`

Wrap an angular/radial texture into a circular disc with an optional soft edge.

Makes: color · hash `3dc931b7`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |
| `radius` (Radius) | number | 0.01 – 0.5 (step 0.005) | `0.45` |
| `feather` (Edge feather) | number | 0 – 0.1 (step 0.001) | `0.01` |

```glsl
vec2 q=uv-.5; float r=length(q);
float a=r<.000001?0.:atan(q.y,q.x);
vec2 sampleUV=vec2(fract(a/(2.*PI)-p_angle/360.),clamp(r/p_radius,0.,1.));
float mask=1.-smoothstep(max(0.,p_radius-max(u_px,p_feather)),p_radius,r);
outColor=vec4(inC_in(sampleUV).rgb*mask,1.);
```

### Make it tile — `makeItTile`

Crossfade opposing halves with periodic weights to hide boundary seams in imported textures.

Makes: color · hash `0269fa68`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `width` (Blend width) | number | 0.01 – 0.49 (step 0.01) | `0.18` |

```glsl
vec2 d=abs(uv-.5);
vec2 w=smoothstep(vec2(.5-p_width),vec2(.5),d)*.5;
vec2 shifted=fract(uv+.5);
// Shifted samples agree at opposite boundaries; fade entirely to them at the seam.
w*=2.;
vec3 a=mix(inC_in(uv).rgb,inC_in(vec2(shifted.x,uv.y)).rgb,w.x);
vec3 b=mix(inC_in(vec2(uv.x,shifted.y)).rgb,inC_in(shifted).rgb,w.x);
outColor=vec4(mix(a,b,w.y),1.);
```

### Fractal sum (input) — `inputFractalSum`

Repeat an arbitrary texture at integer octave scales and accumulate with adjustable persistence.

Makes: color · hash `fa2ba026`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `octaves` (Octaves) | int | 1 – 8 | `4` |
| `lacunarity` (Frequency multiplier) | int | 2 – 4 | `2` |
| `persistence` (Persistence) | number | 0 – 1 (step 0.01) | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec3 sum=vec3(0.);float amp=1.,norm=0.,freq=1.;
for(int i=0;i<8;i++){
  if(float(i)>=p_octaves) break;
  vec2 offset=i==0?vec2(0.):hash22(vec2(float(i))+seedv(p_seed));
  sum+=inC_in(fract(uv*freq+offset)).rgb*amp;norm+=amp;
  amp*=p_persistence;freq*=p_lacunarity;
}
outColor=vec4(sum/max(norm,.00001),1.);
```

### Flow advection — `flowAdvection`

Trace a texture backwards through a vector field for curved, flowing distortions.

Makes: color · hash `04412189`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |
| `flow` (Flow map) | color | 0.5, 0.5, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Intensity) | number | 0 – 0.25 (step 0.001) | `0.04` |
| `steps` (Steps) | int | 1 – 16 | `8` |

```glsl
vec2 q=uv;float dt=p_amount/p_steps;
for(int i=0;i<16;i++){
  if(float(i)>=p_steps)break;
  vec2 v=inC_flow(q).rg*2.-1.;
  vec2 mid=q-v*dt*.5;
  q-= (inC_flow(mid).rg*2.-1.)*dt;
}
outColor=vec4(inC_in(q).rgb,1.);
```

### Kuwahara filter — `kuwahara`

Edge-preserving painterly smoothing; picks the least-variable local quadrant.

Makes: color · hash `9af45b8b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0 – 0.05 (step 0.001) | `0.012` |
| `mixAmount` (Mix) | number | 0 – 1 (step 0.01) | `1` |

```glsl
vec3 best=inC_in(uv).rgb;float minVar=1e9;
for(int k=0;k<4;k++){
  vec2 signv=vec2((k==0||k==2)?-1.:1.,k<2?-1.:1.);
  vec3 sum=vec3(0.),sq=vec3(0.);
  for(int y=0;y<3;y++)for(int x=0;x<3;x++){
    vec3 c=inC_in(uv+vec2(float(x),float(y))*signv*p_radius*.5).rgb;
    sum+=c;sq+=c*c;
  }
  vec3 mean=sum/9.;vec3 var=max(sq/9.-mean*mean,vec3(0.));
  float score=dot(var,vec3(.2126,.7152,.0722));
  if(score<minVar){minVar=score;best=mean;}
}
outColor=vec4(mix(inC_in(uv).rgb,best,p_mixAmount),1.);
```

### Skew — `skew`

Shear a repeating input by whole tile counts for seamless diagonal patterns.

Makes: color · hash `51f6c0d6`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `x` (Horizontal shear) | int | -8 – 8 | `1` |
| `y` (Vertical shear) | int | -8 – 8 | `0` |

```glsl
vec2 q=vec2(uv.x+p_x*uv.y,uv.y+p_y*uv.x);
outColor=vec4(inC_in(fract(q)).rgb,1.);
```

### Directional distance — `directionalDistance`

Bounded distance to a mask along a ray.

Makes: grey · hash `8e383ab2`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Mask) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |

```glsl
float a=p_angle*PI/180.;vec2 d=vec2(cos(a),sin(a));float v=0.;for(int k=0;k<=32;k++){float t=float(k)/32.;if(inG_in(uv-d*t*p_radius)>.5){v=1.-t;break;}}
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Signed distance field (sampled) — `signedDistanceField`

Bounded radial approximation; 0.5 is the mask boundary.

Makes: grey · hash `c936e88f`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Mask) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |

```glsl
float inside=step(.5,inG_in(uv));float best=1.;for(int r=1;r<=12;r++){float t=float(r)/12.;for(int a=0;a<16;a++){float th=float(a)*PI/8.;float k=step(.5,inG_in(uv+vec2(cos(th),sin(th))*t*p_radius));if(k!=inside)best=min(best,t);}if(best<1.)break;}float v=.5+(inside-.5)*best;
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Median filter — `medianFilter`

Median of nine samples per channel.

Makes: color · hash `c85dd43b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |

```glsl
vec3 s[9];int k=0;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){s[k]=inC_in(uv+vec2(float(x),float(y))*p_radius).rgb;k++;}
for(int a=0;a<9;a++)for(int b=a+1;b<9;b++){vec3 lo=min(s[a],s[b]),hi=max(s[a],s[b]);s[a]=lo;s[b]=hi;}outColor=vec4(s[4],1.);
```

### Bilateral blur — `bilateralBlur`

Blur with color-sensitive weights to preserve edges.

Makes: color · hash `fca90e62`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `sensitivity` (Edge sensitivity) | number | 0 – 64 (step 0.5) | `12` |

```glsl
vec3 base=inC_in(uv).rgb,sum=vec3(0.);float total=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 d=vec2(float(x),float(y));vec3 c=inC_in(uv+d*p_radius*.5).rgb;vec3 e=c-base;float w=exp(-dot(d,d)*.3-dot(e,e)*p_sensitivity);sum+=c*w;total+=w;}outColor=vec4(sum/max(total,1e-5),1.);
```

### Anisotropic blur — `anisotropicBlur`

Blur along a direction modulated by a grayscale angle map.

Makes: color · hash `40c8ffdc`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |
| `direction` (Direction) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |

```glsl
float a=p_angle*PI/180.+(inG_direction(uv)-.5)*2.*PI*p_amount*h_direction;vec2 d=vec2(cos(a),sin(a));vec3 s=vec3(0.);for(int k=-8;k<=8;k++)s+=inC_in(uv+d*float(k)*p_radius/8.).rgb;outColor=vec4(s/17.,1.);
```

### XY displacement — `displacement`

Independent signed horizontal and vertical displacement maps.

Makes: color · hash `eab4558b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |
| `x` (X offset) | grey | 0.5, 0.5, 0.5 |
| `y` (Y offset) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `xAmount` (X strength) | number | -0.5 – 0.5 (step 0.01) | `0.05` |
| `yAmount` (Y strength) | number | -0.5 – 0.5 (step 0.01) | `0.05` |

```glsl
vec2 d=vec2((inG_x(uv)-.5)*p_xAmount,(inG_y(uv)-.5)*p_yAmount)*2.;outColor=inC_in(uv+d);
```

### Kaleidoscope — `kaleidoscope`

Fold a texture into mirrored angular sectors.

Makes: color · hash `82add059`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `segments` (Segments) | int | 2 – 24 | `6` |
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |

```glsl
vec2 q=uv-.5;float a=atan(q.y,q.x)+p_angle*PI/180.;float w=2.*PI/p_segments;a=abs(mod(a+w*.5,w)-w*.5);outColor=inC_in(.5+length(q)*vec2(cos(a),sin(a)));
```

### Quad transform — `quadTransform`

Inverse bilinear mapping from four corners; outside is black.

Makes: color · hash `2cb756e8`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `tlX` (TL X) | number | -0.5 – 1.5 (step 0.01) | `0` |
| `tlY` (TL Y) | number | -0.5 – 1.5 (step 0.01) | `0` |
| `trX` (TR X) | number | -0.5 – 1.5 (step 0.01) | `1` |
| `trY` (TR Y) | number | -0.5 – 1.5 (step 0.01) | `0` |
| `blX` (BL X) | number | -0.5 – 1.5 (step 0.01) | `0` |
| `blY` (BL Y) | number | -0.5 – 1.5 (step 0.01) | `1` |
| `brX` (BR X) | number | -0.5 – 1.5 (step 0.01) | `1` |
| `brY` (BR Y) | number | -0.5 – 1.5 (step 0.01) | `1` |

```glsl
vec2 a=vec2(p_tlX,p_tlY),b=vec2(p_trX,p_trY)-a,c=vec2(p_blX,p_blY)-a,d=vec2(p_brX,p_brY)-a-b-c;vec2 q=uv;for(int k=0;k<8;k++){vec2 e=a+b*q.x+c*q.y+d*q.x*q.y-uv;vec2 j=b+d*q.y,l=c+d*q.x;float det=j.x*l.y-j.y*l.x;if(abs(det)<1e-6)break;q-=vec2(l.y*e.x-l.x*e.y,-j.y*e.x+j.x*e.y)/det;}vec2 err=a+b*q.x+c*q.y+d*q.x*q.y-uv;outColor=(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))||length(err)>.001)?vec4(0.,0.,0.,1.):inC_in(clamp(q,vec2(0.),vec2(1.-u_px*.5)));
```

### Atlas sampler — `atlasSampler`

Sample one atlas cell, inset to reduce bleeding.

Makes: color · hash `bab4fb23`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `columns` (Columns) | int | 1 – 32 | `4` |
| `rows` (Rows) | int | 1 – 32 | `4` |
| `index` (Index) | int | 0 – 1023 | `0` |
| `inset` (Inset) | number | 0 – 0.2 (step 0.001) | `0.01` |

```glsl
vec2 grid=vec2(p_columns,p_rows);float k=clamp(p_index,0.,p_columns*p_rows-1.);vec2 c=vec2(mod(k,p_columns),floor(k/p_columns));outColor=inC_in((c+mix(vec2(p_inset),vec2(1.-p_inset),uv))/grid);
```

## Combine

### Reroute — `reroute`

A dot on a wire, to route it around other nodes. Passes its input through unchanged.

Makes: color · hash `22489aeb`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

```glsl
outColor = vec4(inC_in(uv).rgb, 1.);
```

### Blend — `blend`

Put one picture over another: mixed, added, multiplied … and only where a mask is white.

Makes: color · hash `6ab776dc`

| Input | Reads as | Unlinked |
|---|---|---|
| `top` (Top) | color | 1, 1, 1 |
| `bottom` (Bottom) | color | 0, 0, 0 |
| `mask` (Mask) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `mode` (Mode) | choice | 0 `mix`, 1 `add`, 2 `subtract`, 3 `multiply`, 4 `screen`, 5 `overlay`, 6 `max`, 7 `min`, 8 `difference`, 9 `hardLight`, 10 `softLight`, 11 `dodge`, 12 `burn`, 13 `exclusion`, 14 `linearLight` | `mix` |
| `opacity` (Opacity) | number | 0 – 1 | `1` |
| `blackAlpha` (Black to alpha) | bool |  | `false` |
| `cutoff` (Black cutoff) | number | 0.005 – 1 | `0.1` |

```glsl
vec3 a = inC_top(uv).rgb, b = inC_bottom(uv).rgb; vec3 r;
// Black to alpha: the top's black background turns see-through, so a coloured picture sits on the bottom one.
// Darks below the cutoff fade out; colours above stay solid. Soft edges keep their full colour.
float al = 1.;
if (p_blackAlpha > 0.5) { float mx = max(a.r, max(a.g, a.b)); al = smoothstep(0., p_cutoff, mx); a = mx > 1e-4 ? a / mx * max(mx, min(p_cutoff, 1.)) : a; }
int m = int(p_mode + 0.5);
if (m == 0) r = a; else if (m == 1) r = a + b; else if (m == 2) r = b - a; else if (m == 3) r = a * b;
else if (m == 4) r = 1. - (1. - a) * (1. - b);
else if (m == 5) r = mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(0.5, b));
else if (m == 6) r = max(a, b); else if (m == 7) r = min(a, b); else if (m == 8) r = abs(a - b);
else if (m == 9) r = mix(2.*a*b,1.-2.*(1.-a)*(1.-b),step(.5,a));
else if (m == 10) { vec3 d=mix(((16.*b-12.)*b+4.)*b,sqrt(max(b,0.)),step(.25,b));r=mix(b-(1.-2.*a)*b*(1.-b),b+(2.*a-1.)*(d-b),step(.5,a)); }
else if (m == 11) r = mix(min(vec3(1.),b/max(1.-a,vec3(1e-5))),vec3(0.),step(b,vec3(0.)));
else if (m == 12) r = mix(1.-min(vec3(1.),(1.-b)/max(a,vec3(1e-5))),vec3(1.),step(vec3(1.),b));
else if (m == 13) r = a+b-2.*a*b; else r = b+2.*a-1.;
outColor = vec4(clamp(mix(b, r, inG_mask(uv) * p_opacity * al), 0., 1.), 1.);
```

### Switch — `switch`

Pass on one of two inputs (handy for trying a change).

Makes: color · hash `58792537`

| Input | Reads as | Unlinked |
|---|---|---|
| `a` (A) | color | 0, 0, 0 |
| `b` (B) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `useB` (Use B) | bool |  | `false` |

```glsl
outColor = vec4(p_useB > 0.5 ? inC_b(uv).rgb : inC_a(uv).rgb, 1.);
```

### Math — `math`

Combine two greys with a sum: add, subtract, multiply, divide, min, max, power … (B is the number when not linked).

Makes: grey · hash `a69e5ec1`

| Input | Reads as | Unlinked |
|---|---|---|
| `a` (A) | grey | 0.5, 0.5, 0.5 |
| `b` (B) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `op` (Sum) | choice | 0 `add`, 1 `sub`, 2 `mul`, 3 `div`, 4 `min`, 5 `max`, 6 `pow`, 7 `diff`, 8 `avg`, 9 `mod`, 10 `sin`, 11 `cos`, 12 `log`, 13 `sqrt`, 14 `lt`, 15 `gt`, 16 `eq` | `mul` |
| `value` (B (when not linked)) | number | -1 – 4 | `1` |

```glsl
float a = inG_a(uv); float b = h_b > 0.5 ? inG_b(uv) : p_value; int m = int(p_op + 0.5); float r;
if (m == 0) r = a + b; else if (m == 1) r = a - b; else if (m == 2) r = a * b; else if (m == 3) r = a / max(abs(b), 1e-4) * sign(b + 1e-9);
else if (m == 4) r = min(a, b); else if (m == 5) r = max(a, b); else if (m == 6) r = pow(max(a, 0.), b); else if (m == 7) r = abs(a - b); else if (m == 8) r = (a + b) * 0.5;
else if (m == 9) r = abs(b)<1e-5?0.:mod(a,abs(b)); else if (m == 10) r = .5+.5*sin(a*2.*PI); else if (m == 11) r = .5+.5*cos(a*2.*PI);
else if (m == 12) r = log(1.+max(a,0.)*9.)/log(10.); else if (m == 13) r = sqrt(max(a,0.)); else if (m == 14) r = a<b?1.:0.; else if (m == 15) r = a>b?1.:0.; else r = abs(a-b)<.001?1.:0.;
outColor = vec4(vec3(clamp(r, 0., 1.)), 1.);
```

### Height blend — `heightBlend`

Two materials meet by height: the higher one shows (sand between stones, moss in cracks, paint chipping off).

Makes: color · hash `b84bf5a3`

| Input | Reads as | Unlinked |
|---|---|---|
| `top` (Top colour) | color | 1, 1, 1 |
| `heightTop` (Top height) | grey | 0.5, 0.5, 0.5 |
| `bottom` (Bottom colour) | color | 0, 0, 0 |
| `heightBottom` (Bottom height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `offset` (Top raised by) | number | -1 – 1 | `0` |
| `contrast` (Hardness) | number | 0 – 1 | `0.85` |
| `out` (Gives) | choice | 0 `colour`, 1 `height`, 2 `mask` | `colour` |

```glsl
float ha = inG_heightTop(uv) + p_offset, hb = inG_heightBottom(uv); float w = (1. - p_contrast) * 0.5 + 0.005;
float m = smoothstep(-w, w, ha - hb);
vec3 r = p_out < 0.5 ? mix(inC_bottom(uv).rgb, inC_top(uv).rgb, m) : p_out < 1.5 ? vec3(clamp(mix(hb, ha, m), 0., 1.)) : vec3(m);
outColor = vec4(r, 1.);
```

### Combine channels — `combineChannels`

Make a colour from three greys as its red, green and blue.

Makes: color · hash `1ec92276`

| Input | Reads as | Unlinked |
|---|---|---|
| `r` (Red) | grey | 0, 0, 0 |
| `g` (Green) | grey | 0, 0, 0 |
| `b` (Blue) | grey | 0, 0, 0 |

```glsl
outColor = vec4(inG_r(uv), inG_g(uv), inG_b(uv), 1.);
```

### Pick channel — `splitChannel`

One channel of a colour as grey: red, green, blue, or brightness.

Makes: grey · hash `72bbb1cb`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `channel` (Channel) | choice | 0 `r`, 1 `g`, 2 `b`, 3 `l` | `r` |

```glsl
vec3 c = inC_in(uv).rgb; int k = int(p_channel + 0.5);
float v = k == 0 ? c.r : k == 1 ? c.g : k == 2 ? c.b : dot(c, vec3(0.2126, 0.7152, 0.0722));
outColor = vec4(vec3(v), 1.);
```

### Colour to mask — `colorSelect`

White where the picture is close to a colour: pick out one part to treat differently.

Makes: grey · hash `cbcfc721`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `color` (Colour) | color |  | `#808080` |
| `tolerance` (Tolerance) | number | 0 – 1 | `0.2` |
| `softness` (Softness) | number | 0 – 1 | `0.2` |

```glsl
float d = distance(inC_in(uv).rgb, p_color);
outColor = vec4(vec3(1. - smoothstep(p_tolerance, p_tolerance + p_softness * 0.3 + 1e-3, d)), 1.);
```

### Pick per cell — `cellPick`

Up to four pictures, one picked at random for each cell or square: mixed tiles, patchwork, varied stones.

Makes: color · hash `1f93b1f6`

| Input | Reads as | Unlinked |
|---|---|---|
| `a` (A) | color | 1, 1, 1 |
| `b` (B) | color | 0, 0, 0 |
| `c` (C) | color | 0.5, 0.5, 0.5 |
| `d` (D) | color | 0.25, 0.25, 0.25 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `shape` (Cells) | choice | 0 `squares`, 1 `voronoi` | `squares` |
| `scale` (Scale) | int | 1 – 64 | `4` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float id = p_shape < 0.5 ? hash12(mod(floor(uv * p_scale), p_scale) + seedv(p_seed)) : voronoi(uv, p_scale, 1., p_seed).z;
// Only the linked inputs take part.
float n = h_a + h_b + h_c + h_d; float k = floor(id * max(n, 1.)); vec3 col = inC_a(uv).rgb;
float seen = 0.;
if (h_a > 0.5) { if (seen == k) col = inC_a(uv).rgb; seen += 1.; }
if (h_b > 0.5) { if (seen == k) col = inC_b(uv).rgb; seen += 1.; }
if (h_c > 0.5) { if (seen == k) col = inC_c(uv).rgb; seen += 1.; }
if (h_d > 0.5) { if (seen == k) col = inC_d(uv).rgb; seen += 1.; }
outColor = vec4(col, 1.);
```

### Seamless stamp — `seamlessStamp`

Overlay a masked decal using wrapped coordinates.

Makes: color · hash `6df808f4`

| Input | Reads as | Unlinked |
|---|---|---|
| `base` (Base) | color | 0, 0, 0 |
| `decal` (Decal) | color | 1, 1, 1 |
| `mask` (Decal mask) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `x` (Center X) | number | 0 – 1 (step 0.01) | `0.5` |
| `y` (Center Y) | number | 0 – 1 (step 0.01) | `0.5` |
| `size` (Size) | number | 0.01 – 1 (step 0.01) | `0.4` |
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |

```glsl
vec2 q=fract(uv-vec2(p_x,p_y)+.5)-.5;float a=-p_angle*PI/180.;q=mat2(cos(a),sin(a),-sin(a),cos(a))*q/p_size+.5;float m=all(greaterThanEqual(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))?inG_mask(q)*p_amount:0.;outColor=vec4(mix(inC_base(uv).rgb,inC_decal(q).rgb,m),1.);
```

### Height blend mask — `heightBlendMask`

Reusable weight for matching PBR channel blends.

Makes: grey · hash `5abba49b`

| Input | Reads as | Unlinked |
|---|---|---|
| `top` (Top height) | grey | 0.5, 0.5, 0.5 |
| `bottom` (Bottom height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `offset` (Offset) | number | -1 – 1 (step 0.01) | `0` |
| `softness` (Softness) | number | 0.001 – 1 (step 0.01) | `0.1` |

```glsl
float d=inG_top(uv)+p_offset-inG_bottom(uv);float v=smoothstep(-p_softness,p_softness,d);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

## Colour

### Gradient map — `gradientMap`

Colour a grey picture: black takes the left colour, white the right.

Makes: color · hash `c69e4515`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `ramp` (Colours) | ramp | 1–8 stops | `[{"at":0,"color":"#1e1a16"},{"at":1,"color":"#e8dcc8"}]` |

```glsl
outColor = vec4(ramp(inG_in(uv), p_ramp_c, p_ramp_t, p_ramp_n), 1.);
```

### Hue, saturation, lightness — `hsl`

Shift the colours round the wheel, make them stronger or greyer, lighter or darker.

Makes: color · hash `83a81cf8`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `hue` (Hue) | number | -180 – 180 (step 1) | `0` |
| `saturation` (Saturation) | number | 0 – 2 | `1` |
| `lightness` (Lightness) | number | -1 – 1 | `0` |

```glsl
vec3 h = rgb2hsv(inC_in(uv).rgb);
h.x = fract(h.x + p_hue / 360.); h.y = clamp(h.y * p_saturation, 0., 1.);
outColor = vec4(clamp(hsv2rgb(h) + p_lightness, 0., 1.), 1.);
```

### Colourise — `tint`

Tint a picture with one colour.

Makes: color · hash `8fcb5e07`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `color` (Colour) | color |  | `#c08040` |

```glsl
outColor = vec4(p_color * inG_in(uv), 1.);
```

### Replace colour — `replaceColor`

Swap one colour for another (and its near shades).

Makes: color · hash `74e45830`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `from` (From) | color |  | `#808080` |
| `to` (To) | color |  | `#c05040` |
| `tolerance` (Tolerance) | number | 0 – 1 | `0.25` |
| `softness` (Softness) | number | 0 – 1 | `0.3` |

```glsl
vec3 c = inC_in(uv).rgb;
float m = 1. - smoothstep(p_tolerance, p_tolerance + p_softness * 0.3 + 1e-3, distance(c, p_from));
outColor = vec4(mix(c, clamp(c + (p_to - p_from), 0., 1.), m), 1.);
```

### Desaturate — `desaturate`

Take the colour out, partly or fully.

Makes: color · hash `6329b1f8`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Amount) | number | 0 – 1 | `1` |

```glsl
vec3 c = inC_in(uv).rgb; outColor = vec4(mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), p_amount), 1.);
```

### Colour variation — `colorVariation`

Break up a flat colour with large, soft shifts in brightness and hue.

Makes: color · hash `645a4c2f`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0.6, 0.6, 0.6 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Brightness) | number | 0 – 1 | `0.3` |
| `hue` (Hue) | number | 0 – 0.5 | `0.05` |
| `scale` (Size) | int | 1 – 32 | `4` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float n = fbm(uv, p_scale, 4., 0.5, 0., p_seed) - 0.5; float n2 = fbm(uv, p_scale, 4., 0.5, 0., p_seed + 9.) - 0.5;
vec3 h = rgb2hsv(inC_in(uv).rgb); h.x = fract(h.x + n2 * p_hue * 2.); h.z = clamp(h.z * (1. + n * p_amount * 2.), 0., 1.);
outColor = vec4(hsv2rgb(h), 1.);
```

### Warm or cool — `temperature`

Shift the colours warmer (orange) or cooler (blue), and greener or pinker.

Makes: color · hash `48c044fd`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `warmth` (Warmth) | number | -1 – 1 | `0.2` |
| `tint` (Green–pink) | number | -1 – 1 | `0` |

```glsl
vec3 c = inC_in(uv).rgb; c.r += p_warmth * 0.12; c.b -= p_warmth * 0.12; c.g -= p_tint * 0.1; c.rb += p_tint * 0.04;
outColor = vec4(clamp(c, 0., 1.), 1.);
```

### Colour balance — `colorBalance`

Tint the dark, middle and light parts separately: warm highlights, cool shadows, aged looks.

Makes: color · hash `f6bd6e0e`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `shadows` (Shadows) | color |  | `#2a3a5a` |
| `mids` (Mid-tones) | color |  | `#808080` |
| `lights` (Highlights) | color |  | `#ffe0b0` |
| `amount` (Amount) | number | 0 – 1 | `0.4` |

```glsl
vec3 c = inC_in(uv).rgb; float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
float ws = 1. - smoothstep(0., 0.5, g), wl = smoothstep(0.5, 1., g), wm = 1. - ws - wl;
vec3 shift = (p_shadows - 0.5) * ws + (p_mids - 0.5) * wm + (p_lights - 0.5) * wl;
outColor = vec4(clamp(c + shift * p_amount, 0., 1.), 1.);
```

### Rainbow palette — `palette`

Colour a grey picture by a smooth looping palette: rainbows, oil slicks, heat, sci-fi glows.

Makes: color · hash `aa898c0c`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (In) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `preset` (Palette) | choice | 0 `rainbow`, 1 `fire`, 2 `ocean`, 3 `oil`, 4 `toxic` | `rainbow` |
| `repeats` (Repeats) | number | 0.1 – 8 | `1` |
| `shift` (Shift) | number | 0 – 1 | `0` |

```glsl
int k = int(p_preset + 0.5); vec3 a = vec3(0.5), b = vec3(0.5), c = vec3(1.), d = vec3(0., 0.33, 0.67);
if (k == 1) { c = vec3(1., 1., 1.); d = vec3(0., 0.1, 0.2); a = vec3(0.6, 0.35, 0.15); b = vec3(0.5, 0.4, 0.2); }
else if (k == 2) { a = vec3(0.2, 0.45, 0.6); b = vec3(0.2, 0.3, 0.3); d = vec3(0.5, 0.2, 0.25); }
else if (k == 3) { c = vec3(2., 1., 0.); d = vec3(0.5, 0.2, 0.25); }
else if (k == 4) { a = vec3(0.4, 0.6, 0.3); b = vec3(0.4, 0.4, 0.3); c = vec3(1., 1., 0.5); d = vec3(0.8, 0.9, 0.3); }
float t = inG_in(uv) * p_repeats + p_shift;
outColor = vec4(clamp(a + b * cos(6.2831853 * (c * t + d)), 0., 1.), 1.);
```

### Selective color correction — `selectiveColorCorrection`

Adjust hue, saturation and value near a selected hue.

Makes: color · hash `e5dc2799`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `target` (Target hue) | number | 0 – 360 (step 1) | `0` |
| `range` (Hue range) | number | 1 – 180 (step 1) | `45` |
| `hue` (Hue shift) | number | -180 – 180 (step 1) | `0` |
| `saturation` (Saturation shift) | number | -1 – 1 (step 0.01) | `0` |
| `value` (Value shift) | number | -1 – 1 (step 0.01) | `0` |

```glsl
vec3 c=rgb2hsv(inC_in(uv).rgb);float d=abs(fract(c.x-p_target/360.+.5)-.5)*360.;float w=(1.-smoothstep(0.,p_range,d))*smoothstep(0.,.05,c.y);c.x=fract(c.x+p_hue*w/360.);c.yz=clamp(c.yz+vec2(p_saturation,p_value)*w,0.,1.);outColor=vec4(hsv2rgb(c),1.);
```

### Dither — `dither`

Quantize colors with ordered or seeded noise dithering.

Makes: color · hash `bd815a19`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `levels` (Levels) | int | 2 – 32 | `8` |
| `grid` (Grid size) | int | 4 – 2048 | `256` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |
| `ordered` (Ordered) | bool |  | `true` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q=floor(uv*p_grid);vec2 f=mod(q,2.);float b=mod(f.x+f.y,2.)*2.+f.y;float t=mix(hash12(q+seedv(p_seed)),(b+.5)/4.,p_ordered)-.5;float k=p_levels-1.;outColor=vec4(clamp(floor(inC_in(uv).rgb*k+.5+t*p_amount)/k,0.,1.),1.);
```

## Surface

### Height to normal — `normal`

Bumps for lighting from a height picture (white is high).

Makes: color · hash `1442e56b`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `strength` (Strength) | number | 0 – 10 | `2` |

```glsl
float e = u_px;
float dx = (inG_in(uv + vec2(e, 0.)) - inG_in(uv - vec2(e, 0.))) / (2. * e);
float dy = (inG_in(uv + vec2(0., e)) - inG_in(uv - vec2(0., e))) / (2. * e);
vec3 n = normalize(vec3(-dx * p_strength * 0.02, -dy * p_strength * 0.02, 1.));
outColor = vec4(n * 0.5 + 0.5, 1.);
```

### Height to occlusion — `occlusion`

Dark in the dips and cracks, where light hardly reaches.

Makes: grey · hash `1f92bbe6`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.002 – 0.1 (step 0.001) | `0.02` |
| `strength` (Strength) | number | 0 – 4 | `1.5` |

```glsl
float h = inG_in(uv); float s = 0., w = 0.;
for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = vec2(x, y) / 2.; float k = exp(-dot(o, o)); s += inG_in(uv + o * p_radius) * k; w += k; }
outColor = vec4(vec3(clamp(1. - max(s / w - h, 0.) * p_strength * 4., 0., 1.)), 1.);
```

### Height to curvature — `curvature`

Light on ridges and edges, dark in grooves (grey where flat): for wear and dirt masks.

Makes: grey · hash `8677c615`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.05 (step 0.001) | `0.005` |
| `strength` (Strength) | number | 0 – 10 | `3` |

```glsl
float h = inG_in(uv); float r = p_radius;
float lap = 4. * h - inG_in(uv + vec2(r, 0.)) - inG_in(uv - vec2(r, 0.)) - inG_in(uv + vec2(0., r)) - inG_in(uv - vec2(0., r));
outColor = vec4(vec3(clamp(0.5 + lap * p_strength, 0., 1.)), 1.);
```

### Combine normals — `normalBlend`

Lay fine detail bumps over a base normal map (both from Height to normal).

Makes: color · hash `ee5c71ea`

| Input | Reads as | Unlinked |
|---|---|---|
| `base` (Base) | color | 0.5, 0.5, 1 |
| `detail` (Detail) | color | 0.5, 0.5, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `strength` (Detail strength) | number | 0 – 2 | `1` |

```glsl
vec3 a = inC_base(uv).rgb * 2. - 1.; vec3 b = inC_detail(uv).rgb * 2. - 1.; b.xy *= p_strength;
outColor = vec4(normalize(vec3(a.xy + b.xy, max(a.z * b.z, 1e-3))) * 0.5 + 0.5, 1.);
```

### Adjust normals — `normalAdjust`

Make bumps stronger or flatter, or flip them (for maps made the other way up).

Makes: color · hash `d4f1ab9d`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Normal) | color | 0.5, 0.5, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `strength` (Strength) | number | 0 – 4 | `1` |
| `flip` (Flip green) | bool |  | `false` |

```glsl
vec3 n = inC_in(uv).rgb * 2. - 1.; n.xy *= p_strength; if (p_flip > 0.5) n.y = -n.y;
outColor = vec4(normalize(vec3(n.xy, max(n.z, 1e-3))) * 0.5 + 0.5, 1.);
```

### Edge wear — `edgeWear`

A mask of worn edges from a height picture, broken up with noise: paint chipped off corners.

Makes: grey · hash `307534c5`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Amount) | number | 0 – 1 | `0.5` |
| `breakup` (Breakup) | number | 0 – 1 | `0.5` |
| `scale` (Noise size) | int | 1 – 64 | `12` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float h = inG_in(uv); float r = 0.004;
float lap = 4. * h - inG_in(uv + vec2(r, 0.)) - inG_in(uv - vec2(r, 0.)) - inG_in(uv + vec2(0., r)) - inG_in(uv - vec2(0., r));
float edge = clamp(lap * 40., 0., 1.); float n = fbm(uv, p_scale, 5., 0.6, 0., p_seed);
float v = edge * mix(1., n * 1.6, p_breakup);
outColor = vec4(vec3(smoothstep(1. - p_amount, 1. - p_amount + 0.15, v)), 1.);
```

### Dirt — `dirt`

A mask of dirt gathering in the dips of a height picture, spread a little with noise.

Makes: grey · hash `18b9812a`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Amount) | number | 0 – 1 | `0.4` |
| `scale` (Noise size) | int | 1 – 32 | `6` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float h = inG_in(uv); float s = 0., w = 0.;
for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = vec2(x, y) / 2.; float k = exp(-dot(o, o)); s += inG_in(uv + o * 0.03) * k; w += k; }
float cav = clamp((s / w - h) * 8., 0., 1.); float n = fbm(uv, p_scale, 5., 0.55, 0., p_seed);
outColor = vec4(vec3(clamp(cav * 1.5 + (n - 1. + p_amount) * 1.5, 0., 1.)), 1.);
```

### Drips and streaks — `drips`

Thin streaks running down, thinning as they go: rain stains, rust runs, leaks.

Makes: grey · hash `251095ef`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `count` (Lanes) | int | 4 – 128 | `32` |
| `amount` (Amount) | number | 0 – 1 | `0.5` |
| `length` (Length) | number | 0.05 – 1 | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float col = floor(uv.x * p_count); vec2 o = seedv(p_seed); float cm = mod(col, p_count);
float has = step(1. - p_amount, hash12(vec2(cm, 1.) + o));
float start = hash12(vec2(cm, 2.) + o); float len = p_length * (0.3 + 0.7 * hash12(vec2(cm, 3.) + o));
float y = fract(uv.y - start); float t = clamp(y / max(len, 1e-3), 0., 1.);
float fx = fract(uv.x * p_count) - 0.5; float wd = 0.35 * (1. - t) + 0.02;
float v = has * step(y, len) * (1. - smoothstep(wd * 0.6, wd, abs(fx))) * (1. - t);
outColor = vec4(vec3(v), 1.);
```

### Puddles — `puddles`

A mask of water filling the low parts of a height picture, with ragged shores: puddles, wet floors, flooded ground.

Makes: grey · hash `e253d332`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `level` (Water level) | number | 0 – 1 | `0.35` |
| `edge` (Shore softness) | number | 0 – 0.3 | `0.05` |
| `breakup` (Breakup) | number | 0 – 1 | `0.4` |
| `scale` (Noise size) | int | 1 – 32 | `4` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float h = inG_in(uv) + (fbm(uv, p_scale, 5., 0.55, 0., p_seed) - 0.5) * p_breakup * 0.6;
outColor = vec4(vec3(1. - smoothstep(p_level - p_edge, p_level + p_edge + 1e-4, h)), 1.);
```

### Settles on top — `topCover`

A mask of what lands on upward-facing slopes and tops of a height picture (top of the square is up): snow, dust, moss, sand.

Makes: grey · hash `bb20b0a6`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `amount` (Amount) | number | 0 – 1 | `0.5` |
| `tops` (On high parts too) | number | 0 – 1 | `0.3` |
| `breakup` (Breakup) | number | 0 – 1 | `0.3` |
| `scale` (Noise size) | int | 1 – 64 | `8` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float e = 0.006; float h = inG_in(uv);
float up = clamp((h - inG_in(uv - vec2(0., e))) / e * 0.08 + 0.5, 0., 1.);
float v = mix(up, h, p_tops) + (fbm(uv, p_scale, 5., 0.55, 0., p_seed) - 0.5) * p_breakup;
float m = 1. - p_amount;
outColor = vec4(vec3(smoothstep(m - 0.08, m + 0.08, v)), 1.);
```

### Slope mask — `slopeMask`

White where a height picture is steep (or flat): rock on cliffs, grass on level ground, wear on sides.

Makes: grey · hash `9484c723`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `mode` (White where) | choice | 0 `steep`, 1 `flat` | `steep` |
| `threshold` (Threshold) | number | 0 – 1 | `0.3` |
| `softness` (Softness) | number | 0 – 0.5 | `0.1` |
| `strength` (Height strength) | number | 0.1 – 10 | `1` |

```glsl
float e = 0.004;
vec2 g = vec2(inG_in(uv + vec2(e, 0.)) - inG_in(uv - vec2(e, 0.)), inG_in(uv + vec2(0., e)) - inG_in(uv - vec2(0., e))) / (2. * e);
float s = clamp(length(g) * p_strength * 0.05, 0., 1.);
float v = smoothstep(p_threshold - p_softness, p_threshold + p_softness + 1e-4, s);
if (p_mode > 0.5) v = 1. - v;
outColor = vec4(vec3(v), 1.);
```

### Bevel profile — `bevelProfile`

Turn a binary mask into a height bevel with linear, rounded or concave profiles; bounded radial distance approximation.

Makes: grey · hash `2f6035d5`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `width` (Bevel width) | number | 0.001 – 0.15 (step 0.001) | `0.035` |
| `threshold` (Mask threshold) | number | 0.01 – 0.99 (step 0.01) | `0.5` |
| `height` (Height) | number | 0 – 1 (step 0.01) | `1` |
| `profile` (Profile) | choice | 0 `linear`, 1 `round`, 2 `concave` | `round` |

```glsl
if(inG_in(uv)<p_threshold){outColor=vec4(0.,0.,0.,1.);return;}
float d=1.;
for(int r=1;r<=8;r++){
  float f=float(r)/8.;
  for(int k=0;k<12;k++){
    float a=float(k)*2.*PI/12.+float(r)*.17;
    if(inG_in(uv+vec2(cos(a),sin(a))*p_width*f)<p_threshold) d=min(d,f);
  }
  if(d<1.) break;
}
float v=p_profile<.5?d:p_profile<1.5?sqrt(max(0.,1.-(1.-d)*(1.-d))):d*d;
outColor=vec4(vec3(v*p_height),1.);
```

### Height shadow — `heightShadow`

Approximate directional cast shadows on a height map with adjustable light elevation and softness.

Makes: grey · hash `86e57223`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Angle) | number | 0 – 360 (step 1) | `0` |
| `elevation` (Light elevation) | number | 5 – 85 (step 1) | `35` |
| `distance` (Ray length) | number | 0.005 – 0.35 (step 0.005) | `0.12` |
| `relief` (Relief scale) | number | 0 – 0.3 (step 0.005) | `0.08` |
| `softness` (Softness) | number | 0.001 – 0.05 (step 0.001) | `0.01` |
| `samples` (Samples) | int | 4 – 32 | `16` |

```glsl
float a=p_angle*PI/180., slope=tan(p_elevation*PI/180.), h=inG_in(uv)*p_relief;
vec2 dir=vec2(cos(a),sin(a)); float occ=0.;
for(int i=1;i<=32;i++){
  if(float(i)>p_samples) break;
  float d=p_distance*float(i)/p_samples;
  float obstruction=inG_in(uv+dir*d)*p_relief-h-d*slope;
  occ=max(occ,smoothstep(0.,p_softness,obstruction));
}
outColor=vec4(vec3(1.-occ),1.);
```

### Height to flow map — `heightFlowMap`

Encode downhill or contour-following directions in red and green, with neutral flat areas.

Makes: color · hash `0eefe449`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Input) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `strength` (Strength) | number | 0 – 10 (step 0.1) | `1` |
| `radius` (Gradient radius) | number | 0.001 – 0.05 (step 0.001) | `0.005` |
| `mode` (Direction) | choice | 0 `downhill`, 1 `contour` | `downhill` |

```glsl
float e=max(u_px,p_radius);
vec2 g=vec2(inG_in(uv+vec2(e,0.))-inG_in(uv-vec2(e,0.)),inG_in(uv+vec2(0.,e))-inG_in(uv-vec2(0.,e)));
g=-g*p_strength;
if(p_mode>.5) g=vec2(-g.y,g.x);
g/=max(1.,length(g));
outColor=vec4(g*.5+.5,0.,1.);
```

### Pitting — `pitting`

Subtract randomized small depressions from height.

Makes: grey · hash `b3d3674e`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `density` (Density) | number | 0 – 1 (step 0.01) | `0.6` |
| `depth` (Depth) | number | 0 – 1 (step 0.01) | `0.3` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 q=uv*p_scale;float pit=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 k=floor(q)+vec2(float(x),float(y));vec2 h=mod(k,p_scale)+seedv(p_seed);float d=length(q-k-hash22(h));if(hash12(h+8.)<p_density)pit=max(pit,1.-smoothstep(0.,p_width,d));}float v=inG_in(uv)-p_depth*pit;
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Paint peeling — `paintPeeling`

Threshold a distorted noise field, with optional damage mask.

Makes: grey · hash `7f2f8564`

| Input | Reads as | Unlinked |
|---|---|---|
| `damage` (Damage mask) | grey | 1, 1, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec2 d=vec2(gradNoise(uv*p_scale,p_scale,p_seed),gradNoise(uv*p_scale,p_scale,p_seed+1.))-.5;float f=fbm(uv+d/p_scale,p_scale,4.,.6,0.,p_seed+3.);float v=smoothstep(1.-p_amount-.04,1.-p_amount+.04,f)*inG_damage(uv);
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Rust spread (sampled) — `rustSpread`

Bounded expansion of a corrosion mask with noisy edges.

Makes: grey · hash `c0ff2331`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Mask) | grey | 0, 0, 0 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `scale` (Scale) | int | 1 – 64 | `8` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
float v=inG_in(uv);float rad=p_radius*mix(1.,fbm(uv,p_scale,3.,.5,0.,p_seed),p_amount);for(int r=1;r<=4;r++)for(int a=0;a<12;a++){float t=float(a)*PI/6.;v=max(v,inG_in(uv+vec2(cos(t),sin(t))*rad*float(r)/4.)*(1.-.1*float(r)));}
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Water stains — `waterStains`

Noisy rings and mineral residue around cell-shaped stains.

Makes: grey · hash `b2fe3c0b`

| Setting | Kind | Range | Default |
|---|---|---|---|
| `scale` (Scale) | int | 1 – 64 | `8` |
| `width` (Width) | number | 0.005 – 0.49 (step 0.005) | `0.12` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |
| `seed` (Seed) | seed | any whole number | `0` |

```glsl
vec3 f=voronoi(uv,p_scale,1.,p_seed);float d=f.x+(fbm(uv,p_scale*2.,3.,.5,0.,p_seed+1.)-.5)*p_amount*.3;float v=1.-smoothstep(p_width*.25,p_width*.25+.035,abs(d-.35));
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Impact damage — `impactDamage`

Radial dent and raised rim stamped into a height field.

Makes: grey · hash `bd4779b5`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `x` (Center X) | number | 0 – 1 (step 0.01) | `0.5` |
| `y` (Center Y) | number | 0 – 1 (step 0.01) | `0.5` |
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `depth` (Depth) | number | 0 – 1 (step 0.01) | `0.3` |
| `rim` (Rim height) | number | 0 – 1 (step 0.01) | `0.15` |

```glsl
float d=length(fract(uv-vec2(p_x,p_y)+.5)-.5)/p_radius;float dent=1.-smoothstep(0.,.85,d);float rim=1.-smoothstep(.0,.2,abs(d-.85));float v=inG_in(uv)-p_depth*dent+p_rim*rim;
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Normal to curvature — `normalToCurvature`

Estimate curvature from changes of tangent normal components.

Makes: grey · hash `d6701b37`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Normal) | color | 0.5, 0.5, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `strength` (Strength) | number | 0 – 8 (step 0.01) | `1` |

```glsl
vec2 d=vec2(p_radius,0.);float dx=inC_in(uv+d).r-inC_in(uv-d).r;d=d.yx;float dy=inC_in(uv+d).g-inC_in(uv-d).g;float v=.5+(dx+dy)*p_strength*.5;
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Normal format converter — `normalFormatConverter`

Flip the green channel between DirectX and OpenGL conventions.

Makes: color · hash `4094ed6e`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Normal) | color | 0.5, 0.5, 1 |

```glsl
vec3 c=inC_in(uv).rgb;outColor=vec4(c.r,1.-c.g,c.b,1.);
```

### Bent normal (sampled) — `bentNormal`

Approximate unoccluded direction from surrounding heights.

Makes: color · hash `05971ecc`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `amount` (Amount) | number | 0 – 1 (step 0.01) | `0.5` |

```glsl
float h=inG_in(uv);vec3 s=vec3(0.,0.,1.);for(int a=0;a<16;a++){float t=float(a)*PI/8.;vec2 d=vec2(cos(t),sin(t));float rise=max(0.,inG_in(uv+d*p_radius)-h);s.xy-=d*rise*p_amount;}outColor=vec4(normalize(s)*.5+.5,1.);
```

### Directional occlusion — `directionalOcclusion`

Sample horizon height along a chosen direction.

Makes: grey · hash `799c6a20`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.001 – 0.15 (step 0.001) | `0.02` |
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |
| `strength` (Strength) | number | 0 – 12 (step 0.01) | `2` |

```glsl
float a=p_angle*PI/180.;vec2 d=vec2(cos(a),sin(a));float h=inG_in(uv),o=0.;for(int k=1;k<=24;k++){float t=float(k)/24.;o=max(o,max(0.,inG_in(uv+d*p_radius*t)-h)/(t+.1));}float v=1.-o*p_strength;
outColor=vec4(vec3(clamp(v,0.,1.)),1.);
```

### Normal rotation — `normalRotation`

Rotate texture coordinates and tangent normal vectors together.

Makes: color · hash `9b3e8550`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Normal) | color | 0.5, 0.5, 1 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `angle` (Angle) | number | -180 – 180 (step 1) | `0` |

```glsl
float a=p_angle*PI/180.;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));vec3 n=inC_in(transpose(r)*(uv-.5)+.5).rgb*2.-1.;n.xy=r*n.xy;outColor=vec4(normalize(n+vec3(0.,0.,1e-6))*.5+.5,1.);
```

## Materialize

### Photo to colour — `matColor`

The photo’s colour with the broad light and shadow taken out, so the material isn’t lit twice.

Makes: color · hash `12bb2e17`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Photo) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `shading` (Remove shading) | number | 0 – 1 | `0.7` |
| `radius` (Shading size) | number | 0.02 – 0.5 (step 0.005) | `0.15` |
| `saturation` (Saturation) | number | 0 – 2 | `1` |
| `brightness` (Brightness) | number | 0 – 2 | `1` |

```glsl
vec3 c = inC_in(uv).rgb;
float m = 0.;
for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) m += inG_in((vec2(x, y) + 0.5) / 8.);
m /= 64.;
float b = 0.; float s = p_radius * 0.15;
for (int i = 0; i < 32; i++) {
  float a = float(i) * 2.39996; vec2 d = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 32.) * p_radius;
  b += inG_in(uv + d + vec2(s, 0.)) + inG_in(uv + d - vec2(s, 0.)) + inG_in(uv + d + vec2(0., s)) + inG_in(uv + d - vec2(0., s));
}
b /= 128.;
c *= mix(1., m / max(b, 0.02), p_shading) * p_brightness;
float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
outColor = vec4(clamp(mix(vec3(g), c, p_saturation), 0., 1.), 1.);
```

### Photo to height — `matHeight`

A height map guessed from a photo’s light and dark, split into fine detail, medium and large shapes.

Makes: grey · hash `93fb3b3d`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Photo) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `fine` (Fine detail) | number | 0 – 1 | `0.4` |
| `medium` (Medium detail) | number | 0 – 1 | `0.7` |
| `large` (Large shapes) | number | 0 – 1 | `0.5` |
| `size` (Detail size) | number | 0.25 – 4 | `1` |
| `contrast` (Contrast) | number | 0 – 4 | `1` |
| `invert` (Dark is high) | bool |  | `false` |

```glsl
float l = inG_in(uv);
float r1 = 0.004 * p_size, r2 = 0.02 * p_size, r3 = 0.08 * p_size;
float b1 = 0., b2 = 0., b3 = 0.;
for (int i = 0; i < 32; i++) {
  float a = float(i) * 2.39996; vec2 d = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 32.);
  b1 += inG_in(uv + d * r1); b2 += inG_in(uv + d * r2);
  b3 += inG_in(uv + d * r3 + vec2(r3 * 0.06, 0.)) + inG_in(uv + d * r3 - vec2(r3 * 0.06, 0.));
}
b1 /= 32.; b2 /= 32.; b3 /= 64.;
float h = (l - b1) * p_fine * 2. + (b1 - b2) * p_medium + (b2 - b3) * p_large;
if (p_invert > 0.5) h = -h;
outColor = vec4(vec3(clamp(0.5 + h * p_contrast * 3., 0., 1.)), 1.);
```

### Photo to normal — `matNormal`

Bumps for lighting straight from a photo, from fine detail up to large shapes.

Makes: color · hash `afdd1441`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Photo) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `strength` (Strength) | number | 0 – 10 | `2` |
| `fine` (Fine detail) | number | 0 – 1 | `0.5` |
| `medium` (Medium detail) | number | 0 – 1 | `0.7` |
| `large` (Large shapes) | number | 0 – 1 | `0.4` |
| `size` (Detail size) | number | 0.25 – 4 | `1` |
| `invert` (Dark is high) | bool |  | `false` |
| `flip` (Flip green (DirectX)) | bool |  | `false` |

```glsl
vec2 g = vec2(0.);
for (int k = 0; k < 3; k++) {
  float d = (k == 0 ? 1. : k == 1 ? 4. : 16.) * u_px * p_size;
  float w = k == 0 ? p_fine : k == 1 ? p_medium : p_large;
  float tl = inG_in(uv + vec2(-d, -d)), t = inG_in(uv + vec2(0., -d)), tr = inG_in(uv + vec2(d, -d));
  float ml = inG_in(uv + vec2(-d, 0.)), mr = inG_in(uv + vec2(d, 0.));
  float bl = inG_in(uv + vec2(-d, d)), b = inG_in(uv + vec2(0., d)), br = inG_in(uv + vec2(d, d));
  g += vec2((tr + 2. * mr + br) - (tl + 2. * ml + bl), (bl + 2. * b + br) - (tl + 2. * t + tr)) / 8. * w;
}
if (p_invert > 0.5) g = -g;
vec3 n = normalize(vec3(-g * p_strength, 1.));
if (p_flip > 0.5) n.y = -n.y;
outColor = vec4(n * 0.5 + 0.5, 1.);
```

### Photo to roughness — `matRoughness`

Roughness from a photo: shinier where it is lighter (or darker) than its surroundings.

Makes: grey · hash `f70a9cee`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Photo) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `roughness` (Roughness) | number | 0 – 1 | `0.75` |
| `variation` (Variation) | number | 0 – 1 | `0.5` |
| `shiny` (Shiny where) | choice | 0 `light`, 1 `dark` | `light` |
| `radius` (Radius) | number | 0.005 – 0.2 (step 0.001) | `0.04` |

```glsl
float l = inG_in(uv); float b = 0.;
for (int i = 0; i < 24; i++) {
  float a = float(i) * 2.39996; vec2 d = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 24.) * p_radius;
  b += inG_in(uv + d);
}
b /= 24.;
float v = p_roughness + (p_shiny < 0.5 ? -1. : 1.) * (l - b) * p_variation * 3.;
outColor = vec4(vec3(clamp(v, 0., 1.)), 1.);
```

### Photo to occlusion — `matOcclusion`

Dark in a photo’s cracks and dips (the parts darker than around them), for the occlusion map.

Makes: grey · hash `95bad94c`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Photo) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `radius` (Radius) | number | 0.002 – 0.1 (step 0.001) | `0.015` |
| `strength` (Strength) | number | 0 – 4 | `1.5` |
| `invert` (Dark is high) | bool |  | `false` |

```glsl
float sg = p_invert > 0.5 ? -1. : 1.;
float h = inG_in(uv) * sg; float s = 0.;
for (int i = 0; i < 24; i++) {
  float a = float(i) * 2.39996; vec2 d = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 24.) * p_radius;
  s += inG_in(uv + d) * sg;
}
s /= 24.;
outColor = vec4(vec3(clamp(1. - max(s - h, 0.) * p_strength * 4., 0., 1.)), 1.);
```

### Photo to metal — `matMetal`

White where the photo is close to the metal’s colour: pick the colour of the bare metal in it.

Makes: grey · hash `f46d24f8`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Photo) | color | 0.5, 0.5, 0.5 |

| Setting | Kind | Range | Default |
|---|---|---|---|
| `color` (Metal colour) | color |  | `#d6dade` |
| `range` (Range) | number | 0 – 1 | `0.03` |
| `softness` (Softness) | number | 0 – 1 | `0.04` |
| `amount` (Amount) | number | 0 – 1 | `1` |

```glsl
float d = distance(inC_in(uv).rgb, p_color) / 1.732;
outColor = vec4(vec3((1. - smoothstep(p_range, p_range + p_softness + 0.001, d)) * p_amount), 1.);
```

## Output

### Colour — `outColor`

The material’s colour.

Makes: nothing (output node: the material's `color` map) · hash `9c2e4524`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Colour) | color | 0.7, 0.7, 0.7 |

```glsl
outColor = vec4(inC_in(uv).rgb, 1.);
```

### Height — `outHeight`

How high each spot is (white high): bumps when there is no normal map.

Makes: nothing (output node: the material's `height` map) · hash `1f1a90ab`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Height) | grey | 0.5, 0.5, 0.5 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Normal — `outNormal`

Bumps for lighting (from Height to normal).

Makes: nothing (output node: the material's `normal` map) · hash `d59fc206`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Normal) | color | 0.5, 0.5, 1 |

```glsl
outColor = vec4(inC_in(uv).rgb, 1.);
```

### Roughness — `outRoughness`

White is matte, black mirror-smooth.

Makes: nothing (output node: the material's `roughness` map) · hash `9ce2f01c`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Roughness) | grey | 0.8, 0.8, 0.8 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Metal — `outMetal`

White where it is metal.

Makes: nothing (output node: the material's `metalness` map) · hash `4f12b514`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Metal) | grey | 0, 0, 0 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Occlusion — `outOcclusion`

Dark where little light gets in (cracks, dips).

Makes: nothing (output node: the material's `occlusion` map) · hash `ea010fb3`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Occlusion) | grey | 1, 1, 1 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Glow — `outGlow`

Where it glows, and in what colour (black: no glow).

Makes: nothing (output node: the material's `glow` map) · hash `22489aeb`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Glow) | color | 0, 0, 0 |

```glsl
outColor = vec4(inC_in(uv).rgb, 1.);
```

### Opacity — `outOpacity`

Black is see-through (cut out), white solid.

Makes: nothing (output node: the material's `opacity` map) · hash `ea010fb3`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Opacity) | grey | 1, 1, 1 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Wear colour — `outWearColor`

The wear layer’s colour (bare metal under paint, dust): shown on edges, in creases or on top, as the material’s Wear settings say.

Makes: nothing (output node: the material's `wearColor` map) · hash `3491259d`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Wear colour) | color | 0.6, 0.6, 0.6 |

```glsl
outColor = vec4(inC_in(uv).rgb, 1.);
```

### Wear roughness — `outWearRoughness`

The wear layer’s roughness (white matte).

Makes: nothing (output node: the material's `wearRoughness` map) · hash `364b9a6c`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Wear roughness) | grey | 0.35, 0.35, 0.35 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Wear metal — `outWearMetal`

Where the wear layer is metal (white).

Makes: nothing (output node: the material's `wearMetal` map) · hash `ea010fb3`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Wear metal) | grey | 1, 1, 1 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```

### Wear noise — `outWearNoise`

Breaks the wear up: where it is white, wear shows sooner (a grunge works well).

Makes: nothing (output node: the material's `wearNoise` map) · hash `1f1a90ab`

| Input | Reads as | Unlinked |
|---|---|---|
| `in` (Wear noise) | grey | 0.5, 0.5, 0.5 |

```glsl
float v = inG_in(uv); outColor = vec4(vec3(v), 1.);
```
