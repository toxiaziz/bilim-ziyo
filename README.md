# Bilim Ziyo

Mars-inspired education center management system.

## Cloudflare Pages deployment

1. Create a Cloudflare account and run `npx wrangler login`.
2. Create the D1 database: `npx wrangler d1 create bilim-ziyo-db`.
3. Replace `database_id` in `wrangler.toml`.
4. Apply the schema: `npx wrangler d1 execute bilim-ziyo-db --file=schema.sql`.
5. Deploy: `npm run deploy`.
