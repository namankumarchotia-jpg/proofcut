import fs from 'node:fs';
import path from 'node:path';
import {
  GroundingState, GROUNDING_MAX_STORE_CHARS,
} from '../src/lib/groundingPolicy';

const FILE = path.resolve(process.cwd(), 'data', 'grounding-state.json');

export const groundingState = new GroundingState({
  read: () => {
    // Bounded load (batch81): an oversized state file is never
    // read whole into memory; the corrupt marker makes
    // GroundingState fail closed (decide() does not spend) and
    // the next save overwrites it with bounded, screened state.
    try {
      if (!fs.existsSync(FILE)) return null;
      if (fs.statSync(FILE).size > GROUNDING_MAX_STORE_CHARS) {
        return '{corrupt:oversized grounding state withheld}';
      }
      return fs.readFileSync(FILE, 'utf8');
    } catch {
      return '{corrupt:grounding state unreadable}';
    }
  },
  write: (text) => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, text, 'utf8');
  },
});
