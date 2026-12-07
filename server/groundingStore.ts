import fs from 'node:fs';
import path from 'node:path';
import { GroundingState } from '../src/lib/groundingPolicy';

const FILE = path.resolve(process.cwd(), 'data', 'grounding-state.json');

export const groundingState = new GroundingState({
  read: () => (fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : null),
  write: (text) => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, text, 'utf8');
  },
});
