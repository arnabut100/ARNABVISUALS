# ARNABVISUALS — connected portfolio package

This package keeps the original **Visual Diaries** public-page structure, typography, gallery layout, album presentation, full-screen viewer and GSAP/ScrollTrigger motion. The only visible brand change is the subtle ARNABVISUALS wordmark in the navigation/footer. The backend is added alongside the original design.

## Included

- `index.html` — original public portfolio with a Supabase data loader; demo artwork remains as a local preview until real albums are published.
- `admin.html` — private studio sign-in, album creation/edit/publish/unpublish/delete, multi-photo upload, photo title editing, featured/public toggles and photo deletion.
- `supabase-config.js` — project URL and anon/public key placeholders.
- `js/public-app.js` — reads only published albums/photos and replaces the demo content when the database has published content.
- `js/admin.js` — Supabase Auth login and admin-only management UI.
- `sql/supabase_setup.sql` — database schema, row-level security and Storage bucket/policies.

## Setup checklist

### 1. Create a Supabase project

Create a project at https://supabase.com/. In **Project Settings → API**, copy:
- Project URL
- anon / publishable key

Do **not** use or share the `service_role` / secret key in browser code.

### 2. Configure the website

Open `supabase-config.js` and replace the two placeholders:

```js
window.ARNABVISUALS_SUPABASE = {
  url: 'https://YOUR-PROJECT.supabase.co',
  anonKey: 'YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY'
};
```

### 3. Create the database and Storage bucket

In Supabase **SQL Editor**, run the complete file `sql/supabase_setup.sql`.
This creates `albums`, `photos`, `admin_users`, the `portfolio-photos` Storage bucket and security policies.

### 4. Create your administrator login

In Supabase **Authentication → Users**, add your own user with your email and a strong password. Disable public sign-ups in Authentication settings. Then run this SQL, replacing the email with the exact email you added:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'YOUR-ADMIN-EMAIL@example.com'
on conflict (user_id) do nothing;
```

Only the user explicitly added to `admin_users` can manage albums or upload/delete images. There is no public sign-up form.

### 5. Preview locally

Because the app uses external Supabase JavaScript and browser modules, run it from a local web server rather than opening the HTML as a `file://` URL. For example, with Python installed:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` for the public site and `http://localhost:8000/admin.html` for the studio.

### 6. Publish

Upload the whole folder to a static host such as Netlify, Vercel or GitHub Pages. Keep `index.html`, `admin.html`, `supabase-config.js`, `js/` and `sql/` in the same relative structure. Add your final site domain to Supabase Authentication → URL Configuration if you later use password recovery or email links.

## Important notes

- The actual live Supabase connection is **not active until you enter your own Project URL and anon/public key and run the SQL**. I cannot create or access your Supabase account on your behalf.
- The `portfolio-photos` bucket is public for public portfolio image delivery. Only authenticated administrators can upload, update or delete objects. Draft image URLs should not be shared before publication.
- The browser code contains only the anon/public key. Row Level Security and Storage policies enforce admin permissions; never put a service-role key in the website.
- The contact form is still a visual form and does not send email. Email delivery requires a separate trusted server/Edge Function and mail provider.
- The website retains the original demo artwork as a preview if no published albums exist. Replace it by uploading your own photos through `/admin.html` after setup.
