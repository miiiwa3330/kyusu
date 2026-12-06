// Cloudflare Worker の入口。/api/* だけここに来る（wrangler.jsonc の run_worker_first）。それ以外は静的なファイル
import { createApp } from './app';
import { D1Store } from './store';

const app = createApp({ store: (env) => new D1Store(env.DB) });

export default app satisfies ExportedHandler<Env>;
