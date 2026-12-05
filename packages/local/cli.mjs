import { rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { importFromStore, start } from './server.mjs';

export async function run(args) {
  if (args[0] === 'cache' && args[1] === 'clear' && args.length === 2) {
    await rm(join(homedir(), '.gbrainx', 'cache'), { recursive: true, force: true });
    console.log('Cache cleared.');
    return;
  }
  if (args[0] === 'import') {
    const packId = args[1]; let to = join(homedir(), 'brain'); let force = false;
    if (!packId || packId.startsWith('-')) throw new Error('Usage: npx @takeokunn/gbrainx import <packId> [--to <dir>] [--force]');
    for (let i = 2; i < args.length; i++) {
      if (args[i] === '--force') force = true;
      else if (args[i] === '--to' && args[i + 1]) to = args[++i];
      else throw new Error('Usage: npx @takeokunn/gbrainx import <packId> [--to <dir>] [--force]');
    }
    let result;
    try { result = await importFromStore(packId, to, force); }
    catch (error) {
      if (error.status !== 402 && error.status !== 404) throw error;
      console.error(error.message); process.exitCode = 1; return;
    }
    if (!result.ok) { console.error(`Import conflicts:\n${result.conflicts.join('\n')}`); process.exitCode = 1; return; }
    console.log(`Imported ${result.files.length} files.\nNext: ${result.nextCommand}`);
    return;
  }
  await start({ brainDir: args[0] });
  console.log('GbrainX local is listening on 127.0.0.1:4747');
}
