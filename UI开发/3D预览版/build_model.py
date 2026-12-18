"""从指定版本的装配体提取预览网格。运行时传入装配体和夹指 STL 路径。"""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np


def read_mesh(path, digest):
    data = Path(path).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('模型版本不同，需重新核对零件边界')
    return np.frombuffer(data, dtype='3f,(3,3)f,u2', offset=84)['f1'].astype(float)


arm = read_mesh(sys.argv[1], '9c72f4986100b74994ebbd0b84d2d7b5638b0255ad1b5ec27fdbae8a45a9fd1e')
fingers = read_mesh(sys.argv[2], 'fcb36060ba03f278194d133abe825855afddddb18814d579b2669124cf3815b9')
arm[:, :, 0] += 565


def rotate(points, origin, degrees):
    c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
    return (points - origin) @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]]) + origin


shoulder = np.array([0, 0, 110])
elbow = np.array([0, 141.02, 147.79])
parts = []
data = bytearray()


def pack(group, color, mesh):
    # 以 0.02 mm 量化，同一零件内共用顶点。
    points, indices = np.unique(np.rint(mesh.reshape(-1, 3) * 50).astype('<i2'),
                                axis=0, return_inverse=True)
    triangles = indices.reshape(-1, 3)
    triangles = triangles[(np.diff(np.sort(triangles), axis=1) != 0).all(axis=1)]
    assert len(points) < 65536
    parts.append([group, color, len(points), triangles.size])
    data.extend(points.tobytes())
    data.extend(triangles.astype('<u2').tobytes())


# 装配体按零件顺序导出。仅提取外观件，略去内部紧固件和齿轮。
for group, color, start, end in [
    (0, 0, 684492, 693326), (0, 1, 693326, 695390),
    (0, 2, 611917, 624635), (0, 1, 585476, 606422),
    (1, 2, 0, 6143), (1, 1, 674226, 676550),
    (2, 0, 133607, 147974), (2, 2, 211952, 227544),
    (2, 1, 77543, 133607), (2, 1, 148390, 154406),
    (2, 1, 175261, 179439), (2, 1, 200294, 204472),
    (2, 3, 204472, 211952),
    (3, 0, 384649, 394775), (3, 1, 293192, 305406),
    (3, 1, 373241, 377419), (3, 3, 381985, 384649),
    (4, 2, 533024, 539615), (4, 0, 539615, 545133),
    (4, 1, 545133, 545917), (4, 2, 552766, 559661),
    (4, 1, 469990, 482204), (4, 1, 439206, 449414),
    (4, 3, 467438, 469350), (4, 3, 412789, 415953),
    (5, 0, 568032, 571740), (5, 1, 573262, 585476),
]:
    mesh = arm[start:end]
    if group >= 3:
        mesh = rotate(mesh, elbow, 90)
    if group >= 2:
        mesh = rotate(mesh, shoulder, 75)
    pack(group, color, mesh)

# 装配体未包含线轨，使用简化过渡座连接夹指。
corners = np.array([[x, y, z] for x in [-14, 12.6] for y in [189, 197] for z in [165, 243]])
faces = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 4, 5, 1], [2, 6, 7, 3], [0, 2, 6, 4], [1, 3, 7, 5]]
triangles = np.array(faces)[:, [0, 1, 2, 0, 2, 3]]
pack(6, 3, corners[triangles])

# 从四个柔性夹指中取一个，镜像配对。安装偏移只用于展示。
finger = fingers[(fingers[:, :, 0].min(axis=1) > 531) & (fingers[:, :, 0].max(axis=1) < 562)]
assert len(finger) == 796
for side in [-1, 1]:
    group = 7 if side == 1 else 8
    slide = np.array([[x, y, 204 + side * z] for x in [-9, 7.6] for y in [196, 201] for z in [1, 30]])
    pack(group, 2, slide[triangles])
    mesh = finger.copy()
    mesh[:, :, 0] = finger[:, :, 2] - 5.45
    mesh[:, :, 1] = 196.5 + 243.08 - finger[:, :, 1]
    mesh[:, :, 2] = 204 + side * (561 - finger[:, :, 0])
    pack(group, 1, mesh)

packed = base64.b64encode(gzip.compress(data, mtime=0)).decode()
output = Path(__file__).parent / 'assets' / 'arm.js'
output.write_text('export default ' + json.dumps(dict(parts=parts, data=packed)) + ';\n', encoding='ascii')
print(len(parts), len(packed))
