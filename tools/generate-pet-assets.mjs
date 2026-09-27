import { mkdir, access, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('assets/pet');
const master = path.join(root, 'reference/kitsune-master.png');

if (process.argv[2] !== 'master') {
  console.error('Usage: npm run assets:pet -- master');
  process.exit(1);
}

try {
  await access(master);
  console.log(`Preserved existing asset: ${master}`);
  process.exit(0);
} catch {}

const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error('OPENAI_API_KEY is required for API generation.');

const response = await fetch('https://api.openai.com/v1/images/generations', {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: 'gpt-image-2.5-sunburst',
    size: '1024x1024',
    background: 'transparent',
    output_format: 'png',
    prompt: 'Using the supplied canonical kitsune-master.png as the mandatory image reference, preserve the exact character design, palette, proportions, pixel-art style, outline, face, ears, fur, paws, and tail. Create one subtle idle breathing frame only. Do not redesign the character.'
  })
});

if (!response.ok) throw new Error(`Image API failed (${response.status}): ${await response.text()}`);
const data = await response.json();
const image = data.data?.[0]?.b64_json;
if (!image) throw new Error('Image API returned no PNG data.');

await mkdir(path.dirname(master), { recursive: true });
await writeFile(master, Buffer.from(image, 'base64'));
console.log(`Created ${master}`);
