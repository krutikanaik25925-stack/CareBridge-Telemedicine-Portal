import test from 'node:test';
import assert from 'node:assert/strict';

test('API health endpoint returns OK', async () => {
  const response = await fetch('http://localhost:5000/api/health');

  assert.equal(response.status, 200);

  const data = await response.json();

  assert.equal(data.status, 'ok');
  assert.equal(data.service, 'telemedicine-api');
});

test('Swagger API documentation is accessible', async () => {
  const response = await fetch('http://localhost:5000/api/docs/');

  assert.equal(response.status, 200);

  const html = await response.text();

  assert.ok(html.includes('swagger-ui'));
});

test('Doctors API rejects requests without authentication', async () => {
  const response = await fetch('http://localhost:5000/api/doctors');

  assert.equal(response.status, 401);
});