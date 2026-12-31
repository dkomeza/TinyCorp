// Bundles each page into one self-contained HTML file in dist/.
import fs from 'node:fs';
import { build } from 'esbuild';

// Kenney OBJ files become flat lists of coloured triangles, which are smaller and need no loader.
function convertObj(name) {
  const read = (ext) => fs.readFileSync(`assets/kenney/${name}.${ext}`, 'utf8').split('\n');
  const colors = {};
  let material;
  for (const line of read('mtl')) {
    const [key, ...rest] = line.trim().split(/\s+/);
    if (key === 'newmtl') material = rest[0];
    if (key === 'Kd') colors[material] = rest.map(Number);
  }
  const vertices = [];
  const groups = {};
  for (const line of read('obj')) {
    const [key, ...rest] = line.trim().split(/\s+/);
    if (key === 'v') vertices.push(rest.slice(0, 3).map(Number));
    if (key === 'usemtl') material = rest[0];
    if (key === 'f') {
      const corners = rest.map((c) => vertices[parseInt(c) - 1]);
      for (let i = 2; i < corners.length; i++) {
        (groups[material] ??= []).push(...corners[0], ...corners[i - 1], ...corners[i]);
      }
    }
  }
  return Object.entries(groups).map(([m, positions]) => ({ name: m, color: colors[m], positions }));
}

const names = fs.readdirSync('assets/kenney').filter((f) => f.endsWith('.obj')).map((f) => f.slice(0, -4));
const kenney = Object.fromEntries(names.map((n) => [n, convertObj(n)]));

async function page(entry, name, title) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.glb': 'binary' },
    plugins: [{
      name: 'kenney',
      setup(b) {
        b.onResolve({ filter: /^kenney-models$/ }, () => ({ path: 'kenney', namespace: 'kenney' }));
        b.onLoad({ filter: /.*/, namespace: 'kenney' }, () => ({ contents: JSON.stringify(kenney), loader: 'json' }));
      },
    }],
  });

  const script = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const html = fs.readFileSync('src/index.html', 'utf8').replace('<!--TITLE-->', title).replace('/*SCRIPT*/', () => script);
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync(`dist/${name}.html`, html);
  console.log(`dist/${name}.html ${(html.length / 1024).toFixed(0)} KB`);
}

await Promise.all([page('src/main.jsx', 'office-look', 'Office look and feel'), page('src/plan/main.jsx', 'office-plan', 'Office plan')]);
