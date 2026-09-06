export type PhotoKind = 'student' | 'staff'
export type Photo = { id: string; path: string | null; url?: string }
type Failure = { message: string } | null
type PhotoTransport = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: Failure }>
  storage: { from(bucket: string): {
    upload(path: string, file: File, options: { contentType: string; upsert: boolean }): Promise<{ error: Failure }>
    createSignedUrls(paths: string[], seconds: number): Promise<{ data: { path: string | null; signedUrl: string | null; error: string | null }[] | null; error: Failure }>
  } }
  auth: { getUser(): Promise<{ data: { user: { id: string } | null }; error: Failure }> }
}
export const photoAccept = 'image/jpeg,image/png,image/webp'
export function validatePhoto(file: Pick<File, 'type' | 'size'>) {
  if (!photoAccept.split(',').includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP picture.')
  if (file.size === 0 || file.size > 5 * 1024 * 1024) throw new Error('Choose a picture smaller than 5 MB (and not empty).')
}
export async function loadPhotos(client: PhotoTransport, kind: PhotoKind, ids: string[]): Promise<Photo[]> {
  if (!ids.length) return []
  const { data, error } = await client.rpc('profile_photos', { p_kind: kind, p_ids: ids })
  if (error) throw new Error(error.message)
  const photos = data as Photo[]
  const paths = photos.flatMap(photo => photo.path ? [photo.path] : [])
  if (!paths.length) return photos
  const signed = await client.storage.from(`${kind}-photos`).createSignedUrls(paths, 3600)
  if (signed.error) throw new Error(signed.error.message)
  if (!signed.data || signed.data.some(photo => photo.error || !photo.signedUrl)) throw new Error('Some pictures could not be loaded. Please refresh.')
  const urls = new Map(signed.data?.map(photo => [photo.path, photo.signedUrl]))
  return photos.map(photo => ({ ...photo, url: photo.path ? urls.get(photo.path) ?? undefined : undefined }))
}
export async function uploadPhoto(client: PhotoTransport, kind: PhotoKind, id: string, file: File, expected: string | null) {
  validatePhoto(file)
  const auth = await client.auth.getUser()
  if (auth.error || !auth.data.user) throw new Error(auth.error?.message ?? 'Sign in to upload pictures.')
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type]
  const path = `${id}/${auth.data.user.id}/${crypto.randomUUID()}.${extension}`
  const uploaded = await client.storage.from(`${kind}-photos`).upload(path, file, { contentType: file.type, upsert: false })
  if (uploaded.error) throw new Error(uploaded.error.message)
  const saved = await client.rpc('save_profile_photo', { p_kind: kind, p_id: id, p_path: path, p_expected: expected })
  // Do not delete on a network error: the database may already have committed.
  if (saved.error) throw new Error(`${saved.error.message} Refresh the record before retrying.`)
  return path
}
