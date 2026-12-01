(() => {
  const cfg = window.ARNABVISUALS_SUPABASE || {};
  const $ = id => document.getElementById(id);
  const status = (id, msg, kind = '') => { const el = $(id); el.textContent = msg; el.className = 'status' + (kind ? ' ' + kind : ''); };
  if (!window.supabase || !cfg.url || !cfg.anonKey || cfg.url.includes('PASTE_') || cfg.anonKey.includes('PASTE_')) {
    status('loginStatus', 'Setup required: add your Supabase Project URL and anon/public key to supabase-config.js.', 'error'); return;
  }
  const db = window.supabase.createClient(cfg.url, cfg.anonKey);
  let currentUser = null, albumCache = [], photoCache = [];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.random().toString(36).slice(2, 7);
  const dateText = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date set';

  async function checkSession() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { showLogin(); return; }
    currentUser = session.user;
    const { data: admin, error } = await db.from('admin_users').select('user_id').eq('user_id', currentUser.id).maybeSingle();
    if (error || !admin) { await db.auth.signOut(); showLogin(); status('loginStatus', 'This account is not authorised as an administrator.', 'error'); return; }
    $('loginPanel').classList.add('hidden'); $('studio').classList.remove('hidden');
    $('adminIdentity').textContent = 'SIGNED IN AS ' + (currentUser.email || 'ADMINISTRATOR');
    await refresh();
  }
  function showLogin() { $('loginPanel').classList.remove('hidden'); $('studio').classList.add('hidden'); }
  $('loginForm').addEventListener('submit', async e => { e.preventDefault(); status('loginStatus', 'Signing in…'); const { error } = await db.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value }); if (error) { status('loginStatus', error.message, 'error'); return; } await checkSession(); });
  $('logout').onclick = async () => { await db.auth.signOut(); showLogin(); status('loginStatus', 'You have signed out.', 'success'); };

  function updateStats() {
    $('statAlbums').textContent = albumCache.length;
    $('statPhotos').textContent = photoCache.length;
    $('statPublished').textContent = albumCache.filter(a => a.is_published).length;
    $('statDrafts').textContent = albumCache.filter(a => !a.is_published).length;
  }

  function renderRecentUploads() {
    const container = $('recentUploads');

    const recentPhotos = [...photoCache]
      .sort((a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
      )
      .slice(0, 5);

    if (!recentPhotos.length) {
      container.innerHTML =
        '<div class="empty">No photographs uploaded yet.</div>';
      return;
    }

    container.innerHTML = recentPhotos.map(photo => {
      const album = albumCache.find(
        a => a.id === photo.album_id
      );

      const { data } = db.storage
        .from('portfolio-photos')
        .getPublicUrl(photo.storage_path);

      const uploadDate = photo.created_at
        ? new Date(photo.created_at).toLocaleDateString(
          'en-IN',
          { day: 'numeric', month: 'short', year: 'numeric' }
        )
        : 'Date unavailable';

      return `
            <div style="
                display:flex;
                align-items:center;
                gap:14px;
                padding:12px 0;
                border-bottom:1px solid var(--line);
            ">
                <img
                    src="${data.publicUrl}"
                    alt="${esc(photo.title)}"
                    style="
                        width:75px;
                        height:65px;
                        object-fit:cover;
                        border-radius:3px;
                    "
                >

                <div style="min-width:0;flex:1">
                    <strong>${esc(photo.title || 'Untitled photograph')}</strong>
                    <div class="muted small">
                        Album: ${esc(album?.title || 'Unknown album')}
                    </div>
                    <div class="muted small">${uploadDate}</div>
                </div>

                <span class="small">
                    ${photo.is_published ? 'Published' : 'Draft'}
                </span>
            </div>
        `;
    }).join('');
  }

  function renderAlbumActivity() {
    const container = $('albumActivity');

    const recentAlbums = [...albumCache]
      .sort((a, b) => {
        const dateA = new Date(a.updated_at || a.created_at || 0);
        const dateB = new Date(b.updated_at || b.created_at || 0);
        return dateB - dateA;
      })
      .slice(0, 5);

    if (!recentAlbums.length) {
      container.innerHTML =
        '<div class="empty">No album activity yet.</div>';
      return;
    }

    container.innerHTML = recentAlbums.map(album => {
      const photoCount = photoCache.filter(
        photo => photo.album_id === album.id
      ).length;

      const activityDate = album.updated_at || album.created_at;

      const formattedDate = activityDate
        ? new Date(activityDate).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
        : 'Date unavailable';

      return `
            <div style="
                padding:14px 0;
                border-bottom:1px solid var(--line);
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:12px;
            ">
                <div>
                    <strong>${esc(album.title)}</strong>
                    <div class="muted small">
                        ${photoCount} photographs · ${formattedDate}
                    </div>
                </div>

                <span class="small">
                    ${album.is_published ? 'Published' : 'Draft'}
                </span>
            </div>
        `;
    }).join('');
  }

  function renderPhotoAnalytics() {
    $('analyticsPublished').textContent =
      photoCache.filter(p => p.is_published).length;

    $('analyticsDrafts').textContent =
      photoCache.filter(p => !p.is_published).length;

    $('analyticsFeatured').textContent =
      photoCache.filter(p => p.is_featured).length;

    $('analyticsAlbums').textContent = albumCache.length;

    // Monthly upload trends: last six months
    const now = new Date();
    const months = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      months.push({
        year: date.getFullYear(),
        month: date.getMonth(),
        label: date.toLocaleDateString('en-IN', {
          month: 'short'
        }),
        count: 0
      });
    }

    photoCache.forEach(photo => {
      if (!photo.created_at) return;

      const date = new Date(photo.created_at);

      const month = months.find(m =>
        m.year === date.getFullYear() &&
        m.month === date.getMonth()
      );

      if (month) month.count++;
    });

    const maxUploads = Math.max(
      1,
      ...months.map(m => m.count)
    );

    $('uploadTrends').innerHTML = `
        <div style="display:flex;gap:12px;align-items:end;height:145px;padding-top:15px">
            ${months.map(m => `
                <div style="flex:1;text-align:center;min-width:0">
                    <div class="muted small">${m.count}</div>
                    <div style="
                        height:${Math.max(5, m.count / maxUploads * 85)}px;
                        background:#aaa69d;
                        margin:6px auto;
                        max-width:45px;
                        border-radius:3px 3px 0 0;
                    "></div>
                    <div class="muted small">${m.label}</div>
                </div>
            `).join('')}
        </div>
    `;

    // Album-wise photograph statistics
    const performance = albumCache.map(album => ({
      title: album.title,
      count: photoCache.filter(
        p => p.album_id === album.id
      ).length
    })).sort((a, b) => b.count - a.count);

    if (!performance.length) {
      $('albumPerformance').innerHTML =
        '<div class="empty">No albums available.</div>';
      return;
    }

    const maxPhotos = Math.max(
      1,
      ...performance.map(a => a.count)
    );

    $('albumPerformance').innerHTML =
      performance.map(album => `
            <div style="padding:12px 0;border-bottom:1px solid var(--line)">
                <div style="display:flex;justify-content:space-between;gap:10px">
                    <strong>${esc(album.title)}</strong>
                    <span class="muted small">${album.count} photos</span>
                </div>
                <div style="height:5px;background:#343330;margin-top:9px;border-radius:4px">
                    <div style="
                        height:5px;
                        width:${album.count / maxPhotos * 100}%;
                        background:#aaa69d;
                        border-radius:4px;
                    "></div>
                </div>
            </div>
        `).join('');
  }




  async function updateStorageStats() {
    const storageElement = $('statStorage');

    try {
      let totalBytes = 0;

      for (const album of albumCache) {
        const { data, error } = await db
          .storage
          .from('portfolio-photos')
          .list(album.id, { limit: 1000 });

        if (error) throw error;

        for (const file of (data || [])) {
          if (file.id && file.metadata?.size) {
            totalBytes += file.metadata.size;
          }
        }
      }

      let formattedSize;

      if (totalBytes < 1024) {
        formattedSize = totalBytes + ' B';
      } else if (totalBytes < 1024 * 1024) {
        formattedSize = (totalBytes / 1024).toFixed(2) + ' KB';
      } else if (totalBytes < 1024 * 1024 * 1024) {
        formattedSize = (totalBytes / (1024 * 1024)).toFixed(2) + ' MB';
      } else {
        formattedSize = (totalBytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
      }

      storageElement.textContent = formattedSize;

    } catch (error) {
      console.error('Storage calculation failed:', error);
      storageElement.textContent = 'Unavailable';
    }
  }


  function renderAlbums() {
    const q = $('albumSearch').value.trim().toLowerCase(), filter = $('albumFilter').value;

    const visible = albumCache.filter(a => {
      const ps = photoCache.filter(p => p.album_id === a.id);
      const matches = !q || a.title.toLowerCase().includes(q) || (a.description || '').toLowerCase().includes(q) || ps.some(p => (p.title || '').toLowerCase().includes(q));
      return matches && (filter === 'all' || (filter === 'published' ? a.is_published : !a.is_published));
    });

    $('resultCount').textContent = `${visible.length} of ${albumCache.length} albums`;

    if (!visible.length) {
      $('albumList').innerHTML = '<div class="empty">No matching albums. Try another search or filter.</div>';
      return;
    }

    $('albumList').innerHTML = visible.map(a => {
      const ps = photoCache.filter(p => p.album_id === a.id);
      const bulkToolbar = `
  <div class="bulk-toolbar">
    <label>
      <input type="checkbox" class="select-all-photos" data-album="${a.id}">
      Select all photos
    </label>
    <button type="button" class="danger bulk-delete-photos"
      data-album="${a.id}">
      Delete selected
    </button>
  </div>
`;

      return `<article class="album">
      <div class="albumhead">
        <div>
          <h3>${esc(a.title)}</h3>
          <div class="muted small">${ps.length} photos · ${a.is_published ? '<span style="color:#a8c9ad">Published</span>' : 'Draft'} · ${esc(dateText(a.published_at))}</div>
          <div class="muted small">${esc(a.description || 'No description')}</div>
        </div>
        <div class="actions">
          <button data-edit-album="${a.id}">Edit details</button>
          <button data-publish-album="${a.id}" data-next="${!a.is_published}">${a.is_published ? 'Unpublish' : 'Publish'}</button>
          <button class="danger" data-delete-album="${a.id}">Delete album</button>
        </div>
      </div>

<div class="cover-picker" style="margin:18px 0">
  <label>
    Choose album cover
    <select data-cover-album="${a.id}">
      <option value="">Use first photograph</option>
      ${ps.map(p => `
        <option value="${esc(p.storage_path)}" ${a.cover_path === p.storage_path ? 'selected' : ''}>
          ${esc(p.title || 'Untitled photograph')}
        </option>
      `).join('')}
    </select>
  </label>
</div>


      ${bulkToolbar}
<div class="photos">
        ${ps.map(p => {
        const { data } = db.storage.from('portfolio-photos').getPublicUrl(p.storage_path);

        return `<div class="photo" data-photo-card="${p.id}">
        <label class="bulk-photo-select">
  <input type="checkbox" class="bulk-photo-checkbox" value="${p.id}">
  Select photo
</label>
            <div class="drag-handle" draggable="true" title="Drag this photo to change its order">☷ DRAG TO REORDER</div>
            <img src="${data.publicUrl}" alt="${esc(p.alt_text || p.title)}" loading="lazy">
            <input type="text" value="${esc(p.title)}" aria-label="Photo title" data-title="${p.id}">
            <div class="meta">${p.is_published ? 'Published' : 'Draft'}${p.is_featured ? ' · Featured' : ''}</div>

            <div class="actions">
              <label><input type="checkbox" data-feature="${p.id}" ${p.is_featured ? 'checked' : ''}> Featured</label>
              <label><input type="checkbox" data-photo-pub="${p.id}" ${p.is_published ? 'checked' : ''}> Public</label>
            </div>

            <div class="actions" style="margin-top:10px">
  <button data-save-photo="${p.id}">Save changes</button>
  <button data-set-portrait="${p.id}">Set as My Portrait</button>
  <button class="danger" data-delete-photo="${p.id}">Delete</button>
</div> 
          </div>`;
      }).join('') || '<div class="empty">No photographs in this album yet.</div>'}
      </div>
    </article>`;
    }).join('');
  }

  // DRAG AND DROP PHOTO REORDERING
  let draggedPhotoCard = null;

  $('albumList').addEventListener('dragstart', e => {
    const handle = e.target.closest('.drag-handle');
    if (!handle) {
      e.preventDefault();
      return;
    }

    const card = handle.closest('.photo');
    if (!card) {
      e.preventDefault();
      return;
    }

    draggedPhotoCard = card;
    card.classList.add('dragging');

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.dataset.photoCard);
  });

  $('albumList').addEventListener('dragover', e => {
    if (!draggedPhotoCard) return;

    const target = e.target.closest('.photo');
    if (!target || target === draggedPhotoCard) return;

    const sourceContainer = draggedPhotoCard.parentElement;
    if (target.parentElement !== sourceContainer) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const rect = target.getBoundingClientRect();
    const insertAfter = e.clientY > rect.top + rect.height / 2;

    sourceContainer.insertBefore(
      draggedPhotoCard,
      insertAfter ? target.nextSibling : target
    );
  });

  $('albumList').addEventListener('drop', async e => {
    if (!draggedPhotoCard) return;

    const container = draggedPhotoCard.parentElement;
    const cards = [...container.querySelectorAll('.photo[data-photo-card]')];

    e.preventDefault();

    const photoIds = cards.map(card => card.dataset.photoCard);

    try {
      const updates = await Promise.all(
        photoIds.map((id, index) =>
          db.from('photos')
            .update({ sort_order: index })
            .eq('id', id)
        )
      );

      const failed = updates.find(result => result.error);
      if (failed) throw failed.error;

      alert('Photo order saved successfully!');
      await refresh();

    } catch (error) {
      alert('Could not save photo order: ' + error.message);
      await refresh();
    }
  });

  $('albumList').addEventListener('dragend', () => {
    document.querySelectorAll('.photo.dragging').forEach(card => {
      card.classList.remove('dragging');
    });

    draggedPhotoCard = null;
  });

  // SAVE SELECTED ALBUM COVER
  $('albumList').addEventListener('change', async e => {
    const select = e.target.closest('select[data-cover-album]');
    if (!select) return;

    const albumId = select.dataset.coverAlbum;
    const coverPath = select.value || null;

    select.disabled = true;

    try {
      const { data, error } = await db
        .from('albums')
        .update({ cover_path: coverPath })
        .eq('id', albumId)
        .select('id, cover_path')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Album was not updated. Check your admin permissions.');

      alert('Album cover saved successfully!');
      await refresh();

    } catch (error) {
      alert('Could not save album cover: ' + error.message);
      select.disabled = false;
    }
  });



  async function refresh() {
    $('albumList').innerHTML = '<div class="empty">Refreshing your library…</div>';
    const { data: albums, error } = await db.from('albums').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
    if (error) { $('albumList').innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
    albumCache = albums || [];
    $('uploadAlbum').innerHTML = albumCache.map(a => `<option value="${a.id}">${esc(a.title)}${a.is_published ? '' : ' (Draft)'}</option>`).join('');
    if (!albumCache.length) {
      photoCache = [];
      updateStats();
      await updateStorageStats();
      renderRecentUploads();
      renderAlbumActivity();
      renderPhotoAnalytics();

      $('albumList').innerHTML = '<div class="empty">No albums yet. Create your first album above.</div>';
      $('resultCount').textContent = '0 albums';
      return;
    }
    const { data: photos, error: photoErr } = await db.from('photos').select('*').in('album_id', albumCache.map(a => a.id)).order('sort_order', { ascending: true }).order('created_at', { ascending: false });
    if (photoErr) { $('albumList').innerHTML = `<div class="empty">${esc(photoErr.message)}</div>`; return; }
    photoCache = photos || [];

    updateStats();
    await updateStorageStats();
    renderRecentUploads();
    renderAlbumActivity();
    renderPhotoAnalytics();
    renderAlbums();
  }
  $('albumSearch').addEventListener('input', renderAlbums);
  $('albumFilter').addEventListener('change', renderAlbums);
  // ARNABVISUALS — AUTOMATIC PHOTO OPTIMIZATION


  // ARNABVISUALS — RESPONSIVE PHOTO OPTIMIZATION

  async function compressPhoto(file, maxDimension = 2400) {
    const bitmap = await createImageBitmap(file);

    const scale = Math.min(
      1,
      maxDimension / Math.max(bitmap.width, bitmap.height)
    );

    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');

    if (!context) {
      bitmap.close();
      throw new Error('Could not create image canvas.');
    }

    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise(resolve => {
      canvas.toBlob(resolve, 'image/webp', 0.84);
    });

    if (!blob) {
      throw new Error('Image compression failed.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '');

    return new File(
      [blob],
      `${baseName}-${maxDimension}.webp`,
      {
        type: 'image/webp',
        lastModified: Date.now()
      }
    );
  }
  // ARNABVISUALS — CLEAN UP ALL RESPONSIVE IMAGE SIZES

  function getPhotoStoragePaths(storagePath) {
    if (!storagePath) return [];

    const match = storagePath.match(/^(.*)-2400\.webp$/);

    // New photographs have three responsive versions.
    if (match) {
      return [
        `${match[1]}-640.webp`,
        `${match[1]}-1280.webp`,
        storagePath
      ];
    }

    // Older photographs have only one stored file.
    return [storagePath];
  }


  $('albumForm').addEventListener('submit', async e => { e.preventDefault(); status('albumStatus', 'Creating album…'); const title = $('albumTitle').value.trim(); const { error } = await db.from('albums').insert({ title, slug: slugify(title), description: $('albumDescription').value.trim(), published_at: $('albumDate').value || null, sort_order: Number($('albumOrder').value) || 0, is_published: $('albumPublished').checked }); if (error) { status('albumStatus', error.message, 'error'); return; } e.target.reset(); $('albumOrder').value = '0'; $('albumPublished').checked = true; status('albumStatus', 'Album created successfully.', 'success'); await refresh(); });
  $('uploadForm').addEventListener('submit', async e => {
    e.preventDefault(); const albumId = $('uploadAlbum').value; const files = [...$('photoFiles').files]; if (!albumId || !files.length) return; status('uploadStatus', `Preparing ${files.length} photo(s)…`); let done = 0, failed = 0;

    const progressBox = $('uploadProgressBox');
    const progressBar = $('uploadProgressBar');
    const progressText = $('uploadProgressText');
    const progressPercent = $('uploadProgressPercent');

    progressBox.hidden = false;
    progressBox.style.display = 'block';

    function updateUploadProgress(percent, message) {
      progressBar.style.width = percent + '%';
      progressPercent.textContent = percent + '%';
      progressText.textContent = message;
    }
    for (let index = 0; index < files.length; index++) {
      const file = files[index];

      updateUploadProgress(
        Math.round((index / files.length) * 100),
        `Processing photo ${index + 1} of ${files.length}: ${file.name}`
      );
      if (file.size > 15 * 1024 * 1024) { failed++; status('uploadStatus', `${file.name} is over 15 MB. Skipped.`); continue; } if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) { failed++; continue; }

      let optimizedFile;
      let mediumFile;
      let smallFile;

      try {
        smallFile = await compressPhoto(file, 640);
        mediumFile = await compressPhoto(file, 1280);
        optimizedFile = await compressPhoto(file, 2400);
      } catch (error) {
        failed++;
        status(
          'uploadStatus',
          `Could not optimize ${file.name}: ${error.message}`,
          'error'
        );
        continue;
      }



      // Create separate paths for all three image sizes
      const imageId = crypto.randomUUID();

      const smallPath = `${albumId}/${imageId}-640.webp`;
      const mediumPath = `${albumId}/${imageId}-1280.webp`;
      const path = `${albumId}/${imageId}-2400.webp`;

      // Upload all three optimized versions
      const imageUploads = [
        { path: smallPath, file: smallFile },
        { path: mediumPath, file: mediumFile },
        { path: path, file: optimizedFile }
      ];

      const uploadedPaths = [];
      let uploadError = null;

      for (const item of imageUploads) {
        const { error } = await db
          .storage
          .from('portfolio-photos')
          .upload(item.path, item.file, {
            cacheControl: '31536000',
            upsert: false,
            contentType: 'image/webp'
          });

        if (error) {
          uploadError = error;
          break;
        }

        uploadedPaths.push(item.path);
      }

      // Clean up partial uploads if any upload fails
      if (uploadError) {
        if (uploadedPaths.length) {
          await db
            .storage
            .from('portfolio-photos')
            .remove(uploadedPaths);
        }

        failed++;
        status(
          'uploadStatus',
          `Upload failed: ${uploadError.message}`,
          'error'
        );
        continue;
      }

      const prefix = $('photoPrefix').value.trim(); const title = (prefix ? prefix + ' — ' : '') + file.name.replace(/\.[^.]+$/, '');
      const { error: rowErr } = await db.from('photos').insert({ album_id: albumId, title, alt_text: title, storage_path: path, is_published: $('photoPublished').checked, is_featured: false, sort_order: photoCache.filter(p => p.album_id === albumId).length + done });
      if (rowErr) { await db.storage.from('portfolio-photos').remove([path]); failed++; status('uploadStatus', `Photo record failed: ${rowErr.message}`, 'error'); continue; } done++;
      status('uploadStatus', `Uploaded ${done} of ${files.length} photo(s)…`);
    }
    updateUploadProgress(
      100,
      `Upload process completed: ${done} successful, ${failed} failed or skipped.`
    );

    $('photoFiles').value = '';

    status(
      'uploadStatus',
      `${done} photo(s) uploaded${failed ? `; ${failed} skipped or failed` : ''}.`,
      failed ? 'error' : 'success'
    );

    await refresh();
  });
  $('albumList').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;

    if (b.dataset.setPortrait) {
      const photo = photoCache.find(
        p => p.id === b.dataset.setPortrait
      );

      if (!photo) {
        alert('Photo not found. Please refresh the page.');
        return;
      }

      if (!photo.is_published) {
        alert('Please publish this photo before setting it as your portrait.');
        return;
      }

      b.disabled = true;
      b.textContent = 'Saving...';

      try {
        const { error } = await db
          .from('site_settings')
          .upsert({
            setting_key: 'about_portrait',
            setting_value: photo.storage_path,
            updated_at: new Date().toISOString()
          }, {
            onConflict: 'setting_key'
          });

        if (error) throw error;

        alert('Your portrait has been saved successfully!');
        b.textContent = 'Portrait selected';

      } catch (error) {
        alert('Could not save portrait: ' + error.message);
        b.disabled = false;
        b.textContent = 'Set as My Portrait';
      }

      return;
    }

    if (b.dataset.editAlbum) { const a = albumCache.find(x => x.id === b.dataset.editAlbum); if (!a) return; const title = prompt('Album title:', a.title); if (title === null) return; if (!title.trim()) { alert('Album title cannot be empty.'); return; } const description = prompt('Album description:', a.description || ''); if (description === null) return; const { error } = await db.from('albums').update({ title: title.trim(), description: description.trim(), updated_at: new Date().toISOString() }).eq('id', a.id); if (error) alert(error.message); await refresh(); }
    if (b.dataset.publishAlbum) { const { error } = await db.from('albums').update({ is_published: b.dataset.next === 'true', updated_at: new Date().toISOString() }).eq('id', b.dataset.publishAlbum); if (error) alert(error.message); await refresh(); }

    if (b.dataset.deletePhoto) {
      const p = photoCache.find(x => x.id === b.dataset.deletePhoto);

      if (!p) {
        alert('Photo not found. Please refresh the page.');
        return;
      }

      const confirmation = prompt(
        `You are about to permanently delete "${p.title}".\n\nType DELETE to confirm:`
      );

      if (confirmation?.trim().toUpperCase() !== 'DELETE') {
        alert('Deletion cancelled. The photo was not deleted.');
        return;
      }

      try {
        if (p.storage_path) {
          const { error: storageErr } = await db
            .storage
            .from('portfolio-photos')
            .remove(getPhotoStoragePaths(p.storage_path));

          if (storageErr) throw storageErr;
        }

        const { error } = await db
          .from('photos')
          .delete()
          .eq('id', b.dataset.deletePhoto);

        if (error) throw error;

        alert('Photo deleted successfully.');
        await refresh();

      } catch (error) {
        alert('Could not delete photo: ' + error.message);
      }
    }


    if (b.dataset.deleteAlbum) {
      const album = albumCache.find(a => a.id === b.dataset.deleteAlbum);

      if (!album) {
        alert('Album not found. Please refresh the page.');
        return;
      }

      const confirmation = prompt(
        `You are about to permanently delete the album "${album.title}" and all its photos.\n\nType DELETE to confirm:`
      );

      if (confirmation !== 'DELETE') {
        alert('Deletion cancelled. Your album was not deleted.');
        return;
      }

      try {
        const ps = photoCache.filter(
          p => p.album_id === b.dataset.deleteAlbum
        );

        const paths = ps.flatMap(p =>
          getPhotoStoragePaths(p.storage_path)
        );

        if (paths.length) {
          const { error: storageErr } = await db
            .storage
            .from('portfolio-photos')
            .remove(paths);

          if (storageErr) throw storageErr;
        }

        const { error } = await db
          .from('albums')
          .delete()
          .eq('id', b.dataset.deleteAlbum);

        if (error) throw error;

        alert('Album and its photographs deleted successfully.');
        await refresh();

      } catch (error) {
        alert('Could not delete album: ' + error.message);
      }
    }


    if (b.dataset.savePhoto) {
      const id = b.dataset.savePhoto;

      // Find the controls inside the clicked photo card
      const card = b.closest('.photo');

      if (!card) {
        alert('Photo card not found. Please refresh the page.');
        return;
      }

      const titleInput = card.querySelector(`[data-title="${id}"]`);
      const featureInput = card.querySelector(`[data-feature="${id}"]`);
      const publicInput = card.querySelector(`[data-photo-pub="${id}"]`);

      if (!titleInput || !featureInput || !publicInput) {
        alert('Photo editing controls not found. Please refresh the page.');
        return;
      }

      const title = titleInput.value.trim();

      if (!title) {
        alert('Photo title cannot be empty.');
        return;
      }

      const is_featured = featureInput.checked;
      const is_published = publicInput.checked;

      b.disabled = true;
      b.textContent = 'Saving...';

      try {
        const { data: updated, error } = await db
          .from('photos')
          .update({
            title,
            alt_text: title,
            is_featured,
            is_published
          })
          .eq('id', id)
          .select('id, title, is_published, is_featured')
          .maybeSingle();

        if (error) throw error;

        if (!updated) {
          throw new Error('No photo was updated. Please check admin permissions.');
        }

        alert(`Saved successfully. This photo is now ${updated.is_published ? 'Public' : 'Draft'}.`);

        await refresh();

      } catch (err) {
        alert('Could not save photo: ' + err.message);
        b.disabled = false;
        b.textContent = 'Save changes';
      }
    }

  });

  $('portraitUploadForm').addEventListener('submit', async e => {
    e.preventDefault();

    const file = $('portraitFile').files[0];

    if (!file) {
      status('portraitStatus', 'Please choose a portrait photo.', 'error');
      return;
    }

    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
      status('portraitStatus', 'Choose a JPG, PNG, WebP or AVIF image.', 'error');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      status('portraitStatus', 'Image must be smaller than 15 MB.', 'error');
      return;
    }

    const button = e.target.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Uploading...';

    let newPath = null;

    try {
      status('portraitStatus', 'Optimizing portrait...');

      const optimizedFile = await compressPhoto(file, 2400);
      newPath = `site-assets/${crypto.randomUUID()}-2400.webp`;

      status('portraitStatus', 'Uploading portrait...');

      const { error: uploadError } = await db.storage
        .from('portfolio-photos')
        .upload(newPath, optimizedFile, {
          cacheControl: '31536000',
          upsert: false,
          contentType: 'image/webp'
        });

      if (uploadError) throw uploadError;

      const { error: saveError } = await db
        .from('site_settings')
        .upsert({
          setting_key: 'about_portrait',
          setting_value: newPath,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'setting_key'
        });

      if (saveError) throw saveError;

      status('portraitStatus', 'Portrait uploaded and saved successfully!', 'success');
      $('portraitFile').value = '';

    } catch (error) {
      console.error('Portrait upload error:', error);

      if (newPath) {
        await db.storage
          .from('portfolio-photos')
          .remove([newPath]);
      }

      status('portraitStatus', 'Upload failed: ' + error.message, 'error');

    } finally {
      button.disabled = false;
      button.textContent = 'Upload portrait';
    }
  });
  $('albumList').addEventListener('click', async e => {
    const button = e.target.closest('.bulk-delete-photos');
    if (!button) return;

    const albumCard = button.closest('.album');
    if (!albumCard) return;

    const selectedIds = [
      ...albumCard.querySelectorAll('.bulk-photo-checkbox:checked')
    ].map(box => box.value);

    if (!selectedIds.length) {
      alert('Please select at least one photo.');
      return;
    }

    const confirmation = prompt(
      `You are about to permanently delete ${selectedIds.length} photograph(s).\n\nType DELETE to confirm:`
    );

    if (confirmation?.trim().toUpperCase() !== 'DELETE') {
      alert('Deletion cancelled. No photos were deleted.');
      return;
    }

    const selectedPhotos = photoCache.filter(
      photo =>
        selectedIds.includes(photo.id) &&
        photo.album_id === button.dataset.album
    );

    if (selectedPhotos.length !== selectedIds.length) {
      alert('Some photos could not be found. Please refresh the page.');
      return;
    }

    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'Deleting...';

    try {
      const paths = selectedPhotos.flatMap(photo =>
        getPhotoStoragePaths(photo.storage_path)
      );

      if (paths.length) {
        const { error: storageError } = await db
          .storage
          .from('portfolio-photos')
          .remove(paths);

        if (storageError) throw storageError;
      }

      const { error } = await db
        .from('photos')
        .delete()
        .in('id', selectedIds);

      if (error) throw error;

      alert(`${selectedIds.length} photograph(s) deleted successfully.`);
      await refresh();

    } catch (error) {
      alert('Could not delete selected photos: ' + error.message);
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  checkSession().catch(err => status('loginStatus', err.message, 'error'));
})();


function updateBulkSelectionUI(albumCard) {
  const checkboxes = [
    ...albumCard.querySelectorAll('.bulk-photo-checkbox')
  ];

  const selected = checkboxes.filter(box => box.checked);
  const selectAll = albumCard.querySelector('.select-all-photos');
  const deleteButton = albumCard.querySelector('.bulk-delete-photos');

  if (selectAll) {
    selectAll.checked =
      checkboxes.length > 0 && selected.length === checkboxes.length;

    selectAll.indeterminate =
      selected.length > 0 && selected.length < checkboxes.length;
  }

  if (deleteButton) {
    deleteButton.textContent =
      selected.length > 0
        ? `Delete selected (${selected.length})`
        : 'Delete selected';
  }
}

document.addEventListener('change', e => {
  const albumCard = e.target.closest('.album');
  if (!albumCard) return;

  if (
    e.target.matches('.select-all-photos') ||
    e.target.matches('.bulk-photo-checkbox')
  ) {
    const selectAll = albumCard.querySelector('.select-all-photos');
    const checkboxes = [
      ...albumCard.querySelectorAll('.bulk-photo-checkbox')
    ];

    if (e.target.matches('.select-all-photos')) {
      checkboxes.forEach(box => {
        box.checked = selectAll.checked;
      });
    }

    updateBulkSelectionUI(albumCard);
  }
}, true);