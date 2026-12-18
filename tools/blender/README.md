# CocoaWorlds Bridge (Blender 4.x)

Install the single-file [CocoaWorlds Bridge add-on](cocoaworlds_bridge.py) in Blender:
Preferences → Add-ons → Install from Disk (or Install in older Blender 4.x), select
`cocoaworlds_bridge.py`, then enable CocoaWorlds Bridge.

1. Create a material with a **Principled BSDF** connected to the active Material Output.
2. Plug an Image Texture and an RGB color into a **Mix Color** node. Set the blend mode and Factor; connect the result to Base Color.
3. File → Export → **CocoaWorlds (.glb)**, leave Materials on **Smart Materials**. The GLB includes its regular glTF geometry and materials, plus embedded editable color graphs and their source images. No sidecar directory is needed.
4. In CocoaWorlds, import the GLB into Assets → Models (or drag it into the assets library). Smart material graphs are automatically created in Materials → Blender Imports. Place the model, or choose it in a Model component, and the imported graphs are assigned to their corresponding material slots.
5. Open an imported material in the Materials workspace to change the tint, Factor, mode or source image, or extend the graph. CocoaWorlds bakes the graph using its existing material system, so the result works in Play and in exported games. The original glTF's other PBR texture channels (normal, metallic, roughness, AO, emission) remain on the originating model unless replaced by graph outputs. The material can also be assigned to other models or brushes (native model-specific PBR channels do not carry over to them).

Use the model's material dropdown **As in file**, or export using **Standard glTF**, to opt out of the smart graph. Standard GLBs still use their native glTF `baseColorFactor` / texture multiplication.

## Supported in 1.0

- Image Texture (sRGB PNG/JPEG, external or packed, ordinary UV, Flat/Repeat/Linear).
- RGB colors and reroutes.
- Mix Color (Blender 4.x RGBA Mix and legacy MixRGB): Mix, Multiply, Add, Subtract, Screen,
  Overlay, Difference, Darken and Lighten; fixed Factor in 0–1.
- Hue/Saturation/Value and Brightness/Contrast, with constant controls.
- Nested supported nodes and multiple source textures.
- Opaque Base Color graphs connected to a Principled BSDF. Direct plain textures and flat colors
  already work in glTF, so they don't create redundant graphs.

The Blender-compatible nodes perform color operations in linear light, rather than mixing encoded sRGB values.
CocoaWorlds currently bakes square maps at 256–2048 px. The bridge chooses a resolution based on the source images.
Color constants are quantized for the graph's color pickers; over-range/HDR intermediate colors are clipped.
The result need not match Blender's viewport display transform or scene lighting exactly.

## Unsupported effects

Arbitrary shader groups, procedural textures, linked mix factors, non-default UV mapping, transparency,
unsupported blend modes, and Blender-only shader effects are **not** automatically baked or translated
by this first version. The add-on reports unsupported base-color branches and writes ordinary glTF
as a fallback, without guessing a different graph. CocoaWorlds reports the warning in its Console.
Standard glTF may approximate unsupported effects; bake them to regular PBR textures in Blender first
if visual fidelity is essential. Smart transfer never alters the source Blender node tree.

## Validation

From the repository root:

```sh
blender -b --factory-startup -t 1 --python-exit-code 1 --python tools/blender/test_bridge.py
npm run typecheck
npm test
npm run build
```

Optional full integration test with a Chromium executable (WebGL2 required):

```sh
CW_BRIDGE_TEST_GLB=/tmp/cw-bridge.glb blender -b --factory-startup -t 1 --python-exit-code 1 --python tools/blender/test_bridge.py
CHROMIUM=/path/to/chromium node tools/blender/test_browser.mjs /tmp/cw-bridge.glb
```

The headless test uses an in-memory project API, checks graph import/bake and actual linear-light pixel
values, then assigns the material to a model, verifies preservation of native PBR channels, and edits
the mix factor.
