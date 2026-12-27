"""Build synthetic data with tools independent from the browser spreadsheet library."""
import sys
import csv
import io
from pathlib import Path
import openpyxl
from openpyxl import Workbook
import xlwt
from reportlab.pdfgen import canvas

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)


def matrix(sheet, start, heading, data, transpose=False):
    nr, nc = len(data), len(data[0])
    sheet.cell(start, 1, heading)
    if transpose:
        for y in range(nr):
            sheet.cell(start + 1, y + 2, chr(65 + y))
        for x in range(nc):
            sheet.cell(start + 2 + x, 1, x + 1)
            for y in range(nr):
                sheet.cell(start + 2 + x, y + 2, data[y][x])
    else:
        for x in range(nc):
            sheet.cell(start + 1, x + 2, x + 1)
        for y in range(nr):
            sheet.cell(start + 2 + y, 1, chr(65 + y))
            for x in range(nc):
                sheet.cell(start + 2 + y, x + 2, data[y][x])


br = Workbook()
raw = br.active
raw.title = '主读数'
bd = [[None for _ in range(12)] for _ in range(8)]
xs = [0, 125, 250, 500, 750, 1000, 1500, 2000]
for row, x in enumerate(xs):
    for j in range(2):
        bd[row][j] = .05 + (.01 + .0008*x if x else 0) + (2*j-1)*.002
for i, x in enumerate([500, 750, 1000, 2500]):
    for j in range(2):
        bd[i][2+j] = .06 + .0008*x + (2*j-1)*.002
matrix(raw, 2, 'BCA sample OD 562 nm', bd)
raw['M11'] = 'OVER'
map1 = br.create_sheet('实际布板')
map1.append(['孔位','角色','名称','浓度','稀释倍数'])
for row, x in enumerate(xs):
    for j in range(2):
        map1.append([chr(row+65)+str(j+1),'标准品' if x else '零标准','STD '+str(x) if x else 'zero',x,1])
for i in range(4):
    for j in range(2):
        map1.append([chr(65+i)+str(3+j),'样本','S0'+str(i+1),None,5])
map1.append(['H12','仅记录','超量程'])
br.save(out/'BCA-原始矩阵及布板.xlsx')

xl = xlwt.Workbook()
w = xl.add_sheet('旧版导出')
w.write(0,0,'Absorbance 562 nm')
for r in range(8):
    w.write(r+2,0,chr(65+r))
    for c in range(12):
        if not r:
            w.write(1,c+1,c+1)
        if bd[r][c] is not None:
            w.write(r+2,c+1,bd[r][c])
w.write(9,12,0.12)
xl.save(str(out/'BCA-旧版.xls'))

el = Workbook()
r = el.active
r.title = 'Readings'
es = [640,320,160,80,40,20,10,0]
ref = [[.032+(i+j)%3*.002 for j in range(12)] for i in range(8)]
sig = [[None for _ in range(12)] for _ in range(8)]
layout = [['' for _ in range(12)] for _ in range(8)]
for i, x in enumerate(es):
    for j in range(2):
        sig[i][j] = .05+ref[i][j]+2.4*x*x/(6400+x*x)+(j*2-1)*.001
        layout[i][j] = 'STD:'+str(x) if x else '零标准'
    for j in [2,6]:
        c = (i+1)*40
        sig[i][j] = .05+ref[i][j]+2.4*c*c/(6400+c*c)+(.002 if j==2 else -.002)
        layout[i][j] = 'P%02d' % (i+1)
# Provide actual boundaries even where several cells are blank.
sig[-1][-1] = 0
layout[-1][-1] = '未使用'
matrix(r, 1, 'OD 450 nm', sig)
matrix(r, 14, 'Reference 570 nm', ref, True)
matrix(r, 30, 'Blank Corrected', [[0.9]*12]*8)
m = el.create_sheet('Layout')
matrix(m, 1, '实际记录', layout)
el.save(out/'ELISA-双波长与转置.xlsx')
with (out/'ELISA-map.csv').open('w',encoding='utf-8-sig',newline='') as f:
    wr=csv.writer(f)
    wr.writerow(['']+list(range(1,13)))
    for i, row in enumerate(layout):
        wr.writerow([chr(65+i)]+row)
with (out/'CCK8-长表.csv').open('w',encoding='utf-8-sig',newline='') as f:
    wr=csv.writer(f)
    wr.writerow(['板号','孔位','读数','角色','名称','浓度','分组','背景名称','参考组','独立实验','时间'])
    for run in range(1,4):
        for time in [24,48]:
            plate = f'Run{run}-T{time}'
            wr.writerow([plate,'A1',.05,'空白','背景','','','','','R'+str(run),time])
            for i in range(3):
                wr.writerow([plate,chr(66+i)+'1',.85+.01*(i-1),'对照','溶剂','','X','背景','','R'+str(run),time])
                for j in range(8):
                    x = 2**(j-3)
                    c = [2,1.8,2.2][run-1] * (2 if time==24 else 1)
                    y = 20+80/(1+(x/c)**2)
                    wr.writerow([plate,chr(66+i)+str(j+2),.05+.008*y+.002*(i-1),'样本','X-'+str(x),x,'X','背景','溶剂','R'+str(run),time])
with (out/'dual-GB18030.csv').open('w',encoding='gb18030',newline='') as f:
    csv.writer(f).writerows([['孔位','主读数','参考读数','角色','名称'],['A1',10,2,'空白','背景'],['A2',40,12,'样本','样本甲'],['A3',70,32,'样本','样本甲'],['A4',50,2,'样本','样本乙']])
with (out/'times.tsv').open('w',encoding='utf-16',newline='') as f:
    wr=csv.writer(f,delimiter='\t')
    wr.writerow(['Time','Well','Role','Name','RFU'])
    for t in (0,2,5):
        wr.writerow([t,'A1','blank','ref',.1])
        wr.writerow([t,'A2','sample','曲线 1',1.1+2*t])
bad = Workbook()
sheet = bad.active
sheet.title = '公式表'
matrix(sheet,1,'CALCULATED',[[1,2,'=A1+1'],['OVER',0,None]])
bad.save(out/'formula.xlsx')
wide = Workbook()
matrix(wide.active,1,'384 plate',[[i*24+j for j in range(24)] for i in range(16)])
wide.save(out/'384.xlsx')

doc=canvas.Canvas(str(out/'synthetic-kit.pdf'),pagesize=(612,792))
doc.drawString(35,760,'Mock kit. Typical data: for illustration only. Absorbance at 450 nm.')
doc.showPage()
doc.drawString(35,760,'Analysis: use a four-parameter (4PL) logistic curve. Weighting: 1/Y2.')
doc.drawString(35,730,'Subtract the zero standard. Report in pg/mL.')
doc.showPage()
doc.save()
doc=canvas.Canvas(str(out/'no-text.pdf'))
doc.rect(10,10,100,100)
doc.showPage()
doc.save()
print('Synthetic files ready',len(list(out.iterdir())))
