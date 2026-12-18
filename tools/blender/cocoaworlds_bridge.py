"""Install this file as a Blender add-on. Export ordinary GLB + portable editable color graphs."""
bl_info = {
    "name": "CocoaWorlds Bridge", "author": "CocoaSuite",
    "version": (1, 0, 0), "blender": (4, 0, 0),
    "location": "File > Export > CocoaWorlds (.glb)",
    "description": "Transfer editable Blender color graphs to CocoaWorlds",
    "category": "Import-Export",
}

import base64
import json
import math
import os
import re
from pathlib import Path

import bpy
from bpy_extras.io_utils import ExportHelper
from bpy.props import BoolProperty, EnumProperty, StringProperty

KEY = "cocoaworlds_bridge"
PREFIX = "assets/textures/bridge/"
MODES = {
    "MIX": "mix", "MULTIPLY": "multiply", "ADD": "add", "SUBTRACT": "subtract",
    "SCREEN": "screen", "OVERLAY": "overlay", "DIFFERENCE": "difference",
    "DARKEN": "min", "LIGHTEN": "max",
}
MAX_IMAGE = 18 * 1024 * 1024


class Unsupported(ValueError):
    pass


def bounded(value, low, high, label):
    value = float(value)
    if not math.isfinite(value) or not low <= value <= high:
        raise Unsupported(f"{label} outside the supported range ({low}–{high})")
    return value


def srgb_hex(color):
    def byte(c):
        c = bounded(c, 0, 1, "Color")
        s = c * 12.92 if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055
        return round(s * 255)
    return "#" + "".join(f"{byte(c):02x}" for c in list(color)[:3])


def scalar(socket, low, high):
    if socket.is_linked:
        raise Unsupported(f"Linked {socket.name} is not supported yet")
    return bounded(socket.default_value, low, high, socket.name)


def image_bytes(image):
    if not image or image.source != "FILE" or image.colorspace_settings.name != "sRGB":
        raise Unsupported("Use an sRGB PNG or JPEG file (packed or external)")
    if image.packed_file:
        data = bytes(image.packed_file.data)
    else:
        try:
            filepath = Path(bpy.path.abspath(image.filepath, library=image.library))
            if filepath.stat().st_size > MAX_IMAGE:
                raise Unsupported("Image is too large for Bridge")
            data = filepath.read_bytes()
        except OSError as error:
            raise Unsupported(f"Cannot read image {image.name}: {error}") from error
    if not data or len(data) > MAX_IMAGE:
        raise Unsupported("Image is missing or too large for Bridge")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        ext = ".png"
    elif data.startswith(b"\xff\xd8\xff"):
        ext = ".jpg"
    else:
        raise Unsupported("Only PNG and JPEG texture sources are supported")
    return data, ext


class ColorGraph:
    def __init__(self):
        self.nodes = []
        self.links = []
        self.images = []
        self.image_ids = {}
        self.done = {}
        self.active = set()
        self.size = 256

    def add(self, kind, params, depth):
        if len(self.nodes) >= 128:
            raise Unsupported("Graph exceeds 128 nodes")
        ident = f"bl{len(self.nodes)}"
        self.nodes.append({"id": ident, "type": kind, "x": -depth*240,
                           "y": len(self.nodes)*105, "params": params})
        return ident

    def link(self, origin, target, port):
        self.links.append({"from": origin, "to": target, "input": port})

    def socket(self, socket, depth=1):
        if depth > 40:
            raise Unsupported("Graph exceeds 40 levels")
        if not socket.is_linked:
            return self.add("color", {"color": srgb_hex(socket.default_value)}, depth)
        link = socket.links[0]
        node, output = link.from_node, link.from_socket
        key = (node.as_pointer(), output.identifier)
        if key in self.done:
            return self.done[key]
        if key in self.active:
            raise Unsupported("Graph contains a cycle")
        self.active.add(key)
        try:
            result = self.node(node, output, depth)
            self.done[key] = result
            return result
        finally:
            self.active.remove(key)

    def node(self, node, output, depth):
        kind = node.bl_idname
        if kind == "NodeReroute":
            return self.socket(node.inputs[0], depth)
        if kind == "ShaderNodeRGB":
            return self.add("color", {"color": srgb_hex(output.default_value)}, depth)
        if kind == "ShaderNodeTexImage" and output.name == "Color":
            if node.projection != "FLAT" or node.extension != "REPEAT" or node.interpolation != "Linear":
                raise Unsupported("Image Texture must use Flat / Repeat / Linear")
            vector = node.inputs["Vector"]
            if vector.is_linked:
                link = vector.links[0]
                if link.from_node.bl_idname != "ShaderNodeTexCoord" or link.from_socket.name != "UV":
                    raise Unsupported("Only the default UV coordinates are supported")
            image = node.image
            if not image:
                raise Unsupported("Image Texture has no image")
            key = image.as_pointer()
            if key not in self.image_ids:
                data, ext = image_bytes(image)
                stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(image.name).stem)[:70] or "image"
                name = f"{len(self.images)}_{stem}{ext}"
                path = PREFIX + name
                self.images.append({"name": name, "path": path, "data": base64.b64encode(data).decode("ascii")})
                self.image_ids[key] = path
                # Choose an existing Cocoa bake size, with a 2048 cap.
                self.size = max(self.size, min(2048, 2 ** math.ceil(math.log2(max(1, *image.size)))))
            return self.add("image", {"image": self.image_ids[key]}, depth)
        if kind in ("ShaderNodeMixRGB", "ShaderNodeMix"):
            if node.blend_type not in MODES:
                raise Unsupported(f"Mix mode {node.blend_type} is not supported")
            if kind == "ShaderNodeMix":
                if node.data_type != "RGBA":
                    raise Unsupported("Only the Color version of Mix is supported")
                factor, a, b = node.inputs[0], node.inputs[6], node.inputs[7]
            else:
                factor, a, b = node.inputs[0], node.inputs[1], node.inputs[2]
            result = self.add("blenderMix", {"mode": MODES[node.blend_type], "factor": scalar(factor, 0, 1)}, depth)
            self.link(self.socket(a, depth+1), result, "a")
            self.link(self.socket(b, depth+1), result, "b")
            return result
        if kind == "ShaderNodeHueSaturation":
            result = self.add("blenderHSV", {
                "hue": scalar(node.inputs["Hue"], 0, 1),
                "saturation": scalar(node.inputs["Saturation"], 0, 2),
                "value": scalar(node.inputs["Value"], 0, 2),
                "factor": scalar(node.inputs["Fac"], 0, 1),
            }, depth)
            self.link(self.socket(node.inputs["Color"], depth+1), result, "in")
            return result
        if kind == "ShaderNodeBrightContrast":
            result = self.add("blenderBrightness", {
                "brightness": scalar(node.inputs["Bright"], -100, 100),
                "contrast": scalar(node.inputs["Contrast"], -100, 100),
            }, depth)
            self.link(self.socket(node.inputs["Color"], depth+1), result, "in")
            return result
        raise Unsupported(f"{node.name} ({kind}) is not supported")

    def finish(self, socket):
        out = self.add("outColor", {}, 0)
        self.link(self.socket(socket), out, "in")
        # Compact column layout without overlapping nodes.
        columns = {}
        for n in self.nodes:
            col = n["x"]
            n["y"] = columns.get(col, 0) * 260
            columns[col] = columns.get(col, 0) + 1
        return {"format": "cocoaworlds.material", "version": 1,
                "nodes": self.nodes, "links": self.links}


def material_payload(material):
    if not material.use_nodes or not material.node_tree:
        return None
    out = next((n for n in material.node_tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
    if not out or not out.inputs["Surface"].is_linked:
        return None
    bsdf = out.inputs["Surface"].links[0].from_node
    if bsdf.type != "BSDF_PRINCIPLED":
        return {"version": 1, "images": [], "warnings": ["Material must have a Principled BSDF; keeping standard glTF."]}
    color = bsdf.inputs["Base Color"]
    # Ordinary flat colors and direct images are already handled by glTF.
    if not color.is_linked or color.links[0].from_node.type == "TEX_IMAGE":
        return None
    try:
        if bsdf.inputs["Alpha"].is_linked or bsdf.inputs["Alpha"].default_value < 1:
            raise Unsupported("Transparent base-color graphs are not transferred yet")
        graph = ColorGraph()
        data = graph.finish(color)
        if sum(len(i["data"]) for i in graph.images) > 96 * 1024 * 1024 or len(graph.images) > 32:
            raise Unsupported("Embedded images exceed the Bridge limit")
        return {"version": 1, "graph": data, "images": graph.images, "warnings": [], "bakeSize": graph.size}
    except Unsupported as error:
        return {"version": 1, "images": [], "warnings": [str(error) + "; keeping standard glTF."]}


def export_bridge(filepath, smart=True, selected=False):
    """Temporary custom properties become glTF material.extras. Never modify the source graph."""
    previous = []
    warnings = []
    try:
        for material in bpy.data.materials:
            if material.library or not material.users:
                continue
            payload = material_payload(material) if smart else None
            if KEY not in material and payload is None:
                continue
            previous.append((material, KEY in material, material.get(KEY)))
            if KEY in material:
                del material[KEY]
            if payload is not None:
                material[KEY] = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
                warnings.extend(f"{material.name}: {w}" for w in payload["warnings"])
        result = bpy.ops.export_scene.gltf(filepath=filepath, export_format="GLB",
                                           export_extras=True, use_selection=selected)
        if "FINISHED" not in result:
            raise RuntimeError("glTF export did not complete")
        return warnings
    finally:
        for material, existed, value in previous:
            if KEY in material:
                del material[KEY]
            if existed:
                material[KEY] = value


class EXPORT_OT_cocoaworlds(bpy.types.Operator, ExportHelper):
    bl_idname = "export_scene.cocoaworlds"
    bl_label = "Export CocoaWorlds"
    filename_ext = ".glb"
    filter_glob: StringProperty(default="*.glb", options={"HIDDEN"})
    mode: EnumProperty(
        name="Materials",
        items=[("SMART", "Smart Materials", "Editable supported color graphs, plus standard glTF"),
               ("STANDARD", "Standard glTF", "Export without CocoaWorlds graph metadata")],
        default="SMART",
    )
    selected: BoolProperty(name="Selected Objects Only", default=False)

    def execute(self, context):
        try:
            warnings = export_bridge(self.filepath, self.mode == "SMART", self.selected)
            for warning in warnings:
                self.report({"WARNING"}, warning)
            return {"FINISHED"}
        except Exception as error:
            self.report({"ERROR"}, str(error))
            return {"CANCELLED"}


def menu(self, context):
    self.layout.operator(EXPORT_OT_cocoaworlds.bl_idname, text="CocoaWorlds (.glb)")


def register():
    bpy.utils.register_class(EXPORT_OT_cocoaworlds)
    bpy.types.TOPBAR_MT_file_export.append(menu)


def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(menu)
    bpy.utils.unregister_class(EXPORT_OT_cocoaworlds)


if __name__ == "__main__":
    register()
