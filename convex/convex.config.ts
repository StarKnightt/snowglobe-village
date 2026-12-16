import { defineApp } from 'convex/server';
import presence from '@convex-dev/presence/convex.config.js';
import rateLimiter from '@convex-dev/rate-limiter/convex.config.js';
import aggregate from '@convex-dev/aggregate/convex.config.js';
import batchedReplay from '@convex-dev/batched-replay/convex.config.js';

const app = defineApp();
app.use(presence);
app.use(rateLimiter);
app.use(aggregate);
app.use(batchedReplay);
export default app;
