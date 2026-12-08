import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icons'
import { Spinner } from '../components/ui/spinner'
import { client, message } from '../lib/school-api'
import type { WorkspaceProps } from '../types'

interface GalleryGroup {
  id: string
  title: string
  slug: string
  description: string
  event_date: string | null
  cover_image_url: string | null
  is_published: boolean
  created_at: string
}

interface GalleryPhoto {
  id: string
  group_id: string | null
  title: string
  caption: string
  category: string
  image_url: string
  storage_path: string | null
  created_at: string
}

function slugify(input: string) {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base || 'album'}-${suffix}`
}

export function GalleryPage({ profile }: WorkspaceProps) {
  const [groups, setGroups] = useState<GalleryGroup[]>([])
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedFilter, setSelectedFilter] = useState<string>('all')

  // New group form state
  const [groupTitle, setGroupTitle] = useState('')
  const [groupDate, setGroupDate] = useState('')
  const [groupDesc, setGroupDesc] = useState('')
  const [creatingGroup, setCreatingGroup] = useState(false)

  // Photo upload form state
  const [uploadGroupId, setUploadGroupId] = useState<string>('')
  const [photoTitle, setPhotoTitle] = useState('')
  const [photoCaption, setPhotoCaption] = useState('')
  const [photoCategory, setPhotoCategory] = useState('School life')
  const [files, setFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const loadGallery = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const sb = client()
      const [groupsRes, photosRes] = await Promise.all([
        sb
          .from('gallery_groups')
          .select('id,title,slug,description,event_date,cover_image_url,is_published,created_at')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false }),
        sb
          .from('gallery_photos')
          .select('id,group_id,title,caption,category,image_url,storage_path,created_at')
          .order('created_at', { ascending: false }),
      ])
      if (groupsRes.error) throw groupsRes.error
      if (photosRes.error) throw photosRes.error
      setGroups((groupsRes.data ?? []) as GalleryGroup[])
      setPhotos((photosRes.data ?? []) as GalleryPhoto[])
    } catch (err) {
      setError(`Could not load gallery: ${message(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadGallery()
  }, [loadGallery])

  async function handleCreateGroup(event: FormEvent) {
    event.preventDefault()
    const trimmed = groupTitle.trim()
    if (trimmed.length < 2) {
      setError('Enter a group name (at least 2 characters), e.g. Fishing Day.')
      return
    }
    setCreatingGroup(true)
    setError('')
    setNotice('')
    try {
      const sb = client()
      const { data, error: insertError } = await sb
        .from('gallery_groups')
        .insert({
          title: trimmed,
          slug: slugify(trimmed),
          description: groupDesc.trim(),
          event_date: groupDate || null,
          is_published: true,
          created_by: profile.id,
        })
        .select('id,title')
        .single()
      if (insertError) throw insertError
      setGroupTitle('')
      setGroupDate('')
      setGroupDesc('')
      if (data?.id) {
        setUploadGroupId(data.id)
        setSelectedFilter(data.id)
      }
      setNotice(`Created gallery group "${trimmed}". You can now upload photos into it.`)
      await loadGallery()
    } catch (err) {
      setError(`Could not create group: ${message(err)}`)
    } finally {
      setCreatingGroup(false)
    }
  }

  async function handleUploadPhotos(event: FormEvent) {
    event.preventDefault()
    if (files.length === 0) {
      setError('Select at least one JPG, PNG, or WebP photo to upload.')
      return
    }
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const sb = client()
      const targetGroup = groups.find((g) => g.id === uploadGroupId) ?? null
      const folder = targetGroup ? targetGroup.id : 'standalone'
      let firstUploadedUrl: string | null = null

      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : 'jpg'
        const path = `${folder}/${crypto.randomUUID()}.${safeExt}`

        const uploadRes = await sb.storage.from('gallery-photos').upload(path, file, {
          contentType: file.type || 'image/jpeg',
          upsert: false,
        })
        if (uploadRes.error) throw uploadRes.error

        const { data: urlData } = sb.storage.from('gallery-photos').getPublicUrl(path)
        const publicUrl = urlData.publicUrl
        if (!firstUploadedUrl) firstUploadedUrl = publicUrl

        const fallbackTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'School photo'
        const resolvedTitle = photoTitle.trim()
          ? files.length > 1
            ? `${photoTitle.trim()} (${i + 1})`
            : photoTitle.trim()
          : fallbackTitle

        const insertRes = await sb.from('gallery_photos').insert({
          group_id: targetGroup ? targetGroup.id : null,
          title: resolvedTitle,
          caption: photoCaption.trim(),
          category: targetGroup ? targetGroup.title : photoCategory.trim() || 'School life',
          image_url: publicUrl,
          storage_path: path,
          uploaded_by: profile.id,
        })
        if (insertRes.error) throw insertRes.error
      }

      if (targetGroup && !targetGroup.cover_image_url && firstUploadedUrl) {
        await sb.from('gallery_groups').update({ cover_image_url: firstUploadedUrl }).eq('id', targetGroup.id)
      }

      setFiles([])
      setPhotoTitle('')
      setPhotoCaption('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      setNotice(
        `Uploaded ${files.length} photo${files.length > 1 ? 's' : ''}${targetGroup ? ` to "${targetGroup.title}"` : ''}.`,
      )
      await loadGallery()
    } catch (err) {
      setError(`Upload failed: ${message(err)}`)
    } finally {
      setUploading(false)
    }
  }

  async function handleDeletePhoto(photo: GalleryPhoto) {
    setError('')
    setNotice('')
    try {
      const sb = client()
      const { error: deleteErr } = await sb.from('gallery_photos').delete().eq('id', photo.id)
      if (deleteErr) throw deleteErr
      if (photo.storage_path) {
        await sb.storage.from('gallery-photos').remove([photo.storage_path])
      }
      setNotice(`Removed "${photo.title}" from the gallery.`)
      await loadGallery()
    } catch (err) {
      setError(`Could not remove photo: ${message(err)}`)
    }
  }

  async function handleDeleteGroup(group: GalleryGroup) {
    setError('')
    setNotice('')
    try {
      const sb = client()
      const { error: deleteErr } = await sb.from('gallery_groups').delete().eq('id', group.id)
      if (deleteErr) throw deleteErr
      if (selectedFilter === group.id) setSelectedFilter('all')
      if (uploadGroupId === group.id) setUploadGroupId('')
      setNotice(`Deleted group "${group.title}". Any photos inside were kept as standalone photos.`)
      await loadGallery()
    } catch (err) {
      setError(`Could not delete group: ${message(err)}`)
    }
  }

  const groupMap = new Map(groups.map((g) => [g.id, g]))
  const visiblePhotos =
    selectedFilter === 'all'
      ? photos
      : selectedFilter === 'ungrouped'
        ? photos.filter((p) => !p.group_id)
        : photos.filter((p) => p.group_id === selectedFilter)
  const activeGroup = groups.find((g) => g.id === selectedFilter) ?? null

  return (
    <section className="gallery-manager">
      <div className="page-header">
        <div>
          <small className="eyebrow">Public website</small>
          <h1>School Gallery</h1>
          <p className="muted">
            Create event groups (such as Fishing Day or Sports Day) and upload photos that appear immediately on the public Wesley website.
          </p>
        </div>
        <button type="button" className="ghost-button" disabled={loading} onClick={() => void loadGallery()}>
          {loading ? <Spinner aria-hidden="true" /> : <Icon name="refresh" size={16} />} Refresh
        </button>
      </div>

      {error && (
        <div className="workspace-error" role="alert">
          <Icon name="warning" /> {error}
        </div>
      )}
      {notice && (
        <div className="gallery-notice" role="status">
          {notice}
        </div>
      )}

      <div className="gallery-forms-grid">
        {/* Create Group Form */}
        <form className="panel gallery-form-card" onSubmit={handleCreateGroup}>
          <h2>Create a gallery group</h2>
          <p className="muted">Group event photos together (e.g. Fishing Day, Cultural Day, Graduation).</p>
          <label className="field">
            <span>Group name</span>
            <input
              type="text"
              placeholder="e.g. Fishing Day"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Event date (optional)</span>
            <input type="date" value={groupDate} onChange={(e) => setGroupDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Short description</span>
            <textarea
              rows={2}
              placeholder="A brief note about this event for parents..."
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
            />
          </label>
          <button type="submit" className="primary-button" disabled={creatingGroup}>
            {creatingGroup ? <><Spinner aria-hidden="true" /> Creating group…</> : <><Icon name="plus" size={16} /> Create group</>}
          </button>
        </form>

        {/* Upload Photos Form */}
        <form className="panel gallery-form-card" onSubmit={handleUploadPhotos}>
          <h2>Upload photos</h2>
          <p className="muted">Choose one or multiple images (JPG, PNG, WebP up to 8 MB each).</p>
          <label className="field">
            <span>Assign to group</span>
            <select value={uploadGroupId} onChange={(e) => setUploadGroupId(e.target.value)}>
              <option value="">Standalone (No group)</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Photo title (optional for bulk upload)</span>
            <input
              type="text"
              placeholder="e.g. Kids smiling on Fishing Day"
              value={photoTitle}
              onChange={(e) => setPhotoTitle(e.target.value)}
            />
          </label>
          <div className="gallery-two-col">
            <label className="field">
              <span>Category tag</span>
              <input
                type="text"
                placeholder="e.g. Excursion"
                value={photoCategory}
                onChange={(e) => setPhotoCategory(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Caption (optional)</span>
              <input
                type="text"
                placeholder="Short caption..."
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
              />
            </label>
          </div>
          <label className="field">
            <span>Select image file(s)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
          </label>
          <button type="submit" className="primary-button" disabled={uploading || files.length === 0}>
            {uploading ? (
              <>
                <Spinner aria-hidden="true" /> Uploading…
              </>
            ) : (
              <>
                <Icon name="camera" size={16} />{' '}
                {files.length > 0 ? `Upload ${files.length} photo${files.length > 1 ? 's' : ''}` : 'Upload photos'}
              </>
            )}
          </button>
        </form>
      </div>

      {/* Group filter pills */}
      <div className="gallery-filter-bar" role="tablist" aria-label="Filter gallery by group">
        <button
          type="button"
          className={selectedFilter === 'all' ? 'gallery-pill active' : 'gallery-pill'}
          onClick={() => setSelectedFilter('all')}
        >
          All photos ({photos.length})
        </button>
        {groups.map((g) => {
          const count = photos.filter((p) => p.group_id === g.id).length
          return (
            <button
              key={g.id}
              type="button"
              className={selectedFilter === g.id ? 'gallery-pill active' : 'gallery-pill'}
              onClick={() => setSelectedFilter(g.id)}
            >
              {g.title} ({count})
            </button>
          )
        })}
        <button
          type="button"
          className={selectedFilter === 'ungrouped' ? 'gallery-pill active' : 'gallery-pill'}
          onClick={() => setSelectedFilter('ungrouped')}
        >
          Standalone ({photos.filter((p) => !p.group_id).length})
        </button>
      </div>

      {activeGroup && (
        <div className="panel gallery-group-banner">
          <div>
            <strong>{activeGroup.title}</strong>
            {activeGroup.event_date && <span className="gallery-date-chip">{activeGroup.event_date}</span>}
            {activeGroup.description && <p className="muted">{activeGroup.description}</p>}
          </div>
          <button type="button" className="ghost-button danger" onClick={() => void handleDeleteGroup(activeGroup)}>
            Delete group
          </button>
        </div>
      )}

      {loading ? (
        <div className="gallery-loading">
          <Spinner aria-label="Loading gallery photos" />
        </div>
      ) : visiblePhotos.length === 0 ? (
        <div className="panel gallery-empty">
          <p className="muted">No photos in this view yet. Upload photos above to publish them to the website.</p>
        </div>
      ) : (
        <div className="gallery-admin-grid">
          {visiblePhotos.map((photo) => {
            const group = photo.group_id ? groupMap.get(photo.group_id) : null
            return (
              <article key={photo.id} className="panel gallery-photo-tile">
                <div className="gallery-thumb">
                  <img src={photo.image_url} alt={photo.title} loading="lazy" />
                  <span className="gallery-tag">{group ? group.title : photo.category}</span>
                </div>
                <div className="gallery-tile-body">
                  <strong>{photo.title}</strong>
                  {photo.caption && <p className="muted">{photo.caption}</p>}
                  <button
                    type="button"
                    className="ghost-button danger small"
                    onClick={() => void handleDeletePhoto(photo)}
                  >
                    Remove photo
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
