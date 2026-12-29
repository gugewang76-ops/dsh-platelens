"""Verify the three synthetic exports from PL_TEST_FILES=1 independently."""

import sys
from math import isclose, isfinite, sqrt
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

from openpyxl import load_workbook


def check(value, expected):
    assert isfinite(value) and isclose(value, expected, rel_tol=1e-6, abs_tol=1e-8), (value, expected)


def records(sheet):
    values = sheet.values
    headings = next(values)
    return [dict(zip(headings, row)) for row in values]


def check_workbook(folder, mode):
    path = folder / ("recheck-" + mode + ".xlsx")
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        for part in archive.namelist():
            assert not part.startswith("xl/externalLinks/")
            if part.endswith(".rels"):
                links = ElementTree.fromstring(archive.read(part))
                assert all(node.get("TargetMode") != "External" for node in links)
    book = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = records(book["样本结果"])
        assert all("已核对" in str(row["项目状态"]) for row in rows)
        if mode == "bca":
            assert len(rows) == 4
            for row, x in zip(rows[:3], [500, 750, 1000]):
                check(row["板内反算"], x)
                check(row["输出值"], x * 5 / 1000)
            assert rows[-1]["输出值"] is None and rows[-1]["界限方向"] == ">"
        elif mode == "elisa":
            assert len(rows) == 8
            for i, row in enumerate(rows, start=1):
                assert row["名称"] == f"P{i:02d}"
                check(row["输出值"], 40 * i)
        elif mode == "cck":
            assert len(rows) == 48
            midpoint = {}
            for row in rows:
                run = row["独立实验"]
                time = int(row["时间"])
                c = {"R1": 2, "R2": 1.8, "R3": 2.2}[run] * {24: 2, 48: 1}[time]
                midpoint[row["板号"]] = c
                viability = 20 + 80 / (1 + (row["输入浓度"] / c) ** 2)
                check(row["活力 (%)"], viability)
                check(row["抑制率 (%)"], 100 - viability)
            curves = records(book["拟合参数"])
            assert len(midpoint) == len(curves) == 6
            assert len(records(book["IC50 汇总"])) == 2
            for curve in curves:
                c = midpoint[curve["板号"]]
                check(curve["相对 IC₅₀"], c)
                check(curve["对照 50% 交点"], sqrt(5 / 3) * c)
        print("PASS", mode, len(rows), "results, independently verified, no external relationships")
    finally:
        book.close()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("This verification requires Python assertions")
    for name in ("bca", "elisa", "cck"):
        check_workbook(Path(sys.argv[1]), name)
