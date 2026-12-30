import { parentPort } from 'node:worker_threads';
import { draw } from './draw.mjs';

parentPort.on('message', async ({ item, file, size }) => {
  try {
    await draw(item, file, size);
    parentPort.postMessage({ sku: item.sku });
  } catch (e) {
    parentPort.postMessage({ sku: item.sku, error: e.stack });
  }
});
