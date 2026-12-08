"""把已修订CSV逐单元格同步到现有工作簿，保留工作表和样式。"""

import csv
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.cell.cell import MergedCell


def main():
    folder = Path(__file__).resolve().parents[2] / "参数补全"
    target = folder / "参数补全数据.xlsx"
    workbook = load_workbook(target)
    for index, name in [(0, "参数总表.csv"), (1, "七节点参数.csv"), (3, "最新需求状态.csv")]:
        sheet = workbook.worksheets[index]
        with (folder / name).open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.reader(stream))
        if sheet.max_row > len(rows) or sheet.max_column > len(rows[0]):
            raise ValueError("现有表格超过CSV范围，请人工核对，不删除旧单元格")
        for row_index, row in enumerate(rows, 1):
            for column_index, value in enumerate(row, 1):
                cell = sheet.cell(row_index, column_index)
                if isinstance(cell, MergedCell):
                    raise ValueError("目标单元格属于合并区域，请先核对表格结构")
                cell.value = value
        sheet.auto_filter.ref = sheet.dimensions
    workbook.save(target)
    print("已同步参数、节点及需求工作表，保留ROS统计工作表")


if __name__ == "__main__":
    main()
