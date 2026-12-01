
(() => {
  const form = document.getElementById('form');
  const note = document.getElementById('note');
  const button = form.querySelector('button[type="submit"]');

  const cfg = window.ARNABVISUALS_SUPABASE || {};

  if (!window.supabase || !cfg.url || !cfg.anonKey) {
    note.textContent = 'Contact service is temporarily unavailable.';
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.anonKey);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = form.elements.namedItem('n').value.trim();
    const email = form.elements.namedItem('e').value.trim();
    const message = form.elements.namedItem('m').value.trim();

    if (!name || !/^\S+@\S+\.\S+$/.test(email) || !message) {
      note.textContent = 'Please enter your name, a valid email and a message.';
      return;
    }

    if (name.length > 100 || email.length > 254 || message.length > 5000) {
      note.textContent = 'Your message is too long.';
      return;
    }

    button.disabled = true;
    button.textContent = 'Sending...';
    note.textContent = '';

    try {
      const { error } = await db
        .from('contact_messages')
        .insert([{ name, email, message }]);

      if (error) throw error;

      // Send email notification through the Edge Function.
      const { error: emailError } = await db.functions.invoke(
        'contact-notification',
        {
          body: { name, email, message }
        }
      );

      if (emailError) {
        console.error('Email notification error:', emailError);
      }

      note.textContent = 'Thank you! Your message has been received.';
      form.reset();

    } catch (error) {
      console.error('Contact form error:', error);
      note.textContent = 'Sorry, your message could not be saved. Please try again.';
    } finally {
      button.disabled = false;
      button.textContent = 'Send message';
    }
  });
})();
