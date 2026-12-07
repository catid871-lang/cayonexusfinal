import 'dotenv/config';
import express from 'express';
import { handleOgRequest } from '../server/routes/og.ts';
import { securityHeaders } from '../server/middleware/security.ts';

const app = express();

app.disable('x-powered-by');
app.use(securityHeaders);
app.get('*', (req, res, next) => {
  handleOgRequest(req, res).catch(next);
});

export default app;
