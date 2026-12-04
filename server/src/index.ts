import { existsSync } from 'node:fs';
import { projectRoot } from './paths.js';
import { resolve } from 'node:path';
import { createApp } from './app.js';

const envFile = resolve(projectRoot, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const app = await createApp(resolve(process.env.KEN_DATA_DIR || resolve(projectRoot, 'data')));
await app.listen({ port: Number(process.env.KEN_API_PORT || 8787), host: '127.0.0.1' });
console.log('Ken API listening at', app.server.address());
