# ARNABVISUALS
### Cinematic Photography Portfolio & Creative Studio

A personal photography portfolio designed to showcase visual stories, creative work and memorable moments through an elegant, cinematic web experience.

**Live Website:** Coming soon  
**Admin Dashboard:** `/admin.html`

---

## About the Project

ARNABVISUALS is a photography portfolio website built to present photographs in a visually engaging and professional way.

The platform includes a public-facing portfolio and a private admin dashboard for managing albums, photographs and website content.

The design follows a premium black-and-gold visual identity with cinematic imagery, elegant typography and smooth interactions.

## Features

### Public Website
- Cinematic homepage and photography presentation
- Dynamic photography albums
- Responsive photo galleries
- Full-screen photo viewer
- Smooth animations and interactive elements
- About section with personal portrait
- Contact form
- Social media integration
- Responsive desktop and mobile design

### Admin Dashboard
- Secure Supabase authentication
- Create and manage photo albums
- Upload multiple photographs
- Drag-and-drop photo uploads
- Image previews before uploading
- Photo compression and optimized image sizes
- Reorder photographs
- Select album cover images
- Edit photo titles and visibility
- Feature selected photographs
- Delete individual or multiple photographs
- Manage website portrait
- Photo analytics and upload activity

### Contact System
- Contact form submissions
- Supabase database integration
- Email notifications through Supabase Edge Functions and Resend

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive design |
| JavaScript | Website functionality |
| Supabase | Authentication, database and storage |
| Supabase Storage | Photograph management |
| Supabase Edge Functions | Server-side email notifications |
| Resend | Email delivery |
| GSAP | Animations |
| GitHub Pages | Static website hosting |

## Project Structure

```text
ARNABVISUALS/
│
├── assets/
│   ├── arnab-hero.png
│   └── login-background.png
│
├── js/
│   ├── admin.js
│   ├── contact.js
│   └── public-app.js
│
├── sql/
│   └── supabase_setup.sql
│
├── index.html
├── admin.html
├── supabase-config.js
└── README.md
```

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/arnabut100/ARNABVISUALS.git
```

### 2. Open the project

```bash
cd ARNABVISUALS
```

### 3. Configure Supabase

- Create a Supabase project.
- Configure the required database tables.
- Set up authentication and storage.
- Configure the required Row Level Security (RLS) policies.
- Add your Supabase project URL and publishable/anon key to `supabase-config.js`.

Never expose service-role keys, private API keys or passwords in frontend code.

### 4. Run locally

Open `index.html` using VS Code Live Server.

Open `admin.html` to access the administration login page.

## Deployment

This project can be hosted using GitHub Pages.

1. Open the repository Settings.
2. Select Pages.
3. Choose Deploy from a branch.
4. Select the `main` branch and `/ (root)` folder.
5. Save the configuration.
6. Wait for GitHub Pages to publish the website.

Configure the production website URL in Supabase authentication settings before testing the live website.

## Security

- Admin access is protected through Supabase authentication.
- Database access should be protected with Row Level Security.
- Storage access should use appropriate policies.
- Never commit private credentials or secret API keys.
- Hiding the admin page link does not replace authentication.

## Author

**Arnab Mali**

Photography enthusiast and creator of ARNABVISUALS.

Based in West Bengal, India.

### Connect With Me

- Instagram: [@arnabmali1211](https://www.instagram.com/arnabmali1211/)
- Facebook: [Facebook Profile](https://www.facebook.com/share/1aYHZ5KcEX/)
- X: [@MaliArnab](https://x.com/MaliArnab)
- Email: arnabmali1211@gmail.com

---

*Collecting moments, one frame at a time.*

© Arnab Mali | ARNABVISUALS
