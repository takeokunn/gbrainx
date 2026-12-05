#!/usr/bin/env node
try {
  await import('../build-core.mjs');
  const { start } = await import('../server.mjs');
  await start({ brainDir: process.argv[2] });
  console.log('GbrainX local is listening on 127.0.0.1:4747');
} catch (error) {
  const reason = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'invalid data or unavailable runtime';
  console.error('GbrainX local failed to start:', reason);
  process.exitCode = 1;
}
