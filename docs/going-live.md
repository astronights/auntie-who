# Going live on Cloudflare

Do these once, in order. Menu names can change a little over time.

## 1. Make the database
1. Sign up or log in at https://dash.cloudflare.com
2. In the left menu open **Storage & databases**, then **D1 SQL database**.
3. Click **Create database**, name it `auntie-who`, and choose the Asia-Pacific location if asked.
4. Open its **Console** tab, paste everything in `db/schema.sql`, and click **Execute**.
5. Copy the **Database ID** shown on the page. It is not a secret. It goes into `wrangler.jsonc`, in place of the zeros.

## 2. Connect GitHub
1. In the left menu open **Workers & Pages**, then click **Create** and choose to import a repository.
2. Connect GitHub and pick `auntie-who`.
3. Keep the project name `auntie-who`. Leave the build command empty and the deploy command as `npx wrangler deploy`.
4. Click **Deploy**. This makes the site public.

After this, every push to `main` updates the live site.

## 3. Turn off the Vercel copy
It has no database, so it only shows the demo. Delete the project in Vercel once Cloudflare works.

## Reading the two counts
In the database's **Console** tab, run:

    SELECT event, SUM(n) AS total FROM counts GROUP BY event;

- `family_created`: families that reached at least 3 people. Your own test families count too.
- `family_from_link`: how many of those were started from another family's page.
