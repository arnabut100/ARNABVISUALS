
(() => {
  const cfg = window.ARNABVISUALS_SUPABASE || {};
  const configured = cfg.url && cfg.anonKey && /^https:\/\//.test(cfg.url) && !cfg.url.includes('PASTE_') && !cfg.anonKey.includes('PASTE_');

  if (!configured || !window.supabase) return;

  const client = window.supabase.createClient(cfg.url, cfg.anonKey);




  async function loadAboutPortrait() {
    const portrait = document.getElementById('aboutPortrait');
    const image = document.getElementById('aboutPortraitImage');
    const fallback = document.getElementById('aboutPortraitFallback');

    if (!portrait || !image || !fallback) return;

    const showFallback = () => {
      portrait.classList.remove('is-loading');
      image.hidden = true;
      image.style.visibility = 'visible';
      fallback.hidden = false;
    };

    portrait.classList.add('is-loading');
    image.hidden = true;
    image.style.visibility = 'hidden';
    fallback.hidden = true;

    try {
      const { data, error } = await client
        .from('site_settings')
        .select('setting_value')
        .eq('setting_key', 'about_portrait')
        .maybeSingle();

      if (error) throw error;

      const storagePath = data?.setting_value;

      if (!storagePath) {
        showFallback();
        return;
      }

      const { data: urlData } = client.storage
        .from('portfolio-photos')
        .getPublicUrl(storagePath);

      if (!urlData?.publicUrl) {
        throw new Error('Portrait URL could not be generated.');
      }

      image.onload = () => {
        image.style.visibility = 'visible';
        fallback.hidden = true;
        portrait.classList.remove('is-loading');
      };

      image.onerror = () => {
        console.error('Portrait image could not be displayed.');
        showFallback();
      };

      image.alt = 'Portrait of Arnab Mali';
      image.loading = 'eager';
      image.hidden = false;
      image.src = urlData.publicUrl;

    } catch (error) {
      console.error('Could not load About portrait:', error);
      showFallback();
    }
  }



  window.ARNABVISUALS_DB = client;

  const $ = (s) => document.querySelector(s);

  const dateLabel = (d) => d
    ? new Date(d).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric'
    })
    : 'Recently added';

 
async function loadPublishedPortfolio() {

  // Display a friendly message instead of leaving skeletons visible.
  function showPortfolioState(message, allowRetry = false) {
    const featured = document.querySelector('#feat');
    const albumsContainer = document.querySelector('#track');

    if (!featured) return;

    featured.innerHTML = '';

    const state = document.createElement('div');
    state.className = 'portfolio-state';
    state.textContent = message;

    Object.assign(state.style, {
      gridColumn: '1 / -1',
      textAlign: 'center',
      padding: '35px 20px',
      color: '#c5b58f',
      fontSize: '14px',
      lineHeight: '1.8'
    });

    featured.appendChild(state);

    if (allowRetry) {
      const retryButton = document.createElement('button');
      retryButton.type = 'button';
      retryButton.textContent = 'TRY AGAIN';

      Object.assign(retryButton.style, {
        display: 'block',
        margin: '18px auto 0',
        padding: '10px 24px',
        background: 'transparent',
        color: '#d6b56f',
        border: '1px solid rgba(214,181,111,.6)',
        borderRadius: '4px',
        cursor: 'pointer',
        letterSpacing: '1px'
      });

      retryButton.addEventListener('click', () => {
        renderPortfolioSkeleton();
        loadPublishedPortfolio();
      });

      state.appendChild(retryButton);
    }

    if (albumsContainer) {
      albumsContainer.innerHTML = '';
    }
  }

  // Prevent a slow Supabase request from leaving skeletons indefinitely.
  function withTimeout(query, milliseconds = 15000) {
    let timer;

    return Promise.race([
      query,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('The portfolio request timed out.'));
        }, milliseconds);
      })
    ]).finally(() => clearTimeout(timer));
  }

  try {

    const { data: albums, error: albumError } = await withTimeout(
      client
        .from('albums')
        .select('id,title,slug,description,sort_order,created_at,cover_path')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
    );

    if (albumError) throw albumError;

    if (!albums || albums.length === 0) {
      window.__ARNABVISUALS_REMOTE_ALBUMS__ = [];
      showPortfolioState('New photographs are coming soon.');
      return;
    }

    const ids = albums.map(a => a.id);

    const { data: photos, error: photoError } = await withTimeout(
      client
        .from('photos')
        .select('id,album_id,title,alt_text,storage_path,is_featured,sort_order,created_at')
        .in('album_id', ids)
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
    );

    if (photoError) throw photoError;

    function responsiveImage(storagePath) {
      if (!storagePath) {
        return { src: '', srcSet: '' };
      }

      const bucket = client.storage.from('portfolio-photos');

      const src = bucket.getPublicUrl(storagePath).data.publicUrl;

      const match = storagePath.match(/^(.*)-2400\.webp$/);

      if (!match) {
        return { src, srcSet: '' };
      }

      const smallPath = `${match[1]}-640.webp`;
      const mediumPath = `${match[1]}-1280.webp`;

      const smallUrl = bucket.getPublicUrl(smallPath).data.publicUrl;
      const mediumUrl = bucket.getPublicUrl(mediumPath).data.publicUrl;

      return {
        src,
        srcSet: `${smallUrl} 640w, ${mediumUrl} 1280w, ${src} 2400w`
      };
    }

    const mapped = albums.map(a => {

      const ph = (photos || [])
        .filter(p => p.album_id === a.id)
        .map(p => {
          const image = responsiveImage(p.storage_path);

          return {
            src: image.src,
            srcSet: image.srcSet,
            storagePath: p.storage_path,
            t: p.title || 'Untitled photograph',
            c: a.title,
            id: p.id,
            featured: p.is_featured
          };
        });

      const coverPath = a.cover_path || ph[0]?.storagePath;
      const coverImage = responsiveImage(coverPath);

      return {
        id: a.slug || a.id,
        dbId: a.id,
        t: a.title,
        d: a.description || '',
        date: a.created_at,
        ph,
        cover: coverImage.src || ph[0]?.src || '',
        coverSrcSet: coverImage.srcSet || ph[0]?.srcSet || ''
      };

    }).filter(a => a.ph.length);

    if (!mapped.length) {
      window.__ARNABVISUALS_REMOTE_ALBUMS__ = [];
      showPortfolioState('New photographs are being prepared. Please check back soon.');
      return;
    }

    window.__ARNABVISUALS_REMOTE_ALBUMS__ = mapped;

    if (typeof window.__applyArnabVisualsData === 'function') {
      window.__applyArnabVisualsData(mapped);
    } else {
      throw new Error('Portfolio display function is unavailable.');
    }

  } catch (error) {
    console.error('Portfolio loading failed:', error);

    showPortfolioState(
      'We could not load the collection. Please check your connection and try again.',
      true
    );
  }
}


  // Bridge to the original script's album/lightbox variables
  // without changing its UI or motion code.

  const originalA = window.__ARNABVISUALS_DEMO_ALBUMS__;

  if (originalA) {
    window.__ARNABVISUALS_DEMO_ALBUMS__ = originalA;
  }

  window.addEventListener('load', () => {
    loadPublishedPortfolio().catch(err => {
      console.error(
        'ARNABVISUALS public content could not be loaded:',
        err.message
      );
    });

    loadAboutPortrait();
  });

})();
