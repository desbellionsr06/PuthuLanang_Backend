import assert from 'node:assert/strict';
import test from 'node:test';
import { AiQueueOutputSchema, AiRecommendationOutputSchema, parseAndValidateAiJson } from '../src/ai-services/aiValidator';

const validQueue = {
  crowd_level: 'Antrean Pendek', crowd_color: 'green', wait_time_min: 5,
  wait_time_max: 10, peak_percentage: 20, confidence_score: 'tinggi', tips: 'Datang lebih awal untuk antrean singkat.',
};

test('AI validator: accepts valid JSON and markdown code fences', () => {
  assert.deepEqual(parseAndValidateAiJson(JSON.stringify(validQueue), AiQueueOutputSchema), validQueue);
  assert.deepEqual(parseAndValidateAiJson('```json\n' + JSON.stringify(validQueue) + '\n```', AiQueueOutputSchema), validQueue);
});

test('AI validator: rejects malformed and missing fields', () => {
  assert.throws(() => parseAndValidateAiJson('{bad', AiQueueOutputSchema));
  assert.throws(() => parseAndValidateAiJson(JSON.stringify({ crowd_level: 'Ramai Lancar' }), AiQueueOutputSchema), /Validasi skema/);
});

test('AI validator: rejects invalid ranges and recommendation items', () => {
  assert.throws(() => parseAndValidateAiJson(JSON.stringify({ ...validQueue, wait_time_max: 3 }), AiQueueOutputSchema));
  assert.throws(() => parseAndValidateAiJson(JSON.stringify({ recommendation_title: 'Pilih Puthu', reason: 'Pilihan cukup lengkap untuk dicoba', ai_tag: 'pilihan', items: [] }), AiRecommendationOutputSchema));
});
