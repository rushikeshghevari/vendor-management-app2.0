import request from 'supertest';
import { createApp } from '../app';

describe('GET /health', () => {
  it('returns 200 and an ok status, proving the app bootstraps end-to-end', async () => {
    const app = createApp();

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, status: 'ok' });
  });
});
