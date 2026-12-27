"""Read the actual UI downloads with independent formulae and a different XLSX parser."""
import csv
import json
import math
import pathlib
import subprocess
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile

import openpyxl

directory = pathlib.Path(sys.argv[1])
modes = "bca elisa cck bradford mtt dual rfu rlu od time dpph ldh".split()
checks, count, wells = 0, 0, 0


def near(value, expected, tol=2e-5):
    global checks
    assert isinstance(value, (int, float)), (value, expected)
    assert math.isclose(value, expected, rel_tol=tol, abs_tol=tol), (value, expected)
    checks += 1


def table(sheet):
    items = list(sheet.values)
    return [dict(zip(items[0], row)) for row in items[1:]]


def number_in_plate(plate_id):
    return (int(plate_id[1:]) - 1) // 2


for mode in modes:
    file = directory / (mode + ".xlsx")
    doc = json.loads(file.with_suffix(".json").read_text())
    assert doc["mode"] == mode and doc["demo"] and doc["confirmed"]
    with ZipFile(file) as book:
        assert book.testzip() is None
        for filename in book.namelist():
            if filename.endswith((".xml", ".rels")):
                body = book.read(filename)
                ET.fromstring(body)
                assert b'TargetMode="External"' not in body
    wb = openpyxl.load_workbook(file)
    assert sum(len(s._images) for s in wb) == 2
    assert not wb._external_links
    assert not any(c.data_type == "f" for s in wb for line in s for c in line)
    assert wb["样本结果"].freeze_panes and wb["逐孔读数"].auto_filter.ref
    samples = table(wb["样本结果"])
    raw = table(wb["逐孔读数"])
    mapped = table(wb["布板"])
    controls = table(wb["拟合参数"]) if "拟合参数" in wb else []
    count += len(samples)
    wells += len(raw)
    with file.with_suffix(".csv").open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(samples)
    assert len(raw) == len(mapped) == sum(len(p["wells"]) for p in doc["plates"])
    original = {(p["id"], w["well"]): w for p in doc["plates"] for w in p["wells"]}
    for item, pos in zip(raw, mapped):
        key = (item["板号"], item["孔位"])
        w = original[key]
        assert (pos["板号"], pos["孔位"]) == key
        assert pos["角色"] == w["role"]
        assert item["主读数"] == w["raw"]
        assert item["参考读数"] == w["aux"]
        assert item["主单元格"] == (w["src"] or None)
        assert item["参考单元格"] == (w["auxSrc"] or None)
    for r, c in zip(samples, rows):
        assert r["名称"] == c["名称"]
        assert r["板号"] == c["板号"]
        assert "模拟数据" in r["项目状态"]
        v = r["输出值"]
        if v is not None:
            near(v, float(c["输出值"]), 1e-10)
        else:
            assert not c["输出值"]
        name = r["名称"]
        if mode in ("bca", "bradford"):
            if name == "S24":
                assert r["界限方向"] == ">" and v is None
                near(r["界限值"], 20)
                continue
            y = r["校正均值"]
            if mode == "bca":
                concentration = (y - .010) / .0008
                if name == "S11":
                    near(r["CV (%)"], 100 * math.sqrt(.02) / .4)
            else:
                concentration = (.001 - math.sqrt(.001**2 - 4 * .00000021 * (y - .008))) / (2 * .00000021)
            near(v, concentration * r["稀释倍数"] / 1000)
            assert r["结果单位"] == "mg/mL"
            if name == "S01":
                near(v, 2.5)
        elif mode == "elisa":
            y = r["校正均值"]
            actual = 80 * math.sqrt(y / (2.4 - y))
            if actual < 20 or actual > 320:
                assert v is None
                assert r["界限方向"] == ("<" if actual < 20 else ">")
                near(r["界限值"], (20 if actual < 20 else 320) * r["稀释倍数"])
            else:
                near(v, actual * r["稀释倍数"])
            if name == "S01":
                near(v, 400)
        elif mode in ("cck", "mtt"):
            x = r["输入浓度"]
            bottom = {"X": 20, "Y": 60}[r["处理系列"]]
            mid = [2., 1.8, 2.2][number_in_plate(r["板号"])] * (2 if r["时间"] == 24 else 1)
            value = bottom + (100 - bottom) / (1 + (x / mid) ** 2)
            near(v, value)
            near(r["抑制率 (%)"], 100 - value)
            near(r["相对倍数"], value / 100)
        elif mode in ("rfu", "rlu", "dual", "od", "time"):
            idx = int(name.split()[1])
            if mode == "dual":
                if idx == 4:
                    assert v is None and "内参" in r["状态"]
                    continue
                expected = 2 + idx / 4
            elif mode == "time":
                expected = 1 + (idx + 1) * 2 * r["时间"]
            else:
                expected = 50 + idx * 28
                if mode == "od":
                    expected -= 2.05 + idx * .4
            near(v, expected)
        elif mode == "dpph":
            x = r["输入浓度"]
            near(v, x * .9 + 5 if r["处理系列"] == "系列 A" else x * .4 + 2)
            near(v, r["清除率 (%)"])
        elif mode == "ldh":
            target = [2, 5, 16, 35, 50, 85, 98][int(name[1:]) - 1]
            near(v, target * (.75 if name.startswith("B") else 1))
            near(v, r["相对释放率 (%)"])
    if mode in ("cck", "mtt"):
        stamps = {p["id"]: p["time"] for p in doc["plates"]}
        assert len(controls) == 12
        for r in controls:
            mid = [2., 1.8, 2.2][number_in_plate(r["板号"])] * (2 if stamps[r["板号"]] == 24 else 1)
            near(r["相对 IC₅₀"], mid)
            if r["系列"] == "X":
                near(r["对照 50% 交点"], mid * math.sqrt(5 / 3))
            else:
                assert r["对照 50% 交点"] is None
        for r in table(wb["IC50 汇总"]):
            center = (2 * 1.8 * 2.2) ** (1 / 3) * (2 if r["时间"] == 24 else 1)
            near(r["相对 IC₅₀ 几何均值"], center)
            if r["系列"] == "X":
                near(r["对照 50% 几何均值"], center * math.sqrt(5 / 3))
            else:
                assert r["对照 50% 几何均值"] is None
    elif mode == "time":
        for r in table(wb["时间序列"]):
            slope = 2 * (int(r["名称"].split()[1]) + 1)
            near(r["斜率"], slope)
            near(r["梯形面积"], 8 + 32 * slope)
    elif mode == "dpph":
        near(controls[0]["50% 清除浓度"], 50)
        assert controls[1]["50% 清除浓度"] is None
    ET.parse(file.with_suffix(".svg"))
    report = file.with_suffix(".pdf")
    assert report.read_bytes().startswith(b"%PDF-")
    words = subprocess.check_output(["pdftotext", str(report), "-"]).decode()
    assert "PlateLens" in words and "模拟数据" in words.replace(" ", "")
    assert "NaN" not in words and "Infinity" not in words
    print("PASS", mode, len(samples), "groups,", len(raw), "wells")
    wb.close()

print("PASS", count, "rows,", wells, "wells,", checks, "numeric comparisons")
