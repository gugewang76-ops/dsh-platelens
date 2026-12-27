"""Independent double-precision fit checks. Use only synthetic, dimensionless data."""
import pathlib, subprocess, json
import numpy as np
import scipy
from scipy.optimize import least_squares
from scipy.stats import t
root = pathlib.Path(__file__).absolute().parents[1]
rng=np.random.default_rng(298731)
cases=[]
refs=[]
for g in (1., .67, 1.46):
    for s in (-1,1):
        for weight in ('equal','1/y2'):
            for trial in range(10):
                x=np.geomspace(.08, 700, 14)
                low,high,c,h=(rng.uniform(.1,.3),rng.uniform(1.8,2.7),rng.uniform(3,12),rng.uniform(.75,1.9))
                y=low+(high-low)/(1+(c/x)**(s*h))**g + rng.normal(0,.002,x.size)
                w=1 if weight=='equal' else 1/y
                def pred(p):
                    return p[0]+(p[1]-p[0])/(1+(p[2]/x)**(s*p[3]))**(1 if len(p)==4 else p[4])
                p0=[low,high,c,h]+([] if g==1 else [g])
                res=least_squares(lambda p:(pred(p)-y)*w,p0,bounds=(0,np.inf),ftol=1.e-13,xtol=1.e-13,gtol=1.e-13)
                cases.append(dict(data=[dict(x=a,y=b) for a,b in zip(x,y)],method='four' if g==1 else 'five',weight=weight))
                refs.append(pred(res.x))
node="""import {fitCurve,geometric} from './src/math.js'
import {readFileSync} from 'node:fs'
const input=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify({fit:input.map(q=>fitCurve(q.data,q.method,q).data.map(p=>p.pred)),geo:geometric([2,1.8,2.2])}))"""
result=json.loads(subprocess.run(['node','--input-type=module','-e',node],input=json.dumps(cases),text=True,check=True,capture_output=True,cwd=root).stdout)
delta=np.abs(np.array(refs)-np.array(result["fit"]))
logs=np.log([2,1.8,2.2])
ci=np.exp(t.interval(.95,2,loc=logs.mean(),scale=logs.std(ddof=1)/np.sqrt(3)))
dci=np.abs(np.array([result['geo']['lo'],result['geo']['hi']])-ci)
print(json.dumps({'scipy':scipy.__version__,'curves':len(refs),'points':int(delta.size),'max_abs_diff':float(delta.max()),'CI_max_abs_diff':float(dci.max())},indent=2))
assert delta.max()<1e-6 and dci.max()<1e-6
