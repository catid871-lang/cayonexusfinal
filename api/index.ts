import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { createBaseApp, renderInvitationHtmlWithOg } from '../server/createApp.ts';

const app = createBaseApp();

app.get(
  [
    '/i/:publicToken',
    '/i/:publicToken/*',
    '/invite/:publicToken',
    '/invite/:publicToken/*',
    '/invitation/:slug',
    '/invitation/:slug/*',
    '/api/index',
  ],
  async (req, res, next) => {
  if (req.path === '/api/index' && !req.query.token && !req.query.slug && !req.query.id) {
    next();
    return;
  }
  try {
    const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
    const rootIndex = path.resolve(process.cwd(), 'index.html');
    const templatePath = fs.existsSync(distIndex) ? distIndex : rootIndex;

    const html = await renderInvitationHtmlWithOg(req, templatePath);
    res
      .status(200)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      .end(html);
  } catch (error) {
    next(error);
  }
});

export default app;
