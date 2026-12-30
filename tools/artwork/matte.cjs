// Neural mattes for every `ai` job (or those named on the command line) -> $ARTWORK_WORK/matte/<name>.png
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

const setup = createRequire(path.join(process.env.ARTWORK_DEPS ?? __dirname, 'index.js'));
const entry = setup.resolve('@imgly/background-removal-node');
const { removeBackground } = setup(entry);
const publicPath = `${pathToFileURL(path.dirname(entry)).href}/`;
// Two copies of sharp in one process crash it, so share the one the model package brings along.
const sharp = createRequire(entry)('sharp');

const PAD = 12;

(async () => {
  const { jobs } = await import('./jobs.mjs');
  const { crop, workDir } = await import('./lib.mjs');
  const only = process.argv.slice(2);
  for (const job of jobs.filter((j) => j.mode === 'ai' && (!only.length || only.includes(j.out)))) {
    const started = Date.now();
    const { data, width, height } = await crop(sharp, job);
    const flush = job.flush ?? '';
    // A little repeated border gives the model room around objects that nearly touch the crop.
    const pad = { top: PAD, left: PAD, right: flush.includes('right') ? 0 : PAD, bottom: flush.includes('bottom') ? 0 : PAD };
    const padded = await sharp(data, { raw: { width, height, channels: 3 } }).extend({ ...pad, extendWith: 'copy' }).png().toBuffer();
    const w = width + pad.left + pad.right;
    const input = await sharp(padded).resize({ width: w * job.scale, kernel: 'lanczos3' }).png().toBuffer();
    const blob = await removeBackground(new Blob([input], { type: 'image/png' }), { publicPath, model: 'medium', output: { format: 'image/png' } });
    const file = path.join(workDir, 'matte', `${job.out}.png`);
    mkdirSync(path.dirname(file), { recursive: true });
    await sharp(Buffer.from(await blob.arrayBuffer()))
      .extract({ left: pad.left * job.scale, top: pad.top * job.scale, width: width * job.scale, height: height * job.scale })
      .png()
      .toFile(file);
    console.log(job.out, `${Date.now() - started} ms`);
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
