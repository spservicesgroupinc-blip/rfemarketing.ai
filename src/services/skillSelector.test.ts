import test from 'node:test';
import assert from 'node:assert/strict';
import { selectSkills, skillsForSection } from './skillSelector';
import { SKILL_INDEX } from '../data/skills';

test('all 53 skills are vendored with metadata', () => {
  assert.equal(SKILL_INDEX.length, 53);
  for (const skill of SKILL_INDEX) {
    assert.ok(skill.id.length > 0);
    assert.ok(skill.description.length > 20, `${skill.id} needs a description`);
  }
});

test('selection returns a bounded, relevant set', () => {
  const skills = selectSkills('pricing and packaging for a spray foam equipment venture', ['pricing'], 4);
  assert.ok(skills.length <= 4);
  assert.equal(skills[0].id, 'pricing');
  assert.ok(skills.every((s) => SKILL_INDEX.some((meta) => meta.id === s.id)));
});

test('plan sections map to method skills', () => {
  assert.deepEqual(skillsForSection('revenue'), ['pricing', 'offers']);
  assert.ok(skillsForSection('acquisition').includes('ads'));
  assert.deepEqual(skillsForSection('nonexistent'), []);
});
