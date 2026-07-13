import dotenv from 'dotenv';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';

dotenv.config({ path: ['.env.local', '.env'], quiet: true });

const port = Number(process.env.PORT ?? 8787);

serve({ fetch: createApp().fetch, port }, (info) => {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      src: 'scheduling-api',
      msg: `Northwind Clinic scheduling sandbox listening on http://localhost:${info.port}`,
    }),
  );
});
