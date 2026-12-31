// Keeps only the clips the prototype uses: node trim-character.mjs in.glb out.glb Clip...
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';

const [input, output, ...keep] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(input);
for (const clip of doc.getRoot().listAnimations()) {
  const name = clip.getName().split('|').pop();
  if (keep.includes(name)) clip.setName(name);
  else clip.dispose();
}
await doc.transform(resample(), dedup(), prune());
await io.write(output, doc);
