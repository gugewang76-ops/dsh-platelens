import { build } from 'esbuild'
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
for (const folder of ['lib', 'build']) await mkdir(folder, { recursive: true })
const base = {
  platform: 'browser',
  bundle: true,
  loader: { '.svg': 'dataurl', '.css': 'text' },
  charset: 'utf8',
  legalComments: 'inline',
  minify: true,
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
}
await build({
  ...base,
  entryPoints: ['src/client.jsx'],
  format: 'cjs',
  external: ['react'],
  outfile: 'lib/client.js',
  banner: {
    js: 'window.__ModuleLoader__.load({id:"dsh-platelens",factory:require=>{var module={exports:{}};var exports=module.exports;',
  },
  footer: { js: 'return module.exports},meta:()=>({})});' },
})
const standalone = await build({ ...base, entryPoints: ['src/preview.jsx'], format: 'iife', write: false })
let licenses = '# PlateLens · Third party notices\n'
const names = ['@e965/xlsx', 'fflate', 'lucide-react', 'unpdf', 'react', 'react-dom', 'scheduler']
for (const file of [
  ...names.map((n) => n + '/LICENSE'),
  ...(await readdir('node_modules/unpdf/dist/licenses')).sort().map((n) => 'unpdf/dist/licenses/' + n),
]) {
  licenses += '\n\n## ' + file + '\n\n' + (await readFile('node_modules/' + file, 'utf8'))
}
await writeFile('NOTICES.md', licenses)
const escape = (s) => s.replace(/<\/script/gi, '<\\/script')
const html =
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>酶标仪数据分析助手 · PlateLens</title><style>html,body,#app{margin:0;height:100%}</style><div id="app"></div><script>' +
  escape(standalone.outputFiles[0].text) +
  '</script><script type="text/plain">' +
  escape(licenses) +
  '</script></html>'
await writeFile('build/PlateLens.html', html)
console.log('Built DSH and offline clients.')
