#!/usr/bin/env node
// mineflayer-actors.mjs: bot "actors" that perform a timed choreography on YOUR OWN local Minecraft Java server,
// so you can film scenes with Replay Mod or Flashback instead of puppeteering every character by hand.
//
// Setup (private, local server only):
//   1. Run a vanilla/Paper server, set online-mode=false in server.properties (bots have no accounts), keep it off the internet.
//   2. npm i mineflayer mineflayer-pathfinder vec3
//   3. node mineflayer-actors.mjs choreo.json
//
// choreo.json:
// {
//   "host": "127.0.0.1", "port": 25565, "version": "1.21.4", "startDelay": 5,
//   "actors": { "noob": "Noob_01", "pro": "ProBuilder" },
//   "steps": [
//     { "t": 0,   "actor": "noob", "do": "goto",  "args": [10, 64, 5] },
//     { "t": 0,   "actor": "pro",  "do": "look",  "args": [10, 65, 5] },
//     { "t": 3.5, "actor": "noob", "do": "chat",  "args": ["wait... is that diamond?"] },
//     { "t": 4,   "actor": "noob", "do": "jump",  "args": [3] },
//     { "t": 5,   "actor": "pro",  "do": "swing" },
//     { "t": 6,   "actor": "pro",  "do": "sneak", "args": [2] },
//     { "t": 7,   "actor": "pro",  "do": "command", "args": ["/time set sunset"] }
//   ]
// }
// "command" needs the bot to be an operator (run /op ProBuilder in the server console).
import { readFileSync } from 'node:fs';
import mineflayer from 'mineflayer';
import pathfinderPkg from 'mineflayer-pathfinder';
import { Vec3 } from 'vec3';

const { pathfinder, Movements, goals } = pathfinderPkg;
const file = process.argv[2];
if (!file) { console.error('Usage: node mineflayer-actors.mjs choreo.json'); process.exit(1); }
const choreo = JSON.parse(readFileSync(file, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function spawnBot(username) {
  return new Promise((resolve, reject) => {
    const bot = mineflayer.createBot({ host: choreo.host || '127.0.0.1', port: choreo.port || 25565, username, auth: 'offline', version: choreo.version });
    bot.loadPlugin(pathfinder);
    bot.once('spawn', () => {
      const moves = new Movements(bot);
      moves.canDig = false; // actors should walk, not tunnel
      bot.pathfinder.setMovements(moves);
      resolve(bot);
    });
    bot.once('error', reject);
    bot.once('kicked', (reason) => reject(new Error(`${username} kicked: ${reason}`)));
  });
}

const ACTIONS = {
  goto: (bot, [x, y, z, range = 1]) => bot.pathfinder.goto(new goals.GoalNear(x, y, z, range)),
  look: (bot, [x, y, z]) => bot.lookAt(new Vec3(x, y, z), true),
  chat: (bot, [msg]) => bot.chat(msg),
  command: (bot, [cmd]) => bot.chat(cmd),
  jump: async (bot, [times = 1]) => { for (let i = 0; i < times; i++) { bot.setControlState('jump', true); await sleep(350); bot.setControlState('jump', false); await sleep(250); } },
  sneak: async (bot, [seconds = 1]) => { bot.setControlState('sneak', true); await sleep(seconds * 1000); bot.setControlState('sneak', false); },
  sprint: async (bot, [seconds = 1]) => { bot.setControlState('forward', true); bot.setControlState('sprint', true); await sleep(seconds * 1000); bot.clearControlStates(); },
  swing: (bot) => bot.swingArm('right'),
  equip: async (bot, [itemName]) => { const item = bot.inventory.items().find((i) => i.name === itemName); if (item) await bot.equip(item, 'hand'); },
  stop: (bot) => { bot.pathfinder.stop(); bot.clearControlStates(); },
};

const bots = {};
for (const [role, username] of Object.entries(choreo.actors)) {
  bots[role] = await spawnBot(username);
  console.log(`spawned ${role} as ${username}`);
  await sleep(500);
}

const delay = (choreo.startDelay ?? 5) * 1000;
console.log(`Start recording now. Choreography begins in ${delay / 1000}s.`);
await sleep(delay);
const t0 = Date.now();

await Promise.all(choreo.steps.map(async (step) => {
  await sleep(Math.max(0, step.t * 1000 - (Date.now() - t0)));
  const bot = bots[step.actor];
  const fn = ACTIONS[step.do];
  if (!bot || !fn) { console.warn('skip step', step); return; }
  console.log(`${((Date.now() - t0) / 1000).toFixed(2)}s  ${step.actor} ${step.do} ${JSON.stringify(step.args || [])}`);
  try { await fn(bot, step.args || []); } catch (e) { console.warn(`${step.actor} ${step.do} failed: ${e.message}`); }
}));

console.log('Choreography done. Bots stay online until you press Ctrl+C.');
