import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import {
  BodyClient,
  DEFAULT_STRATA_USER_AGENT,
  StrataApiError,
  StrataClient,
} from '../dist/index.mjs';

const require = createRequire(import.meta.url);
const cjsPkg = require('../dist/index.cjs');

test('ESM & CJS dual package exports match and inject default User-Agent', async () => {
  assert.equal(typeof StrataClient, 'function');
  assert.equal(typeof BodyClient, 'function');
  assert.equal(typeof cjsPkg.StrataClient, 'function');
  assert.equal(typeof cjsPkg.BodyClient, 'function');
  assert.equal(DEFAULT_STRATA_USER_AGENT, 'andq-strata-sdk-js/1.0.0');

  let capturedUa = '';
  const mockClient = new StrataClient({
    fetch: async (_input, init) => {
      const headers = init?.headers || {};
      capturedUa = headers['User-Agent'] || '';
      return new Response(JSON.stringify({ ok: true, streamId: 'jp-entity-reputation' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  await mockClient.probe('jp-entity-reputation', { corporateNumber: '6010001269339' });
  assert.equal(capturedUa, 'andq-strata-sdk-js/1.0.0');
});

test('Live STRATA zero-auth probe, /ask JSON + SSE, MCP tools/list & free tools/call, and x402 402 challenge', async () => {
  const strata = new StrataClient();

  // 1) Zero-auth JCN probe
  const probe = await strata.probeCorporateRegistry({ corporateNumber: '6010001269339' });
  assert.equal(probe.ok, true);
  assert.equal(probe.recordExists, true);
  assert.equal(probe.prefCode, '13');
  assert.equal(probe.cityCode, '131016');

  // 2) NLWeb /ask JSON
  const askJson = await strata.ask('6010001269339');
  assert.equal(askJson.ok, true);
  assert.equal(askJson.resolution.extractedJcn, '6010001269339');

  // 3) NLWeb /ask SSE stream
  const events = [];
  for await (const ev of strata.askStream('大林組 経審')) {
    events.push(ev.event);
  }
  assert.ok(events.includes('metadata'));
  assert.ok(events.includes('result'));
  assert.ok(events.includes('done'));

  // 4) MCP tools/list (18 canonical tools) + free 1st-floor tools/call
  const tools = await strata.listTools();
  assert.equal(tools.length, 18);
  const mcpProbe = await strata.callTool('probe_stream_inventory', {
    streamId: 'jp-entity-reputation',
    corporateNumber: '6010001269339',
  });
  assert.equal(mcpProbe.recordExists, true);
  assert.equal(mcpProbe.prefCode, '13');
  assert.equal(mcpProbe.cityCode, '131016');

  // 5) Unpaid x402 call cleanly surfaces StrataApiError with HTTP 402 PAYMENT-REQUIRED
  await assert.rejects(
    () => strata.queryX402('jp-entity-reputation', { corporateNumber: '6010001269339' }),
    (err) => {
      assert.ok(err instanceof StrataApiError);
      assert.equal(err.status, 402);
      return true;
    }
  );
});

test('Live BODY /ask JSON + SSE and all public read-only MCP tools', async () => {
  const body = new BodyClient();

  const tools = await body.listTools();
  assert.equal(tools.length, 5);

  const askRes = await body.ask('Creatine');
  assert.equal(askRes.protocol, 'NLWeb/1.0');
  assert.ok(typeof askRes.answer === 'string' && askRes.answer.length > 40);

  const sseEvents = [];
  for await (const ev of body.askStream('NMN')) {
    sseEvents.push(ev.event);
  }
  assert.ok(sseEvents.includes('metadata'));
  assert.ok(sseEvents.includes('result'));
  assert.ok(sseEvents.includes('done'));

  const dsld = await body.searchDsldSupplements('Magnesium Glycinate', 2);
  assert.ok(dsld && typeof dsld === 'object');
});
