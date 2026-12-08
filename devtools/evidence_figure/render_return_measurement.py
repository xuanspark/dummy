"""生成原始读数节选D与30次重复返回偏差散点图A。"""

import csv
from decimal import Decimal
import hashlib
import io
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.lines import Line2D


ROOT = Path(__file__).resolve().parents[2]
BASE = Path("测试结果/论文实机补测-20261206/追加专项补测/S1追加记录-20261206/更正版-120958")
OUTPUT = ROOT / BASE / "图示"
SOURCES = []


def read(name):
    path = ROOT / BASE / name
    raw = path.read_bytes()
    SOURCES.append({"file": (BASE / name).as_posix(), "sha256": hashlib.sha256(raw).hexdigest()})
    return raw.decode("utf-8-sig")


def save(figure, name):
    outputs = []
    for suffix in ("png", "svg", "pdf"):
        path = OUTPUT / f"{name}.{suffix}"
        figure.savefig(path, dpi=600, facecolor="white")
        outputs.append(path)
    plt.close(figure)
    return outputs


def main():
    text = read("测试结果2.md")
    csv_text = read("两批累计30条读数.csv")
    rows = list(csv.DictReader(io.StringIO(csv_text)))
    assert len(rows) == 30 and len(csv_text.splitlines()) == 31
    x = [int(row["累计序号"]) for row in rows]
    values = [Decimal(row["偏差（µm）"]) for row in rows]
    assert x == list(range(1, 31))
    mean = sum(values) / len(values)
    assert mean == Decimal("2.10")
    batches = list(dict.fromkeys(row["批次号"] for row in rows))
    assert len(batches) == 2
    assert [sum(row["批次号"] == batch for row in rows) for batch in batches] == [5, 25]

    lines = text.splitlines()
    header = [cell.strip() for cell in lines[35].strip("|").split("|")]
    original = [[cell.strip() for cell in line.strip("|").split("|")] for line in lines[37:47]]
    assert len(header) == 5 and [row[0] for row in original] == [f"N{number:02}" for number in range(1, 11)]
    for raw, record in zip(original, rows[5:15]):
        assert raw[0] == record["批内编号"]
        assert Decimal(raw[1].replace("−", "-")) == Decimal(record["偏差（µm）"])
        assert Decimal(raw[2].replace("−", "-")) == Decimal(record["偏差（mm）"])

    font_manager.fontManager.addfont("C:/Windows/Fonts/msyh.ttc")
    plt.rcParams.update({
        "font.family": "Microsoft YaHei", "font.size": 10.5,
        "axes.unicode_minus": True, "svg.fonttype": "path", "pdf.fonttype": 42,
        "axes.linewidth": 0.8, "xtick.direction": "out", "ytick.direction": "out",
    })
    OUTPUT.mkdir(parents=True, exist_ok=True)

    figure = plt.figure(figsize=(16 / 2.54, 9.0 / 2.54))
    axis = figure.add_axes((0.025, 0.205, 0.95, 0.77))
    axis.axis("off")
    table = axis.table(cellText=original, colLabels=header, cellLoc="center", colLoc="center",
                       colWidths=[0.16, 0.26, 0.20, 0.19, 0.19], bbox=[0, 0, 1, 1])
    table.auto_set_font_size(False)
    table.set_fontsize(10.5)
    for (row, column), cell in table.get_celld().items():
        cell.set_linewidth(0.6)
        cell.set_edgecolor("#9caab6")
        if row == 0:
            cell.set_facecolor("#eaf0f5")
            cell.get_text().set_weight("bold")
        else:
            cell.set_facecolor("white")
    figure.text(0.5, 0.13, "来源：测试结果2.md第36—47行；N01—N10按原顺序，符号与单位原样保留。",
                ha="center", va="center", fontsize=8.2, color="#4b5968")
    figure.text(0.5, 0.052, "重复返回测量原始读数节选", ha="center", va="center", fontsize=11.5)
    outputs = save(figure, "原始截图D-重复返回测量原始读数节选")

    figure, axis = plt.subplots(figsize=(16 / 2.54, 11.5 / 2.54))
    figure.subplots_adjust(left=0.14, right=0.975, top=0.80, bottom=0.225)
    colors = ("#17629b", "#b75b00")
    markers = ("o", "^")
    handles = []
    plotted = []
    for batch, color, marker in zip(batches, colors, markers):
        selected = [(index, row, value) for index, row, value in zip(x, rows, values) if row["批次号"] == batch]
        positions = [entry[0] for entry in selected]
        readings = [float(entry[2]) for entry in selected]
        label = f'{selected[0][1]["测量日期"]}批次（{len(selected)}次）'
        handle = axis.scatter(positions, readings, marker=marker, s=43, facecolors="none" if marker == "o" else color,
                              edgecolors=color, linewidths=1.25, label=label, zorder=3)
        assert len(handle.get_offsets()) == len(selected)
        handles.append(handle)
        plotted.extend({"index": entry[0], "batch": batch, "reading_um": str(entry[2])} for entry in selected)
    assert [row["index"] for row in plotted] == x
    zero = axis.axhline(0, color="#343b43", linewidth=1, linestyle=":", zorder=1, label="δ＝0参考线")
    average = axis.axhline(float(mean), color="#9f3030", linewidth=1.15, linestyle="--", zorder=2, label="均值＋2.10 μm")
    axis.set_xlim(0.3, 30.7)
    axis.set_ylim(-20, 30)
    axis.set_xticks(x)
    axis.set_yticks(list(range(-20, 31, 5)))
    axis.tick_params(axis="x", labelsize=7.4)
    axis.tick_params(axis="y", labelsize=9)
    axis.set_xlabel("累计试次编号", fontsize=11, labelpad=9)
    axis.set_ylabel("相对参考长度的偏差δ（μm）", fontsize=10.5, labelpad=8)
    axis.grid(axis="y", color="#dce2e7", linewidth=0.6, zorder=0)
    axis.spines[["top", "right"]].set_visible(False)
    figure.legend(handles=handles + [zero, average], loc="upper center", bbox_to_anchor=(0.55, 0.965),
                  ncol=2, frameon=False, fontsize=8.8, columnspacing=1.5, handletextpad=0.6)
    figure.text(0.5, 0.105, "原顺序：1—5为首批，6—30为追加批；全部30个样本均保留。",
                ha="center", va="center", fontsize=8.4, color="#4b5968")
    figure.text(0.5, 0.045, "指定方向重复返回偏差分布（30次）", ha="center", va="center", fontsize=11.5)
    outputs += save(figure, "统计图A-指定方向重复返回偏差分布")

    assert all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in SOURCES)
    manifest = {
        "sources": SOURCES, "source_unchanged": True,
        "figure_D": {"source_lines": [36, 47], "rows": original, "columns": header,
                     "caption": "重复返回测量原始读数节选", "placement": "测量方法段后", "size_cm": [16, 9.0]},
        "figure_A": {"source_lines": [2, 31], "points": plotted, "sample_count": len(values), "mean_um": str(mean),
                     "caption": "指定方向重复返回偏差分布（30次）", "placement": "统计结果段后", "size_cm": [16, 11.5],
                     "reference_lines_um": ["0", "2.10"], "batch_markers": ["空心圆", "实心三角"]},
        "png_dpi": 600,
        "outputs": [{"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in outputs],
    }
    (OUTPUT / "重复返回图件核验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"samples": len(values), "mean_um": str(mean), "batch_sizes": [5, 25], "original_excerpt_rows": len(original), "source_unchanged": True}))


if __name__ == "__main__":
    main()
