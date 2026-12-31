import { config } from './config';
import { startApp } from './app';

const app = startApp();
const server = app.listen(config.port, () => {
  console.log(`Muse Video API listening on http://localhost:${config.port}`);
  if (config.geminiMock) console.log('GEMINI_MOCK=1: using simulated video generation.');
  if (config.devAuthEnabled) console.log('Local dev sign-in is enabled.');
});

function shutdown(signal: string): void {
  console.log(`\n${signal} received, shutting down.`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
