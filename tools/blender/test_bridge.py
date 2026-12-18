"""Run with blender -b --factory-startup -t 1 --python tools/blender/test_bridge.py."""
import importlib.util
import json
import os
import shutil
from pathlib import Path
import struct
import tempfile

import bpy

spec = importlib.util.spec_from_file_location("cocoaworlds_bridge", Path(__file__).with_name("cocoaworlds_bridge.py"))
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


def glb_json(path):
    data = Path(path).read_bytes()
    magic, version, total, length, kind = struct.unpack_from("<5I", data)
    assert magic == 0x46546C67 and version == 2 and total == len(data) and kind == 0x4E4F534A
    return json.loads(data[20:20+length])


with tempfile.TemporaryDirectory() as temp:
    image_path = str(Path(temp) / "texture.png")
    img = bpy.data.images.new("Source", 4, 4)
    img.pixels[:] = [0.6, 0.3, 0.1, 1] * 16
    img.filepath_raw = image_path
    img.file_format = "PNG"
    img.save()
    texture = bpy.data.images.load(image_path)
    texture.pack()

    mat = bpy.data.materials.new("Tinted stone")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = .73
    bsdf.inputs["Metallic"].default_value = .27
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = texture
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = .6
    mix.inputs[7].default_value = (.15, .5, .3, 1)
    mat.node_tree.links.new(tex.outputs["Color"], mix.inputs[6])
    mat.node_tree.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    bpy.context.active_object.data.materials.clear()
    bpy.context.active_object.data.materials.append(mat)

    # Previous property and graph survive export.
    mat[bridge.KEY] = "original value"
    smart = str(Path(temp) / "smart.glb")
    assert not bridge.export_bridge(smart)
    gltf = glb_json(smart)
    material = next(m for m in gltf["materials"] if m["name"] == mat.name)
    p = json.loads(material["extras"][bridge.KEY])
    assert p["version"] == 1 and not p["warnings"] and len(p["images"]) == 1
    assert p["images"][0]["data"].startswith("iVBOR")
    graph = p["graph"]
    blend = next(n for n in graph["nodes"] if n["type"] == "blenderMix")
    assert blend["params"]["mode"] == "multiply" and abs(blend["params"]["factor"] - .6) < 1e-5
    assert len(graph["links"]) == 3
    assert abs(material["pbrMetallicRoughness"]["roughnessFactor"] - .73) < 1e-5
    assert abs(material["pbrMetallicRoughness"]["metallicFactor"] - .27) < 1e-5
    assert mat[bridge.KEY] == "original value"

    if os.getenv("CW_BRIDGE_TEST_GLB"):
        shutil.copyfile(smart, os.environ["CW_BRIDGE_TEST_GLB"])

    standard = str(Path(temp) / "standard.glb")
    bridge.export_bridge(standard, smart=False)
    assert all(bridge.KEY not in m.get("extras", {}) for m in glb_json(standard)["materials"])
    assert mat[bridge.KEY] == "original value"

    # Unsupported branch gets a warning and no bogus graph, while geometry remains a normal GLB.
    noise = nodes.new("ShaderNodeTexNoise")
    mat.node_tree.links.new(noise.outputs["Color"], bsdf.inputs["Base Color"])
    unsupported = str(Path(temp) / "unsupported.glb")
    assert bridge.export_bridge(unsupported)
    g = glb_json(unsupported)
    m = next(m for m in g["materials"] if m["name"] == mat.name)
    p = json.loads(m["extras"][bridge.KEY])
    assert p["warnings"] and "graph" not in p and g["meshes"]

print("COCOAWORLDS BLENDER BRIDGE: PASS")
