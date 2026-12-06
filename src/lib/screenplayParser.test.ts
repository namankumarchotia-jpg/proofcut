import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  exportScriptToFountain,
  parseFinalDraftFdx,
  parseFountainScript,
  parseScreenplayFile,
} from './screenplayParser';

test('parseFountainScript parses the real sample file public/samples/dead_deeds_sample.fountain', () => {
  const samplePath = path.resolve(process.cwd(), 'public/samples/dead_deeds_sample.fountain');
  assert.equal(fs.existsSync(samplePath), true, `Missing real sample file at ${samplePath}`);
  const rawContent = fs.readFileSync(samplePath, 'utf8');

  const parsed = parseFountainScript(rawContent);

  assert.equal(parsed.format, 'fountain');
  assert.equal(parsed.title, 'The 3-Follower Reality');
  assert.equal(parsed.author, '@dead_deeds');
  assert.equal(parsed.sceneCount, 2);
  assert.equal(parsed.scenes[0].heading, 'INT. HOSTEL ROOM - 1:15 AM');
  assert.equal(parsed.scenes[1].heading, 'INT. BALCONY - MOMENTS LATER');
  assert.equal(parsed.actionCount, 3);
  assert.equal(parsed.dialogueCount, 3);
  assert.deepEqual(parsed.characters, ['NAMAN']);
  assert.equal(parsed.scenes[0].dialogue[0].parenthetical, '(quiet, 11pm friend voice)');
  assert.match(parsed.scenes[0].dialogue[0].line, /Three followers/);
  assert.match(parsed.scenes[1].dialogue[0].line, /Build for those three first/);
});

test('parseScreenplayFile handles Final Draft .fdx XML and exportScriptToFountain exports valid Fountain', () => {
  const fdxXml = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
    <Paragraph Type="Scene Heading"><Text>INT. DESK - 12:30 AM</Text></Paragraph>
    <Paragraph Type="Action"><Text>Phone screen lights up in the dark.</Text></Paragraph>
    <Paragraph Type="Character"><Text>NAMAN</Text></Paragraph>
    <Paragraph Type="Dialogue"><Text>Nobody talks about the nights with zero notifications.</Text></Paragraph>
  </Content>
</FinalDraft>`;

  const parsedFdx = parseScreenplayFile('late_night.fdx', fdxXml);
  assert.equal(parsedFdx.format, 'fdx');
  assert.equal(parsedFdx.sceneCount, 1);
  assert.equal(parsedFdx.actionCount, 1);
  assert.equal(parsedFdx.dialogueCount, 1);
  assert.equal(parsedFdx.scenes[0].dialogue[0].character, 'NAMAN');
  assert.match(parsedFdx.scenes[0].dialogue[0].line, /zero notifications/);

  // Export parsed script back out as Fountain and re-parse to verify lossless structure
  const exported = exportScriptToFountain({ parsed: parsedFdx });
  assert.match(exported, /^Title:/m);
  assert.match(exported, /INT\. DESK - 12:30 AM/);
  const reparsed = parseFountainScript(exported);
  assert.equal(reparsed.sceneCount, 1);
  assert.equal(reparsed.dialogueCount, 1);
  assert.equal(reparsed.scenes[0].dialogue[0].character, 'NAMAN');

  // Verify direct Final Draft error on invalid content
  assert.throws(() => parseFinalDraftFdx('not xml'), /valid Final Draft/);
});
