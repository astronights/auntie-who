# Going live on Cloudflare

Do these once, in order. Menu names can change a little over time.

## 1. Make the database
1. Sign up or log in at https://dash.cloudflare.com
2. In the left menu open **Storage & databases**, then **D1 SQL database**.
3. Click **Create database**, name it `auntie-who`, and choose the Asia-Pacific location if asked.
4. Open its **Console** tab, paste everything in `db/schema.sql`, and click **Execute**.
5. Copy the **Database ID** shown on the page. It is not a secret. It goes into `wrangler.jsonc` as `database_id`. (Done.)

## 2. Web address, contact form and visit counts
1. The domain is bought elsewhere, so add it in Cloudflare (**Add a domain**, Free plan) and copy the two nameservers it gives into the seller's site.
2. When Cloudflare says the domain is active, open **Email** for it, turn on Email Routing, and add and confirm the inbox that messages should go to. Use one without your name in it.
3. In **Workers & Pages**, `auntie-who`, **Settings**, **Variables and Secrets**, add a **Secret** called `CONTACT_TO` with that inbox. It is never written in the code.
4. The domain is connected and the `workers.dev` address is off, both in `wrangler.jsonc`. The email binding is there too, so the contact form appears by itself once `CONTACT_TO` is saved.
5. Put the site's GoatCounter code in `goatcounter` in `public/config.js`. Add `?ref=reddit` or `?ref=instagram` to links you post, to see which one works.

## 3. Connect GitHub
1. In the left menu open **Workers & Pages**, then click **Create** and choose to import a repository.
2. Connect GitHub and pick `auntie-who`.
3. Keep the project name `auntie-who`. Leave the build command empty and the deploy command as `npx wrangler deploy`.
4. Click **Deploy**. This makes the site public.

After this, every push to `main` updates the live site.

## 4. Turn off the Vercel copy
It has no database, so it only shows the demo. Delete the project in Vercel once Cloudflare works.

## Reading the two counts
In the database's **Console** tab, run:

    SELECT event, SUM(n) AS total FROM counts GROUP BY event;

- `family_created`: families that reached at least 3 people. Your own test families count too.
- `family_from_link`: how many of those were started from another family's page.

## If someone asks you to delete a family
You cannot read families, but you can delete one. Ask for the part of its link between `/f/` and `#`, then run this in the **Console** tab with that code in place of CODE:

    DELETE FROM families WHERE view_id = 'CODE';

Anyone with the family's link could ask, so first check that the person who made the page agrees, unless there is a good reason not to.
