# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.5.5", "usd-core==26.11", "xatlas==0.0.11"]
# ///
"""Build the two miniature editions from the public pavilion. No clinic inputs."""

import json
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
import xatlas
from pxr import Sdf, Usd, UsdGeom, UsdShade, UsdValidation, Vt

work = Path("tmp/maquette/ar").resolve()
scripts = Path(__file__).parent.resolve()
dest = Path(sys.argv[1] if len(sys.argv) > 1 else "public/maquette").resolve()
work.mkdir(parents=True, exist_ok=True)
dest.mkdir(parents=True, exist_ok=True)
subprocess.run(["node", scripts / "mesh.mjs", work], check=True)

# The web shader works in architectural metres. Base centre rests on y=0.
xyz = np.fromfile(work / "xyz.bin", "<f4").reshape(-1, 3)
attrs = np.fromfile(work / "colour.bin", "<f4").reshape(-1, 10)
faces = np.fromfile(work / "faces.bin", "<u4").reshape(-1, 3)
normals = attrs[:, :3].copy()
normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1)[:, None])
tags = attrs[:, 9].astype("int32")
assert np.all(tags[faces] == tags[faces[:, 0], None])
cross = np.cross(
    xyz[faces[:, 1]] - xyz[faces[:, 0]], xyz[faces[:, 2]] - xyz[faces[:, 0]]
)
good = np.linalg.norm(cross, axis=1) > 1e-10
# Petals and leaves in the renderer are double-sided, with shared smooth normals.
invert = np.sum(cross * normals[faces].sum(axis=1), axis=1) < 0
faces[invert] = faces[invert][:, [0, 2, 1]]
faces = faces[good]
surface = tags[faces[:, 0]]
offset = (xyz.min(axis=0) + xyz.max(axis=0)) / 2
offset[1] = xyz[:, 1].min()
model = (xyz - offset) * (0.36 / np.ptp(xyz[:, 0]))
assert np.allclose(np.linalg.norm(normals[faces], axis=-1), 1.0, atol=1e-4)


def compact(table):
    indices, local = np.unique(table.ravel(), return_inverse=True)
    return indices, np.ascontiguousarray(local.reshape(-1, 3), dtype="<u4")


def unwrap(table, resolution):
    refs, local = compact(table)
    atlas = xatlas.Atlas()
    atlas.add_mesh(xyz[refs], local, normals[refs])
    packing = xatlas.PackOptions()
    packing.padding = 3
    packing.max_chart_size = 600
    packing.resolution = resolution
    atlas.generate(pack_options=packing)
    mapping, indices, uv = atlas[0]
    assert atlas.atlas_count == 1
    assert np.array_equal(refs[mapping[indices]], table)
    print("UV", atlas.chart_count, "charts", atlas.width, atlas.height, "px")
    return refs[mapping], indices, uv


def lightmap(name, table, target):
    refs, indices, uv = unwrap(table, target)
    data = np.column_stack((uv, xyz[refs], attrs[refs, :]))
    data.astype("<f4").tofile(work / "light.bin")
    indices.astype("<u4").tofile(work / "index.bin")
    subprocess.run(["node", scripts / "lights.mjs", work, name], check=True)
    return refs, indices, uv


def coast(table):
    subprocess.run(["node", scripts / "lights.mjs", work, "sea"], check=True)
    refs, indices = compact(table)
    x, y, z = xyz[refs].T
    az = x - z + 0.095
    h = y + 0.072 * (np.abs(x + 1.0) + np.abs(z + 1.0)) - 1.865
    uv = np.column_stack(((az + 6.0) / 16.0, (2.1 - h) / 3.2))
    assert np.all((uv >= 0) & (uv <= 1))
    return refs, indices, uv


def flat(table):
    return (*compact(table), None)


def pieces():
    # Keep the millimetre details away from the much larger slabs and walls.
    table = lambda *ids: faces[np.isin(surface, ids)]
    parts = {
        "Architecture": lightmap("shell", table(6, 11, 14, 15), 1720),
        "Mobilier": lightmap("props", table(0, 1, 7, 13), 1400),
        "Luminaires": lightmap("lamps", table(3, 4, 10, 12), 1000),
        "Mediterranee": coast(table(9)),
        "Acier": flat(table(2)),
        "Laiton": flat(table(5)),
        "Verre": flat(table(8)),
        "Ambre": flat(table(18)),
    }
    assert sum(len(t) for _, t, _ in parts.values()) == len(faces) < 100000
    return parts


def finishes(edition):
    # name -> texture, linear sRGB tint, roughness, metallic, opacity, glow.
    day = edition == "jour"
    white = (1.0, 1.0, 1.0)
    return {
        "Architecture": ("shell", white, 0.74, 0.0, 1.0, 0.0),
        "Mobilier": ("props", white, 0.63, 0.0, 1.0, 0.0),
        "Luminaires": ("lamps", white, 0.38, 0.0, 1.0, 0.5 if day else 0.94),
        "Mediterranee": ("sea", white, 1.0, 0.0, 1.0, 0.45 if day else 0.77),
        "Acier": (
            None,
            (0.67, 0.76, 0.93) if day else (0.29, 0.39, 0.61),
            0.19,
            0.82,
            1.0,
            0.0,
        ),
        "Laiton": (
            None,
            (0.99, 0.56, 0.19) if day else (0.84, 0.38, 0.1),
            0.28,
            0.76,
            1.0,
            0.0,
        ),
        "Verre": (None, (0.36, 0.76, 0.99), 0.095, 0.08, 0.20, 0.0),
        "Ambre": (None, (1.0, 0.235, 0.017), 0.23, 0.21, 0.71, 0.0),
    }


def write_glb(parts, edition):
    # One binary glTF, with no external references, custom extensions or vertex colours.
    buf = bytearray()
    doc = {
        k: []
        for k in (
            "nodes",
            "meshes",
            "materials",
            "bufferViews",
            "accessors",
            "images",
            "textures",
        )
    }
    doc.update(
        asset={"version": "2.0", "generator": "Super Orto"},
        scene=0,
        scenes=[{"name": "Cabinet Azur", "nodes": list(range(len(parts)))}],
    )

    def buffer_view(data, target=None):
        view = {"buffer": 0, "byteLength": len(data), "byteOffset": len(buf)}
        if target:
            view["target"] = target
        doc["bufferViews"].append(view)
        buf.extend(data)
        buf.extend(b"\0" * (-len(buf) % 4))
        return len(doc["bufferViews"]) - 1

    def attribute(values, indexed=False, bounds=False):
        dtype = ("<u2" if values.max() < 65535 else "<u4") if indexed else "<f4"
        view = buffer_view(values.astype(dtype).tobytes(), 34963 if indexed else 34962)
        attr = {
            "bufferView": view,
            "componentType": {"<u2": 5123, "<u4": 5125, "<f4": 5126}[dtype],
            "count": values.size if indexed else len(values),
            "type": "SCALAR" if indexed else f"VEC{values.shape[1]}",
        }
        if bounds:
            attr.update(
                min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist()
            )
        doc["accessors"].append(attr)
        return len(doc["accessors"]) - 1

    for i, (name, (refs, triangles, uv)) in enumerate(parts.items()):
        image, rgb, rough, metal, alpha, emission = finishes(edition)[name]
        fields = {
            "POSITION": attribute(model[refs], bounds=True),
            "NORMAL": attribute(normals[refs]),
        }
        base = {
            "baseColorFactor": [*rgb, alpha],
            "roughnessFactor": rough,
            "metallicFactor": metal,
        }
        mat = {"name": name, "pbrMetallicRoughness": base, "doubleSided": alpha == 1.0}
        if alpha < 1:
            mat["alphaMode"] = "BLEND"
        if image:
            fields["TEXCOORD_0"] = attribute(uv)
            texture = {"index": len(doc["textures"])}
            view = buffer_view((work / f"{edition}-{image}.jpg").read_bytes())
            doc["textures"].append({"source": len(doc["images"])})
            doc["images"].append(
                {"name": image, "bufferView": view, "mimeType": "image/jpeg"}
            )
            base["baseColorTexture"] = texture
            if emission:
                mat.update(emissiveFactor=[emission] * 3, emissiveTexture=texture)
        doc["materials"].append(mat)
        primitive = {
            "attributes": fields,
            "indices": attribute(triangles, indexed=True),
            "material": i,
        }
        doc["meshes"].append({"name": name, "primitives": [primitive]})
        doc["nodes"].append({"name": name, "mesh": i})

    doc["buffers"] = [{"byteLength": len(buf)}]
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    total = 28 + len(header) + len(buf)
    assert total < 10_000_000
    glb = dest / f"azur-{edition}.glb"
    with glb.open("wb") as fd:
        fd.write(struct.pack("<4sIII4s", b"glTF", 2, total, len(header), b"JSON"))
        fd.write(header)
        fd.write(struct.pack("<I4s", len(buf), b"BIN\0"))
        fd.write(buf)
    print(glb.name, glb.stat().st_size)


def write_usdz(parts, edition):
    # A single binary USD layer with relative texture assets, no live URLs.
    filename = work / f"azur-{edition}.usdc"
    result = dest / f"azur-{edition}.usdz"
    stage = Usd.Stage.CreateNew(str(filename))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 0.01)
    root = UsdGeom.Xform.Define(stage, "/Azur")
    stage.SetDefaultPrim(root.GetPrim())
    UsdGeom.Scope.Define(stage, "/Azur/Matieres")
    value = Sdf.ValueTypeNames

    def sampler(path, image, source, suffix, strength):
        texture = UsdShade.Shader.Define(stage, path + "/" + suffix)
        texture.CreateIdAttr("UsdUVTexture")
        texture.CreateInput("file", value.Asset).Set(
            Sdf.AssetPath(f"{edition}-{image}.jpg")
        )
        texture.CreateInput("st", value.Float2).ConnectToSource(source)
        texture.CreateInput("sourceColorSpace", value.Token).Set("sRGB")
        if strength != 1.0:
            texture.CreateInput("scale", value.Float4).Set(
                (strength, strength, strength, 1.0)
            )
        return texture.CreateOutput("rgb", value.Float3)

    for name, (refs, triangles, uv) in parts.items():
        image, rgb, rough, metal, alpha, emission = finishes(edition)[name]
        shape = UsdGeom.Mesh.Define(stage, "/Azur/" + name)
        points = Vt.Vec3fArray.FromNumpy(model[refs] * 100.0)
        shape.CreatePointsAttr(points)
        shape.CreateExtentAttr(UsdGeom.PointBased.ComputeExtent(points))
        shape.CreateFaceVertexCountsAttr(
            Vt.IntArray.FromNumpy(np.full(len(triangles), 3, dtype="int32"))
        )
        shape.CreateFaceVertexIndicesAttr(
            Vt.IntArray.FromNumpy(triangles.ravel().astype("int32"))
        )
        shape.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(normals[refs]))
        shape.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        shape.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        shape.CreateDoubleSidedAttr(alpha == 1.0)
        path = "/Azur/Matieres/" + name
        mat = UsdShade.Material.Define(stage, path)
        shader = UsdShade.Shader.Define(stage, path + "/PBR")
        shader.CreateIdAttr("UsdPreviewSurface")
        shader.CreateInput("roughness", value.Float).Set(rough)
        shader.CreateInput("metallic", value.Float).Set(metal)
        if alpha < 1:
            shader.CreateInput("opacity", value.Float).Set(alpha)
        output = shader.CreateOutput("surface", value.Token)
        mat.CreateSurfaceOutput().ConnectToSource(output)
        diffuse = shader.CreateInput("diffuseColor", value.Color3f)
        if image:
            st = np.ascontiguousarray(uv, dtype="<f4").copy()
            st[:, 1] = 1 - st[:, 1]
            coords = UsdGeom.PrimvarsAPI(shape).CreatePrimvar(
                "st", value.TexCoord2fArray, UsdGeom.Tokens.vertex
            )
            coords.Set(Vt.Vec2fArray.FromNumpy(st))
            reader = UsdShade.Shader.Define(stage, path + "/UV")
            reader.CreateIdAttr("UsdPrimvarReader_float2")
            reader.CreateInput("varname", value.String).Set("st")
            source = reader.CreateOutput("result", value.Float2)

            diffuse.ConnectToSource(sampler(path, image, source, "Couleur", 1.0))
            if emission:
                shader.CreateInput("emissiveColor", value.Color3f).ConnectToSource(
                    sampler(path, image, source, "Lumiere", emission)
                )
        else:
            diffuse.Set(rgb)
        UsdShade.MaterialBindingAPI.Apply(shape.GetPrim()).Bind(mat)
    stage.GetRootLayer().Save()
    result.unlink(missing_ok=True)
    # Keep authored asset paths unchanged. OpenUSD aligns every file at 64 bytes.
    archive = Sdf.ZipFileWriter.CreateNew(str(result))
    archive.AddFile(str(filename), filename.name)
    for image, *_ in finishes(edition).values():
        if image:
            asset = work / f"{edition}-{image}.jpg"
            archive.AddFile(str(asset), asset.name)
    if not archive.Save():
        raise ValueError("Échec du conditionnement USDZ")
    validated = Usd.Stage.Open(str(result))
    registry = UsdValidation.ValidationRegistry()
    context = UsdValidation.ValidationContext(registry.GetOrLoadAllValidators())
    failures = context.Validate(validated)
    if failures:
        for msg in failures[:6]:
            print(msg.GetMessage())
        raise ValueError(f"{len(failures)} erreurs USDZ")
    print(result.name, result.stat().st_size)


if __name__ == "__main__":
    parts = pieces()
    for edition in ("jour", "soir"):
        write_glb(parts, edition)
        write_usdz(parts, edition)
